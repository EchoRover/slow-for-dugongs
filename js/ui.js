const COAST_RINGS = COAST.map((flat) => {
  const ring = [];
  for (let i = 0; i < flat.length; i += 2) ring.push([flat[i], flat[i + 1]]);
  return ring;
});
const COAST_BOXES = COAST_RINGS.map((ring) => {
  const lons = ring.map((p) => p[0]);
  const lats = ring.map((p) => p[1]);
  return { w: Math.min(...lons), e: Math.max(...lons), s: Math.min(...lats), n: Math.max(...lats) };
});

const THEMES = {
  stage: {
    water: "#c4e1e3", land: "#eadfc4", shore: "#a89a72", shoal: "#e6f4f2",
    zoneFill: "rgba(15, 111, 120, 0.17)", zoneLine: "#0f6f78", ink: "#0c3441", soft: "rgba(12, 52, 65, 0.55)",
    grid: "rgba(12, 52, 65, 0.1)", route: "rgba(12, 52, 65, 0.4)", fast: "#c2271a", slow: "#0f6f78", wake: "rgba(255, 255, 255, 0.9)", wakeEdge: "rgba(12, 52, 65, 0.3)",
  },
  paper: {
    water: "#d6ebec", land: "#f3ecd8", shore: "#b6a87f", shoal: "#eef8f6",
    zoneFill: "rgba(15, 111, 120, 0.16)", zoneLine: "#0f6f78", ink: "#0c3441", soft: "rgba(12, 52, 65, 0.55)",
    grid: "rgba(12, 52, 65, 0.08)", route: "rgba(12, 52, 65, 0.4)", fast: "#c2271a", slow: "#0f6f78", wake: "rgba(255, 255, 255, 0.9)",
  },
  screen: {
    water: null, land: "rgba(0, 0, 0, 0.22)", shore: "rgba(255, 255, 255, 0.35)", shoal: "rgba(255, 255, 255, 0.07)",
    zoneFill: "rgba(255, 255, 255, 0.16)", zoneLine: "rgba(255, 255, 255, 0.9)", ink: "#ffffff", soft: "rgba(255, 255, 255, 0.75)",
    grid: "rgba(255, 255, 255, 0.0)", route: "rgba(255, 255, 255, 0.5)", fast: "#ffffff", slow: "#ffffff", wake: "rgba(255, 255, 255, 0.8)",
  },
};

const PLACES = [
  { name: "Al Mirfa", lat: 24.0961, lon: 53.487, dot: true },
  { name: "Sir Bani Yas", lat: 24.3166, lon: 52.599 },
  { name: "Dalma", lat: 24.4805, lon: 52.3146 },
  { name: "Bu Tinah", lat: 24.6288, lon: 53.048 },
  { name: "Zirku", lat: 24.8781, lon: 53.0751 },
  { name: "Das", lat: 25.1419, lon: 52.8775 },
];

function makeProjection(width, height, view) {
  const perLat = 111320;
  const perLon = 111320 * Math.cos((view.centre.lat * Math.PI) / 180);
  const scale = Math.min(width, height) / view.span;
  const ax = width * (view.anchorX === undefined ? 0.5 : view.anchorX);
  const ay = height * (view.anchorY === undefined ? 0.5 : view.anchorY);
  const place = (lon, lat) => [ax + (lon - view.centre.lon) * perLon * scale, ay - (lat - view.centre.lat) * perLat * scale];
  return { place, scale, perLon, perLat, ax, ay };
}

function tracePath(context, ring, place, closed) {
  ring.forEach((p, i) => {
    const [x, y] = place(p[0], p[1]);
    if (i === 0) context.moveTo(x, y);
    else context.lineTo(x, y);
  });
  if (closed) context.closePath();
}

