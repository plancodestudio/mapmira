# Speed limits along a trip

Reads a CSV of GPS points (`lat,lon,time`), finds the roads the drive travelled with [Mapmira](https://mapmira.com/docs/) `POST /roads/v1/trace-attributes`, and prints each road segment with its speed limit and the share of the trip where the limit is known.

```sh
npm install
export MAPMIRA_API_KEY=sk_...        # PowerShell: $env:MAPMIRA_API_KEY = "sk_..."
npm start                            # node index.mjs sample.csv
```

The output looks like this (illustrative values; the real ones come from the map data):

```
Road                 Class         Length  Speed limit
Straße des 17. Juni  primary        510 m  50 km/h

Speed limit known on 100% of the trip (510 of 510 m).
```

## How it works

- `trace-attributes` uses map matching: it finds the road the vehicle drove from the whole trace, not the closest road to each point. One request takes 2-500 points of one drive in time order.
- `speedLimitKilometersPerHour` is always km/h; `speedLimitUnit` says whether the country's signs use km/h or mph, and the example prints the posted value in that unit.
- A segment counts as known when it has a limit or `isSpeedUnlimited` is true. `unknown` means the map data has no limit there.
- `geometry: { detail: "none" }` leaves the line out of the answer, since the example does not draw it.
- Check `warnings`: `low_match_ratio` (under 80% of points matched) makes the result unreliable, and `rules_limited` means road rules are not loaded for that country.

`sample.csv` holds 12 generated points eastbound on Straße des 17. Juni in Berlin (synthetic, not recorded data).

Speed limits and road attributes are informational and may be outdated or wrong; road signs prevail. Show the `attribution` of the answer (map data © OpenStreetMap contributors) wherever you display results.

`npm test` runs the logic against a mocked API (no key needed).

Docs: https://mapmira.com/docs/ · API reference: https://mapmira.com/docs/api/
