import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Mapmira } from '@mapmira/client';
import { formatLimit, readTrace, speedLimits, summarize } from '../lib.mjs';

const csv = readFileSync(new URL('../sample.csv', import.meta.url), 'utf8');
const road = (name, lengthMeters, kmh, extra = {}) => ({
  name, names: name ? [name] : [], roadClass: 'primary', roadUse: 'road', speedLimitKilometersPerHour: kmh,
  isSpeedUnlimited: false, speedLimitUnit: 'kmh', isTunnel: false, isBridge: false, isToll: false, isRoundabout: false,
  lengthMeters, osmWayIds: [1], coordinateRange: [null, null], rules: null, ...extra,
});

test('formats limits in the unit of the road signs', () => {
  assert.equal(formatLimit(road('A', 1, 50)), '50 km/h');
  assert.equal(formatLimit(road('A', 1, 105, { speedLimitUnit: 'mph' })), '65 mph');
  assert.equal(formatLimit(road('A', 1, null)), 'unknown');
  assert.equal(formatLimit(road('A', 1, null, { isSpeedUnlimited: true })), 'no limit');
});

test('share of the trip with a known limit is weighted by length', () => {
  const { knownShare, knownMeters, totalMeters, rows } = summarize([road('Straße des 17. Juni', 300, 50), road(null, 100, null), road('A 100', 100, null, { isSpeedUnlimited: true })]);
  assert.equal(totalMeters, 500);
  assert.equal(knownMeters, 400);
  assert.equal(knownShare, 0.8);
  assert.equal(rows[1].road, '(unnamed)');
});

test('calls trace-attributes with the CSV points and no geometry (mocked API)', async () => {
  const answer = {
    data: {
      countryCode: 'DE', summary: { lengthMeters: 510, matchedRatio: 1 }, segments: [road('Straße des 17. Juni', 510, 50)],
      tracepoints: [], geometry: null, tunnels: [], dataVersion: { roads: '2026-11-08', addresses: null, rules: '2026-11-08' },
      attribution: '© OpenStreetMap contributors, ODbL 1.0. https://www.openstreetmap.org/copyright', warnings: [],
    },
  };
  let body;
  const fetch = async (url, init) => {
    assert.equal(String(url), 'https://api.mapmira.com/roads/v1/trace-attributes');
    body = JSON.parse(init.body);
    return new Response(JSON.stringify(answer), { headers: { 'Content-Type': 'application/json' } });
  };
  const result = await speedLimits(new Mapmira({ apiKey: 'sk_test_not_a_real_key', fetch }), csv);
  assert.deepEqual(body, { points: readTrace(csv), geometry: { detail: 'none' } });
  assert.equal(result.knownShare, 1);
  assert.equal(result.rows[0].limit, '50 km/h');
});