function drawSea(context, width, height, view, theme) {
  const projection = makeProjection(width, height, view);
  const { place, scale, perLon, perLat } = projection;
  if (theme.water) {
    context.fillStyle = theme.water;
    context.fillRect(0, 0, width, height);
  }
  const west = view.centre.lon - (projection.ax / (perLon * scale));
  const east = view.centre.lon + ((width - projection.ax) / (perLon * scale));
  const north = view.centre.lat + (projection.ay / (perLat * scale));
  const south = view.centre.lat - ((height - projection.ay) / (perLat * scale));
  const seen = [];
  COAST_RINGS.forEach((ring, i) => {
    const box = COAST_BOXES[i];
    if (box.e < west || box.w > east || box.n < south || box.s > north) return;
    const size = Math.max(box.e - box.w, box.n - box.s) * perLat * scale;
    if (i > 0 && size < 1.2) return;
    seen.push(ring);
  });

  if (view.grid) {
    context.strokeStyle = theme.grid;
    context.fillStyle = theme.soft;
    context.lineWidth = 1;
    context.font = "500 11px 'DM Sans', sans-serif";
    context.textAlign = "left";
    const step = view.grid;
    context.beginPath();
    for (let lon = Math.ceil(west / step) * step; lon <= east; lon += step) {
      const [x] = place(lon, 0);
      context.moveTo(Math.round(x) + 0.5, 0);
      context.lineTo(Math.round(x) + 0.5, height);
    }
    for (let lat = Math.ceil(south / step) * step; lat <= north; lat += step) {
      const [, y] = place(0, lat);
      context.moveTo(0, Math.round(y) + 0.5);
      context.lineTo(width, Math.round(y) + 0.5);
    }
    context.stroke();
    for (let lon = Math.ceil(west / step) * step; lon <= east; lon += step) {
      const [x] = place(lon, 0);
      context.fillText(`${Number(lon.toFixed(2))}°E`, x + 5, height - 12);
    }
  }

  context.lineJoin = "round";
  context.beginPath();
  seen.forEach((ring, i) => tracePath(context, ring, place, true));
  context.save();
  context.strokeStyle = theme.shoal;
  context.globalAlpha = 0.35;
  context.lineWidth = 16;
  context.stroke();
  context.globalAlpha = 0.5;
  context.lineWidth = 8;
  context.stroke();
  context.restore();
  context.fillStyle = theme.land;
  context.fill();
  context.strokeStyle = theme.shore;
  context.lineWidth = 1;
  context.stroke();

  view.zones.forEach((zone) => {
    context.beginPath();
    if (zone.ring) tracePath(context, zone.ring, place, true);
    else {
      const [x, y] = place(zone.centre.lon, zone.centre.lat);
      context.arc(x, y, zone.radius * scale, 0, Math.PI * 2);
    }
    context.fillStyle = theme.zoneFill;
    context.fill();
    context.lineWidth = 1.6;
    context.strokeStyle = theme.zoneLine;
    context.stroke();
  });

  if (view.labels) {
    context.textAlign = "center";
    const fontSize = view.labelSize || 13;
    const wantX = projection.ax + (view.labelBiasX === undefined ? 190 : view.labelBiasX);
    const wantY = projection.ay + (view.labelBiasY === undefined ? -170 : view.labelBiasY);
    view.zones.forEach((zone) => {
      if (!zone.ring || !zone.short) return;
      let best = null;
      for (let gx = 70; gx < width - 70; gx += 40) {
        for (let gy = 60; gy < height - 60; gy += 40) {
          const lon = view.centre.lon + (gx - projection.ax) / (perLon * scale);
          const lat = view.centre.lat - (gy - projection.ay) / (perLat * scale);
          if (!insideRing({ lon, lat }, zone.ring)) continue;
          const distance = Math.hypot(gx - wantX, gy - wantY);
          if (!best || distance < best.distance) best = { gx, gy, distance };
        }
      }
      if (!best) return;
      context.fillStyle = theme.zoneLine;
      context.font = `700 ${fontSize}px 'DM Sans', sans-serif`;
      context.fillText(zone.short.toUpperCase().split("").join("\u200a"), best.gx, best.gy);
      context.font = `500 ${fontSize - 1}px 'DM Sans', sans-serif`;
      context.fillStyle = theme.soft;
      context.fillText("marine reserve", best.gx, best.gy + 16);
    });
  }
  if (view.places) {
    context.fillStyle = theme.ink;
    context.font = "500 12px 'DM Sans', sans-serif";
    PLACES.forEach((placeInfo) => {
      const [x, y] = place(placeInfo.lon, placeInfo.lat);
      if (x < 20 || x > width - 20 || y < 20 || y > height - 20) return;
      context.textAlign = "center";
      const textY = placeInfo.dot ? y + 17 : y + 4;
      context.lineWidth = 4;
      context.strokeStyle = theme.water || "#fff";
      context.strokeText(placeInfo.name, x, textY);
      context.globalAlpha = 0.85;
      if (placeInfo.dot) {
        context.beginPath();
        context.arc(x, y, 2.5, 0, Math.PI * 2);
        context.fill();
      }
      context.fillText(placeInfo.name, x, textY);
      context.globalAlpha = 1;
    });
  }
  return projection;
}

