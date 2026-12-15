const fs = require("fs");
const vm = require("vm");
const assert = require("assert");

const context = vm.createContext({});
const source = ["js/zones.js", "js/coast.js", "js/logic.js", "js/ui.js"].map((file) => fs.readFileSync(__dirname + "/" + file, "utf8")).join("\n");
vm.runInContext(source + "\nthis.api = { KNOT, metresBetween, insideRing, zoneAt, speedBetween, smoothSpeed, newMonitor, stepMonitor, tripSummary, ZONES, COAST, reserveAhead, metresToRing, metresToEdge, nearestEdge, roundedMetres, makeSession, simulateCrossing, entryDistance, sampleDay, resultLine, bearingOf, describeTrip, runFixes, CROSSING_PLAN, CROSSING_CONFIG, SIM_START, SIM_AIM };", context);
const { KNOT, metresBetween, insideRing, zoneAt, speedBetween, newMonitor, stepMonitor, tripSummary, ZONES, COAST, reserveAhead, metresToRing, metresToEdge, nearestEdge, roundedMetres, makeSession, simulateCrossing, entryDistance, sampleDay, resultLine, bearingOf, describeTrip, runFixes, CROSSING_PLAN, CROSSING_CONFIG, SIM_START, SIM_AIM } = context.api;

const near = (a, b, tolerance) => assert.ok(Math.abs(a - b) <= tolerance, `${a} is not within ${tolerance} of ${b}`);
near(metresBetween({ lat: 24, lon: 53 }, { lat: 25, lon: 53 }), 111195, 60);
near(metresBetween({ lat: 24.4, lon: 53.3 }, { lat: 24.4, lon: 53.3 }), 0, 0.001);
near(speedBetween({ lat: 24, lon: 53, t: 0 }, { lat: 24.001, lon: 53, t: 10 }), 11.12, 0.05);

const square = [[0, 0], [2, 0], [2, 2], [0, 2], [0, 0]];
assert.strictEqual(insideRing({ lon: 1, lat: 1 }, square), true);
assert.strictEqual(insideRing({ lon: 3, lat: 1 }, square), false);
assert.strictEqual(zoneAt({ lat: 24.4, lon: 53.3 }, ZONES).name, "Marawah Marine Biosphere Reserve", "a point in the middle of Marawah");
assert.strictEqual(zoneAt({ lat: 24.4, lon: 51.8 }, ZONES).name, "Al Yasat Marine Protected Area");
assert.strictEqual(zoneAt({ lat: 24.45, lon: 54.38 }, ZONES), null, "Abu Dhabi city is in no reserve");
const circle = [{ name: "test", centre: { lat: 24.5, lon: 54.4 }, radius: 20 }];
assert.strictEqual(zoneAt({ lat: 24.5001, lon: 54.4 }, circle).name, "test");
assert.strictEqual(zoneAt({ lat: 24.5005, lon: 54.4 }, circle), null);

const config = { limit: 8 * KNOT, margin: 1 * KNOT };
function run(fixes) {
  let state = newMonitor();
  const events = [];
  fixes.forEach((fix) => {
    const result = stepMonitor(state, fix, config);
    state = result.state;
    events.push(...result.events);
  });
  return { state, events };
}
const fix = (t, zone, knots, accuracy) => ({ t, zone, speed: knots * KNOT, accuracy: accuracy === undefined ? 8 : accuracy });
const types = (events) => events.map((event) => event.type).join(",");

assert.strictEqual(types(run([fix(0, null, 20), fix(1, "M", 6), fix(2, "M", 6), fix(3, null, 6)]).events), "ENTER_OK,EXIT", "enter slow");

let result = run([fix(0, null, 20), fix(1, "M", 20), fix(5, "M", 20), fix(10, "M", 7), fix(12, "M", 7), fix(15, "M", 7), fix(16, "M", 7)]);
assert.strictEqual(types(result.events), "ENTER_FAST,SLOWED", "enter fast then slow");
assert.strictEqual(result.events[1].seconds, 9, "seconds from entry to first getting under the limit");
assert.strictEqual(result.state.mode, "ok");

result = run([fix(0, "M", 20), fix(4, "M", 7), fix(6, "M", 12), fix(8, "M", 7), fix(10, "M", 12), fix(12, "M", 7)]);
assert.strictEqual(types(result.events), "ENTER_FAST", "dipping under the limit for a moment is not slowing");

result = run([fix(0, "M", 7), fix(2, "M", 8.5), fix(4, "M", 7.5), fix(6, "M", 8.8), fix(8, "M", 7.9), fix(20, "M", 8.6)]);
assert.strictEqual(types(result.events), "ENTER_OK", "jitter around the limit does not set the alarm off");

result = run([fix(0, "M", 6), fix(2, "M", 15), fix(5, "M", 15), fix(8, "M", 15)]);
assert.strictEqual(types(result.events), "ENTER_OK,SPED_UP", "speeding up inside is caught");

