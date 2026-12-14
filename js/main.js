const el = (id) => document.getElementById(id);
const alarm = makeAlarm();
const STORE = "sfd-trips";
const SEA = { fill: "rgba(160, 214, 205, 0.16)", stroke: "rgba(190, 232, 224, 0.75)", ink: "#eef6f3" };
ZONES[0].short = "Marawah";
ZONES[1].short = "Al Yasat";

let trip = null;
let lastSummary = null;

function show(view) {
  document.body.dataset.view = view;
  ["home", "trip", "summary", "desk"].forEach((name) => { el(name).hidden = name !== view; });
  window.scrollTo(0, 0);
  if (view === "home") drawHome();
  if (view === "desk") renderDesk();
}

function savedTrips() {
  try {
    return JSON.parse(localStorage.getItem(STORE) || "[]");
  } catch (error) {
    return [];
  }
}

function drawHome() {
  const canvas = el("home-chart");
  const wide = window.innerWidth > 900;
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  const share = wide ? 0.42 : 0.9;
  drawChart(canvas, {
    zones: ZONES,
    centre: { lat: 24.4, lon: 52.57 },
    span: (Math.min(width, height) * 235000) / (share * width),
    anchorX: wide ? 0.74 : 0.5,
    anchorY: wide ? 0.5 : 0,
    offsetY: wide ? 0 : Math.min(window.innerHeight * 0.2, 170),
    labels: true,
    bar: 50000,
    barLabel: "50 km",
    barY: wide ? null : Math.min(window.innerHeight * 0.38, 320),
    ...SEA,
  });
}

function beginTrip(kind, label, knots) {
  alarm.unlock();
  const foot = kind === "foot";
  trip = {
    kind,
    label: label || "",
    startedAt: new Date().toISOString(),
    zones: foot ? [] : ZONES,
    config: foot ? { limit: 2.0, margin: 0.3 } : { limit: knots * KNOT, margin: KNOT },
    limitText: foot ? "7 km/h" : `${knots} knots`,
    unit: foot ? "km/h" : "kn",
    monitor: newMonitor(),
    events: [],
    track: [],
    speed: null,
    last: null,
    here: null,
    stop: null,
    problem: "",
  };
  el("trip-kind").textContent = kind === "sample" ? "Sample trip, simulated, nine times faster than real." : foot ? "On-foot test. The limit is a brisk walk, 7 km/h." : `Real trip. Slow speed inside a reserve: ${knots} knots.`;
  el("trip-unit").textContent = trip.unit;
  el("set-zone").hidden = !foot;
  el("saw-one").hidden = foot;
  show("trip");
  if (kind === "sample") trip.stop = runSample();
  else trip.stop = watchPosition();
  renderTrip();
}

function watchPosition() {
  if (!navigator.geolocation) {
    trip.problem = "This device has no location service.";
    return () => {};
  }
  const id = navigator.geolocation.watchPosition(
    (position) => {
      const c = position.coords;
      onFix({ lat: c.latitude, lon: c.longitude, t: position.timestamp / 1000, accuracy: c.accuracy, speed: c.speed === null || Number.isNaN(c.speed) ? null : c.speed });
    },
    (error) => {
      trip.problem = error.code === 1 ? "Location is switched off for this page. Allow it and start again." : "Waiting for a location fix.";
      renderTrip();
    },
    { enableHighAccuracy: true, maximumAge: 1000, timeout: 20000 },
  );
  return () => navigator.geolocation.clearWatch(id);
}

function runSample() {
  const zone = ZONES[0];
  const lat = 24.4;
  let entryLon = 53.3;
  while (insideRing({ lat, lon: entryLon }, zone.ring)) entryLon -= 0.001;
  const perLon = 111320 * Math.cos(toRadians(lat));
  let lon = entryLon - 0.008;
  let t = 0;
  let speed = 20 * KNOT;
  let alarmAt = null;
  let calmFor = 0;
  const timer = setInterval(() => {
    if (!trip) return;
    t += 1;
    if (alarmAt === null && trip.monitor.mode === "fast") alarmAt = t;
    if (alarmAt !== null && t > alarmAt + 5) speed = Math.max(6 * KNOT, speed - (14 * KNOT) / 8);
    if (speed <= 6 * KNOT) calmFor += 1;
    lon += (speed * 1) / perLon;
    onFix({ lat, lon, t, accuracy: 5, speed });
    if (calmFor > 28) endTrip();
  }, 110);
  return () => clearInterval(timer);
}