function drawScale(context, width, height, projection, theme, metres, label, x, y) {
  const length = metres * projection.scale;
  context.strokeStyle = theme.ink;
  context.fillStyle = theme.ink;
  context.lineWidth = 1.5;
  context.beginPath();
  context.moveTo(x - length, y);
  context.lineTo(x, y);
  context.moveTo(x - length, y - 4);
  context.lineTo(x - length, y + 4);
  context.moveTo(x, y - 4);
  context.lineTo(x, y + 4);
  context.stroke();
  context.font = "500 12px 'DM Sans', sans-serif";
  context.textAlign = "right";
  context.fillText(label, x, y - 9);
}

function drawRun(context, projection, track, boat, theme, options) {
  const { place } = projection;
  const limit = options.limit;
  if (options.route) {
    context.save();
    context.setLineDash([2, 7]);
    context.lineCap = "round";
    context.strokeStyle = theme.route;
    context.lineWidth = 2;
    context.beginPath();
    options.route.forEach((p, i) => {
      const [x, y] = place(p.lon, p.lat);
      if (i === 0) context.moveTo(x, y);
      else context.lineTo(x, y);
    });
    context.stroke();
    context.restore();
  }
  if (track.length > 1) {
    context.lineCap = "round";
    context.lineWidth = options.lineWidth || 3;
    for (let i = 1; i < track.length; i += 1) {
      const a = place(track[i - 1].lon, track[i - 1].lat);
      const b = place(track[i].lon, track[i].lat);
      const tooFast = track[i].fast === undefined ? track[i].speed > limit : track[i].fast;
      context.strokeStyle = tooFast ? theme.fast : theme.slow;
      context.beginPath();
      context.moveTo(a[0], a[1]);
      context.lineTo(b[0], b[1]);
      context.stroke();
    }
  }
  if (boat && options.wake) {
    const knots = Math.max(0, boat.speed / KNOT);
    const reach = options.wake * (8 + knots * 7);
    const spread = options.wake * (3 + knots * 0.9);
    const [bx, by] = place(boat.lon, boat.lat);
    let walked = 0;
    const left = [[bx, by]];
    const right = [[bx, by]];
    let px = bx;
    let py = by;
    for (let i = track.length - 1; i >= 0 && walked < reach; i -= 1) {
      const [x, y] = place(track[i].lon, track[i].lat);
      const step = Math.hypot(x - px, y - py);
      if (step < 0.5) continue;
      const nx = -(y - py) / step;
      const ny = (x - px) / step;
      walked += step;
      const w = spread * Math.min(1, walked / reach);
      left.push([x + nx * w, y + ny * w]);
      right.push([x - nx * w, y - ny * w]);
      px = x;
      py = y;
    }
    if (walked > 2) {
      context.save();
      context.beginPath();
      left.forEach((p, i) => (i === 0 ? context.moveTo(p[0], p[1]) : context.lineTo(p[0], p[1])));
      right.slice().reverse().forEach((p) => context.lineTo(p[0], p[1]));
      context.closePath();
      context.fillStyle = theme.wake;
      context.globalAlpha = 0.5;
      context.fill();
      context.globalAlpha = 0.9;
      context.strokeStyle = theme.wakeEdge || theme.wake;
      context.lineWidth = 1.5;
      context.beginPath();
      left.forEach((p, i) => (i === 0 ? context.moveTo(p[0], p[1]) : context.lineTo(p[0], p[1])));
      context.moveTo(right[0][0], right[0][1]);
      right.forEach((p) => context.lineTo(p[0], p[1]));
      context.stroke();
      context.restore();
    }
  }
  if (boat) {
    const [x, y] = place(boat.lon, boat.lat);
    const radius = options.marker || 7;
    context.beginPath();
    context.arc(x, y, radius + 4, 0, Math.PI * 2);
    context.fillStyle = "rgba(255, 255, 255, 0.9)";
    context.fill();
    context.beginPath();
    context.arc(x, y, radius, 0, Math.PI * 2);
    context.fillStyle = options.markerColour || theme.ink;
    context.fill();
  }
}

