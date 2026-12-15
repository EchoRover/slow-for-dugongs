const stageEl = (id) => document.getElementById(id);
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const REGION_CENTRE = { lat: 24.34, lon: 52.93 };
const PHONE_SPAN = 14000;
const crossing = { sim: null, session: null, screen: null, cursor: 0, playing: false, frame: 0, last: 0, span: 85000, centre: REGION_CENTRE, phase: "idle", sound: true, slowedAt: null };

function clamp(value, low, high) {
  return Math.max(low, Math.min(high, value));
}

function niceLength(metres) {
  const steps = [100, 200, 500, 1000, 2000, 5000, 10000, 20000, 50000];
  return steps.reduce((best, step) => (Math.abs(step - metres) < Math.abs(best - metres) ? step : best), steps[0]);
}

function gridFor(span) {
  if (span > 40000) return 0.5;
  if (span > 16000) return 0.2;
  if (span > 6000) return 0.05;
  return 0.02;
}

function setLine(text) {
  const line = stageEl("crossing-line");
  if (line.textContent !== text) line.textContent = text;
}

function prepareCrossing() {
  crossing.sim = simulateCrossing(ZONES, CROSSING_PLAN);
  crossing.entry = pointAlong(SIM_START, SIM_AIM, entryDistance(ZONES, SIM_START, SIM_AIM));
  crossing.route = [SIM_START, pointAlong(SIM_START, SIM_AIM, entryDistance(ZONES, SIM_START, SIM_AIM) + 9000)];
  crossing.screen = makeScreen(stageEl("phone-screen"), { kind: "Simulated trip. Limit 8 knots.", unit: "kn", span: PHONE_SPAN });
  resetCrossing();
}

function resetCrossing() {
  alarm.stop();
  crossing.cursor = 0;
  crossing.index = 0;
  crossing.slowedAt = null;
  crossing.phase = "idle";
  crossing.fastLabel = null;
  crossing.span = 85000;
  crossing.centre = { ...REGION_CENTRE };
  crossing.session = makeSession({ kind: "sample", zones: ZONES, config: CROSSING_CONFIG, limitText: "8 knots", unit: "kn", rawSpeed: true });
  const first = crossing.sim.fixes[0];
  crossing.session.here = first;
  crossing.session.last = first;
  crossing.session.speed = 0;
  crossing.boat = { lat: first.lat, lon: first.lon, speed: 0 };
  drawCrossing();
}

function crossingRate(metresToEdge) {
  if (crossing.session.monitor.mode !== "outside") return crossing.slowedAt !== null ? 8 : 3;
  if (metresToEdge < 0) return 3;
  return clamp(metresToEdge / 12, 3, 260);
}

function crossingCamera(dt, metresToEdge) {
  const settled = crossing.slowedAt !== null;
  const wanted = settled ? 24000 : clamp(22000 + Math.max(0, metresToEdge) * 2.2, 22000, 85000);
  const blend = 1 - Math.exp(-dt * (settled ? 1.4 : 5));
  crossing.span += (wanted - crossing.span) * blend;
  const follow = clamp(1 - (crossing.span - 22000) / 40000, 0, 1);
  const boat = crossing.boat;
  crossing.centre = { lat: REGION_CENTRE.lat + (boat.lat - REGION_CENTRE.lat) * follow, lon: REGION_CENTRE.lon + (boat.lon - REGION_CENTRE.lon) * follow };
}

function drawCrossing() {
  const canvas = stageEl("stage-chart");
  const wide = window.innerWidth > 900;
  const session = crossing.session;
  const fast = session.monitor.mode === "fast";
  const length = niceLength(crossing.span * 0.16);
  const projection = drawChart(canvas, {
    theme: "stage",
    zones: ZONES,
    centre: crossing.centre,
    span: crossing.span,
    anchorX: wide ? 0.43 : 0.5,
    anchorY: 0.58,
    labelBiasX: wide ? 300 : 120,
    labelBiasY: wide ? -230 : -120,
    grid: gridFor(crossing.span),
    labels: true,
    places: crossing.span > 9000,
    route: crossing.session.track.length < 2 ? crossing.route : null,
    trail: session.track,
    boat: crossing.boat,
    limit: session.config.limit,
    wake: 1,
    marker: 7,
    markerColour: fast ? "#c2271a" : "#0c3441",
    bar: length,
    barLabel: length >= 1000 ? `${length / 1000} km` : `${length} m`,
    barY: canvas.clientHeight - (wide ? 40 : 28),
    labelSize: wide ? 13 : 11,
  });
  if (projection && crossing.slowedAt !== null) annotateFast(canvas, projection);
  crossing.screen.render(session, {});
}

