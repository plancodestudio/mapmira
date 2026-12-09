import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { Mapmira, MapmiraError, VERSION, CONTRACT_VERSION } from '../dist/index.js';

const fixtures = JSON.parse(readFileSync(new URL('./fixtures/examples.json', import.meta.url), 'utf8'));
const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const API_KEY = 'sk_test_not_a_real_key';

/** A fetch that answers from a queue and records each call. */
function mockFetch(...answers) {
  const calls = [];
  const fetch = async (url, init) => {
    calls.push({ url: new URL(url), init, body: init.body === undefined ? undefined : JSON.parse(init.body) });
    const next = answers.length > 1 ? answers.shift() : answers[0];
    return typeof next === 'function' ? next() : next.clone();
  };
  return { fetch, calls };
}
const json = (status, body, headers = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': status >= 400 ? 'application/problem+json' : 'application/json', ...headers },
  });
const problem = (code, headers) => json(fixtures.errors[code].status, fixtures.errors[code], { 'X-Request-Id': 'req-123', ...headers });
const client = (fetch, options) => new Mapmira({ apiKey: API_KEY, fetch, ...options });

// GET operations whose required parameters have no example in the contract.
const PARAMS = {
  reverseGeocodeByQuery: { coordinates: [2.2945, 48.8584], language: 'en' },
  searchNearbyPlacesByQuery: { coordinates: '-73.9855,40.758', category: 'fuel' },
  autocomplete: { q: 'Berl' },
  geocode: { q: '5 Unter den Linden, Mitte, Berlin, 10117, Germany' },
};

for (const [id, fx] of Object.entries(fixtures.operations)) {
  if (!fx.response) continue;
  test(`${id}: ${fx.method} ${fx.path} with the contract example`, async () => {
    const { fetch, calls } = mockFetch(json(fx.status, fx.response));
    const mapmira = client(fetch);
    const input = fx.request ?? (fx.params ? { ...fx.params, ...PARAMS[id] } : undefined);
    const data = await (input === undefined ? mapmira[id]() : mapmira[id](input));

    assert.deepEqual(data, fx.response.data);
    assert.equal(calls.length, 1);
    const [{ url, init, body }] = calls;
    assert.equal(init.method, fx.method);
    assert.equal(url.origin, 'https://api.mapmira.com');
    assert.equal(decodeURIComponent(url.pathname), fx.path.replace(/\{(\w+)\}/g, (_, n) => input[n]));
    assert.equal(init.headers.Authorization, `Bearer ${API_KEY}`);
    assert.deepEqual(body, fx.request ?? undefined);
    assert.equal(init.headers['Content-Type'], fx.request ? 'application/json' : undefined);
  });
}

test('GET parameters: positions and lists are joined, marker and path repeat', async () => {
  const { fetch, calls } = mockFetch(new Response(new Uint8Array([1, 2, 3]), { headers: { 'Content-Type': 'image/webp' } }));
  await client(fetch).renderStaticMapByQuery({
    style: 'standard-dark',
    bbox: [13.3, 52.46, 13.47, 52.52],
    marker: ['label:A|13.3074,52.4999', 'label:B|13.4688,52.5024'],
    path: 'color:1b78b5|enc:a~iccBm~ekX',
    zoom: undefined,
  });
  const { searchParams } = calls[0].url;
  assert.equal(searchParams.get('bbox'), '13.3,52.46,13.47,52.52');
  assert.deepEqual(searchParams.getAll('marker'), ['label:A|13.3074,52.4999', 'label:B|13.4688,52.5024']);
  assert.equal(searchParams.get('path'), 'color:1b78b5|enc:a~iccBm~ekX');
  assert.equal(searchParams.has('zoom'), false);
  assert.match(calls[0].url.search, /^\?style=standard-dark&/);
  assert.doesNotMatch(calls[0].url.search, /\+/, 'spaces and plus signs are percent-encoded');
});

test('geocode encodes spaces as %20 and joins list parameters', async () => {
  const fx = fixtures.operations.geocode;
  const { fetch, calls } = mockFetch(json(200, fx.response));
  await client(fetch).geocode({ q: 'Unter den Linden 5', countries: ['DE', 'AT'], proximity: [13.4, 52.52] });
  assert.equal(calls[0].url.search, '?q=Unter%20den%20Linden%205&countries=DE%2CAT&proximity=13.4%2C52.52');
});

test('renderStaticMap resolves to a Blob with the image type', async () => {
  const fx = fixtures.operations.renderStaticMap;
  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const { fetch, calls } = mockFetch(new Response(png, { headers: { 'Content-Type': 'image/png' } }));
  const image = await client(fetch).renderStaticMap(fx.request);
  assert.ok(image instanceof Blob);
  assert.equal(image.type, 'image/png');
  assert.deepEqual(new Uint8Array(await image.arrayBuffer()), png);
  assert.deepEqual(calls[0].body, fx.request);
});

