const KNOT = 0.514444;

function toRadians(degrees) {
  return (degrees * Math.PI) / 180;
}

function metresBetween(a, b) {
  const earth = 6371000;
  const dLat = toRadians(b.lat - a.lat);
  const dLon = toRadians(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRadians(a.lat)) * Math.cos(toRadians(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * earth * Math.asin(Math.min(1, Math.sqrt(h)));
}

function insideRing(point, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    const crosses = yi > point.lat !== yj > point.lat && point.lon < ((xj - xi) * (point.lat - yi)) / (yj - yi) + xi;
    if (crosses) inside = !inside;
  }
  return inside;
}

function zoneAt(point, zones) {
  for (const zone of zones) {
    if (zone.ring && insideRing(point, zone.ring)) return zone;
    if (zone.centre && metresBetween(point, zone.centre) <= zone.radius) return zone;
  }
  return null;
}

function speedBetween(previous, current) {
  const seconds = current.t - previous.t;
  if (!(seconds > 0)) return 0;
  return metresBetween(previous, current) / seconds;
}

function smoothSpeed(before, measured) {
  if (before === null) return measured;
  return before + 0.4 * (measured - before);
}