function annotateFast(canvas, projection) {
  const fastPoints = crossing.session.track.filter((p) => p.fast);
  if (!fastPoints.length) return;
  const a = projection.place(fastPoints[0].lon, fastPoints[0].lat);
  const b = projection.place(fastPoints[fastPoints.length - 1].lon, fastPoints[fastPoints.length - 1].lat);
  const context = canvas.getContext("2d");
  context.font = "700 15px 'Overpass', sans-serif";
  context.fillStyle = "#a3200f";
  context.textAlign = "right";
  context.fillText(crossing.fastLabel || "", a[0] - 14, a[1] - 12);
}

function crossingEvent(event) {
  const session = crossing.session;
  if (event.type === "ENTER_FAST") {
    if (crossing.sound) {
      alarm.start("Dugong zone. Slow down.");
    }
    crossing.phase = "alarm";
    setLine("Inside the reserve at 20 knots. The phone turns red and sounds.");
  }
  if (event.type === "SLOWED") {
    alarm.stop();
    crossing.slowedAt = event.t;
    crossing.phase = "done";
    crossing.fastLabel = `Too fast for ${event.seconds} s`;
    setLine(`Too fast for ${event.seconds} seconds. Then under 8 knots.`);
  }
  if (event.type === "ENTER_OK" && crossing.phase !== "done") setLine("Inside the reserve and under the limit.");
}

function followLine() {
  const session = crossing.session;
  if (crossing.phase !== "alarm" || session.monitor.mode !== "fast" || session.speed === null) return;
  const knots = Math.round(session.speed / KNOT);
  if (session.speed < CROSSING_PLAN.cruise * KNOT * 0.95) setLine(`Slowing. ${knots} knots. The alarm stays on until it has held under 8 for five seconds.`);
}

function crossingStep(now) {
  if (!crossing.playing) return;
  const dt = Math.min(0.1, (now - crossing.last) / 1000);
  crossing.last = now;
  const entryT = crossing.sim.enteredAt;
  const speedNow = crossing.session.speed === null ? CROSSING_PLAN.cruise * KNOT : Math.max(crossing.session.speed, 3);
  const toEdge = (entryT - crossing.cursor) * speedNow;
  const rate = crossingRate(toEdge);
  crossing.cursor += rate * dt;
  const fixes = crossing.sim.fixes;
  while (crossing.index < fixes.length && fixes[crossing.index].t <= crossing.cursor) {
    const fix = fixes[crossing.index];
    crossing.index += 1;
    crossing.boat = { lat: fix.lat, lon: fix.lon, speed: fix.speed };
    crossing.session.fix(fix).forEach(crossingEvent);
    if (crossing.session.ahead && crossing.phase === "approach") {
      crossing.phase = "ahead";
      setLine(`Reserve ahead, ${roundedMetres(crossing.session.ahead.metres)}. The phone warns before the edge.`);
    }
  }
  followLine();
  crossingCamera(dt, toEdge);
  drawCrossing();
  if (crossing.index >= fixes.length) return finishCrossing();
  crossing.frame = requestAnimationFrame(crossingStep);
}

function finishCrossing() {
  crossing.playing = false;
  alarm.stop();
  const button = stageEl("crossing-play");
  button.disabled = false;
  button.textContent = "Watch it again";
}

function playCrossing() {
  if (crossing.playing || reducedMotion) return;
  resetCrossing();
  alarm.unlock(false);
  crossing.playing = true;
  crossing.phase = "approach";
  crossing.last = performance.now();
  const button = stageEl("crossing-play");
  button.disabled = true;
  button.textContent = "Playing";
  setLine("A rental boat leaves the coast at 20 knots.");
  crossing.frame = requestAnimationFrame(crossingStep);
}

