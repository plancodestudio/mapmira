#!/usr/bin/env node
// Route from the first to the last point of a GPS CSV and write a PNG map of the trip.
//   node index.mjs [input.csv] [output.png] [style]
import { readFile, writeFile } from 'node:fs/promises';
import { Mapmira, MapmiraError } from '@mapmira/client';
import { tripReport } from './lib.mjs';

const [input = 'sample.csv', output = 'trip.png', style = 'standard-light'] = process.argv.slice(2);
if (!process.env.MAPMIRA_API_KEY) {
  console.error('Set MAPMIRA_API_KEY to your Mapmira secret key (sk_...).');
  process.exit(1);
}

try {
  const { route, warnings, attribution, points, png } = await tripReport(new Mapmira(), await readFile(input, 'utf8'), { style });
  await writeFile(output, png);
  const first = points[0].at;
  const last = points[points.length - 1].at;
  console.log(`Trip report: ${points.length} GPS points${first && last ? ` from ${first} to ${last}` : ''}.`);
  console.log(`Route A to B: ${(route.distanceMeters / 1000).toFixed(2)} km, about ${Math.round(route.durationSeconds / 60)} min by car.`);
  console.log(`Map (${style}) written to ${output}.`);
  for (const w of warnings) console.warn(`warning ${w.code}: ${w.message}`);
  console.log(attribution);
} catch (error) {
  console.error(error instanceof MapmiraError ? `${error.message} (request ${error.requestId})` : error.message);
  process.exit(1);
}
