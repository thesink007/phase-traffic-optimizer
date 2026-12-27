/* PHASE UI: the C response supplies timings, queue states and analytics.
   The browser only sends inputs, displays results and animates the map. */
'use strict';
const names = ['North', 'South', 'East', 'West'];
const colors = ['#aa543a', '#86713b', '#55768b', '#806483'];
const slots = ['Morning', 'Afternoon', 'Evening'];
const presets = {rush: {counts:[80,4,55,2], arrivals:[18,2,14,1]}, balanced: {counts:[40,40,40,40], arrivals:[12,12,12,12]}, quiet: {counts:[6,2,3,5], arrivals:[2,1,2,1]}};
const $ = id => document.getElementById(id);
const state = {counts: [...presets.rush.counts], arrivals: [...presets.rush.arrivals], cycles:5, history: Array.from({length:4}, () => [-1,-1,-1]),
  emergency: 'None', plan: null, clock: 0, playing: false, speed: 10, slot: 0, request: 0};
const canvas = $('junctionCanvas'), ctx = canvas.getContext('2d');
const W = 900, H = 610;
const dpi = Math.min(devicePixelRatio || 1, 2);
canvas.width = W * dpi; canvas.height = H * dpi;
ctx.scale(dpi, dpi);
const map = new Image(); map.src = '/junction.png';
let toastTimer, requestTimer;
function toast(message, error = false) {
  $('toast').textContent = message;
  $('toast').className = 'toast show' + (error ? ' error' : '');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('toast').className = 'toast', 3500);
}
function syncInputs() {
  state.counts.forEach((n,i) => { $('count'+i).value = n; $('range'+i).value = Math.min(200,n); });
  state.arrivals.forEach((n,i)=>$('arrival'+i).value=n);
  document.querySelectorAll('[data-scenario]').forEach(btn => btn.classList.toggle('active',
    presets[btn.dataset.scenario].counts.every((n,i) => n === state.counts[i]) && presets[btn.dataset.scenario].arrivals.every((n,i)=>n===state.arrivals[i])));
}
function stop() { state.playing = false; $('playLabel').textContent = 'Run simulation'; $('playIcon').textContent = '▶'; }
async function optimize(record = false) {
  clearTimeout(requestTimer);
  stop();
  const req = ++state.request;
  const recordSlot = record ? state.slot : -1;
  $('optimizeButton').disabled = true;
  $('engineMessage').textContent = 'Running C optimizer…';
  try {
    const res = await fetch('/api/optimize', {method:'POST', headers:{'Content-Type':'application/json'},
      body:JSON.stringify({counts:state.counts, arrivals:state.arrivals, cycles:state.cycles, emergency:state.emergency, history:state.history, recordSlot})});
    const plan = await res.json();
    if (!res.ok) throw Error(plan.error);
    if (req !== state.request) return;
    displayedSecond = -1; displayedCycle = -1;
    state.plan = plan; state.history = plan.history; state.clock = 0; stop();
    $('engineStatus').textContent = 'C engine connected';
    $('engineMessage').textContent = 'Multi-cycle timing, arrivals and queue analysis calculated in C.';
    render();
    if (record) toast(slots[recordSlot] + ' snapshot recorded in C.');
  } catch (error) {
    if (req !== state.request) return;
    $('engineStatus').textContent = 'C engine unavailable';
    $('engineMessage').textContent = 'Check the server and compile the C engine.';
    toast(error.message, true);
  } finally { if (req === state.request) $('optimizeButton').disabled = false; }
}
function cell(value) { return `<td>${value}</td>`; }
function row(values) { return `<tr>${values.map(cell).join('')}</tr>`; }
function renderHistory() {
  const p = state.plan;
  if (!p) return;
  $('historyBody').innerHTML = p.history.map((r,i) => `<tr><td>${names[i]}</td>${r.map((n,s) =>
    `<td class="${s===state.slot?'current-slot':''}">${n===-1?'—':n}</td>`).join('')}</tr>`).join('');
  $('historyTotals').innerHTML = row(['Total', ...p.slotTotals.map(n=>n===-1?'—':n)]);
  $('peakSlot').textContent = p.busiestSlot < 0 ? 'No snapshots yet' : 'Busiest recorded slot: ' + slots[p.busiestSlot];
}
function formatTime(s) { return `${String(Math.floor(s/60)).padStart(2,'0')}:${String(s%60).padStart(2,'0')}`; }
function showDifference(id,n,better,suffix) {
  const el=$(id);
  el.textContent=(n>0?'+':'')+n+suffix;
  el.className=n===0?'':better?'better':'worse';
}
function renderComparison(p) {
  const metrics = [['Vehicles served','served'],['Vehicles remaining','remaining'],['Mean queued time (s)','averageWait'],['Unused green time (s)','unusedGreen']];
  $('comparisonBody').innerHTML = metrics.map(([label,key])=>row([label,p.adaptive[key],p.fixed[key]])).join('');
  const served=p.adaptive.served-p.fixed.served;
  const wait=Number((p.adaptive.averageWait-p.fixed.averageWait).toFixed(2));
  showDifference('servedDelta',served,served>0,' vehicles');
  showDifference('waitDelta',wait,wait<0,'s');
  $('servedDeltaNote').textContent=p.fixed.served ? `${(served/p.fixed.served*100).toFixed(1)}% vs fixed baseline` : 'Fixed baseline served zero vehicles';
  $('waitDeltaNote').textContent=wait<0?'Less accumulated waiting':wait>0?'More accumulated waiting':'Same accumulated waiting';
  $('totalDemand').textContent=p.totalDemand;
  $('comparisonDuration').textContent=`${p.cycles} ${p.cycles===1?'CYCLE':'CYCLES'} · ${p.duration}s`;
  const max=Math.max(1,p.adaptive.served,p.fixed.served);
  $('cycleComparison').innerHTML=p.comparisons.map((c,i)=>`<div class="cycle-chart-row"><span>Cycle ${i+1}</span><div>${[[c.adaptiveServed,''],[c.fixedServed,'fixed']].map(([v,cls])=>`<div class="cycle-bar ${cls}"><div><i style="width:${v/max*100}%"></i></div><b>${v}</b></div>`).join('')}</div></div>`).join('');
}
function render() {
  const p=state.plan, busiest=p.lanes[p.busiestLane];
  $('statVehicles').textContent=p.totalVehicles;
  $('statBusiest').textContent=busiest.name;
  $('statBusiestDesc').textContent=`${busiest.vehicles} vehicles initially`;
  $('allocatedTotal').textContent=p.cycleSeconds;
  $('durationLabel').textContent=' / '+formatTime(p.duration);
  $('seek').max=p.duration;
  renderComparison(p); renderHistory(); renderHUD();
}
function renderHUD() {
  const p=state.plan;
  if (!p) return;
  const second=Math.min(p.duration,Math.floor(state.clock)), sample=p.timeline[second];
  const cycle=Math.min(p.cycles-1,Math.floor(second/p.cycleSeconds));
  const phases=p.schedules[cycle];
  const phase=phases.find(ph=>ph.index===sample.active);
  const priority=p.emergencyIndex>=0 && cycle===0 && second<p.duration;
  $('statMode').textContent=priority?'Priority':'Adaptive';
  $('statModeDesc').textContent=priority?names[p.emergencyIndex]+' emergency lane':'Queue and arrival based';
  $('priorityBadge').textContent=p.emergencyIndex<0?'OFF':priority?'ACTIVE':'COMPLETE';
  $('priorityBadge').classList.toggle('on',priority);
  $('currentCycle').textContent=`Cycle ${cycle+1} / ${p.cycles}`;
  $('activeLane').textContent=phase?names[phase.index]:'Complete';
  $('activeLane').style.color=phase?colors[phase.index]:'#3c815e';
  $('phaseBulb').style.background=phase?'#3c815e':'#b7b0a3';
  $('phaseTimeLeft').textContent=phase?`${Math.ceil(phase.start+phase.seconds-state.clock)} sec remaining`:'Simulation finished';
  $('elapsedTime').textContent=formatTime(second);
  $('seek').value=second;
  $('phaseTrack').setAttribute('aria-valuenow',Math.min(p.cycleSeconds,second-cycle*p.cycleSeconds));
  if(displayedCycle!==cycle){
    displayedCycle=cycle;
    $('allocationCycle').textContent=`Cycle ${cycle+1} of ${p.cycles}`;
    $('timingBars').innerHTML=p.lanes.map((l,i)=>{const g=phases.find(ph=>ph.index===i).seconds;return `<div class="timing-row"><strong>${l.name}</strong><div><div class="adaptive-track"><div style="background:${colors[i]};width:${g/90*100}%"></div></div><div class="fixed-track"><div></div></div></div><strong>${g}s</strong></div>`;}).join('');
    $('phaseTrack').innerHTML=phases.map(ph=>`<div class="track-part" style="width:${ph.seconds/p.cycleSeconds*100}%"><div class="track-fill" style="background:${colors[ph.index]}"></div></div>`).join('');
  }
  document.querySelectorAll('.track-fill').forEach((el,i)=>{const ph=phases[i];el.style.width=`${Math.max(0,Math.min(100,(state.clock-ph.start)/ph.seconds*100))}%`;});
  $('queueBody').innerHTML=p.lanes.map((l,i)=>row([l.name,['Light','Moderate','Heavy'][l.congestion],sample.queues[i],p.adaptive.perLane[i].served,p.adaptive.perLane[i].remaining])).join('');
}
/* The unchanging map is a pre-rendered illustration. Only the sample cars
   and lamps are painted each frame, reducing unnecessary rendering work. */