function onFix(raw) {
  if (!trip) return;
  trip.problem = "";
  trip.here = raw;
  let measured = raw.speed;
  if (measured === null || raw.accuracy > 30) measured = trip.last ? speedBetween(trip.last, raw) : 0;
  trip.speed = trip.kind === "sample" ? raw.speed : smoothSpeed(trip.speed, measured);
  trip.last = raw;
  const zone = zoneAt(raw, trip.zones);
  if (trip.kind === "foot" && !trip.armed) {
    if (trip.zones.length && !zone) trip.armed = true;
    renderTrip();
    return;
  }
  const result = stepMonitor(trip.monitor, { t: raw.t, zone: zone ? zone.name : null, speed: trip.speed, accuracy: raw.accuracy }, trip.config);
  trip.monitor = result.state;
  result.events.forEach((event) => {
    trip.events.push({ ...event, lat: raw.lat, lon: raw.lon, speed: trip.speed });
    if (event.type === "ENTER_FAST" || event.type === "SPED_UP") alarm.start(trip.kind === "foot" ? "Test zone. Slow down." : "Dugong zone. Slow down.");
    if (event.type === "SLOWED" || event.type === "EXIT") alarm.stop();
  });
  const lastPoint = trip.track[trip.track.length - 1];
  if (!lastPoint || raw.t - lastPoint.t >= (trip.kind === "foot" ? 1 : 3)) trip.track.push({ lat: raw.lat, lon: raw.lon, t: raw.t });
  renderTrip();
}

function shownSpeed() {
  if (trip.speed === null) return "0";
  return trip.unit === "kn" ? String(Math.round(trip.speed / KNOT)) : (trip.speed * 3.6).toFixed(1);
}

function renderTrip() {
  if (!trip) return;
  const mode = trip.monitor.mode;
  document.body.dataset.alarm = mode;
  el("trip-number").textContent = shownSpeed();
  let status = "";
  let detail = "";
  const foot = trip.kind === "foot";
  if (trip.problem) status = trip.problem;
  else if (!trip.here) status = "Finding where you are.";
  else if (foot && !trip.zones.length) {
    status = "Stand where the zone should be.";
    detail = "Press Set the zone here. It marks a circle 20 metres around you.";
  } else if (foot && !trip.armed) {
    status = "Zone set. Walk 40 metres away.";
    detail = "Then come back in: once walking, once at a jog.";
  } else if (mode === "fast") {
    status = "Slow down";
    detail = foot ? "You are in the test zone above the limit." : `You are inside ${trip.monitor.zone}. Drop below ${trip.limitText}.`;
  } else if (mode === "ok") {
    status = foot ? "In the test zone. Speed is fine." : "In a reserve. Speed is fine.";
    detail = foot ? "" : trip.monitor.zone;
  } else {
    status = foot ? "Outside the test zone." : "Outside the reserves.";
    if (foot) detail = `The zone edge is ${Math.max(0, Math.round(metresBetween(trip.here, trip.zones[0].centre) - trip.zones[0].radius))} m away.`;
  }
  el("trip-status").textContent = status;
  el("trip-detail").textContent = detail;
  el("set-zone").disabled = !trip.here;
  if (trip.here) {
    drawChart(el("trip-chart"), {
      zones: trip.zones,
      centre: trip.here,
      span: foot ? 140 : 9000,
      boat: trip.here,
      trail: trip.track.slice(-200),
      bar: foot ? 20 : 1000,
      barLabel: foot ? "20 m" : "1 km",
      fill: "rgba(255, 255, 255, 0.14)",
      stroke: "rgba(255, 255, 255, 0.8)",
      ink: "#ffffff",
    });
  }
}

function endTrip() {
  if (!trip) return;
  trip.stop();
  alarm.release();
  delete document.body.dataset.alarm;
  const record = {
    id: Date.now().toString(36),
    kind: trip.kind,
    label: trip.label,
    startedAt: trip.startedAt,
    endedAt: new Date().toISOString(),
    limit: trip.limitText,
    summary: tripSummary(trip.events),
    events: trip.events.map((event) => ({ type: event.type, t: Math.round(event.t), zone: event.zone || "", seconds: event.seconds === undefined ? "" : event.seconds, lat: event.lat, lon: event.lon, speedKn: Math.round((event.speed / KNOT) * 10) / 10 })),
  };
  if (trip.kind !== "sample") {
    try {
      localStorage.setItem(STORE, JSON.stringify([...savedTrips(), record]));
    } catch (error) {
      record.unsaved = true;
    }
  }
  trip = null;
  lastSummary = record;
  renderSummary(record);
  show("summary");
}

function kindText(kind) {
  return kind === "sample" ? "Sample trip, simulated" : kind === "foot" ? "On-foot test" : "Real trip";
}

