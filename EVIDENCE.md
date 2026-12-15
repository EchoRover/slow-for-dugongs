# Tests with real people

Status: we have used it ourselves, and friends and teammates have tried it and said it is useful. **The rounds below are not recorded yet.** Nothing is filled in until it has been done and measured.

## Round 1: on foot (Milestone 3)

Each tester uses their own phone, outdoors, with location allowed.

1. Tester opens the page with no help and presses "Test it on foot". Record: seconds until the speed shows.
2. Tester presses "Set the zone here" and walks 40 metres away. Record: did the screen say they were outside, yes or no.
3. Tester walks back in at a normal walk. The alarm must NOT sound. Record what happened.
4. Tester walks out again and jogs in. The alarm must sound. Record: seconds from crossing the edge to the alarm (a second person times it).
5. Tester slows to a walk. The alarm must stop within about 10 seconds. Record.
6. Tester ends the trip, reads the summary, opens the rental desk and exports the trip. Commit the CSV to `records/`.
7. Ask:
   - Could you have missed the alarm? What if the phone were in a pocket or a boat's dry bag?
   - If you had hired a jet ski and it did this, would you slow down? Why or why not?
   - What confused you?

| Date | Tester (first name, with consent) | Phone | Walk in: silent | Jog in: alarm after (s) | Stopped after slowing (s) | Would slow on a hired boat | What confused them |
| --- | --- | --- | --- | --- | --- | --- | --- |
| | | | | | | | |

## Claims we can be proven wrong on

- **C1.** Walking into the zone never sets the alarm off; jogging in always does. Wrong on any miss in the table above.
- **C2.** The alarm starts within 10 seconds of crossing the edge too fast. Wrong if the median is over 10.
- **C3.** A boat or jet-ski hire business would put this on its rentals. Wrong until one says yes. Not asked yet.
- **C4.** Drivers who hear the alarm get under the limit within 30 seconds more often than not. Untested, and not testable on land: it needs real hires.