result = run([fix(0, "M", 20), fix(3, null, 20)]);
assert.strictEqual(types(result.events), "ENTER_FAST,EXIT");
assert.strictEqual(result.events[1].fast, true, "left while still fast");

result = run([fix(0, null, 20), fix(1, "M", 20, 120), fix(2, null, 20)]);
assert.strictEqual(result.events.length, 0, "a poor fix is ignored");

const summary = tripSummary([{ type: "ENTER_FAST" }, { type: "SLOWED", seconds: 12 }, { type: "EXIT" }, { type: "ENTER_OK" }, { type: "SPED_UP" }, { type: "SLOWED", seconds: 40 }, { type: "SIGHTING" }]);
assert.deepStrictEqual(JSON.parse(JSON.stringify(summary)), { zonesEntered: 2, tooFast: 2, slowed: 2, slowedWithin30: 1, meanSecondsToSlow: 26, leftStillFast: 0, sightings: 1 });


const unit = [[0, 0], [0.01, 0], [0.01, 0.01], [0, 0.01], [0, 0]];
near(metresToRing({ lat: 0.005, lon: -0.001 }, unit), 111.32, 1);
near(metresToRing({ lat: 0.005, lon: 0.005 }, unit), 556.6, 2);
near(metresToRing({ lat: -0.002, lon: 0.005 }, unit), 222.6, 1);
near(metresToEdge({ lat: 24.5005, lon: 54.4 }, circle[0]), 35.6, 2);
assert.strictEqual(nearestEdge({ lat: 0.005, lon: -0.001 }, [{ name: "far", ring: [[1, 1], [1, 1.01], [1.01, 1.01], [1, 1]] }, { name: "near", ring: unit }]).zone.name, "near");
assert.strictEqual(roundedMetres(1240), "1.2 km");
assert.strictEqual(roundedMetres(412), "400 m");
assert.strictEqual(roundedMetres(95), "100 m");
assert.strictEqual(roundedMetres(3), "10 m");

const unitZone = [{ name: "u", ring: unit }];
const limitMs = 8 * KNOT;
const west = { lat: 0.005, lon: -0.004 };
const nearer = { lat: 0.005, lon: -0.002 };
const farther = { lat: 0.005, lon: -0.005 };
assert.ok(reserveAhead(nearer, west, unitZone, 20 * KNOT, limitMs, 1000), "closing on the edge above the limit warns");
near(reserveAhead(nearer, west, unitZone, 20 * KNOT, limitMs, 1000).metres, 222.6, 1);
assert.strictEqual(reserveAhead(nearer, west, unitZone, 5 * KNOT, limitMs, 1000), null, "no warning when already slow");
assert.strictEqual(reserveAhead(west, nearer, unitZone, 20 * KNOT, limitMs, 1000), null, "no warning when moving away");
assert.strictEqual(reserveAhead(farther, { lat: 0.005, lon: -0.006 }, unitZone, 20 * KNOT, limitMs, 300), null, "no warning beyond range");
assert.strictEqual(reserveAhead({ lat: 0.005, lon: 0.005 }, nearer, unitZone, 20 * KNOT, limitMs, 1000), null, "no warning when already inside");
assert.strictEqual(reserveAhead(nearer, null, unitZone, 20 * KNOT, limitMs, 1000), null, "no warning without a previous fix");

const crossingSim = simulateCrossing(ZONES, CROSSING_PLAN);
assert.ok(crossingSim.enteredAt > 1000 && crossingSim.enteredAt < 4000, "the simulated boat enters Marawah");
assert.strictEqual(crossingSim.fixes[0].t, 0);
const crossingSession = makeSession({ kind: "sample", zones: ZONES, config: CROSSING_CONFIG, limitText: "8 knots", unit: "kn", rawSpeed: true });
let firstAhead = null;
let aheadText = "";
const crossingEvents = [];
crossingSim.fixes.forEach((f) => {
  crossingEvents.push(...crossingSession.fix(f));
  if (crossingSession.ahead && !firstAhead) {
    firstAhead = crossingSession.ahead;
    aheadText = describeTrip(crossingSession, "").status;
  }
});
assert.strictEqual(types(crossingEvents), "ENTER_FAST,SLOWED");
assert.strictEqual(crossingEvents[0].t, crossingSim.enteredAt, "alarm at the moment of entry");
assert.ok(crossingEvents[1].seconds >= 8 && crossingEvents[1].seconds <= 16, "slowed in about a dozen seconds");
assert.ok(firstAhead && firstAhead.metres < 1000 && firstAhead.metres > 900, "the warning starts about a kilometre out");
assert.ok(/^Reserve ahead, 1\.0 km$/.test(aheadText.replace(/\u00a0/g, " ")), `warning text: ${aheadText}`);
assert.strictEqual(crossingSession.ahead, null, "no warning once inside");
assert.strictEqual(describeTrip(crossingSession, "").tone, "ok");
const entryAt = entryDistance(ZONES, SIM_START, SIM_AIM);
const entryPoint = { lat: SIM_START.lat + (SIM_AIM.lat - SIM_START.lat) * (entryAt / metresBetween(SIM_START, SIM_AIM)), lon: SIM_START.lon + (SIM_AIM.lon - SIM_START.lon) * (entryAt / metresBetween(SIM_START, SIM_AIM)) };
assert.strictEqual(zoneAt(entryPoint, ZONES).name, "Marawah Marine Biosphere Reserve");

