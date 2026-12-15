# Slow for Dugongs

A hired boat that tells its driver when to slow down inside Al Dhafra's marine reserves, and shows the rental desk how the trip went.

**Try it here: https://echorover.github.io/slow-for-dugongs/**

Tatweer Hackathon Edition 2, Track 1 (Environment), Al Dhafra, UAE

![The opening screen: a dugong grazing, the name Slow for Dugongs, and a button to watch a boat cross the reserve](docs/opening.jpg)

## Why we built this

The Environment Agency of Abu Dhabi counted between 2,762 and 3,154 dugongs in its aerial surveys from 2004 to 2021, most of them around the Marawah and Al Yasat reserves off Al Dhafra ([agency slides, 2023](https://www.cms.int/sites/default/files/document/ag-dugong-workshop_2023-UAE.pdf), [agency dugong page](https://ead.gov.ae/en/Discover-Our-Biodiversity/Mammals/Dugong)).

The same slides list what killed the dugongs that were found dead between 2015 and 2022: drowning 60.4%, unknown 31%, and **vessel strike 8.6%**. The agency's page puts abandoned fishing nets first among the threats, then habitat loss, pollution and boat collisions.

We went after the 8.6%, and we want to be straight about that. Drowning kills far more dugongs and this project does nothing about it. We picked boat strikes because it is the one cause a single person can remove on their own, just by slowing down. And the people most likely to cross a reserve without knowing it are visitors on hired boats and jet skis, because you cannot see a reserve boundary from the water.

## Who it is for

Not the lone skipper, who has no reason to install something that nags.

It is for the **hire business**. It owns the boat, it hands the boat to people who do not know the water, and it can make this part of the hire. The phone goes out with the boat. When the boat comes back, the desk can see how many times that renter was too fast inside a reserve and how quickly they slowed down.

That is our reasoning. We have not asked a hire business yet, and until we do it stays a guess.

## How it works

1. The desk names the boat or the renter, picks the slow speed (6, 8 or 10 knots) and starts the trip.
2. The phone watches position and speed. Outside the reserves the screen is dark and just shows the speed.
3. If the boat is closing on a reserve too fast, the screen turns amber and says how far the edge is.
4. Crossing into a reserve above the limit turns the screen red, sounds a siren, vibrates and says "Dugong zone. Slow down."
5. Once the boat has stayed under the limit for five seconds, the alarm stops and the screen turns green.

<p>
<img src="docs/1-reserve-ahead.jpg" width="32%" alt="Amber phone screen: 20 knots, reserve ahead, 140 metres">
<img src="docs/2-slow-down.jpg" width="32%" alt="Red phone screen: 20 knots, slow down, you are inside the Marawah reserve">
<img src="docs/3-speed-is-fine.jpg" width="32%" alt="Green phone screen: 6 knots, in a reserve, speed is fine">
</p>

When the trip ends it is saved on the phone. The rental desk screen lists every trip: how many times the boat entered a reserve, how many times it was too fast, how many times it slowed within 30 seconds, and the average time it took. All of it exports as a CSV file. Trips stay on the phone. Nothing is uploaded anywhere.

![The day sheet at the rental desk: six trips, each with its track over the reserve edge and one line of result](docs/day-sheet.jpg)

## What you can try right now

You do not need a boat for any of this.

- **Watch the crossing.** Press play on the page. A boat runs into the Marawah reserve on a real chart of the coast, while a phone beside it shows the same trip screen the driver would see. That trip is simulated and the page says so.
- **Test it on foot.** This puts a 20 metre zone on the ground where you are standing, with a walking-pace limit. Walk out, then jog back in, and the phone does what it would do on the water.
- **Start a real trip.** The same form the desk would use, with the real reserve outlines.

The day sheet on the page is a sample too: six generated trips, each on its own course, one that clips a corner and one that never enters. It is labelled as a sample.

## Where we are

Today is 15 December 2026.

What works: the zone check, the speed and the alarm rules, including the awkward cases like speeding up again inside a reserve, a shaky position, and fixes too poor to trust. Those have tests (`node test_logic.js`). The trip screen, the trip summary, the desk and the export all work. The siren, the vibration and the spoken warning are built in, and how loud they come out depends on the phone. The outlines of Marawah and Al Yasat are the real ones from OpenStreetMap, and so is the coastline on the charts.

We have used it ourselves, and friends and teammates have tried it too. They said it is useful. What we still owe is the measured on-foot round that is written out in [EVIDENCE.md](EVIDENCE.md), and we will fill that table in only with what we actually record.

What we have not done yet:

- It has not been on a boat.
- We have not asked a hire business.
- It does not work offline and there is no Arabic version.

## Does it reduce harm?

We don't know yet, and we would rather say that than pretend. What the tool does produce is the measurement that would answer it: for every time a boat enters a reserve too fast, whether it slowed and how long that took. On land all we can show is that the alarm fires when it should. Whether drivers really slow down needs real hires.

## Limits, and who else is working on this

- A whole reserve is a blunt zone. Real use needs the agency's seagrass and feeding-ground maps.
- 8 knots is the slow speed we suggest. It is not a legal limit.
- A phone in a dry bag might not be heard. We have not tested that.
- Another team in this hackathon, **Hadi**, also warns boats over dugong feeding grounds. They use seagrass maps and have a screen for rangers. We found out about them on 15 December. Ours is aimed at a different person, the hire desk, and theirs is ahead of ours on zone data.

## Run it yourself

Plain files. No build step and no keys. Location only works over HTTPS or on localhost.

```
python3 -m http.server 8000     # then open http://localhost:8000
node test_logic.js              # distance, zones and alarm rules
```

Where things are: `index.html` and `evidence.html` are the two pages, `css/styles.css` is the look, `media/` holds the photos and footage, and the code is in `js/`. `logic.js` has the distance maths, the zone check, the alarm rules and the trip record. `zones.js` has the two reserve outlines and `coast.js` the coastline. `ui.js` draws the charts and the trip screen, and `app.js` runs the page, real trips and the rental desk.

## Credits

The idea of a slow-zone alarm for dugongs came from one of us, and we wrote all of the code during the hackathon. Reserve outlines and coastline are © OpenStreetMap contributors (ODbL). The footage and photographs are from Wikimedia Commons, and each file, its author and its licence are listed on the [evidence page](https://echorover.github.io/slow-for-dugongs/evidence.html).

MIT licence.
