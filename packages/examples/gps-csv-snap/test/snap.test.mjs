import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Mapmira } from '@mapmira/client';
import { readTrace, snapCsv } from '../lib.mjs';

const csv = readFileSync(new URL('../sample.csv', import.meta.url), 'utf8');

test('reads lat,lon,time rows as [longitude, latitude] points', () => {
  const points = readTrace(csv);
  assert.equal(points.length, 12);
  assert.deepEqual(points[0], { location: [13.330492, 52.51307], at: '2026-11-16T08:15:00Z' });
  assert.deepEqual(readTrace('lon,lat\n13.4,52.5\n13.5,52.6'), [{ location: [13.4, 52.5] }, { location: [13.5, 52.6] }]);
  assert.throws(() => readTrace('x,y\n1,2'), /lat and lon/);
});

test('times are sent for every point or for none', () => {
  const points = readTrace('lat,lon,time\n52.5,13.4,2026-11-16T08:15:00Z\n52.6,13.5,');
  assert.deepEqual(points, [{ location: [13.4, 52.5] }, { location: [13.5, 52.6] }]);
});

test('snaps the sample and writes the matched line and points as GeoJSON (mocked API)', async () => {
  const points = readTrace(csv);
  const answer = {
    data: {
      countryCode: 'DE',
      matchedRatio: 1,
      lengthMeters: 510,
      tracepoints: points.map(({ location }, i) => i === 3
        ? { status: 'unmatched', location: null, distanceMeters: null, roadName: null }
        : { status: 'matched', location: [location[0], location[1] - 0.00002], distanceMeters: 2.2, roadName: 'Straße des 17. Juni' }),
      geometry: { type: 'LineString', coordinates: [points[0].location, points.at(-1).location] },
      dataVersion: { roads: '2026-11-08', addresses: null, rules: null },
      attribution: '© OpenStreetMap contributors, ODbL 1.0. https://www.openstreetmap.org/copyright',
      warnings: [],
    },
  };
  let request;
  const fetch = async (url, init) => {
    request = { url: String(url), body: JSON.parse(init.body) };
    return new Response(JSON.stringify(answer), { headers: { 'Content-Type': 'application/json' } });
  };
  const { geojson } = await snapCsv(new Mapmira({ apiKey: 'sk_test_not_a_real_key', fetch }), csv);

  assert.equal(request.url, 'https://api.mapmira.com/roads/v1/snap');
  assert.deepEqual(request.body, { points, geometry: { format: 'geojson' } });
  const [line, ...fixes] = geojson.features;
  assert.equal(line.geometry.type, 'LineString');
  assert.match(line.properties.attribution, /OpenStreetMap/);
  assert.equal(fixes.length, 12);
  assert.equal(fixes[3].properties.kind, 'gps');
  assert.equal(fixes[3].properties.suspect, true);
  assert.deepEqual(fixes[3].geometry.coordinates, points[3].location);
  assert.equal(fixes[0].properties.roadName, 'Straße des 17. Juni');
});

test('more than 100 points are refused before calling the API', async () => {
  const rows = Array.from({ length: 101 }, (_, i) => `52.5,${(13.3 + i * 0.001).toFixed(3)}`).join('\n');
  const fetch = () => assert.fail('no request expected');
  await assert.rejects(snapCsv(new Mapmira({ apiKey: 'sk_test_not_a_real_key', fetch }), `lat,lon\n${rows}`), /up to 100 points/);
});
