/** Reads `lat,lon,time` rows (header required, time optional) into API trace points. */
export function readTrace(csv) {
  const [header = '', ...lines] = csv.trim().split(/\r?\n/);
  const columns = header.split(',').map((c) => c.trim().toLowerCase());
  const [lat, lon, time] = ['lat', 'lon', 'time'].map((name) => columns.indexOf(name));
  if (lat < 0 || lon < 0) throw new Error('The CSV needs a header with lat and lon columns (and optionally time).');
  const points = lines.filter((line) => line.trim()).map((line, i) => {
    const cells = line.split(',').map((c) => c.trim());
    const location = [Number(cells[lon]), Number(cells[lat])]; // the API takes [longitude, latitude]
    if (!location.every(Number.isFinite)) throw new Error(`Row ${i + 2}: lat and lon must be numbers.`);
    return time >= 0 && cells[time] ? { location, at: cells[time] } : { location };
  });
  return points.every((p) => p.at) ? points : points.map(({ location }) => ({ location }));
}

/** The posted limit as people read it: km/h, or mph where the country's signs use mph. */
export function formatLimit(segment) {
  if (segment.isSpeedUnlimited) return 'no limit';
  const kmh = segment.speedLimitKilometersPerHour;
  if (kmh == null) return 'unknown';
  return segment.speedLimitUnit === 'mph' ? `${Math.round(kmh / 1.609344)} mph` : `${kmh} km/h`;
}

/** Rows per road segment and the share of the matched length whose speed limit is known. */
export function summarize(segments) {
  const total = segments.reduce((sum, s) => sum + s.lengthMeters, 0);
  const known = segments
    .filter((s) => s.isSpeedUnlimited || s.speedLimitKilometersPerHour != null)
    .reduce((sum, s) => sum + s.lengthMeters, 0);
  const rows = segments.map((s) => ({ road: s.name ?? '(unnamed)', roadClass: s.roadClass ?? '-', lengthMeters: s.lengthMeters, limit: formatLimit(s) }));
  return { rows, totalMeters: total, knownMeters: known, knownShare: total ? known / total : 0 };
}

/** Calls trace-attributes for the CSV trace and summarizes the speed limits along it. */
export async function speedLimits(client, csv) {
  const points = readTrace(csv);
  if (points.length < 2 || points.length > 500) throw new Error('One request takes 2-500 GPS points of one drive.');
  // No line needed here: `detail: none` leaves the geometry out of the answer.
  const data = await client.getTraceAttributes({ points, geometry: { detail: 'none' } });
  return { data, ...summarize(data.segments) };
}
