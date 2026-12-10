<p align="center">
  <img src="https://mapmira.com/brand/mapmira-mark-1024.png" width="96" height="96" alt="Mapmira">
</p>

# Mapmira examples

Small Node.js projects that use [`@mapmira/client`](../client-js). Each reads `MAPMIRA_API_KEY` from the environment and ships a `sample.csv` of 12 generated GPS points on Straße des 17. Juni, Berlin (synthetic, not recorded data).

| Folder | What it does | API operations |
|---|---|---|
| [`gps-csv-snap`](gps-csv-snap) | Snap a CSV of GPS points to roads and write the matched line as GeoJSON | `POST /roads/v1/snap` |
| [`trip-speed-limits`](trip-speed-limits) | Print the roads of a trip with their speed limits, and the share of the trip with a known limit | `POST /roads/v1/trace-attributes` |
| [`static-trip-report`](static-trip-report) | Route from the first to the last point and write a PNG map of the trip | `POST /routing/v1/routes`, `POST /maps/v1/static` |

```sh
cd ../client-js && npm install && npm run build   # the examples use the local client until it is on npm
cd ../examples/gps-csv-snap && npm install
export MAPMIRA_API_KEY=sk_...                     # PowerShell: $env:MAPMIRA_API_KEY = "sk_..."
npm start
npm test                                          # mocked API, no key needed
```

Show the `attribution` of the answers (map data © OpenStreetMap contributors) wherever you display results.
