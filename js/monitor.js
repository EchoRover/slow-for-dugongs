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
