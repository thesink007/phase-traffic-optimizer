<p align="center">
  <img src="assets/phase-banner.png" alt="PHASE — Adaptive Traffic Signal Optimizer" width="100%" />
</p>

# 🚦 PHASE 3.2

**A C-powered adaptive traffic signal optimizer with an interactive intersection simulator and a native terminal interface.**

![C](https://img.shields.io/badge/C-Simulation%20Engine-A74F34?style=flat-square&logo=c&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-Web%20Bridge-547A62?style=flat-square&logo=nodedotjs&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-Deployment-567482?style=flat-square&logo=docker&logoColor=white)

PHASE explores how demand-based timing affects queues at a four-way intersection. C computes the complete signal schedule, vehicle queues, waiting-time statistics and traffic history. The website visualizes those results, including a comparison across multiple signal cycles. The same C executable also offers a simple terminal menu for running simulations and recording traffic snapshots.

## 🖥️ Dashboard

![PHASE warm-theme dashboard with C-calculated traffic statistics](assets/dashboard-preview.png)

## ✨ Features

- 🚗 **Queue simulation** — per-second queues, adjustable arrivals and 1–10 cycles.
- ⏱️ **Adaptive timing** — demand-aware 120-second cycles; even green durations and a 10-second minimum.
- 🚑 **Emergency priority** — selected approach goes first with 60 seconds of green in the first cycle.
- 📊 **Fixed vs adaptive analysis** — served vehicles, remaining queues, accumulated waiting and cycle-by-cycle comparisons.
- 🗓️ **Traffic history** — morning, afternoon and evening snapshots and totals.
- 💻 **Terminal mode** — enter custom traffic, compare both methods and view traffic history without Node.js.

## 🛠️ Tech Stack

| Layer | Technology |
| --- | --- |
| Simulation and unit tests | C |
| Web bridge | Node.js |
| Interface | HTML, CSS, JavaScript and Canvas |
| Hosting | Docker and Render |

## ⚙️ Architecture

```mermaid
flowchart LR
    A[Web dashboard] --> B[Node.js]
    B --> C[C simulation engine]
    T[Terminal menu] --> C
    C --> R[Terminal report]
    C --> D[Schedules and queue statistics]
    D --> E[Web dashboard]
```

C reserves 10 seconds per approach and allocates remaining two-second service units according to forecast demand divided by allocated units plus one. Lanes with sufficient service capacity are skipped while unmet demand remains elsewhere. It recomputes allocation and prioritizes the largest current queue at each cycle boundary. Both methods receive identical, evenly spaced arrivals; the fixed baseline uses four 30-second phases without an emergency override.

## 📈 Example comparison

Choose **Uneven rush**, five cycles, and no emergency priority. Initial queues: 80, 4, 55, 2; arrivals per cycle: 18, 2, 14, 1 (North, South, East, West). Both methods receive identical arrivals over 600 simulated seconds.

| Metric | Adaptive | Fixed |
| --- | ---: | ---: |
| Vehicles served | 270 | 170 |
| Remaining vehicles | 46 | 146 |
| Mean queued time | 166.28 s | 252.80 s |
| Unused green time | 65 s | 265 s |

![Adaptive versus fixed timing comparison](assets/comparison-preview.png)

Results depend on demand and the model assumptions.

## 📂 Project Structure

```text
PHASE/
├── src/
│   ├── main.c             # Terminal menu and web input/output
│   ├── traffic.c          # Adaptive timing and queue simulation
│   └── traffic.h          # Structures and function declarations
├── public/                # Dashboard and map artwork
├── tests/                 # Native C and HTTP integration tests
├── assets/                # README graphics
├── server.js              # Web bridge
├── Dockerfile             # Render deployment
└── README.md
```

## 🚀 Run Locally

Compile with GCC or Clang from the project root on macOS or Linux:

```bash
gcc -std=c11 -Wall -Wextra -pedantic src/main.c src/traffic.c -o simulation
```

### Terminal mode

```bash
./simulation
```

Enter `1` to open the terminal menu, then `2` to run the default comparison. Option `1` in the menu accepts custom counts, arrivals, cycles and emergency settings. Options `3` and `4` record and display traffic snapshots in memory. Enter `0` to exit.

### Web dashboard

Requires Node.js 22 (recommended). No npm dependencies. After compiling the same C executable:

```bash
PORT=3001 node server.js
```

Open [localhost:3001](http://localhost:3001).

## 🧪 Testing

```bash
gcc -std=c11 -Wall -Wextra -pedantic tests/traffic_test.c src/traffic.c -o traffic_test
./traffic_test
node tests/check.js
```

Native tests cover 60 traffic/priority scenarios, including signal budget, queue conservation, service rate and history. Integration tests verify the Node/C bridge. Compile the application before running `node tests/check.js`.

## Deployment

The included Dockerfile builds the C engine and starts the Node.js server. To run with Docker:

```bash
docker build -t phase .
docker run --rm -p 3001:3000 phase
```

Open [localhost:3001](http://localhost:3001). For Render, create a Docker Web Service connected to the repository and use the included root-level `Dockerfile`. The server reads the `PORT` environment variable; no custom environment variables or npm install step are required.

## Model assumptions

> Simulation only; not a real-world traffic controller. Arrivals are synthetic and evenly spaced. One vehicle can leave every two green seconds. Mean queued time is accumulated vehicle-seconds divided by all vehicles introduced, including those still waiting at the end. It is not eventual journey waiting time. Adaptive timing is a heuristic and can perform worse than the fixed baseline. Real signals require clearance intervals, validated traffic data and safety engineering.
