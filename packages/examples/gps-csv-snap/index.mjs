#!/usr/bin/env node
// Snap a CSV of GPS points (lat,lon,time) to roads and write the matched line as GeoJSON.
//   node index.mjs [input.csv] [output.geojson]
import { readFile, writeFile } from 'node:fs/promises';
import { Mapmira, MapmiraError } from '@mapmira/client';
import { snapCsv } from './lib.mjs';

const [input = 'sample.csv', output = 'matched.geojson'] = process.argv.slice(2);
if (!process.env.MAPMIRA_API_KEY) {
  console.error('Set MAPMIRA_API_KEY to your Mapmira secret key (sk_...).');
  process.exit(1);
}

try {
  const { data, geojson } = await snapCsv(new Mapmira(), await readFile(input, 'utf8'));
  await writeFile(output, JSON.stringify(geojson, null, 2) + '\n');
  console.log(`Matched ${Math.round(data.matchedRatio * 100)}% of ${data.tracepoints.length} points, ${data.lengthMeters} m of road. Wrote ${output}.`);
  for (const w of data.warnings) console.warn(`warning ${w.code}: ${w.message}`);
  console.log(data.attribution);
} catch (error) {
  console.error(error instanceof MapmiraError ? `${error.message} (request ${error.requestId})` : error.message);
  process.exit(1);
}
