# Start PHASE on your Mac — step by step

You can keep your existing EMBER project unchanged. PHASE is a **separate project**; open its extracted folder in Grok Build / Cursor.

## 1. Download and open

1. Extract `PHASE_Traffic_Simulator.zip`.
2. Open the `PHASE_Traffic_Simulator` folder in Grok Build / Cursor (**File → Open Folder**).
3. Open **Terminal → New Terminal**. Make sure `simulation.c` and `server.js` are visible in the editor's file list.

## 2. Check the prerequisites

Type the following into the **terminal** (not the AI chat panel):

```bash
node --version
gcc --version
```

If Node is missing, install the current LTS version from <https://nodejs.org/>. If GCC is missing on macOS, run `xcode-select --install` and complete Apple's installation.

## 3. Compile the C engine

```bash
gcc -std=c11 -Wall -Wextra -pedantic simulation.c -o simulation
```

No messages usually means compilation succeeded. Repeat this command whenever you edit `simulation.c`.

## 4. Launch the website

```bash
node server.js
```

Open **http://localhost:3000** in your browser. Keep the terminal open. Press **Control + C** to stop the server.

## 5. Try the interactive demo

1. Choose **Rush hour** and note the four calculated green times.
2. Press **Run simulation** and observe the intersection. Only one approach is green at a time.
3. Select **North approach** under **Emergency override**. North receives 60 seconds.
4. Change traffic counts; timings are recalculated in C.
5. Choose a time slot, then click **Record snapshot**. Repeat for the other slots to fill the 4 × 3 history matrix.
6. Switch to **Balanced** and compare with the 30-second fixed-timing baseline.

The car animation is illustrative. The vehicle counts are inputs you choose, not sensor data. The history lives in memory until the page reloads.

## 6. Upload to GitHub (if you want a public project)

Make a **new repository** such as `phase-traffic-simulator` so you do not overwrite your EMBER repository. Upload everything except the compiled `simulation` binary. GitHub should show:

```text
public/
Dockerfile
simulation.c
server.js
README.md
START_HERE.md
PRESENTATION_GUIDE.md
tests/
```

To make it public, go to your GitHub repository's **Settings → General → Danger Zone → Change repository visibility → Public**. Never upload passwords or private student data.

## 7. Deploy to Render

1. Open <https://dashboard.render.com>.
2. Click **New → Web Service** and connect your new GitHub repository.
3. Select **Language / Runtime: Docker** and **Branch: main**.
4. Leave **Root directory** blank, set **Dockerfile path: `./Dockerfile`**, and choose your desired region (Singapore is a reasonable choice from India when offered).
5. Choose **Free**, if available, and leave custom environment variables blank.
6. Click **Deploy Web Service**. Open the public `.onrender.com` URL when the service says **Live**.

The supplied `server.js` listens on `0.0.0.0` using `process.env.PORT`, as required by Render. Free services can go idle and need time to wake up.

## Troubleshooting

| What you see | Fix |
| --- | --- |
| `node: command not found` | Install Node.js LTS, then restart the terminal. |
| `gcc: command not found` | Install your platform's C compiler. |
| `C engine missing` | Compile `simulation.c` to `simulation` in this folder. |
| Browser page opens but calculations don't update | Check the terminal for server errors. |
| `EADDRINUSE` or port 3000 unavailable | Stop the other server using Control + C. |
| Render build fails | Check Dockerfile location and confirm it was committed. |
| Green timings don't change with counts | Remember that each approach has a minimum of 10 seconds. |

For a CCA presentation, read `PRESENTATION_GUIDE.md` and practise tracing one calculation by hand.
