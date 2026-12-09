import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Mapmira } from '@mapmira/client';
import { tripReport } from '../lib.mjs';

const csv = readFileSync(new URL('../sample.csv', import.meta.url), 'utf8');
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const routeAnswer = {
  data: {
    routes: [{ distanceMeters: 512, durationSeconds: 61, hasToll: false, hasHighway: false, hasFerry: false, geometry: 'mock_polyline6', legs: [{ distanceMeters: 512, durationSeconds: 61 }] }],
    dataVersion: { roads: '2026-11-08', addresses: null, rules: null },
    attribution: '© OpenStreetMap contributors, ODbL 1.0. https://www.openstreetmap.org/copyright',
    warnings: [],
  },
};

function mockApi() {
  const calls = [];
  const fetch = async (url, init) => {
    const { pathname } = new URL(url);
    calls.push({ pathname, body: JSON.parse(init.body) });
    if (pathname === '/routing/v1/routes') return new Response(JSON.stringify(routeAnswer), { headers: { 'Content-Type': 'application/json' } });
    if (pathname === '/maps/v1/static') return new Response(PNG, { headers: { 'Content-Type': 'image/png' } });
    return new Response('{}', { status: 404 });
  };
  return { client: new Mapmira({ apiKey: 'sk_test_not_a_real_key', fetch }), calls };
}

test('routes first to last point and draws the route on a static map (mocked API)', async () => {
  const { client, calls } = mockApi();
  const report = await tripReport(client, csv, { style: 'standard-dark' });

  assert.deepEqual(calls.map((c) => c.pathname), ['/routing/v1/routes', '/maps/v1/static']);
  assert.deepEqual(calls[0].body, { waypoints: [[13.330492, 52.51307], [13.337977, 52.513489]] });
  const map = calls[1].body;
  assert.equal(map.style, 'standard-dark');
  assert.equal(map.format, 'png');
  assert.deepEqual(map.paths[0], { polyline: 'mock_polyline6', precision: 6, strokeColor: '#1b78b5', strokeWidth: 5 });
  assert.equal(map.markers.length, 12 + 2);
  assert.deepEqual(map.markers.at(-1), { location: [13.337977, 52.513489], size: 'large', color: '#1b78b5', label: 'B' });
  assert.deepEqual(report.png, PNG);
  assert.equal(report.route.distanceMeters, 512);
});

test('long traces are thinned to the 50-marker limit', async () => {
  const rows = Array.from({ length: 300 }, (_, i) => `52.5,${(13.3 + i * 0.0005).toFixed(4)}`).join('\n');
  const { client, calls } = mockApi();
  await tripReport(client, `lat,lon\n${rows}`);
  assert.equal(calls[1].body.markers.length, 50);
});

test('unknown styles are refused', async () => {
  const { client, calls } = mockApi();
  await assert.rejects(tripReport(client, csv, { style: 'neon' }), /Unknown style neon/);
  assert.equal(calls.length, 0);
});
