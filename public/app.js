/*
 * PHASE dashboard
 * The C program decides all signal durations. This JavaScript file only
 * sends inputs, renders the results and animates a representative junction.
 */
'use strict';

const NAMES = ['North', 'South', 'East', 'West'];
const COLORS = ['#aa543a', '#86713b', '#55768b', '#806483'];
const PHASE_ORDER = [0, 2, 1, 3]; // North, East, South, West
const PRESETS = {
  rush: [82, 24, 68, 31],
  balanced: [40, 40, 40, 40],
  quiet: [6, 2, 3, 5]
};

const state = {
  counts: [...PRESETS.rush],
  history: Array.from({ length: 4 }, () => [0, 0, 0]),
  emergency: 'None',
  plan: null,
  clock: 0,
  playing: false,
  speed: 2,
  slot: 0,
  pending: 0
};
const $ = id => document.getElementById(id);
const canvas = $('junctionCanvas');
const ctx = canvas.getContext('2d');
let toastTimer;
let requestTimer;
let lastFrame = performance.now();

function toast(message, error = false) {
  const el = $('toast');
  el.textContent = message;
  el.className = 'toast show' + (error ? ' error' : '');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.className = 'toast'; }, 3500);
}
function safeInt(n) { return Math.max(0, Math.min(999, Number.isFinite(Number(n)) ? Math.round(Number(n)) : 0)); }
function showInputs() {
  state.counts.forEach((value, i) => {
    $('count' + i).value = value;
    $('range' + i).value = Math.min(200, value);
  });
}
function updatePresetState() {
  document.querySelectorAll('[data-scenario]').forEach(btn => {
    const preset = PRESETS[btn.dataset.scenario];
    btn.classList.toggle('active', preset.every((n, i) => n === state.counts[i]));
  });
}
function scheduleOptimize() {
  clearTimeout(requestTimer);
  requestTimer = setTimeout(() => optimize(false, false), 160);
}

async function optimize(record = false, notify = true) {
  clearTimeout(requestTimer);
  const proposedHistory = state.history.map(row => [...row]);
  if (record) {
    state.counts.forEach((n, i) => { proposedHistory[i][state.slot] = n; });
  }
  const reqNo = ++state.pending;
  const button = $('optimizeButton');
  button.disabled = true;
  $('engineMessage').textContent = 'Running the C signal optimizer…';
  try {
    const response = await fetch('/api/optimize', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ counts: state.counts, emergency: state.emergency, history: proposedHistory })
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Could not calculate signal durations');
    if (reqNo !== state.pending) return;
    state.plan = result;
    state.history = result.history;
    state.clock = 0;
    state.playing = false;
    $('playLabel').textContent = 'Run simulation';
    $('playIcon').textContent = '▶';
    $('engineMessage').textContent = 'Calculated in C · Total cycle: 120 seconds.';
    $('engineStatus').textContent = 'C engine connected';
    renderPlan();
    if (record) toast('Traffic counts recorded to ' + ['Morning', 'Afternoon', 'Evening'][state.slot] + '.');
    else if (notify) toast('Signal timings recalculated by the C engine.');
  } catch (err) {
    if (reqNo !== state.pending) return;
    $('engineMessage').textContent = 'Engine error — check the terminal.';
    $('engineStatus').textContent = 'C engine unavailable';
    toast(err.message, true);
  } finally {
    if (reqNo === state.pending) button.disabled = false;
  }
}

