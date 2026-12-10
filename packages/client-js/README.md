<p align="center">
  <img src="https://mapmira.com/brand/mapmira-mark-1024.png" width="96" height="96" alt="Mapmira">
</p>

# @mapmira/client

Typed JavaScript/TypeScript client for the [Mapmira](https://mapmira.com/docs/) map API: map matching (snap to roads), road attributes and speed limits along a GPS trace, nearest road, routing, route matrix, isochrones, route optimization, address search, reverse geocoding, nearby places and static map images.

- One method per API operation, named after its `operationId`, with request and response types generated from the OpenAPI contract (5.5.0).
- ESM, Node 18+ and browsers, no runtime dependencies (uses `fetch`).
- Errors are `MapmiraError` with the API's problem details; 429 and 503 answers are retried after `Retry-After`.

```sh
npm install @mapmira/client
```

## Example: snap a GPS trace, then read the roads it travelled

```js
import { Mapmira } from '@mapmira/client';

const mapmira = new Mapmira({ apiKey: process.env.MAPMIRA_API_KEY }); // secret key (sk_), server side
const points = [[13.3305, 52.51302], [13.3318, 52.51312], [13.3331, 52.51322], [13.3344, 52.51332]]
  .map((location, i) => ({ location, at: new Date(Date.UTC(2026, 10, 16, 8, 15, i * 8)).toISOString() }));

const snapped = await mapmira.snapToRoads({ points, geometry: { format: 'geojson' } });
console.log(snapped.matchedRatio, snapped.geometry); // GeoJSON LineString of the matched path
const trip = await mapmira.getTraceAttributes({ points });
for (const s of trip.segments) console.log(s.name, s.roadClass, s.speedLimitKilometersPerHour, s.lengthMeters);
console.log(trip.attribution); // display it with the results
```

Positions are `[longitude, latitude]`. Lines are encoded polylines with 6 decimals (`polyline6`) unless you ask for `geometry: { format: 'geojson' }`.

## Usage

```js
const mapmira = new Mapmira({
  apiKey: 'sk_...',            // default: process.env.MAPMIRA_API_KEY
  baseUrl: 'https://api.mapmira.com',
  maxRetries: 2,               // retries after 429 rate_limited and 503, honouring Retry-After
  timeoutMs: 30_000,           // per attempt
});

const { routes } = await mapmira.computeRoute({ waypoints: [[13.3695, 52.5251], [13.4132, 52.5219]] });
const { suggestions } = await mapmira.autocomplete({ q: 'Unter den Li', proximity: [13.4, 52.52] });
const image = await mapmira.renderStaticMap({ style: 'standard-light', center: [13.405, 52.52], zoom: 13 }); // Blob
```

Every method resolves to the `data` object of the answer, which always carries `attribution`, `warnings` and `dataVersion`. Check `warnings` for partial results (for example `low_match_ratio` or `no_match`). Map image methods (`renderStaticMap`, `renderStaticMapByQuery`) resolve to a `Blob`; in Node write it with `fs.writeFile(file, Buffer.from(await image.arrayBuffer()))`.

`GET` operations take one object of path and query parameters. Positions and lists can be given as arrays (`proximity: [13.4, 52.52]`, `countries: ['DE', 'AT']`); `marker` and `path` of `renderStaticMapByQuery` accept arrays and repeat. Every method takes `options` last: `{ signal, headers, timeoutMs, maxRetries }`.

| Method | Operation |
|---|---|
| `snapToRoads` | `POST /roads/v1/snap` |
| `getTraceAttributes` | `POST /roads/v1/trace-attributes` |
| `getNearestRoads` | `POST /roads/v1/nearest` |
| `computeRoute` | `POST /routing/v1/routes` |
| `computeRouteMatrix` | `POST /routing/v1/matrix` |
| `computeIsochrones` | `POST /routing/v1/isochrones` |
| `optimizeRoute` | `POST /routing/v1/optimized-routes` |
| `geocode`, `autocomplete` | `GET /search/v1/geocode`, `GET /search/v1/autocomplete` |
| `getPlace` | `GET /search/v1/places/{placeId}` |
| `reverseGeocode`, `reverseGeocodeByQuery` | `POST` / `GET /search/v1/reverse` |
| `searchNearbyPlaces`, `searchNearbyPlacesByQuery` | `POST` / `GET /search/v1/nearby` |
| `renderStaticMap`, `renderStaticMapByQuery` | `POST` / `GET /maps/v1/static` |
| `getStatus` | `GET /status/v1` |
| `createUpload`, `createSnapJob`, `createTraceAttributesJob`, `getJob` | bulk jobs under `/roads/v1` |

Some operations may answer `501 not_implemented` in a deployment that does not offer them yet; that error is not retried.

## Errors

```js
import { MapmiraError } from '@mapmira/client';

try {
  await mapmira.snapToRoads({ points });
} catch (error) {
  if (error instanceof MapmiraError) {
    console.error(error.status, error.code, error.detail, error.field, error.requestId);
  }
}
```

`code` is stable (`invalid_field`, `region_not_supported`, `rate_limited`, `quota_exceeded`, ...); branch on it. `field` names the failing field, `requestId` is the `X-Request-Id` to quote when you report a problem, and `problem` holds the full body (`allowed`, `min`, `max`, `countryCode`). Only 429 `rate_limited` and 503 are retried; `quota_exceeded` is thrown at once because it resets at 00:00 UTC. So is 402 `payment_required` (the free units of a product for the month are used up; it lifts at `resetsAt`). If you send `If-None-Match` in `options.headers`, a `304 Not Modified` answer is thrown as a `MapmiraError` with status 304.

## Keys in browsers

Use a public key (`pk_`) in web pages; it works only from the site URLs allowed for the key. The client refuses a secret key (`sk_`) when it runs in a browser.

## Attribution and data use

Results come from OpenStreetMap data. Wherever you display them, show the `attribution` text of the answer, or "© OpenStreetMap contributors" linked to https://www.openstreetmap.org/copyright. Some speed limits come from government open data and their credit is appended to `attribution`; display it as given. Road attributes and speed limits are informational and may be outdated; road signs prevail. Do not use the API to systematically extract the map data.

## Links

- Documentation: https://mapmira.com/docs/
- API reference: https://mapmira.com/docs/api/
- For AI tools: https://mapmira.com/llms.txt

## Development

```sh
npm install
npm run generate   # rewrite src/types.ts, src/operations.ts and test fixtures from contract/openapi.json
npm test           # build to dist/ and run the unit tests (mocked fetch, no network)
```

`node scripts/generate.mjs path/to/openapi.json` generates from another copy of the contract.

## License

MIT