function renderSummary(record) {
  const s = record.summary;
  let head = "";
  if (s.tooFast > 0) head = `Slowed ${s.slowed} of ${s.tooFast} ${s.tooFast === 1 ? "time" : "times"}.`;
  else if (s.zonesEntered > 0) head = "Inside a zone, and never too fast.";
  else head = "This trip did not enter a zone.";
  el("sum-head").textContent = head;
  el("sum-kind").textContent = `${kindText(record.kind)}${record.label ? ", " + record.label : ""}. Limit ${record.limit}.${record.kind === "sample" ? " Nothing here was measured." : ""}`;
  const lines = [
    `Entered a zone ${s.zonesEntered} ${s.zonesEntered === 1 ? "time" : "times"}.`,
    `Too fast inside ${s.tooFast} ${s.tooFast === 1 ? "time" : "times"}.`,
  ];
  if (s.tooFast > 0) lines.push(`Back under the limit within 30 seconds: ${s.slowedWithin30} of ${s.tooFast}.`);
  if (s.meanSecondsToSlow !== null) lines.push(`Average time to slow: ${s.meanSecondsToSlow} seconds.`);
  if (s.leftStillFast > 0) lines.push(`Left a zone still too fast ${s.leftStillFast} ${s.leftStillFast === 1 ? "time" : "times"}.`);
  if (s.sightings > 0) lines.push(`Dugong sightings logged: ${s.sightings}.`);
  el("sum-list").innerHTML = "";
  lines.forEach((line) => {
    const item = document.createElement("li");
    item.textContent = line;
    el("sum-list").appendChild(item);
  });
}

function csvOf(records) {
  const rows = [["trip", "kind", "boat_or_renter", "limit", "started", "event", "seconds_into_trip_or_clock", "zone", "seconds_to_slow", "lat", "lon", "speed_kn"]];
  records.forEach((record) => {
    record.events.forEach((event) => {
      rows.push([record.id, record.kind, record.label, record.limit, record.startedAt, event.type, event.t, event.zone, event.seconds, event.lat, event.lon, event.speedKn]);
    });
    if (!record.events.length) rows.push([record.id, record.kind, record.label, record.limit, record.startedAt, "NO_EVENTS", "", "", "", "", "", ""]);
  });
  return rows.map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(",")).join("\n");
}

function download(name, text) {
  const anchor = document.createElement("a");
  anchor.href = URL.createObjectURL(new Blob([text], { type: "text/csv" }));
  anchor.download = name;
  anchor.click();
  URL.revokeObjectURL(anchor.href);
}

function renderDesk() {
  const trips = savedTrips().slice().reverse();
  const box = el("desk-table");
  box.innerHTML = "";
  el("desk-csv").hidden = !trips.length;
  if (!trips.length) {
    const empty = document.createElement("p");
    empty.className = "desk-empty";
    empty.textContent = "No trips yet. Real trips and on-foot tests made on this device appear here. Sample trips are not kept.";
    box.appendChild(empty);
    return;
  }
  const table = document.createElement("table");
  table.innerHTML = "<thead><tr><th>When</th><th>Boat or renter</th><th>Kind</th><th>Entered</th><th>Too fast</th><th>Slowed in 30 s</th><th>Average to slow</th></tr></thead>";
  const body = document.createElement("tbody");
  trips.forEach((record) => {
    const s = record.summary;
    const row = document.createElement("tr");
    const when = new Date(record.startedAt).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
    [when, record.label || "Not named", kindText(record.kind), s.zonesEntered, s.tooFast, s.tooFast ? `${s.slowedWithin30} of ${s.tooFast}` : "None needed", s.meanSecondsToSlow === null ? "" : `${s.meanSecondsToSlow} s`].forEach((value) => {
      const cell = document.createElement("td");
      cell.textContent = value;
      row.appendChild(cell);
    });
    body.appendChild(row);
  });
  table.appendChild(body);
  box.appendChild(table);
}

el("go-sample").addEventListener("click", () => beginTrip("sample", "", 8));
el("go-foot").addEventListener("click", () => beginTrip("foot", el("trip-label").value.trim(), 0));
el("start-form").addEventListener("submit", (event) => {
  event.preventDefault();
  beginTrip("boat", el("trip-label").value.trim(), Number(el("trip-limit").value));
});
el("set-zone").addEventListener("click", () => {
  if (!trip || !trip.here) return;
  trip.zones = [{ name: "the test zone", centre: { lat: trip.here.lat, lon: trip.here.lon }, radius: 20 }];
  trip.monitor = newMonitor();
  trip.track = [];
  el("set-zone").hidden = true;
  renderTrip();
});
el("saw-one").addEventListener("click", () => {
  if (!trip || !trip.here) return;
  trip.events.push({ type: "SIGHTING", t: trip.here.t, zone: trip.monitor.zone || "", lat: trip.here.lat, lon: trip.here.lon, speed: trip.speed || 0 });
  el("trip-detail").textContent = "Sighting logged here.";
});
el("end-trip").addEventListener("click", endTrip);
el("sum-csv").addEventListener("click", () => lastSummary && download(`slow-for-dugongs-${lastSummary.id}.csv`, csvOf([lastSummary])));
el("sum-desk").addEventListener("click", () => show("desk"));
el("sum-home").addEventListener("click", () => show("home"));
el("go-desk").addEventListener("click", () => show("desk"));
el("desk-home").addEventListener("click", () => show("home"));
el("desk-csv").addEventListener("click", () => download("slow-for-dugongs-trips.csv", csvOf(savedTrips())));
window.addEventListener("resize", () => { if (document.body.dataset.view === "home") drawHome(); });
if (document.fonts && document.fonts.ready) document.fonts.ready.then(drawHome);
drawHome();
