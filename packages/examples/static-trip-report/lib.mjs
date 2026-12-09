export const STYLES = ['standard-light', 'standard-dark', 'pale', 'light-gray', 'dark-gray', 'faded', 'ocean', 'warm', 'vivid'];

/** Reads `lat,lon,time` rows (header required, time optional) into API trace points. */
export function readTrace(csv) {
  const [header = '', ...lines] = csv.trim().split(/\r?\n/);
  const columns = header.split(',').map((c) => c.trim().toLowerCase());
  const [lat, lon, time] = ['lat', 'lon', 'time'].map((name) => columns.indexOf(name));
  if (lat < 0 || lon < 0) throw new Error('The CSV needs a header with lat and lon columns (and optionally time).');
  return lines.filter((line) => line.trim()).map((line, i) => {
    const cells = line.split(',').map((c) => c.trim());
    const location = [Number(cells[lon]), Number(cells[lat])]; // the API takes [longitude, latitude]
    if (!location.every(Number.isFinite)) throw new Error(`Row ${i + 2}: lat and lon must be numbers.`);
    return time >= 0 && cells[time] ? { location, at: cells[time] } : { location };
  });
}

/** Up to `max` items spread evenly over the list, first and last included. */
const spread = (items, max) =>
  items.length <= max ? items : Array.from({ length: max }, (_, i) => items[Math.round((i * (items.length - 1)) / (max - 1))]);

/**
 * Routes from the first to the last GPS point and draws the route, the GPS points and
 * start/end markers on a static map. Returns the route and the PNG bytes.
 */
export async function tripReport(client, csv, { style = 'standard-light', width = 800, height = 500 } = {}) {
  if (!STYLES.includes(style)) throw new Error(`Unknown style ${style}. Styles: ${STYLES.join(', ')}.`);
  const points = readTrace(csv);
  if (points.length < 2) throw new Error('Need at least 2 GPS points.');
  const start = points[0].location;
  const end = points[points.length - 1].location;

  const { routes, warnings, attribution } = await client.computeRoute({ waypoints: [start, end] });
  const route = routes[0];
  if (typeof route?.geometry !== 'string') {
    throw new Error(`No route found${warnings.length ? ` (${warnings.map((w) => w.code).join(', ')})` : ''}.`);
  }

  // No center or bbox: the map fits the markers and the path. At most 50 markers.
  const image = await client.renderStaticMap({
    style,
    width,
    height,
    format: 'png',
    padding: 40,
    paths: [{ polyline: route.geometry, precision: 6, strokeColor: '#1b78b5', strokeWidth: 5 }],
    markers: [
      ...spread(points, 48).map((p) => ({ location: p.location, size: 'small', color: '#d1495b' })),
      { location: start, size: 'large', color: '#14171b', label: 'A' },
      { location: end, size: 'large', color: '#1b78b5', label: 'B' },
    ],
  });
  return { route, warnings, attribution, points, png: new Uint8Array(await image.arrayBuffer()) };
}
