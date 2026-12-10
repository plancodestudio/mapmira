<p align="center">
  <img src="https://mapmira.com/brand/mapmira-mark-1024.png" width="96" height="96" alt="Mapmira">
</p>

# mapmira

Python client for the [Mapmira](https://mapmira.com/docs/) map API: map matching (snap to roads), road attributes and speed limits along a GPS trace, nearest road, routing, route matrix, isochrones, route optimization, address search, reverse geocoding, nearby places and static map images.

- Python 3.9+, one dependency (`httpx`), synchronous client.
- One method per API operation (the `operationId` in snake_case), with TypedDicts for requests and responses generated from the OpenAPI contract (5.5.0).
- Errors are `MapmiraError` with the API's problem details; 429 and 503 answers are retried after `Retry-After`.

```sh
pip install mapmira
```

## Example: snap a GPS trace, then read the roads it travelled

```python
import os
from mapmira import Mapmira

with Mapmira(os.environ["MAPMIRA_API_KEY"]) as client:  # secret key (sk_)
    points = [
        {"location": [13.3305, 52.51302], "at": "2026-11-16T08:15:00Z"},
        {"location": [13.3318, 52.51312], "at": "2026-11-16T08:15:08Z"},
        {"location": [13.3331, 52.51322], "at": "2026-11-16T08:15:16Z"},
    ]
    snapped = client.snap_to_roads({"points": points, "geometry": {"format": "geojson"}})
    print(snapped["matchedRatio"], snapped["geometry"])
    trip = client.get_trace_attributes({"points": points})
    for segment in trip["segments"]:
        print(segment["name"], segment["speedLimitKilometersPerHour"], segment["lengthMeters"])
    print(trip["attribution"])  # display it with the results
```

Positions are `[longitude, latitude]`. Lines are encoded polylines with 6 decimals (`polyline6`) unless you ask for `{"geometry": {"format": "geojson"}}`.

## Usage

`POST` operations take the JSON body as a dict, exactly as in the [API reference](https://mapmira.com/docs/api/). `GET` operations take keyword arguments: the query parameter names in snake_case.

```python
client = Mapmira(api_key=None, base_url="https://api.mapmira.com", timeout=30.0, max_retries=2)
# api_key defaults to the MAPMIRA_API_KEY environment variable

route = client.compute_route({"waypoints": [[13.3695, 52.5251], [13.4132, 52.5219]], "avoidTolls": True})
found = client.geocode(q="Unter den Linden 5, Berlin", countries=["DE"], proximity=[13.4, 52.52])
place = client.get_place(found["results"][0]["placeId"], language="de")
png = client.render_static_map({"style": "standard-light", "center": [13.405, 52.52], "zoom": 13})  # bytes
```

Each method returns the `data` object of the answer, which always has `attribution`, `warnings` and `dataVersion`. Check `warnings` for partial results (for example `low_match_ratio` or `no_match`). Results are plain dicts typed as TypedDicts (`mapmira.types`), so fields added to the API later appear without a client update. Every method accepts `headers=` for extra request headers such as `Accept-Language`.

Some operations may answer `501 not_implemented` in a deployment that does not offer them yet; that error is not retried.

## Errors

```python
from mapmira import MapmiraError

try:
    client.snap_to_roads({"points": points})
except MapmiraError as error:
    print(error.status, error.code, error.detail, error.field, error.request_id)
```

`code` is stable (`invalid_field`, `region_not_supported`, `rate_limited`, `quota_exceeded`, ...); branch on it. `field` names the failing field, `request_id` is the `X-Request-Id` to quote when you report a problem, and `problem` holds the full body (`allowed`, `min`, `max`, `countryCode`). Only 429 `rate_limited` and 503 are retried; `quota_exceeded` is raised at once because it resets at 00:00 UTC. So is 402 `payment_required` (the free units of a product for the month are used up; it lifts at `resetsAt`).

## Attribution and data use

Results come from OpenStreetMap data. Wherever you display them, show the `attribution` text of the answer, or "© OpenStreetMap contributors" linked to https://www.openstreetmap.org/copyright. Some speed limits come from government open data and their credit is appended to `attribution`; display it as given. Road attributes and speed limits are informational and may be outdated; road signs prevail. Do not use the API to systematically extract the map data.

## Links

- Documentation: https://mapmira.com/docs/
- API reference: https://mapmira.com/docs/api/
- For AI tools: https://mapmira.com/llms.txt

## Development

```sh
python -m unittest discover -s tests   # or: pytest
python scripts/generate.py             # rewrite mapmira/types.py and mapmira/_operations.py from the contract
```

The generator reads `../client-js/contract/openapi.json` unless you pass another path. The test fixtures in `tests/fixtures/examples.json` are a copy of `client-js/test/fixtures/examples.json`.

## License

MIT
