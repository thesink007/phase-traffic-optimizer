# 🚦 PHASE — Adaptive 4-Way Traffic Signal Optimizer

**A C-powered traffic signal simulation with an interactive smart-city dashboard.**

PHASE helps demonstrate how a four-way intersection can adjust signal timings to traffic volume instead of giving every road the same green time. It also supports a simulated emergency priority phase and a three-slot traffic log.

> **Educational model:** PHASE uses user-entered traffic counts and illustrative vehicle animations. It does not connect to road sensors or control real traffic signals.

![PHASE dashboard preview](assets/dashboard-preview.png)

## ✨ Features

- **Live intersection visualisation:** Four-way road map, sample moving cars and green/red signals.
- **Adaptive timing:** Allocates a 120-second cycle using vehicle counts, with at least 10 seconds per direction.
- **Emergency priority:** Assigns 60 seconds to a selected emergency approach, then allocates the remaining time to other roads.
- **Traffic presets:** Rush hour, balanced traffic and late night.
- **Signal analytics:** Compare each adaptive green time against a fixed 30-second baseline.
- **Traffic history:** Store Morning, Afternoon and Evening counts in a fixed 4 × 3 array for the current browser session.

## 🛠 Tech Stack

| Layer | Technology |
| --- | --- |
| Signal calculation | **C** — structures, pointers, arrays, strings, functions, loops |
| Web server | **Node.js** — built-in HTTP and child-process APIs |
| Interface | **HTML, CSS, JavaScript** — animated Canvas map |
| Hosting | **Docker / Render** |

## ⚙️ Architecture

```text
Website (inputs and animation)
            ↓
       Node.js API
            ↓
   simulation.c compiled
            ↓
      4 lane timings
            ↓
Website (map + analytics)
```

The C program performs the timing calculations. JavaScript only displays the returned plan and animates representative vehicles.

## 📂 Project Structure

```text
PHASE_Traffic_Simulator/
├── simulation.c           # C signal timing engine
├── server.js              # Website and C integration
├── public/
│   ├── index.html         # Dashboard
│   ├── styles.css         # UI styling
│   └── app.js             # Controls and animated map
├── Dockerfile             # Builds C when deployed
├── tests/check.js         # Basic engine and API tests
├── START_HERE.md          # Beginner setup and deployment
└── PRESENTATION_GUIDE.md  # CCA and viva explanation
```

## ▶️ Run Locally

Install **Node.js** and a C compiler (GCC or Clang). Open a terminal in the extracted folder:

```bash
gcc -std=c11 -Wall -Wextra -pedantic simulation.c -o simulation
node server.js
```

Open **http://localhost:3000**.

Windows with GCC: compile with `-o simulation.exe` instead. No npm installation or database is required.

**Test the C program on its own:** run `./simulation`, then enter four vehicle counts, the emergency name (`None`, `North`, `South`, `East` or `West`), and twelve traffic-history values. See `PRESENTATION_GUIDE.md` for an example.

## 🌐 Deploy to Render

1. Upload this folder's **contents** to a new GitHub repository (keep `public/` intact; don't upload the compiled `simulation` file).
2. In Render choose **New → Web Service**, connect the repository, and select **Docker**.
3. Choose a suitable region and instance type, leave the root directory blank, and deploy.
4. Render compiles the C program from the included `Dockerfile` and starts the Node server.

**Live demo:** Add your real Render URL here after deployment.

## 🧪 Testing

```bash
node tests/check.js
```

The tests exercise normal, emergency, no-traffic, boundary and invalid inputs, and verify that the total green allocation remains exactly **120 seconds**.

## 🎓 Project Objective

Demonstrate practical use of **Modules 1–5 of Programming in C** through a clear real-world traffic-management example. This is a deterministic academic simulator, not a trained AI model or an approved real-world traffic controller.
