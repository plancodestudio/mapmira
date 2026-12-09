# Snap a GPS CSV to roads

Reads a CSV of GPS points (`lat,lon,time`), snaps the drive to the roads with [Mapmira](https://mapmira.com/docs/) `POST /roads/v1/snap`, and writes a GeoJSON file with the matched line and each point's position on the road.

```sh
npm install
export MAPMIRA_API_KEY=sk_...        # PowerShell: $env:MAPMIRA_API_KEY = "sk_..."
npm start                            # node index.mjs sample.csv matched.geojson
```

Output:

- one `LineString` feature: the matched path, with `matchedRatio`, `lengthMeters` and `attribution`;
- one `Point` per GPS fix: the snapped position (`kind: snapped`), or the original GPS position when the point could not be matched (`kind: gps`). `suspect: true` marks unmatched points and points more than 30 m from the road.

Open `matched.geojson` in [geojson.io](https://geojson.io) or QGIS to compare it with the CSV.

## Input

A header row with `lat` and `lon` (any order) and optionally `time` (RFC 3339 with a time zone, for example `2026-11-16T08:15:00Z`). Send times for every point or for none; do not invent them. One request takes 2-100 points of one drive, in time order, ideally 10-200 m apart. For longer drives, split them and repeat the last 3-5 points of the previous part, or use a bulk job (`createSnapJob`).

`sample.csv` holds 12 generated points eastbound on Straße des 17. Juni in Berlin (synthetic, not recorded data).

## Notes

- The CSV is `lat,lon`, but the API takes positions as `[longitude, latitude]`; `lib.mjs` swaps them.
- The example asks for `geometry: { format: "geojson" }`; the default line format is an encoded polyline (`polyline6`).
- With a `no_match` warning there is no matched line; keep the original GPS points.
- Wherever you show the result, show the `attribution` (map data © OpenStreetMap contributors).

`npm test` runs the logic against a mocked API (no key needed).

Docs: https://mapmira.com/docs/ · API reference: https://mapmira.com/docs/api/
