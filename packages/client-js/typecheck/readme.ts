// Type-checks the README examples against dist/ (not shipped; run by `npm run typecheck`).
import { Mapmira, MapmiraError, type TracePoint, type Position } from '../dist/index.js';

declare const process: { env: Record<string, string | undefined> };

const mapmira = new Mapmira({ apiKey: process.env.MAPMIRA_API_KEY });
const points: TracePoint[] = ([[13.3305, 52.51302], [13.3318, 52.51312]] as Position[])
  .map((location, i) => ({ location, at: new Date(Date.UTC(2026, 10, 16, 8, 15, i * 8)).toISOString() }));

const snapped = await mapmira.snapToRoads({ points, geometry: { format: 'geojson' } });
const ratio: number = snapped.matchedRatio;
const trip = await mapmira.getTraceAttributes({ points });
for (const s of trip.segments) console.log(s.name, s.roadClass, s.speedLimitKilometersPerHour, s.lengthMeters, s.rules?.maxHeightMeters);
const { routes } = await mapmira.computeRoute({ waypoints: [[13.3695, 52.5251], [13.4132, 52.5219]], avoidTolls: true });
const meters: number = routes[0].distanceMeters;
const { suggestions } = await mapmira.autocomplete({ q: 'Unter den Li', proximity: [13.4, 52.52] });
const placeId: string | null = suggestions[0].placeId;
const image: Blob = await mapmira.renderStaticMap({ style: 'standard-light', center: [13.405, 52.52], zoom: 13 });
await mapmira.renderStaticMapByQuery({ marker: ['label:A|13.3,52.5'], bbox: [13.3, 52.4, 13.5, 52.6] });
const status = await mapmira.getStatus();
const date: string | null = status.datasets.roads.date;
const job = await mapmira.getJob({ jobId: 'job_000000000000000000000000' });
const inline = job.result?.inline?.[0].chunks[0].data;

try {
  // @ts-expect-error unknown fields are rejected by the API and by the types
  await mapmira.snapToRoads({ points, radius: 5 });
} catch (error) {
  if (error instanceof MapmiraError) console.error(error.status, error.code, error.field, error.requestId, error.problem.allowed);
}
console.log(ratio, meters, placeId, image.size, date, inline);