function prepareCanvas(canvas) {
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  if (!width || !height) return null;
  if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
  }
  const context = canvas.getContext("2d");
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  context.clearRect(0, 0, width, height);
  return { context, width, height };
}

function drawChart(canvas, view) {
  const prepared = prepareCanvas(canvas);
  if (!prepared) return null;
  const { context, width, height } = prepared;
  const theme = THEMES[view.theme];
  const projection = drawSea(context, width, height, view, theme);
  drawRun(context, projection, view.trail || [], view.boat || null, theme, view);
  if (view.bar) drawScale(context, width, height, projection, theme, view.bar, view.barLabel, width - 24, view.barY || height - 26);
  return projection;
}

ZONES[0].short = "Marawah";
ZONES[0].label = { lon: 53.2, lat: 24.64 };
ZONES[1].short = "Al Yasat";
ZONES[1].label = { lon: 51.85, lat: 24.5 };

function drawTrack(canvas, track, zones, limit, theme) {
  if (!track.length) return;
  const lons = track.map((p) => p.lon);
  const lats = track.map((p) => p.lat);
  const centre = { lon: (Math.min(...lons) + Math.max(...lons)) / 2, lat: (Math.min(...lats) + Math.max(...lats)) / 2 };
  const metresLon = (Math.max(...lons) - Math.min(...lons)) * 111320 * Math.cos((centre.lat * Math.PI) / 180);
  const metresLat = (Math.max(...lats) - Math.min(...lats)) * 111320;
  const ratio = canvas.clientWidth / canvas.clientHeight;
  const span = Math.max(metresLat * 1.5, (metresLon * 1.3) / ratio, 120);
  drawChart(canvas, {
    theme: theme || "paper",
    zones,
    centre,
    span,
    trail: track,
    limit,
    lineWidth: 3,
    boat: { lat: track[track.length - 1].lat, lon: track[track.length - 1].lon, speed: 0 },
    marker: 3,
  });
}
function shownSpeed(session) {
  if (session.speed === null) return "0";
  return session.unit === "kn" ? String(Math.round(session.speed / KNOT)) : (session.speed * 3.6).toFixed(1);
}

function describeTrip(session, problem) {
  const foot = session.kind === "foot";
  const mode = session.monitor.mode;
  let status = "";
  let detail = "";
  let tone = mode;
  if (problem) status = problem;
  else if (!session.here) status = "Finding where you are.";
  else if (foot && !session.zones.length) {
    status = "Stand where the zone should be.";
    detail = "Press Set the zone here. It marks a circle 20 metres around you.";
  } else if (foot && !session.armed) {
    status = "Zone set. Walk 40 metres away.";
    detail = "Then come back in: once walking, once at a jog.";
  } else if (mode === "fast") {
    status = "Slow down";
    detail = foot ? "You are in the test zone above the limit." : `You are inside ${session.monitor.zone}. Drop below ${session.limitText}.`;
  } else if (mode === "ok") {
    status = foot ? "In the test zone. Speed is fine." : "In a reserve. Speed is fine.";
    detail = foot ? "" : session.monitor.zone;
  } else if (session.ahead) {
    tone = "ahead";
    status = `${foot ? "Test zone ahead" : "Reserve ahead"}, ${roundedMetres(session.ahead.metres).replace(" ", "\u00a0")}`;
    detail = `Slow to ${session.limitText} or less before the edge.`;
  } else {
    status = foot ? "Outside the test zone." : "Outside the reserves.";
    if (foot && session.here) detail = `The zone edge is ${Math.max(0, Math.round(metresBetween(session.here, session.zones[0].centre) - session.zones[0].radius))} m away.`;
  }
  return { tone, status, detail };
}

