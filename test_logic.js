const fs = require("fs");
const vm = require("vm");
const assert = require("assert");

const context = vm.createContext({});
const source = ["js/geo.js", "js/monitor.js", "js/zones.js"].map((file) => fs.readFileSync(__dirname + "/" + file, "utf8")).join("\n");
vm.runInContext(source + "\nthis.api = { KNOT, metresBetween, insideRing, zoneAt, speedBetween, smoothSpeed, newMonitor, stepMonitor, tripSummary, ZONES };", context);
const { KNOT, metresBetween, insideRing, zoneAt, speedBetween, newMonitor, stepMonitor, tripSummary, ZONES } = context.api;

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

console.log("logic: all checks pass");
