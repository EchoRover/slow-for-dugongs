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

function metresToSegment(point, a, b) {
  const perLat = 111320;
  const perLon = 111320 * Math.cos(toRadians(point.lat));
  const ax = (a[0] - point.lon) * perLon;
  const ay = (a[1] - point.lat) * perLat;
  const bx = (b[0] - point.lon) * perLon;
  const by = (b[1] - point.lat) * perLat;
  const dx = bx - ax;
  const dy = by - ay;
  const length = dx * dx + dy * dy;
  const along = length === 0 ? 0 : Math.max(0, Math.min(1, -(ax * dx + ay * dy) / length));
  return Math.hypot(ax + along * dx, ay + along * dy);
}

function metresToRing(point, ring) {
  let best = Infinity;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const metres = metresToSegment(point, ring[j], ring[i]);
    if (metres < best) best = metres;
  }
  return best;
}

function metresToEdge(point, zone) {
  if (zone.ring) return metresToRing(point, zone.ring);
  return Math.abs(metresBetween(point, zone.centre) - zone.radius);
}

function nearestEdge(point, zones) {
  let best = null;
  for (const zone of zones) {
    const metres = metresToEdge(point, zone);
    if (!best || metres < best.metres) best = { zone, metres };
  }
  return best;
}

function roundedMetres(metres) {
  if (metres >= 950) return `${(Math.round(metres / 100) / 10).toFixed(1)} km`;
  if (metres >= 200) return `${Math.round(metres / 50) * 50} m`;
  return `${Math.max(10, Math.round(metres / 10) * 10)} m`;
}

function reserveAhead(point, before, zones, speed, limit, range) {
  const reach = range === undefined ? 1000 : range;
  if (zoneAt(point, zones) || !(speed > limit) || !before) return null;
  const now = nearestEdge(point, zones);
  if (!now || now.metres > reach) return null;
  const earlier = metresToEdge(before, now.zone);
  if (!(now.metres < earlier)) return null;
  return { zone: now.zone, metres: now.metres };
}
function newMonitor() {
  return { mode: "outside", zone: null, mark: null, fastAt: null };
}

function stepMonitor(state, fix, config) {
  const hold = config.hold === undefined ? 5 : config.hold;
  const maxAccuracy = config.maxAccuracy === undefined ? 50 : config.maxAccuracy;
  if (fix.accuracy !== null && fix.accuracy !== undefined && fix.accuracy > maxAccuracy) return { state, events: [] };
  const inside = Boolean(fix.zone);
  const next = { ...state };
  const events = [];

  if (state.mode === "outside") {
    if (inside) {
      next.zone = fix.zone;
      next.mark = null;
      if (fix.speed > config.limit) {
        next.mode = "fast";
        next.fastAt = fix.t;
        events.push({ type: "ENTER_FAST", t: fix.t, zone: fix.zone });
      } else {
        next.mode = "ok";
        next.fastAt = null;
        events.push({ type: "ENTER_OK", t: fix.t, zone: fix.zone });
      }
    }
    return { state: next, events };
  }

  if (!inside) {
    events.push({ type: "EXIT", t: fix.t, zone: state.zone, fast: state.mode === "fast" });
    return { state: newMonitor(), events };
  }

  if (state.mode === "fast") {
    if (fix.speed <= config.limit) {
      if (state.mark === null) next.mark = fix.t;
      if (fix.t - next.mark >= hold) {
        events.push({ type: "SLOWED", t: fix.t, zone: state.zone, seconds: Math.round(next.mark - state.fastAt) });
        next.mode = "ok";
        next.mark = null;
        next.fastAt = null;
      }
    } else {
      next.mark = null;
    }
    return { state: next, events };
  }

  if (fix.speed > config.limit + config.margin) {
    if (state.mark === null) next.mark = fix.t;
    if (fix.t - next.mark >= hold) {
      events.push({ type: "SPED_UP", t: fix.t, zone: state.zone });
      next.mode = "fast";
      next.fastAt = next.mark;
      next.mark = null;
    }
  } else {
    next.mark = null;
  }
  return { state: next, events };
}

