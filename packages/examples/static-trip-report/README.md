# Static map trip report

Reads a CSV of GPS points (`lat,lon,time`), computes the driving route from the first to the last point with [Mapmira](https://mapmira.com/docs/) `POST /routing/v1/routes`, and draws the route, the GPS points and start/end markers with `POST /maps/v1/static` into a PNG.

```sh
npm install
export MAPMIRA_API_KEY=sk_...        # PowerShell: $env:MAPMIRA_API_KEY = "sk_..."
npm start                            # node index.mjs sample.csv trip.png standard-light
```

It prints the route distance and duration and writes `trip.png` (800 × 500).

## Options

`node index.mjs <input.csv> <output.png> <style>`. Styles: `standard-light` (default), `standard-dark`, `pale`, `light-gray`, `dark-gray`, `faded`, `ocean`, `warm`, `vivid`.

## How it works

- The route `geometry` is an encoded polyline with 6 decimals (`polyline6`), and the static map accepts it as it is: `paths: [{ polyline, precision: 6 }]`.
- With neither `center`/`zoom` nor `bbox`, the map fits every marker and path; `padding` keeps them off the edge.
- A map takes at most 50 markers, so long traces are thinned evenly to 48 GPS points plus the A and B markers.
- The map credit (© OpenStreetMap contributors) is drawn on every image. If you also show the route numbers, show the `attribution` of the route answer next to them.
- In a web page, use `GET /maps/v1/static` (`renderStaticMapByQuery`) with a public key (`pk_`) or a signed URL instead of a secret key.

`sample.csv` holds 12 generated points eastbound on Straße des 17. Juni in Berlin (synthetic, not recorded data).

`npm test` runs the logic against a mocked API (no key needed).

Docs: https://mapmira.com/docs/ · API reference: https://mapmira.com/docs/api/