const approaches = [
  [402,175,0,-37,Math.PI/2,5,496,185], [497,438,0,37,-Math.PI/2,5,402,430],
  [574,263,39,0,Math.PI,7,576,357], [326,344,-39,0,0,7,324,254]
];
function rect(x,y,w,h,color,r=0) {
  ctx.fillStyle=color; ctx.beginPath(); ctx.roundRect(x,y,w,h,r); ctx.fill();
}
function car(x,y,angle,color,ambulance=false) {
  ctx.save(); ctx.translate(x,y); ctx.rotate(angle);
  rect(-15,-8,30,16,'#35342e',5); rect(-13,-7,26,14,ambulance?'#fff9ed':color,4);
  rect(-3,-5,9,10,'#e4dfd4',2); rect(-11,-5,5,10,'#d8d0c0',2);
  if(ambulance){rect(-3,-1,7,2,'#b64945');rect(-1,-3,3,6,'#b64945');}
  ctx.restore();
}
function draw() {
  if (!map.complete || !map.naturalWidth) return;
  ctx.drawImage(map,0,0,W,H);
  const p=state.plan;
  if (!p) return;
  const sample=p.timeline[Math.min(p.duration,Math.floor(state.clock))];
  approaches.forEach(([x,y,dx,dy,angle,max,lx,ly],i)=>{
    const green=sample.active===i, count=sample.queues[i];
    for(let j=0;j<Math.min(max,Math.ceil(count/24));j++) car(x+dx*j,y+dy*j,angle,colors[i]);
    if(green && count>0){
      const progress=(state.clock%7)/7;
      car(i===2?935-progress*975:i===3?-35+progress*975:x,i===0?-35+progress*680:i===1?645-progress*680:y,angle,colors[i],p.emergencyIndex===i && state.clock<p.cycleSeconds);
    }
    rect(lx-13,ly-18,26,38,'#34352e',7);
    ctx.beginPath();ctx.fillStyle=green?'#70d68d':'#f27568';ctx.arc(lx,ly-5,7,0,Math.PI*2);ctx.fill();
    if(p.emergencyIndex===i && state.clock<p.cycleSeconds){ctx.fillStyle='#ffd3cc';ctx.font='bold 12px Arial';ctx.fillText('+',lx-4,ly+15);}
  });
  const labels=[[450,94],[450,521],[785,354],[115,251]];
  labels.forEach(([x,y],i)=>{
    rect(x-58,y-13,116,26,'#35342f',6);rect(x-51,y-4,5,8,colors[i],2);
    ctx.fillStyle='#f8f2e7';ctx.font='bold 11px Arial';ctx.fillText(names[i].toUpperCase(),x-40,y+4);
    ctx.textAlign='right';ctx.fillText(sample.queues[i],x+48,y+4);ctx.textAlign='left';
  });
}
let last=performance.now(), displayedSecond=-1, displayedCycle=-1;
function frame(now){
  if(state.playing && state.plan){
    state.clock=Math.min(state.plan.duration,state.clock+Math.min((now-last)/1000,.15)*state.speed);
    if(state.clock===state.plan.duration){stop();$('playLabel').textContent='Run again';toast('Simulation complete. Compare the C-calculated results.');}
    if(Math.floor(state.clock)!==displayedSecond){displayedSecond=Math.floor(state.clock);renderHUD();}
  }
  last=now;draw();requestAnimationFrame(frame);
}
for(let i=0;i<4;i++){
  function change(value){state.counts[i]=Math.max(0,Math.min(999,Math.round(Number(value)||0)));syncInputs();clearTimeout(requestTimer);requestTimer=setTimeout(()=>optimize(),160);}
  $('arrival'+i).addEventListener('change',e=>{state.arrivals[i]=Math.max(0,Math.min(60,Math.round(Number(e.target.value)||0)));syncInputs();optimize();});
  $('range'+i).addEventListener('input',e=>change(e.target.value));$('count'+i).addEventListener('change',e=>change(e.target.value));
}
document.querySelectorAll('[data-scenario]').forEach(b=>b.onclick=()=>{state.counts=[...presets[b.dataset.scenario].counts];state.arrivals=[...presets[b.dataset.scenario].arrivals];syncInputs();optimize();});
$('emergencySelect').onchange=e=>{state.emergency=e.target.value;optimize();};
$('optimizeButton').onclick=()=>optimize();
$('recordButton').onclick=()=>optimize(true);
$('slotSelect').onchange=e=>{state.slot=+e.target.value;renderHistory();};
$('cyclesSelect').onchange=e=>{state.cycles=+e.target.value;optimize();};
$('seek').oninput=e=>{if(state.plan){stop();state.clock=+e.target.value;renderHUD();}};
$('speedSelect').onchange=e=>state.speed=+e.target.value;
$('playButton').onclick=()=>{if(!state.plan)return;if(state.clock>=state.plan.duration){state.clock=0;renderHUD();}state.playing=!state.playing;$('playLabel').textContent=state.playing?'Pause simulation':'Resume simulation';$('playIcon').textContent=state.playing?'Ⅱ':'▶';};
$('resetButton').onclick=()=>{stop();state.clock=0;renderHUD();};
syncInputs();optimize();requestAnimationFrame(frame);