function makeScreen(host, options) {
  host.classList.add("screen-host");
  host.innerHTML = '<div class="screen"></div>';
  const root = host.firstChild;
  root.innerHTML = '<p class="screen-kind"></p><div class="screen-speed"><span class="screen-number">0</span><span class="screen-unit">kn</span></div><p class="screen-status" role="status" aria-live="assertive"></p><p class="screen-detail"></p><div class="screen-map"><canvas class="screen-chart" aria-hidden="true"></canvas></div>';
  const part = (name) => root.querySelector(`.screen-${name}`);
  const parts = { kind: part("kind"), number: part("number"), unit: part("unit"), status: part("status"), detail: part("detail"), chart: part("chart") };
  parts.kind.textContent = options.kind || "";
  parts.unit.textContent = options.unit || "kn";

  function render(session, extra) {
    const info = describeTrip(session, extra && extra.problem);
    root.dataset.tone = info.tone;
    parts.number.textContent = shownSpeed(session);
    parts.status.textContent = info.status;
    parts.detail.textContent = (extra && extra.detail) || info.detail;
    if (!session.here) return;
    const foot = session.kind === "foot";
    drawChart(parts.chart, {
      theme: "screen",
      zones: session.zones,
      centre: session.here,
      span: foot ? 140 : options.span || 9000,
      boat: { lat: session.here.lat, lon: session.here.lon, speed: session.speed || 0 },
      trail: session.track.slice(-200),
      limit: session.config.limit,
      lineWidth: 2.5,
      marker: 6,
      markerColour: "#101c21",
      bar: foot ? 20 : (options.span || 9000) / 6,
      barLabel: foot ? "20 m" : `${Math.round((options.span || 9000) / 6000 * 10) / 10} km`,
      places: false,
      labels: !foot,
      labelSize: 12,
      labelBiasX: 0,
      labelBiasY: -120,
    });
  }

  function setKind(text) { parts.kind.textContent = text; }
  return { root, render, setKind, parts };
}
function makeAlarm() {
  let audio = null;
  let oscillator = null;
  let sweepTimer = null;
  let buzzTimer = null;
  let lock = null;
  let on = false;

  function unlock(keepAwake) {
    try {
      const Audio = window.AudioContext || window.webkitAudioContext;
      if (Audio && !audio) audio = new Audio();
      if (audio && audio.state === "suspended") audio.resume();
    } catch (error) {
      audio = null;
    }
    if (keepAwake !== false && navigator.wakeLock && !lock) {
      navigator.wakeLock.request("screen").then((held) => { lock = held; }).catch(() => {});
    }
  }

  function start(words) {
    if (on) return;
    on = true;
    if (audio) {
      const gain = audio.createGain();
      gain.gain.value = 0.3;
      oscillator = audio.createOscillator();
      oscillator.type = "sawtooth";
      oscillator.connect(gain).connect(audio.destination);
      const sweep = () => {
        const now = audio.currentTime;
        oscillator.frequency.setValueAtTime(600, now);
        oscillator.frequency.linearRampToValueAtTime(1200, now + 0.3);
        oscillator.frequency.linearRampToValueAtTime(600, now + 0.6);
      };
      sweep();
      sweepTimer = setInterval(sweep, 600);
      oscillator.start();
    }
    if (navigator.vibrate) {
      navigator.vibrate([400, 200, 400]);
      buzzTimer = setInterval(() => navigator.vibrate([400, 200, 400]), 1400);
    }
    if (window.speechSynthesis && words) {
      try {
        window.speechSynthesis.speak(new SpeechSynthesisUtterance(words));
      } catch (error) {
        return;
      }
    }
  }

  function stop() {
    if (!on) return;
    on = false;
    clearInterval(sweepTimer);
    clearInterval(buzzTimer);
    if (oscillator) {
      try {
        oscillator.stop();
      } catch (error) {
        oscillator = null;
      }
      oscillator = null;
    }
    if (navigator.vibrate) navigator.vibrate(0);
  }

  function release() {
    stop();
    if (lock) {
      lock.release().catch(() => {});
      lock = null;
    }
  }

  return { unlock, start, stop, release, sounding: () => on };
}

const alarm = makeAlarm();