function phaseEntries() {
  if (!state.plan) return [];
  const order = [...PHASE_ORDER];
  const emergencyIndex = state.plan.emergencyIndex;
  if (emergencyIndex >= 0) {
    order.splice(order.indexOf(emergencyIndex), 1);
    order.unshift(emergencyIndex);
  }
  return order.map(i => ({ index: i, seconds: state.plan.lanes[i].greenTime, color: COLORS[i] }));
}
function phaseAt(sec) {
  const phases = phaseEntries();
  let start = 0;
  for (let p = 0; p < phases.length; p++) {
    const phase = phases[p];
    if (sec < start + phase.seconds || p === phases.length - 1) {
      return { ...phase, step: p, elapsed: Math.min(phase.seconds, sec - start), remaining: Math.max(0, phase.seconds - (sec - start)) };
    }
    start += phase.seconds;
  }
  return { index: 0, seconds: 30, step: 0, elapsed: 0, remaining: 30, color: COLORS[0] };
}
function formatClock(sec) {
  const n = Math.max(0, Math.floor(sec));
  return String(Math.floor(n / 60)).padStart(2, '0') + ':' + String(n % 60).padStart(2, '0');
}
function renderPlan() {
  const plan = state.plan;
  if (!plan) return;
  $('statVehicles').textContent = plan.totalVehicles;
  let busiest = 0;
  for (let i = 1; i < 4; i++) {
    if (plan.lanes[i].vehicles > plan.lanes[busiest].vehicles) busiest = i;
  }
  $('statBusiest').textContent = NAMES[busiest];
  $('statBusiestDesc').textContent = plan.lanes[busiest].vehicles + ' vehicles · ' + plan.lanes[busiest].greenTime + ' sec green';
  $('statMode').textContent = plan.emergencyIndex >= 0 ? 'Priority' : 'Adaptive';
  $('statModeDesc').textContent = plan.emergencyIndex >= 0 ? NAMES[plan.emergencyIndex] + ' emergency lane' : 'Vehicle-based allocation';
  $('priorityBadge').textContent = plan.emergencyIndex >= 0 ? 'ACTIVE' : 'OFF';
  $('priorityBadge').classList.toggle('on', plan.emergencyIndex >= 0);
  $('allocatedTotal').textContent = plan.lanes.reduce((sum, lane) => sum + lane.greenTime, 0);
  $('timingBars').innerHTML = plan.lanes.map((lane, i) => `
    <div class="timing-row"><div class="timing-name"><span class="direction-mark ${lane.name.toLowerCase()}">${lane.name[0]}</span>${lane.name}</div>
    <div class="timing-graphic"><div class="adaptive-track"><div class="adaptive-fill" style="--fill:${COLORS[i]};width:${(lane.greenTime / 90) * 100}%"></div></div>
    <div class="fixed-track"><div class="fixed-fill"></div></div></div><div class="timing-seconds">${lane.greenTime}<small> s</small></div></div>
  `).join('');
  const entries = phaseEntries();
  $('phaseTrack').innerHTML = entries.map((phase, i) => `<div class="track-part" style="width:${phase.seconds / 120 * 100}%;--phase-color:${phase.color}"><div class="track-fill" id="trackFill${i}" style="width:0%"></div></div>`).join('');
  renderHistory();
  renderHUD();
}
function renderHistory() {
  $('historyBody').innerHTML = state.history.map((row, i) => `<tr><td><span><i class="legend-circle" style="background:${COLORS[i]}"></i>${NAMES[i]}</span></td>${row.map((n, slot) => `<td class="${slot === state.slot ? 'current-slot' : ''}">${n === 0 ? '—' : n}</td>`).join('')}</tr>`).join('');
}
function renderHUD() {
  if (!state.plan) return;
  const phase = phaseAt(state.clock);
  $('activeLane').textContent = NAMES[phase.index];
  $('activeLane').style.color = phase.color;
  $('phaseTimeLeft').textContent = Math.ceil(phase.remaining) + ' sec remaining';
  $('elapsedTime').textContent = formatClock(state.clock);
  $('phaseBulb').style.background = '#3c815e';
  $('phaseTrack').setAttribute('aria-valuenow', String(Math.floor(state.clock)));
  phaseEntries().forEach((entry, i) => {
    const part = $('trackFill' + i);
    if (!part) return;
    let percentage = 0;
    if (i < phase.step) percentage = 100;
    else if (i === phase.step) percentage = phase.elapsed / phase.seconds * 100;
    part.style.width = percentage + '%';
  });
}

/* ----------------- Canvas visualization ----------------- */
const W = 900, H = 610, CX = 450, CY = 305;
const dpi = Math.min(window.devicePixelRatio || 1, 2);
canvas.width = Math.round(W * dpi);
canvas.height = Math.round(H * dpi);
ctx.setTransform(dpi, 0, 0, dpi, 0, 0);

