PHASE — Adaptive Traffic Signal Optimizer
A C-powered four-way traffic signal optimizer with an interactive web dashboard.
PHASE explores how traffic signals can adapt to vehicle counts rather than use fixed green-light durations. It models an intersection, allocates green time based on demand, and supports emergency vehicle priority.
<!-- After deployment, add: Live Demo: Open PHASE -->
Features
Animated four-way intersection with live signal countdowns.
Adaptive green and red timings based on vehicle counts.
Emergency override with a 60-second priority green phase.
Fixed-time versus adaptive-time comparison.
Morning, afternoon and evening traffic snapshots.
Interactive traffic presets and simulation controls.
Tech Stack
Component
Technology
Simulation engine
C
Backend
Node.js
Frontend
HTML, CSS, JavaScript, Canvas
Deployment
Docker, Render
How It Works
The C engine reserves 10 seconds of green time for each approach and distributes the remaining 80 seconds in proportion to traffic volume. Any leftover seconds from integer division go to the busiest eligible approach.
In emergency mode, the selected approach receives 60 seconds, while the remaining three share the other 60 seconds. The total green allocation stays at 120 seconds.
Browser → Node.js API → C executable → JSON results → Dashboard
​
Project Structure
phase-traffic-optimizer/
├── simulation.c          # Signal timing engine
├── server.js             # Web server and C integration
├── public/               # Dashboard and animation
├── tests/check.js        # Automated tests
├── assets/               # Dashboard preview
├── Dockerfile            # Deployment configuration
├── START_HERE.md          # Setup guide
├── PRESENTATION_GUIDE.md  # C implementation walkthrough
└── README.md
​
Run Locally
Requires Node.js 22+ and GCC or Clang. No npm packages or database are required.
gcc -std=c11 -Wall -Wextra -pedantic simulation.c -o simulation
node server.js
​
Open http://localhost:3000.
To use another port on macOS or Linux: PORT=3001 node server.js.
Testing
After compiling the C engine, run:
node tests/check.js
​
Tests cover timing allocation, minimum green time, emergency priority, invalid inputs, traffic history and API integration.
Project Objective
Developed as a first-semester Programming in C project, PHASE applies functions, loops, arrays, strings, structures and pointers to a practical traffic-management problem. The C engine uses fixed-size arrays without dynamic memory allocation or file handling.
PHASE is an educational simulation using user-entered counts and illustrative animations. It does not connect to traffic sensors, control real signals or model real-world signal clearance intervals.
Deployment
Deploy as a Render Web Service using the included Dockerfile. See START_HERE.md for instructions.