const coastRings = COAST.map((flat) => {
  const ring = [];
  for (let i = 0; i < flat.length; i += 2) ring.push([flat[i], flat[i + 1]]);
  return ring;
});
const onLand = (p) => coastRings.some((ring) => insideRing(p, ring));
assert.ok(COAST.length > 100 && COAST.every((flat) => flat.length >= 8), "the coastline is real data");
assert.strictEqual(onLand({ lat: 24.0, lon: 53.0 }), true, "inland of Al Mirfa is land");
assert.strictEqual(onLand({ lat: 24.45, lon: 53.0 }), false, "open water north of Marawah is sea");
assert.strictEqual(onLand(SIM_START), false, "the simulated boat starts at sea");
assert.ok(crossingSession.track.every((p) => !onLand(p)), "the simulated boat never crosses land");

const day = sampleDay(ZONES);
assert.strictEqual(day.map((t) => resultLine(t.summary)).join("|"), ["Slowed in 11 s", "Slowed in 5 s", "Never too fast", "Slowed in 29 s", "Left still fast", "Did not enter a reserve"].join("|"));
assert.ok(day.every((t) => t.session.track.length > 5 && t.session.track.every((p) => !onLand(p))), "every sample trip has a track over water");
assert.strictEqual(resultLine({ zonesEntered: 0 }), "Did not enter a reserve");
const dayBearings = day.map((t) => t.bearing).sort((a, b) => a - b);
assert.ok(dayBearings.every((b, i) => i === 0 || b - dayBearings[i - 1] >= 20), "every sample trip has its own approach bearing");
const heading = (t) => bearingOf(t.session.track[0], t.session.track[t.session.track.length - 1]);
assert.ok(day.every((t) => Math.abs(((heading(t) - t.bearing + 540) % 360) - 180) < 12), "each track really follows its bearing");
const entering = day.filter((t) => t.summary.zonesEntered > 0);
entering.forEach((a, i) => entering.slice(i + 1).forEach((b) => assert.ok(metresBetween(a.through, b.through) > 4000, "entry points are far apart")));
assert.strictEqual(day[5].session.events.length, 0, "one trip stays outside every reserve");
assert.strictEqual(day[4].session.events.map((e) => e.type).join(","), "ENTER_FAST,EXIT", "one trip clips a corner and leaves");
assert.ok(day[5].session.track.every((p) => !zoneAt(p, ZONES)), "the outside trip never touches a reserve");

const walker = makeSession({ kind: "foot", zones: [], config: { limit: 2.0, margin: 0.3 }, limitText: "7 km/h", unit: "km/h" });
const here = { lat: 24.4, lon: 53.0 };
walker.fix({ ...here, t: 0, accuracy: 5, speed: 1 });
assert.strictEqual(describeTrip(walker, "").status, "Stand where the zone should be.");
walker.resetZone([{ name: "z", centre: here, radius: 20 }]);
walker.fix({ ...here, t: 1, accuracy: 5, speed: 1 });
assert.strictEqual(walker.armed, false, "armed only after walking out of the zone");
assert.strictEqual(describeTrip(walker, "").status, "Zone set. Walk 40 metres away.");
walker.fix({ lat: 24.4004, lon: 53.0, t: 2, accuracy: 5, speed: 1 });
assert.strictEqual(walker.armed, true);
let walkEvents = [];
walkEvents.push(...walker.fix({ lat: 24.40005, lon: 53.0, t: 30, accuracy: 5, speed: 1 }));
assert.strictEqual(types(walkEvents), "ENTER_OK", "coming back slowly raises no alarm");
walker.fix({ lat: 24.4004, lon: 53.0, t: 60, accuracy: 5, speed: 1 });
walkEvents = [];
for (let t = 61; t < 70; t += 1) walkEvents.push(...walker.fix({ lat: 24.4004 - 0.00004 * (t - 60) * 3, lon: 53.0, t, accuracy: 5, speed: 4 }));
assert.ok(types(walkEvents).startsWith("EXIT") || types(walkEvents).includes("ENTER_FAST"), "coming back fast is caught");

console.log("logic: all checks pass");