function tripSummary(events) {
  const count = (type) => events.filter((event) => event.type === type).length;
  const slowed = events.filter((event) => event.type === "SLOWED");
  const fast = count("ENTER_FAST") + count("SPED_UP");
  return {
    zonesEntered: count("ENTER_FAST") + count("ENTER_OK"),
    tooFast: fast,
    slowed: slowed.length,
    slowedWithin30: slowed.filter((event) => event.seconds <= 30).length,
    meanSecondsToSlow: slowed.length ? Math.round(slowed.reduce((sum, event) => sum + event.seconds, 0) / slowed.length) : null,
    leftStillFast: events.filter((event) => event.type === "EXIT" && event.fast).length,
    sightings: count("SIGHTING"),
  };
}
function makeSession(options) {
  const session = {
    kind: options.kind,
    zones: options.zones,
    config: options.config,
    limitText: options.limitText,
    unit: options.unit,
    rawSpeed: Boolean(options.rawSpeed),
    monitor: newMonitor(),
    events: [],
    track: [],
    speed: null,
    last: null,
    here: null,
    ahead: null,
    armed: options.kind !== "foot",
    trackEvery: options.kind === "foot" ? 1 : 3,
  };

  session.fix = function fix(raw) {
    const before = session.last;
    let measured = raw.speed;
    if (measured === null || raw.accuracy > 30) measured = before ? speedBetween(before, raw) : 0;
    session.speed = session.rawSpeed ? raw.speed : smoothSpeed(session.speed, measured);
    session.here = raw;
    session.last = raw;
    const zone = zoneAt(raw, session.zones);
    session.ahead = reserveAhead(raw, before, session.zones, session.speed, session.config.limit);
    if (!session.armed) {
      if (session.zones.length && !zone) session.armed = true;
      return [];
    }
    const result = stepMonitor(session.monitor, { t: raw.t, zone: zone ? zone.name : null, speed: session.speed, accuracy: raw.accuracy }, session.config);
    session.monitor = result.state;
    const made = result.events.map((event) => ({ ...event, lat: raw.lat, lon: raw.lon, speed: session.speed }));
    session.events.push(...made);
    const lastPoint = session.track[session.track.length - 1];
    if (!lastPoint || raw.t - lastPoint.t >= session.trackEvery) session.track.push({ lat: raw.lat, lon: raw.lon, t: raw.t, speed: session.speed, fast: session.monitor.mode === "fast" });
    return made;
  };

  session.resetZone = function resetZone(zones) {
    session.zones = zones;
    session.monitor = newMonitor();
    session.track = [];
    session.armed = false;
    session.ahead = null;
  };

  return session;
}

function resultLine(summary) {
  if (summary.zonesEntered === 0) return "Did not enter a reserve";
  if (summary.tooFast === 0) return "Never too fast";
  if (summary.leftStillFast > 0) return "Left still fast";
  if (summary.slowed > 0) return `Slowed in ${summary.meanSecondsToSlow} s`;
  return "Too fast, not yet slowed";
}
const SIM_START = { lat: 24.215, lon: 52.7 };
const SIM_AIM = { lat: 24.22, lon: 53.3 };

function pointAlong(start, aim, metres) {
  const total = metresBetween(start, aim);
  const share = metres / total;
  return { lat: start.lat + (aim.lat - start.lat) * share, lon: start.lon + (aim.lon - start.lon) * share };
}

function entryDistance(zones, start, aim) {
  const total = metresBetween(start, aim);
  for (let metres = 0; metres < total; metres += 5) {
    if (zoneAt(pointAlong(start, aim, metres), zones)) return metres;
  }
  return null;
}

