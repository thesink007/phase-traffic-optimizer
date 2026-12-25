# PHASE — First-Semester CCA Presentation Guide

## 1. Problem statement

Fixed-time traffic signals waste green time when a lightly used road gets the same duration as a crowded road. PHASE simulates how a four-way junction could distribute a 120-second signal cycle according to vehicle counts and reserve a 60-second priority phase for an emergency approach.

**The program is a classroom model.** It does not use sensors, predict actual travel delays, physically model driver behaviour, or send commands to real signals.

## 2. Original idea and one essential correction

The source proposal in *Adaptive 4-Way Traffic Signal Optimizer Documentation* describes proportional green times, a 10-second minimum, 60-second emergency priority, and a 4 × 3 traffic log.

In the original calculation, applying a minimum **after** allocating all 120 seconds could produce a cycle longer than 120 seconds. Example: 90 vehicles on North and zero elsewhere would allocate 120 + 10 + 10 + 10 = **150 seconds**.

PHASE corrects this using a simple **reserve-and-distribute** method:

- Ordinary operation: give each of four lanes 10 seconds (40 total), then divide the remaining **80 seconds** proportional to vehicle counts.
- Emergency operation: give the selected lane 60 seconds, give the other three lanes 10 each (90 total), then divide the remaining **30 seconds** among the other lanes.
- Distribute any integer-rounding remainder to the busiest eligible lane, ensuring exactly **120 seconds**.
- If there are no vehicles, split the available seconds equally instead.

No dynamic memory, file I/O, complex algorithms or advanced C libraries are needed.

## 3. C concepts by module

| Semester module | Where to show it in `simulation.c` |
| --- | --- |
| Module 1: basics / I/O | `#define`, `int`, `char`, `scanf()`, `printf()` |
| Module 2: decisions / loops | `if`, `else`, `for`, validation and minimum-green rule |
| Module 3: functions | `main()`, `calculateTimers()`, function declarations/parameters |
| Module 4: arrays / strings | `Lane lanes[4]`, `history[4][3]`, `strcpy()`, `strcmp()` |
| Module 5: pointers / structures | `typedef struct ... Lane`, `Lane *lanes`, `(lanes + i)->greenTime` |

The C file uses only `<stdio.h>` and `<string.h>`. The website's Node and JavaScript are presentation technology, not advanced C programming techniques.

## 4. Read the code in this order

1. `main()` starts the program and calls the other functions.
2. `initializeLanes()` creates North, South, East and West lane structures.
3. `readInputs()` uses `scanf()` for vehicle counts, emergency lane and the 2D history table.
4. `findEmergencyLane()` uses `strcmp()` to match the selected lane.
5. `calculateTimers()` allocates green and red times using pointer notation.
6. `printResults()` prints the final timings and the 4 × 3 matrix for Node.js.

### Example A: one busy road

Input vehicle counts: `90 0 0 0` and emergency `None`.

1. Give all four lanes 10 seconds: 40 seconds reserved.
2. Remaining pool = `120 - 40 = 80`.
3. North has all the vehicles, so receives all 80 extra seconds.
4. Output: **North 90 s, South 10 s, East 10 s, West 10 s**.
5. Total: `90 + 10 + 10 + 10 = 120` seconds.

### Example B: emergency on North

With the same counts, give North **60 seconds** first. The other three roads have no vehicles, so they each receive **20 seconds**. Total: `60 + 20 + 20 + 20 = 120`.

### Example C: balanced traffic

Counts `40 40 40 40`, emergency `None` → **30 seconds per approach**, the same as the fixed-timing baseline.

## 5. What the website actually does

- Shows a stylized intersection with moving **representative cars**.
- Lets you enter counts for North, South, East and West.
- Calls the compiled C executable through a Node.js server to get the actual computed timing plan.
- Plays the four green phases **one at a time**, according to the plan returned by C.
- Records Morning, Afternoon and Evening snapshots in a 4 × 3 fixed array (passed to C on each calculation).

The history is kept in browser memory only; reloading the page clears it. An emergency override is modelled as a priority phase at the **beginning of the next cycle**, not a live safety-certified interruption of an active signal.

## 6. Test C independently

Compile and run:

```bash
gcc -std=c11 -Wall -Wextra -pedantic simulation.c -o simulation
./simulation
```

Then paste one line (4 counts, emergency, 12 history values):

```text
82 24 68 31 None 0 0 0 0 0 0 0 0 0 0 0 0
```

Expected output:

```text
OK 120 -1
North 82 43 77
South 24 19 101
East 68 36 84
West 31 22 98
0 0 0
0 0 0
0 0 0
0 0 0
```

On each lane line: lane name, vehicle count, green seconds, red seconds. `-1` means no emergency lane. Green times sum to 120; a lane's red time is `120 - green time`.

## 7. Three-minute demonstration plan

| Time | What to show |
| --- | --- |
| 0:00–0:30 | Real problem, proposed solution and fixed-cycle constraint. |
| 0:30–1:00 | `Lane` structure, vehicle counts and pointer to structures. |
| 1:00–1:45 | Reserve-and-distribute calculation; show the 90/0/0/0 example. |
| 1:45–2:25 | Website intersection, green phases, emergency priority. |
| 2:25–3:00 | 4 × 3 history, syllabus mapping and model limitations. |

## 8. Common viva questions

**Q: Does this use AI or ML?** No. It is a deterministic rule-based optimizer written in C. The project is part of an AI/ML student's programming coursework, not a machine-learning model.

**Q: Why use a structure?** It groups each road's name, vehicle count, green time and red time together.

**Q: Why a pointer?** `Lane *lanes` lets the calculator change the existing lane structures; `(lanes + i)->greenTime` accesses the selected lane's member.

**Q: Where is the 2D array?** The matrix `history[4][3]` stores four lanes (rows) across three time slots (columns).

**Q: What happens if there is no traffic?** Every lane receives 30 seconds with no emergency; with emergency, the priority lane receives 60 and the others receive 20 each.

**Q: Does every green time add up to 120?** Yes. The program reserves minimum times, distributes the remainder and assigns leftover integer seconds to the busiest eligible lane.

**Q: What is the 120-second cycle?** The combined duration of the four **exclusive** green phases in this teaching model. Real-world intersections also need yellow, all-red clearance, pedestrian phases, sensor validation and safety rules; PHASE omits these.

**Q: What does the animation show?** Representative traffic movement using the durations calculated by C. It is not a microscopic traffic simulation and does not guarantee reduced waiting times.

**Q: What does the emergency override do?** Reserves a 60-second priority phase during the calculated cycle. It is not a real-world preemption controller.

**Q: What if values are invalid?** The C program checks every vehicle and history value is an integer from 0 to 999; the Node server checks the incoming request before starting C.

## 9. CCA development record

Your college's report template asks you to show **progressive versions V1 through V5**. This package is the final integrated example, not authentic evidence of earlier development stages. You should develop and test simpler checkpoints yourself, save their source, and record actual run evidence and dates. Suggested progression:

- **V1:** Read four counts and print a 30-second-per-lane baseline.
- **V2:** Add conditions, loops, validation and proportional allocation.
- **V3:** Refactor into individual functions.
- **V4:** Add the 4 × 3 history and string matching for the emergency lane.
- **V5:** Use `Lane` structures and pointer-based calculation.

Do not claim that any earlier version was completed or faculty-approved unless you actually built and demonstrated it.