function rect(x, y, w, h, color, r = 0) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();
}
function line(x1, y1, x2, y2, color, width = 1, dash = []) {
  ctx.beginPath(); ctx.strokeStyle = color; ctx.lineWidth = width; ctx.setLineDash(dash);
  ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); ctx.setLineDash([]);
}
function mapText(t, x, y, color = '#68645c', size = 10, weight = 700, align = 'left') {
  ctx.fillStyle = color; ctx.font = weight + ' ' + size + 'px Helvetica Neue, Arial, sans-serif'; ctx.textAlign = align;
  ctx.fillText(t, x, y); ctx.textAlign = 'left';
}
function buildingBlock(x, y, bw, bh, seed) {
  const fill = seed % 4 === 0 ? '#cfb9a2' : seed % 3 === 0 ? '#c5c0b0' : '#d9ccba';
  rect(x + 3, y + 6, bw, bh, '#b9b2a3', 3);
  rect(x, y, bw, bh, fill, 3);
  line(x + 5, y + 6, x + bw - 5, y + 6, '#f4eadc', 1);
  if (seed % 3 === 0) {
    rect(x + bw * .18, y + bh * .27, bw * .38, bh * .35, '#b9a994', 2);
    rect(x + bw * .61, y + bh * .27, bw * .17, bh * .35, '#b0a18f', 2);
  } else {
    rect(x + bw * .18, y + bh * .25, bw * .62, bh * .45, '#c1b39f', 2);
  }
}
function district(x, y, width, height, seed) {
  rect(x, y, width, height, '#e3ddce', 5);
  for (let gy = y + 10, row = 0; gy + 26 < y + height; gy += 54, row++) {
    for (let gx = x + 13, col = 0; gx + 32 < x + width; gx += 66, col++) {
      let type = (row * 13 + col * 17 + seed) % 13;
      if (type === 0 || type === 7) {
        rect(gx - 2, gy - 2, 51, 39, '#cbd4b9', 6);
        for (let k = 0; k < 3; k++) {
          const tx = gx + 7 + k * 14; const ty = gy + 11 + (k % 2) * 10;
          ctx.beginPath();ctx.fillStyle='#82966e';ctx.arc(tx, ty, 5.5, 0, Math.PI * 2);ctx.fill();
          ctx.beginPath();ctx.fillStyle='#b0bd8f';ctx.arc(tx - 1,ty - 1,2.2,0,Math.PI*2);ctx.fill();
        }
      } else buildingBlock(gx, gy, 48 + (type % 3), 35, type);
    }
  }
}
function drawBackdrop() {
  rect(0, 0, W, H, '#ede8dd');
  for (let x = 0; x < W; x += 24) line(x, 0, x, H, '#ded8cc', .5);
  for (let y = 0; y < H; y += 24) line(0, y, W, y, '#ded8cc', .5);
  district(21, 24, 327, 175, 3);
  district(552, 24, 327, 175, 8);
  district(21, 412, 327, 176, 10);
  district(552, 412, 327, 176, 5);
  // Roads, with soft edges and faint center details.
  rect(353, 0, 194, H, '#bcb7ab');
  rect(0, 208, W, 194, '#bcb7ab');
  rect(361, 0, 178, H, '#53554f');
  rect(0, 216, W, 178, '#53554f');
  rect(356, 0, 5, H, '#a4a194'); rect(539, 0, 5, H, '#a4a194');
  rect(0, 211, W, 5, '#a4a194'); rect(0, 394, W, 5, '#a4a194');
  // Road lane separations, stopped at the central square.
  line(450, 0, 450, 207, '#c6b28c', 2, [13, 14]);
  line(450, 404, 450, H, '#c6b28c', 2, [13, 14]);
  line(0, 305, 351, 305, '#c6b28c', 2, [13, 14]);
  line(550, 305, W, 305, '#c6b28c', 2, [13, 14]);
  // Guidance lines inside the intersection.
  rect(360, 216, 180, 178, '#585952');
  line(361, 216, 539, 394, '#85877e', .7, [6, 14]);
  line(539, 216, 361, 394, '#85877e', .7, [6, 14]);
  line(450, 216, 450, 394, '#85877e', .9, [4, 10]);
  line(360, 305, 540, 305, '#85877e', .9, [4, 10]);
  // Four zebra crossings.
  for (let k = 0; k < 10; k++) {
    rect(369 + k * 17, 192, 10, 13, '#e3dfd4');
    rect(369 + k * 17, 405, 10, 13, '#e3dfd4');
    rect(337, 223 + k * 17, 12, 9, '#e3dfd4');
    rect(551, 223 + k * 17, 12, 9, '#e3dfd4');
  }
  // Stop lines.
  line(360, 188, 450, 188, '#fff8e9', 2);
  line(450, 421, 540, 421, '#fff8e9', 2);
  line(331, 305, 331, 394, '#fff8e9', 2);
  line(566, 215, 566, 305, '#fff8e9', 2);
  // North orientation marker.
  mapText('N', 868, 42, '#544c42', 15, 800, 'center');
  line(868, 55, 868, 77, '#8b6652', 2);
  line(868, 55, 862, 63, '#8b6652', 2);line(868,55,874,63,'#8b6652',2);
}
function light(x, y, active, isPriority = false) {
  ctx.save();
  ctx.shadowBlur = active ? 23 : 9;
  ctx.shadowColor = active ? '#77c78c' : '#ea8078';
  rect(x - 13, y - 18, 26, 41, '#34352e', 7);
  ctx.beginPath();ctx.fillStyle=active?'#70d68d':'#f27568';ctx.arc(x,y-5,6,0,Math.PI*2);ctx.fill();
  ctx.restore();
  ctx.beginPath();ctx.strokeStyle=active?'#62956d':'#a75148';ctx.lineWidth=2;ctx.arc(x,y-5,10,0,Math.PI*2);ctx.stroke();
  if (isPriority) {mapText('+',x,y+16,'#ffd3cc',12,800,'center');}
}
function vehicle(x, y, angle, color, ambulance = false, opacity = 1) {
  ctx.save(); ctx.translate(x,y);ctx.rotate(angle);ctx.globalAlpha=opacity;
  ctx.shadowColor='#000000';ctx.shadowBlur=7;ctx.shadowOffsetY=3;
  rect(-14,-8,28,16,'#363630',5);
  ctx.shadowBlur=0;ctx.shadowOffsetY=0;
  rect(-13,-7,26,14,ambulance?'#fff9ed':color,4);
  rect(-3,-5,9,10,ambulance?'#9fb7bd':'#ece6da',2);
  rect(-10,-5,5,10,ambulance?'#dce4e2':'#e7dfd0',2);
  rect(12,-5,2,3,'#fff4c5',1);rect(12,2,2,3,'#fff4c5',1);
  rect(-14,-5,2,3,'#e8746b',1);rect(-14,2,2,3,'#e8746b',1);
  if (ambulance) {rect(-2,-2,5,4,'#b94940',1);rect(-.5,-3.8,2,8,'#b94940',1);}
  ctx.restore();
}
function roadLabel(x, y, name, count, color) {
  rect(x - 56,y - 12,112,25,'#35342fec',6);
  ctx.strokeStyle='#a7a196';ctx.lineWidth=.8;ctx.strokeRect(x-55,y-11,110,23);
  rect(x - 50,y - 4,5,8,color,2);
  mapText(name, x - 40,y+3,'#f8f2e7',10,800);
  mapText(String(count),x+45,y+3,'#fff9ee',11,800,'right');
}
function drawTraffic(time) {
  if (!state.plan) return;
  const phase = phaseAt(time);
  const cars = state.plan.lanes;
  const def = [
    { x: 402, y: 175, dx: 0, dy: -37, rotation: Math.PI/2, max: 5 },
    { x: 497, y: 438, dx: 0, dy: 37, rotation: -Math.PI/2, max: 5 },
    { x: 574, y: 263, dx: 39, dy: 0, rotation: Math.PI, max: 7 },
    { x: 326, y: 344, dx: -39, dy: 0, rotation: 0, max: 7 }
  ];
  cars.forEach((lane, i) => {
    const spot = def[i];
    const active = phase.index === i;
    const waiting = Math.min(spot.max, Math.ceil(lane.vehicles / 24));
    const visible = Math.max(0, waiting - (active ? 1 : 0));
    for (let j = 0; j < visible; j++) {
      const x = spot.x + spot.dx * j;
      const y = spot.y + spot.dy * j;
      if (x>9 && x<890 && y>5 && y<605) vehicle(x,y,spot.rotation,COLORS[i],false,.84);
    }
    if (active && lane.vehicles > 0) {
      const numMoving = Math.min(4, Math.max(1,Math.round(lane.vehicles/36)));
      for (let k = 0; k < numMoving; k++) {
        const progress = ((phase.elapsed / 7 + k / numMoving) % 1);
        const x = i===2 ? 935-progress*975 : i===3 ? -35+progress*975 : spot.x;
        const y = i===0 ? -35+progress*680 : i===1 ? 645-progress*680 : spot.y;
        if (x>8 && x<890 && y>6 && y<604) {
          const ambulance = i === state.plan.emergencyIndex && k === 0;
          vehicle(x,y,spot.rotation,COLORS[i],ambulance,.96);
        }
      }
    }
  });
  // Signals correspond exactly to the one active C-calculated phase.
  light(496,185,phase.index===0, state.plan.emergencyIndex===0);
  light(402,430,phase.index===1, state.plan.emergencyIndex===1);
  light(576,357,phase.index===2, state.plan.emergencyIndex===2);
  light(324,254,phase.index===3, state.plan.emergencyIndex===3);
  roadLabel(450,94,'NORTH',cars[0].vehicles,COLORS[0]);
  roadLabel(450,521,'SOUTH',cars[1].vehicles,COLORS[1]);
  roadLabel(115,251,'WEST',cars[3].vehicles,COLORS[3]);
  roadLabel(785,354,'EAST',cars[2].vehicles,COLORS[2]);
  mapText('CONTROLLED JUNCTION',450,312,'#d1c9bb',9,800,'center');
}
function drawMap(time) {
  ctx.save();
  ctx.setTransform(dpi,0,0,dpi,0,0);
  ctx.clearRect(0,0,W,H);
  drawBackdrop();
  if (state.plan) drawTraffic(time);
  ctx.restore();
}
function frame(now) {
  const dt = Math.min((now - lastFrame) / 1000, .15);
  lastFrame = now;
  if (state.playing && state.plan) {
    state.clock += dt * state.speed;
    if (state.clock >= state.plan.cycleSeconds) {
      state.clock = 0;
      toast('One full 120-second signal cycle completed.');
    }
    renderHUD();
  }
  drawMap(state.clock);
  requestAnimationFrame(frame);
}