function showCrossingEnd() {
  resetCrossing();
  crossing.sound = false;
  const fixes = crossing.sim.fixes;
  for (let i = 0; i < fixes.length; i += 1) {
    const fix = fixes[i];
    crossing.boat = { lat: fix.lat, lon: fix.lon, speed: fix.speed };
    crossing.session.fix(fix).forEach(crossingEvent);
    if (crossing.slowedAt !== null && fix.t > crossing.slowedAt + 12) break;
  }
  crossing.span = 24000;
  crossing.centre = { lat: crossing.boat.lat, lon: crossing.boat.lon };
  crossing.phase = "done";
  stageEl("crossing-play").hidden = true;
  stageEl("crossing-sound").hidden = true;
  stageEl("crossing-note").textContent = "Simulated trip. Nothing here was measured.";
  drawCrossing();
}

function stopCrossing() {
  cancelAnimationFrame(crossing.frame);
  crossing.playing = false;
  alarm.stop();
}

function buildSheet() {
  const list = stageEl("sheet-rows");
  const day = sampleDay(ZONES);
  day.forEach((trip) => {
    const row = document.createElement("li");
    const name = document.createElement("span");
    name.className = "sheet-boat";
    name.textContent = trip.label;
    const track = document.createElement("canvas");
    track.className = "sheet-track";
    track.setAttribute("aria-hidden", "true");
    const result = document.createElement("span");
    const text = resultLine(trip.summary);
    result.className = text === "Left still fast" ? "sheet-result late" : "sheet-result";
    result.textContent = text;
    row.append(name, track, result);
    list.appendChild(row);
    trip.canvas = track;
  });
  const draw = () => day.forEach((trip) => drawTrack(trip.canvas, trip.session.track, ZONES, CROSSING_CONFIG.limit, "paper"));
  draw();
  window.addEventListener("resize", draw);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(draw);
}

function watchHero() {
  const video = stageEl("hero-video");
  if (reducedMotion) {
    video.pause();
    video.removeAttribute("autoplay");
    return;
  }
  const attempt = video.play();
  if (attempt && attempt.catch) attempt.catch(() => {});
  new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) video.play().catch(() => {});
      else video.pause();
    });
  }).observe(video);
}

function revealOnScroll() {
  const targets = document.querySelectorAll(".hero-copy > *, .crossing-copy > *, .phone, .desk-copy > *, .sheet, .try-copy > *, .close-copy > *");
  targets.forEach((target, i) => {
    target.classList.add("rise");
    target.style.transitionDelay = `${(i % 5) * 90}ms`;
  });
  const seen = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      entry.target.classList.add("seen");
      seen.unobserve(entry.target);
    });
  }, { threshold: 0.12 });
  targets.forEach((target) => seen.observe(target));
}

function setupStage() {
  prepareCrossing();
  if (reducedMotion) showCrossingEnd();
  buildSheet();
  watchHero();
  revealOnScroll();
  stageEl("crossing-play").addEventListener("click", playCrossing);
  stageEl("go-crossing").addEventListener("click", () => {
    const narrow = window.innerWidth <= 900;
    const anchor = narrow ? stageEl("crossing-line") : stageEl("crossing");
    const top = anchor.getBoundingClientRect().top + window.scrollY - (narrow ? 24 : 0);
    window.scrollTo({ top, behavior: reducedMotion ? "auto" : "smooth" });
    if (!reducedMotion) setTimeout(playCrossing, 700);
  });
  const sound = stageEl("crossing-sound");
  sound.addEventListener("click", () => {
    crossing.sound = !crossing.sound;
    sound.classList.toggle("on", crossing.sound);
    sound.setAttribute("aria-pressed", String(crossing.sound));
    sound.textContent = crossing.sound ? "Sound on" : "Sound off";
    if (!crossing.sound) alarm.stop();
  });
  window.addEventListener("resize", () => {
    if (document.body.dataset.view === "home" && !crossing.playing) drawCrossing();
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) alarm.stop();
  });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (!crossing.playing) drawCrossing(); });
}

setupStage();
const el = (id) => document.getElementById(id);
const STORE = "sfd-trips";

let trip = null;
let lastSummary = null;
let tripScreen = null;

function show(view) {
  document.body.dataset.view = view;
  ["home", "trip", "summary", "desk"].forEach((name) => { el(name).hidden = name !== view; });
  window.scrollTo({ top: 0, behavior: "auto" });
  if (view === "home") drawCrossing();
  if (view === "desk") renderDesk();
  if (view !== "home") stopCrossing();
}