test('error answers throw MapmiraError with the problem details', async () => {
  const { fetch } = mockFetch(problem('invalid_field'));
  const error = await client(fetch).snapToRoads(fixtures.operations.snapToRoads.request).catch((e) => e);
  const body = fixtures.errors.invalid_field;
  assert.ok(error instanceof MapmiraError);
  assert.equal(error.status, 422);
  assert.equal(error.code, 'invalid_field');
  assert.equal(error.field, body.field);
  assert.equal(error.detail, body.detail);
  assert.equal(error.requestId, 'req-123');
  assert.equal(error.problem.type, body.type);
  assert.match(error.message, /^422 invalid_field: /);
});

test('a body that is not problem details still gives a MapmiraError', async () => {
  const { fetch } = mockFetch(new Response('<html>Bad gateway</html>', { status: 502, headers: { 'X-Request-Id': 'gw-1' } }));
  const error = await client(fetch).getStatus().catch((e) => e);
  assert.ok(error instanceof MapmiraError);
  assert.equal(error.status, 502);
  assert.equal(error.code, 'http_502');
  assert.equal(error.requestId, 'gw-1');
});

test('429 rate_limited is retried after Retry-After', async () => {
  const fx = fixtures.operations.getStatus;
  const { fetch, calls } = mockFetch(problem('rate_limited', { 'Retry-After': '1' }), json(200, fx.response));
  const started = Date.now();
  const data = await client(fetch).getStatus();
  assert.deepEqual(data, fx.response.data);
  assert.equal(calls.length, 2);
  assert.ok(Date.now() - started >= 950, 'waited for Retry-After');
});

test('503 is retried up to maxRetries, then thrown', async () => {
  const { fetch, calls } = mockFetch(problem('upstream_unavailable', { 'Retry-After': '1' }));
  const error = await client(fetch, { maxRetries: 1 }).getStatus().catch((e) => e);
  assert.equal(error.code, 'upstream_unavailable');
  assert.equal(error.retryAfter, 1);
  assert.equal(calls.length, 2);
});

for (const code of ['invalid_field', 'quota_exceeded', 'internal_error', 'not_implemented', 'upstream_timeout']) {
  test(`${code} is not retried`, async () => {
    const { fetch, calls } = mockFetch(problem(code, { 'Retry-After': '1' }));
    const error = await client(fetch).computeRouteMatrix(fixtures.operations.computeRouteMatrix.request).catch((e) => e);
    assert.equal(error.code, code);
    assert.equal(calls.length, 1);
  });
}

test('a Retry-After longer than maxRetryAfterSeconds is thrown at once', async () => {
  const { fetch, calls } = mockFetch(problem('rate_limited', { 'Retry-After': '3600' }));
  const error = await client(fetch).getStatus().catch((e) => e);
  assert.equal(error.retryAfter, 3600);
  assert.equal(calls.length, 1);
});

test('baseUrl option, path parameters are encoded', async () => {
  const fx = fixtures.operations.getPlace;
  const { fetch, calls } = mockFetch(json(200, fx.response));
  await client(fetch, { baseUrl: 'http://localhost:8787/' }).getPlace({ placeId: 'osm:n1@52.5,13.4', language: 'de' });
  assert.equal(calls[0].url.href, 'http://localhost:8787/search/v1/places/osm%3An1%4052.5%2C13.4?language=de');
});

test('timeoutMs aborts a slow answer', async () => {
  const fetch = (url, init) => new Promise((_, reject) => init.signal.addEventListener('abort', () => reject(init.signal.reason)));
  const error = await client(fetch, { timeoutMs: 20 }).getStatus().catch((e) => e);
  assert.equal(error.name, 'TimeoutError');
});

test('the API key comes from options or MAPMIRA_API_KEY', () => {
  const saved = process.env.MAPMIRA_API_KEY;
  try {
    delete process.env.MAPMIRA_API_KEY;
    assert.throws(() => new Mapmira(), /MAPMIRA_API_KEY/);
    process.env.MAPMIRA_API_KEY = 'pk_test_from_env';
    assert.doesNotThrow(() => new Mapmira());
  } finally {
    if (saved === undefined) delete process.env.MAPMIRA_API_KEY;
    else process.env.MAPMIRA_API_KEY = saved;
  }
});

test('in a browser: secret keys are refused, public keys work without a User-Agent header', () => {
  const index = new URL('../dist/index.js', import.meta.url).href;
  const script = `
    globalThis.window = {}; globalThis.document = {};
    const { Mapmira } = await import(${JSON.stringify(index)});
    const out = {};
    try { new Mapmira({ apiKey: 'sk_test_not_a_real_key' }); } catch (e) { out.secret = e.message; }
    const fetch = async (url, init) => { out.headers = Object.keys(init.headers); return new Response('{"data":{}}'); };
    await new Mapmira({ apiKey: 'pk_test_not_a_real_key', fetch }).getStatus();
    console.log(JSON.stringify(out));`;
  const out = JSON.parse(execFileSync(process.execPath, ['--input-type=module', '-e', script], { encoding: 'utf8' }));
  assert.match(out.secret, /secret keys \(sk_\) must not be used in web pages/);
  assert.deepEqual(out.headers, ['Authorization']);
});

test('versions match package.json and the contract', () => {
  assert.equal(VERSION, pkg.version);
  assert.equal(CONTRACT_VERSION, fixtures.contractVersion);
});
