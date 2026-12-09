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
  // Send times for every point or for none.
  return points.every((p) => p.at) ? points : points.map(({ location }) => ({ location }));
}

/** Snaps the CSV trace to roads and returns the answer and a GeoJSON FeatureCollection. */
export async function snapCsv(client, csv) {
  const points = readTrace(csv);
  if (points.length < 2) throw new Error('Need at least 2 GPS points.');
  if (points.length > 100) {
    throw new Error('One snap request takes up to 100 points. Split the drive (repeat the last 3-5 points) or use a bulk job (createSnapJob).');
  }
  const data = await client.snapToRoads({ points, geometry: { format: 'geojson' } });
  return { data, geojson: toGeoJson(points, data) };
}

/** The matched line plus one point per GPS fix: its road position, or the GPS position when unmatched. */
export function toGeoJson(points, data) {
  const features = [];
  if (data.geometry && typeof data.geometry === 'object') {
    features.push({
      type: 'Feature',
      geometry: data.geometry,
      properties: { kind: 'matched', matchedRatio: data.matchedRatio, lengthMeters: data.lengthMeters, attribution: data.attribution },
    });
  }
  points.forEach((point, index) => {
    const tp = data.tracepoints[index];
    features.push({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: tp?.location ?? point.location },
      properties: {
        kind: tp?.location ? 'snapped' : 'gps',
        index,
        at: point.at ?? null,
        status: tp?.status ?? 'unmatched',
        distanceMeters: tp?.distanceMeters ?? null,
        suspect: tp?.status === 'unmatched' || (tp?.distanceMeters ?? 0) > 30,
        roadName: tp?.roadName ?? null,
      },
    });
  });
  return { type: 'FeatureCollection', features };
}
