// MCP tools: name -> the API operation it calls and a short description for the model.
// Input schemas are derived from the API contract by scripts/generate-tools.mjs (src/tool-schemas.json).

const POSITIONS = 'Positions are [longitude, latitude].';

export const TOOLS = {
  snap_to_roads: {
    operationId: 'snapToRoads',
    title: 'Snap GPS trace to roads',
    description: `Map-match the GPS points of one drive (2-100, in time order) and return each point's position on the road and the matched path. ${POSITIONS} Lines are polyline6 unless geometry.format is "geojson". For road attributes and speed limits use get_trace_attributes.`,
  },
  get_trace_attributes: {
    operationId: 'getTraceAttributes',
    title: 'Roads and rules along a GPS trace',
    description: `Map-match one drive (2-500 GPS points in time order) and return the roads it travelled: names, road class, speed limits (km/h), tunnels, bridges, tolls and road rules per segment, plus a summary. ${POSITIONS} Speed limits are informational; road signs prevail.`,
  },
  get_nearest_roads: {
    operationId: 'getNearestRoads',
    title: 'Nearest road to single points',
    description: `Closest road to each point on its own (1-50 points), with its attributes and speed limit. No map matching: with several points of one drive use get_trace_attributes. Send headingDegrees to reduce wrong picks; isAmbiguous means "collect more points". ${POSITIONS}`,
  },
  compute_route: {
    operationId: 'computeRoute',
    title: 'Route through waypoints',
    description: `Driving route through 2-10 waypoints in the given order: distance, duration, legs and line. ${POSITIONS}`,
  },
  compute_route_matrix: {
    operationId: 'computeRouteMatrix',
    title: 'Route matrix',
    description: `Driving distances and durations from each origin to each destination (up to 25 x 25). rows[i][j] is origin i to destination j, null when unreachable. ${POSITIONS}`,
  },
  compute_isochrones: {
    operationId: 'computeIsochrones',
    title: 'Reachable areas (isochrones)',
    description: `Areas reachable by car from one location within given minutes (contoursMinutes) or kilometres (contoursKilometers), up to 4 contours of 1-30, as GeoJSON polygons. ${POSITIONS}`,
  },
  optimize_route: {
    operationId: 'optimizeRoute',
    title: 'Optimized route',
    description: `Best visiting order for 3-12 waypoints, starting at the first one, and the route in that order. waypointOrder lists input indexes. ${POSITIONS}`,
  },
  geocode: {
    operationId: 'geocode',
    title: 'Geocode an address',
    description: 'Find addresses and places for a complete query: free text in q, or structured fields (street, houseNumber, city, postcode, country). Results include location [longitude, latitude]. proximity is "longitude,latitude".',
  },
  autocomplete: {
    operationId: 'autocomplete',
    title: 'Address autocomplete',
    description: 'Suggestions for partly typed address or place text (q). proximity ("longitude,latitude") puts nearby results first. Each suggestion has its location.',
  },
  reverse_geocode: {
    operationId: 'reverseGeocode',
    title: 'Reverse geocode',
    description: `Address at each position (1-50 points). ${POSITIONS}`,
  },
  search_nearby_places: {
    operationId: 'searchNearbyPlaces',
    title: 'Nearby places',
    description: `Places of one category (fuel, charging_station, parking, car_repair, car_wash, rest_area, hospital, pharmacy, police, fire_station, toilets) near a location, closest first. ${POSITIONS}`,
  },
  render_static_map: {
    operationId: 'renderStaticMap',
    title: 'Static map image',
    description: `Draw a map image with markers and lines. Camera: center + zoom, or bbox [west, south, east, north], or neither to fit the markers and paths. A path's polyline can be a route geometry as returned. Styles: standard-light, standard-dark, pale, light-gray, dark-gray, faded, ocean, warm, vivid. ${POSITIONS}`,
  },
  get_status: {
    operationId: 'getStatus',
    title: 'Data status',
    description: 'Service status and the dates of the road, address and road-rules data, the areas without road coverage and the countries with road rules.',
  },
};

export const INSTRUCTIONS = [
  'Mapmira map API tools. Positions are [longitude, latitude] (GeoJSON order); in query strings a position is "longitude,latitude".',
  'For several GPS points of one drive use get_trace_attributes (roads and speed limits) or snap_to_roads (positions); get_nearest_roads only for single points.',
  'Check `warnings` in every answer (for example no_match or low_match_ratio).',
  'When you show results, show their `attribution` (map data © OpenStreetMap contributors).',
  'Road attributes and speed limits are informational and may be outdated; road signs prevail.',
].join('\n');
