#!/usr/bin/env node
// Print the roads of a GPS trace with their speed limits, and the share of the trip with a known limit.
//   node index.mjs [input.csv]
import { readFile } from 'node:fs/promises';
import { Mapmira, MapmiraError } from '@mapmira/client';
import { speedLimits } from './lib.mjs';

const [input = 'sample.csv'] = process.argv.slice(2);
if (!process.env.MAPMIRA_API_KEY) {
  console.error('Set MAPMIRA_API_KEY to your Mapmira secret key (sk_...).');
  process.exit(1);
}

try {
  const { data, rows, totalMeters, knownMeters, knownShare } = await speedLimits(new Mapmira(), await readFile(input, 'utf8'));
  const width = Math.max(4, ...rows.map((r) => r.road.length));
  console.log(`${'Road'.padEnd(width)}  ${'Class'.padEnd(12)}  ${'Length'.padStart(8)}  Speed limit`);
  for (const r of rows) {
    console.log(`${r.road.padEnd(width)}  ${r.roadClass.padEnd(12)}  ${`${r.lengthMeters} m`.padStart(8)}  ${r.limit}`);
  }
  console.log(`\nSpeed limit known on ${Math.round(knownShare * 100)}% of the trip (${knownMeters} of ${totalMeters} m).`);
  if (data.summary) console.log(`Matched ${Math.round(data.summary.matchedRatio * 100)}% of the GPS points.`);
  for (const w of data.warnings) console.warn(`warning ${w.code}: ${w.message}`);
  console.log('Speed limits are informational and may be outdated; road signs prevail.');
  console.log(data.attribution);
} catch (error) {
  console.error(error instanceof MapmiraError ? `${error.message} (request ${error.requestId})` : error.message);
  process.exit(1);
}
