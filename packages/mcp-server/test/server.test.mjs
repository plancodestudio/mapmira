import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { createServer, ICONS } from '../src/server.js';
import { TOOLS } from '../src/tools.js';

const examples = JSON.parse(readFileSync(new URL('./fixtures/examples.json', import.meta.url), 'utf8'));
const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const serverJson = JSON.parse(readFileSync(new URL('../server.json', import.meta.url), 'utf8'));

/** Connects an MCP client to the server in-process, with a mocked fetch. */
async function connect(answer, options = {}) {
  const calls = [];
  const fetch = async (url, init) => {
    calls.push({ url: new URL(url), init, body: init.body && JSON.parse(init.body) });
    return answer();
  };
  const server = createServer({ apiKey: 'sk_test_not_a_real_key', fetch, ...options });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await server.connect(serverTransport);
  const client = new Client({ name: 'test', version: '0.0.0' });
  await client.connect(clientTransport);
  return { client, calls };
}
const json = (status, body, headers = {}) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...headers } });

test('serverInfo names the server and carries the Mapmira icons', async () => {
  const { client } = await connect(() => json(200, {}));
  const info = client.getServerVersion();
  assert.equal(info.name, 'mapmira');
  assert.equal(info.version, pkg.version);
  assert.equal(info.websiteUrl, 'https://mapmira.com/docs/');
  assert.deepEqual(info.icons, [
    { src: 'https://mapmira.com/brand/mapmira-icon.svg', mimeType: 'image/svg+xml', sizes: ['any'] },
    { src: 'https://mapmira.com/brand/mapmira-mark-1024.png', mimeType: 'image/png', sizes: ['1024x1024'] },
  ]);
});

test('lists one tool per main operation, with contract input schemas', async () => {
  const { client } = await connect(() => json(200, {}));
  const { tools } = await client.listTools();
  assert.deepEqual(tools.map((t) => t.name).sort(), Object.keys(TOOLS).sort());
  const snap = tools.find((t) => t.name === 'snap_to_roads');
  assert.deepEqual(snap.inputSchema.required, ['points']);
  assert.equal(snap.inputSchema.properties.points.maxItems, 100);
  assert.equal(snap.annotations.readOnlyHint, true);
  const route = tools.find((t) => t.name === 'compute_route');
  assert.ok(route.inputSchema.properties.avoidTolls, 'RouteOptions are merged into the route input');
  const geocode = tools.find((t) => t.name === 'geocode');
  assert.ok(geocode.inputSchema.properties.proximity);
  assert.equal(geocode.inputSchema.properties['Accept-Language'], undefined, 'header parameters are not tool inputs');
});

test('snap_to_roads calls POST /roads/v1/snap and returns the data as JSON text', async () => {
  const ex = examples.snapToRoads;
  const { client, calls } = await connect(() => json(200, ex.response));
  const result = await client.callTool({ name: 'snap_to_roads', arguments: ex.request });
  assert.equal(result.isError, undefined);
  assert.deepEqual(JSON.parse(result.content[0].text), ex.response.data);
  assert.equal(calls[0].url.href, 'https://api.mapmira.com/roads/v1/snap');
  assert.equal(calls[0].init.headers.Authorization, 'Bearer sk_test_not_a_real_key');
  assert.deepEqual(calls[0].body.points, ex.request.points);
});

test('geocode sends query parameters', async () => {
  const ex = examples.geocode;
  const { client, calls } = await connect(() => json(200, ex.response));
  const result = await client.callTool({ name: 'geocode', arguments: { q: 'Unter den Linden 5, Berlin', limit: 3 } });
  assert.deepEqual(JSON.parse(result.content[0].text), ex.response.data);
  assert.equal(calls[0].url.pathname, '/search/v1/geocode');
  assert.equal(calls[0].url.searchParams.get('q'), 'Unter den Linden 5, Berlin');
  assert.equal(calls[0].url.searchParams.get('limit'), '3');
});

test('get_status takes no input', async () => {
  const ex = examples.getStatus;
  const { client, calls } = await connect(() => json(200, ex.response));
  const result = await client.callTool({ name: 'get_status', arguments: {} });
  assert.equal(JSON.parse(result.content[0].text).status, ex.response.data.status);
  assert.equal(calls[0].init.method, 'GET');
});

test('render_static_map returns image content', async () => {
  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const { client, calls } = await connect(() => new Response(png, { headers: { 'Content-Type': 'image/png' } }));
  const result = await client.callTool({
    name: 'render_static_map',
    arguments: { center: [13.405, 52.52], zoom: 13, markers: [{ location: [13.405, 52.52], label: 'A' }] },
  });
  const [image] = result.content;
  assert.equal(image.type, 'image');
  assert.equal(image.mimeType, 'image/png');
  assert.deepEqual(Buffer.from(image.data, 'base64'), Buffer.from(png));
  assert.equal(calls[0].url.pathname, '/maps/v1/static');
});

test('API errors become tool errors with the problem details', async () => {
  const problem = { type: 'https://mapmira.com/docs/errors/invalid_field', title: 'Unprocessable Entity', status: 422, code: 'invalid_field', detail: 'Bad time.', requestId: 'r1', field: 'points[0].at' };
  const { client } = await connect(() => json(422, problem, { 'X-Request-Id': 'req-9' }));
  const result = await client.callTool({ name: 'snap_to_roads', arguments: examples.snapToRoads.request });
  assert.equal(result.isError, true);
  const body = JSON.parse(result.content[0].text);
  assert.equal(body.code, 'invalid_field');
  assert.equal(body.field, 'points[0].at');
  assert.equal(body.requestId, 'req-9');
});

test('arguments outside the contract schema are rejected before any request', async () => {
  const { client, calls } = await connect(() => json(200, {}));
  const result = await client.callTool({ name: 'snap_to_roads', arguments: { points: [{ location: [13.4, 52.5] }] } });
  assert.equal(result.isError, true);
  assert.equal(calls.length, 0);
});

test('without MAPMIRA_API_KEY the server starts and tools explain the missing key', async () => {
  const { client, calls } = await connect(() => json(200, {}), { apiKey: '' });
  const result = await client.callTool({ name: 'get_status', arguments: {} });
  assert.equal(result.isError, true);
  assert.match(result.content[0].text, /MAPMIRA_API_KEY/);
  assert.equal(calls.length, 0);
});

test('server.json matches package.json for the MCP Registry', () => {
  assert.equal(serverJson.name, pkg.mcpName);
  assert.equal(serverJson.version, pkg.version);
  assert.equal(serverJson.packages[0].identifier, pkg.name);
  assert.equal(serverJson.packages[0].version, pkg.version);
  assert.ok(serverJson.description.length <= 100);
  assert.deepEqual(serverJson.icons, ICONS);
});
