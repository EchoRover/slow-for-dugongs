# Slow for Dugongs

A hired boat that tells its driver when to slow down inside Al Dhafra's marine reserves, and shows the rental desk how the trip went.

Tatweer Hackathon Edition 2 · Track 1: Environment · Al Dhafra, UAE

Status on 15 December 2026: the working core is built and checked by its author with generated location data. **No real person has tested it, it has not been on a boat, and no hire business has been asked.** See [EVIDENCE.md](EVIDENCE.md).

## 1. What is protected

Dugongs. The Environment Agency's aerial surveys counted between 2,762 and 3,154 in Abu Dhabi waters from 2004 to 2021, most of them around the Marawah and Al Yasat reserves off Al Dhafra ([agency slides, 2023](https://www.cms.int/sites/default/files/document/ag-dugong-workshop_2023-UAE.pdf); [agency dugong page](https://ead.gov.ae/en/Discover-Our-Biodiversity/Mammals/Dugong)).

## 2. What threatens it

The same slides give the causes of recorded dugong deaths, 2015 to 2022: drowning 60.4%, unknown 31%, **vessel strike 8.6%**. The agency's dugong page names entrapment in abandoned fishing nets first among the key threats, then habitat loss, pollution and boat collisions.

We address the 8.6%. Drowning kills far more and this does nothing about it. We picked vessel strike because it is the one cause a single driver removes alone, by slowing down, and because the people most likely to cross a reserve without knowing it are visitors on hired boats and jet skis.

## 3. Who uses it

Not the lone skipper, who has no reason to install something that nags. The **hire business**: it owns the boat, hands it to people who do not know the water, and can make this part of the hire. The phone goes out with the boat. When it comes back, the desk sees how many times that renter was too fast inside a reserve and how quickly they slowed.

This is our reasoning, not a finding. No hire business has been asked yet.

## 4. How it works

1. The desk names the boat or renter, picks the slow speed (6, 8 or 10 knots) and starts the trip.
2. The phone watches position and speed. Outside the reserves the screen is dark and shows the speed.
3. Crossing into a reserve above the limit turns the screen red, sounds a siren, vibrates and says "Dugong zone. Slow down."
4. When the boat has been under the limit for five seconds the alarm stops and the screen turns green.
5. At the end, the trip is saved on the phone. The rental desk screen lists every trip: times entered, times too fast, how many slowed within 30 seconds, average seconds to slow. Everything exports as CSV.

Two ways to see it without a boat: a **simulated crossing** on the page (a generated boat runs into the Marawah reserve while a phone frame shows the real trip screen from the same fixes; labelled as simulated) and an **on-foot test** that puts a 20 metre zone where you stand, with a walking-pace limit. The trip screen also shows the coast around the boat and warns "Reserve ahead, 400 m" when a boat above the limit is closing on a reserve outline (display only; `reserveAhead` in `js/logic.js`, tested). The page also shows a **sample day sheet** for the rental desk: six generated trips, each on its own bearing and entry point along the Marawah outline (one clips a corner, one stays outside), with a drawn track each, labelled simulated. With prefers-reduced-motion the crossing is not animated: the page shows its end state and the words.

## 5. What is built, and what is not

| Part | Status |
| --- | --- |
| Zone check, speed, alarm rules (entry, slowing, speeding up inside, jitter, poor fixes) | Working, with tests (`node test_logic.js`) |
| Trip screen, siren, vibration, spoken warning, screen kept awake | Working in a desktop browser with generated fixes. Sound and vibration not yet checked on a phone |
| Reserve outlines for Marawah and Al Yasat | Real, from OpenStreetMap. Outlines only, not seagrass |
| Simulated crossing and sample day sheet | Working. Simulated, labelled as such |
| Reserve-ahead warning | Working, tested with generated fixes. Distance to the outline, not a travel-time estimate |
| Coastline on the charts | Real, from OpenStreetMap, simplified to about 70 m |
| On-foot test | Wiring checked with generated fixes. **Not yet walked by a person** |
| Trip summary, rental desk, CSV export | Working |
| Tried on a boat | **Not done** |
| A hire business asked | **Not done** |
| Offline use, Arabic | Not built |

Trips stay on the phone. Nothing is uploaded.

## 6. Evidence that it reduces harm

None yet, and we say so. What the tool produces is the measurement that would show it: for every zone entry above the limit, whether and how fast the boat slowed. On land we can only show the alarm fires when it should. Whether drivers slow needs real hires (claim C4 in EVIDENCE.md).

## 7. Limits, and others working on this

- A whole reserve is a blunt zone. Real use needs the agency's seagrass and feeding-ground layers.
- "8 knots" is our suggested slow speed, not a legal limit.
- A phone in a dry bag may not be heard. Untested.
- Another entry in this hackathon, **Hadi**, warns boats over dugong feeding grounds using seagrass maps, with a screen for rangers. We learned of it on 15 December. This project differs in who it is for (the hire desk) and is behind it on zone data.

## 8. Run it

Static files, no build step, no keys. Location needs HTTPS or localhost.

```
python3 -m http.server 8000     # then open http://localhost:8000
node test_logic.js              # distance, zones and alarm rules
```

Files: `index.html`, `evidence.html`, `css/styles.css`, `media/` (photos and footage, sources in evidence.html), and in `js/`: `logic.js` (distance, point in zone, distance to outline, alarm rules, trip session, simulated crossings; all tested), `zones.js` (the two reserve outlines), `coast.js` (coastline), `ui.js` (chart drawing, trip screen, siren), `app.js` (the page, real trips, rental desk). Reserve outlines and coastline © OpenStreetMap contributors, ODbL.

The idea of a dugong slow-zone alarm came from a teammate's plan; all code was written during the hackathon. MIT licence.