function savedTrips() {
  try {
    return JSON.parse(localStorage.getItem(STORE) || "[]");
  } catch (error) {
    return [];
  }
}

function beginTrip(kind, label, knots) {
  alarm.unlock();
  const foot = kind === "foot";
  const session = makeSession({
    kind,
    zones: foot ? [] : ZONES,
    config: foot ? { limit: 2.0, margin: 0.3 } : { limit: knots * KNOT, margin: KNOT },
    limitText: foot ? "7 km/h" : `${knots} knots`,
    unit: foot ? "km/h" : "kn",
  });
  session.armed = !foot;
  trip = { session, kind, label: label || "", startedAt: new Date().toISOString(), problem: "", stop: () => {} };
  const kindText = foot ? "On-foot test. The limit is a brisk walk, 7 km/h." : `Real trip. Slow speed inside a reserve: ${knots} knots.`;
  tripScreen = makeScreen(el("trip-screen"), { kind: kindText, unit: session.unit, span: 9000 });
  el("set-zone").hidden = !foot;
  el("saw-one").hidden = foot;
  show("trip");
  trip.stop = watchPosition();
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

function onFix(raw) {
  if (!trip) return;
  trip.problem = "";
  const events = trip.session.fix(raw);
  events.forEach((event) => {
    if (event.type === "ENTER_FAST" || event.type === "SPED_UP") alarm.start(trip.kind === "foot" ? "Test zone. Slow down." : "Dugong zone. Slow down.");
    if (event.type === "SLOWED" || event.type === "EXIT") alarm.stop();
  });
  renderTrip();
}

function renderTrip() {
  if (!trip) return;
  el("trip").dataset.tone = trip.session.monitor.mode === "fast" ? "fast" : describeTrip(trip.session, "").tone;
  tripScreen.render(trip.session, { problem: trip.problem });
  el("set-zone").disabled = !trip.session.here;
}

function thinTrack(track) {
  const every = Math.max(1, Math.ceil(track.length / 150));
  return track.filter((point, i) => i % every === 0 || i === track.length - 1).map((p) => ({ lat: Math.round(p.lat * 1e6) / 1e6, lon: Math.round(p.lon * 1e6) / 1e6, speed: Math.round(p.speed * 100) / 100, fast: p.fast }));
}

function endTrip() {
  if (!trip) return;
  trip.stop();
  alarm.release();
  const session = trip.session;
  const record = {
    id: Date.now().toString(36),
    kind: trip.kind,
    label: trip.label,
    startedAt: trip.startedAt,
    endedAt: new Date().toISOString(),
    limit: session.limitText,
    limitMs: session.config.limit,
    summary: tripSummary(session.events),
    track: thinTrack(session.track),
    circle: trip.kind === "foot" && session.zones[0] ? session.zones[0] : null,
    events: session.events.map((event) => ({ type: event.type, t: Math.round(event.t), zone: event.zone || "", seconds: event.seconds === undefined ? "" : event.seconds, lat: event.lat, lon: event.lon, speedKn: Math.round((event.speed / KNOT) * 10) / 10 })),
  };
  try {
    localStorage.setItem(STORE, JSON.stringify([...savedTrips(), record]));
  } catch (error) {
    record.unsaved = true;
  }
  trip = null;
  lastSummary = record;
  renderSummary(record);
  show("summary");
}

function kindText(kind) {
  return kind === "foot" ? "On-foot test" : kind === "sample" ? "Simulated" : "Real trip";
}

function renderSummary(record) {
  const s = record.summary;
  let head = "";
  if (s.tooFast > 0) head = `Slowed ${s.slowed} of ${s.tooFast} ${s.tooFast === 1 ? "time" : "times"}.`;
  else if (s.zonesEntered > 0) head = "Inside a zone, and never too fast.";
  else head = "This trip did not enter a zone.";
  el("sum-head").textContent = head;
  el("sum-kind").textContent = `${kindText(record.kind)}${record.label ? ", " + record.label : ""}. Limit ${record.limit}.${record.unsaved ? " This device could not save it." : ""}`;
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

let showSampleTrips = false;

function renderDesk() {
  const realTrips = savedTrips().slice().reverse();
  const examples = showSampleTrips ? sampleDay(ZONES).map((trip) => ({
    kind: "sample", label: trip.label, summary: trip.summary, track: trip.session.track, limitMs: CROSSING_CONFIG.limit,
  })) : [];
  const trips = [...examples, ...realTrips];
  const box = el("desk-table");
  box.innerHTML = "";
  el("desk-csv").hidden = !realTrips.length;
  el("desk-sample").textContent = showSampleTrips ? "Hide simulated trips" : "Show simulated trips";
  el("desk-sample").setAttribute("aria-pressed", String(showSampleTrips));
  if (showSampleTrips) {
    const notice = document.createElement("p");
    notice.className = "desk-body";
    notice.textContent = "Simulated examples, not real trips or evidence. They are not saved or exported.";
    box.appendChild(notice);
  }
  if (!trips.length) {
    const empty = document.createElement("p");
    empty.className = "desk-empty";
    empty.textContent = "No trips yet. Real trips and on-foot tests made on this device appear here.";
    box.appendChild(empty);
    return;
  }
  const table = document.createElement("table");
  table.innerHTML = "<thead><tr><th>When</th><th>Boat or renter</th><th>Kind</th><th>Track</th><th>Result</th><th>Entered</th><th>Too fast</th><th>Slowed in 30 s</th></tr></thead>";
  const body = document.createElement("tbody");
  const tracks = [];
  trips.forEach((record) => {
    const s = record.summary;
    const row = document.createElement("tr");
    const when = record.kind === "sample" ? "Example" : new Date(record.startedAt).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
    const cells = [when, record.label || "Not named", kindText(record.kind), null, resultLine(s), s.zonesEntered, s.tooFast, s.tooFast ? `${s.slowedWithin30} of ${s.tooFast}` : "None needed"];
    cells.forEach((value) => {
      const cell = document.createElement("td");
      if (value === null) {
        const canvas = document.createElement("canvas");
        canvas.setAttribute("aria-hidden", "true");
        cell.appendChild(canvas);
        if (record.track && record.track.length > 1) tracks.push({ canvas, record });
        else cell.textContent = "No track";
      } else cell.textContent = value;
      row.appendChild(cell);
    });
    body.appendChild(row);
  });
  table.appendChild(body);
  box.appendChild(table);
  tracks.forEach(({ canvas, record }) => drawTrack(canvas, record.track, record.circle ? [record.circle] : ZONES, record.limitMs || 8 * KNOT, "paper"));
}

el("go-foot").addEventListener("click", () => beginTrip("foot", el("trip-label").value.trim(), 0));
el("desk-sample").addEventListener("click", () => { showSampleTrips = !showSampleTrips; renderDesk(); });
el("start-form").addEventListener("submit", (event) => {
  event.preventDefault();
  beginTrip("boat", el("trip-label").value.trim(), Number(el("trip-limit").value));
});
el("set-zone").addEventListener("click", () => {
  if (!trip || !trip.session.here) return;
  const here = trip.session.here;
  trip.session.resetZone([{ name: "the test zone", centre: { lat: here.lat, lon: here.lon }, radius: 20 }]);
  el("set-zone").hidden = true;
  renderTrip();
});
el("saw-one").addEventListener("click", () => {
  if (!trip || !trip.session.here) return;
  const here = trip.session.here;
  trip.session.events.push({ type: "SIGHTING", t: here.t, zone: trip.session.monitor.zone || "", lat: here.lat, lon: here.lon, speed: trip.session.speed || 0 });
  tripScreen.parts.detail.textContent = "Sighting logged here.";
});
el("end-trip").addEventListener("click", endTrip);
el("sum-csv").addEventListener("click", () => lastSummary && download(`slow-for-dugongs-${lastSummary.id}.csv`, csvOf([lastSummary])));
el("sum-desk").addEventListener("click", () => show("desk"));
el("sum-home").addEventListener("click", () => show("home"));
["go-desk", "go-desk-top", "open-desk"].forEach((id) => el(id).addEventListener("click", () => show("desk")));
el("desk-home").addEventListener("click", () => show("home"));
el("desk-csv").addEventListener("click", () => download("slow-for-dugongs-trips.csv", csvOf(savedTrips())));
window.addEventListener("resize", () => { if (document.body.dataset.view === "desk") renderDesk(); });