/* ----------------- User interaction ----------------- */
for (let i = 0; i < 4; i++) {
  $('range' + i).addEventListener('input', event => {
    state.counts[i] = safeInt(event.target.value);
    showInputs(); updatePresetState(); scheduleOptimize();
  });
  $('count' + i).addEventListener('change', event => {
    state.counts[i] = safeInt(event.target.value);
    showInputs(); updatePresetState(); scheduleOptimize();
  });
}
document.querySelectorAll('[data-scenario]').forEach(button => {
  button.addEventListener('click', () => {
    state.counts = [...PRESETS[button.dataset.scenario]];
    showInputs(); updatePresetState(); optimize(false, false);
  });
});
$('emergencySelect').addEventListener('change', event => {
  state.emergency = event.target.value;
  optimize(false, true);
});
$('optimizeButton').addEventListener('click', () => optimize(false, true));
$('slotSelect').addEventListener('change', event => {
  state.slot = Number(event.target.value);
  renderHistory();
});
$('recordButton').addEventListener('click', () => optimize(true, false));
$('speedSelect').addEventListener('change', event => { state.speed = Number(event.target.value); });
$('playButton').addEventListener('click', () => {
  if (!state.plan) return toast('Waiting for the C engine.', true);
  state.playing = !state.playing;
  $('playLabel').textContent = state.playing ? 'Pause simulation' : 'Resume simulation';
  $('playIcon').textContent = state.playing ? 'Ⅱ' : '▶';
});
$('resetButton').addEventListener('click', () => {
  state.playing = false; state.clock = 0;
  $('playLabel').textContent = 'Run simulation';
  $('playIcon').textContent = '▶';
  renderHUD();
  toast('Timeline reset. Traffic counts are unchanged.');
});
showInputs();
updatePresetState();
optimize(false, false);
requestAnimationFrame(frame);