function simulateCrossing(zones, plan) {
  const start = plan.start || SIM_START;
  const aim = plan.aim || SIM_AIM;
  const cruise = plan.cruise * KNOT;
  const crawl = plan.crawl * KNOT;
  const notice = plan.notice;
  const rampSeconds = plan.ramp;
  const tail = plan.tail;
  const fixes = [];
  let metres = plan.leadIn === undefined ? 0 : plan.leadIn;
  let t = 0;
  let enteredAt = null;
  let speed = cruise;
  let calm = 0;
  while (t < 4000 && calm <= tail) {
    if (plan.turnAfter !== undefined && metres < 0) break;
    const point = pointAlong(start, aim, metres);
    const inside = Boolean(zoneAt(point, zones));
    if (inside && enteredAt === null) enteredAt = t;
    if (plan.stayFast && inside) speed = cruise;
    else if (enteredAt !== null && t - enteredAt > notice) speed = Math.max(crawl, speed - (cruise - crawl) / rampSeconds);
    if (enteredAt !== null && speed <= crawl) calm += 1;
    fixes.push({ lat: point.lat, lon: point.lon, t, accuracy: 5, speed });
    const turned = plan.turnAfter !== undefined && enteredAt !== null && t - enteredAt >= plan.turnAfter;
    metres += turned ? -speed : speed;
    t += 1;
    if (plan.leaveAt !== undefined && enteredAt !== null && t - enteredAt >= plan.leaveAt) break;
    if (plan.maxSeconds !== undefined && t >= plan.maxSeconds) break;
  }
  return { fixes, enteredAt, start, aim };
}

function runFixes(session, fixes) {
  const events = [];
  fixes.forEach((fix) => events.push(...session.fix(fix)));
  return events;
}

const CROSSING_PLAN = { cruise: 20, crawl: 6, notice: 5, ramp: 8, tail: 28, leadIn: 0 };
const CROSSING_CONFIG = { limit: 8 * KNOT, margin: KNOT };

function offsetPoint(point, bearing, metres) {
  const radians = toRadians(bearing);
  return {
    lat: point.lat + (metres * Math.cos(radians)) / 111320,
    lon: point.lon + (metres * Math.sin(radians)) / (111320 * Math.cos(toRadians(point.lat))),
  };
}

function bearingOf(from, to) {
  const north = (to.lat - from.lat) * 111320;
  const east = (to.lon - from.lon) * 111320 * Math.cos(toRadians(from.lat));
  return (Math.atan2(east, north) * 180) / Math.PI;
}

const DAY_TRIPS = [
  { label: "Jet ski 4", through: { lat: 24.3, lon: 52.9564 }, bearing: 75, back: 700, plan: { cruise: 22, crawl: 6, notice: 4, ramp: 8, tail: 10 } },
  { label: "Boat 2", through: { lat: 24.7556, lon: 53.05 }, bearing: 192, back: 700, plan: { cruise: 16, crawl: 6, notice: 1, ramp: 5, tail: 10 } },
  { label: "Jet ski 1", through: { lat: 24.596, lon: 53.4452 }, bearing: 250, back: 700, plan: { cruise: 7, crawl: 6, notice: 5, ramp: 8, tail: 10 } },
  { label: "Boat 5", through: { lat: 24.55, lon: 52.9532 }, bearing: 112, back: 700, plan: { cruise: 19, crawl: 6, notice: 22, ramp: 8, tail: 10 } },
  { label: "Jet ski 2", through: offsetPoint({ lat: 24.7554, lon: 52.9525 }, 135, 90), bearing: 45, back: 700, plan: { cruise: 24, crawl: 6, notice: 5, ramp: 8, tail: 10, stayFast: true, leaveAt: 24 } },
  { label: "Jet ski 3", through: offsetPoint({ lat: 24.3, lon: 53.6143 }, 90, 150), bearing: 8, back: 500, plan: { cruise: 18, crawl: 6, notice: 5, ramp: 8, tail: 10, maxSeconds: 100 } },
];

function sampleDay(zones) {
  return DAY_TRIPS.map((trip) => {
    const start = offsetPoint(trip.through, trip.bearing + 180, trip.back);
    const aim = offsetPoint(trip.through, trip.bearing, 4000);
    const sim = simulateCrossing(zones, { ...trip.plan, start, aim, leadIn: 0 });
    const session = makeSession({ kind: "sample", zones, config: CROSSING_CONFIG, rawSpeed: true });
    runFixes(session, sim.fixes);
    return { label: trip.label, session, bearing: trip.bearing, through: trip.through, summary: tripSummary(session.events) };
  });
}
