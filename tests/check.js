/* Tests for the C timing engine and Node integration (no npm packages). */
'use strict';
const assert = require('node:assert/strict');
const { spawnSync, spawn } = require('node:child_process');
const path = require('node:path');
const root = path.join(__dirname, '..');
const executable = path.join(root, process.platform === 'win32' ? 'simulation.exe' : 'simulation');
const names = ['North', 'South', 'East', 'West'];

function runC(counts, emergency = 'None', history = Array.from({ length: 4 }, () => [0,0,0])) {
  const input = [...counts, emergency, ...history.flat()].join(' ') + '\n';
  return spawnSync(executable, [], { encoding: 'utf8', input, timeout: 3000 });
}
function readTimes(output) {
  const lines = output.trim().split(/\r?\n/);
  assert.equal(lines.length, 9);
  assert.ok(lines[0].startsWith('OK 120 '));
  return lines.slice(1,5).map((line,i)=>{
    const pieces = line.split(' ');
    assert.equal(pieces[0], names[i]);
    return {green:Number(pieces[2]),red:Number(pieces[3])};
  });
}
function check(counts, emergency = 'None') {
  const result = runC(counts, emergency);
  assert.equal(result.status, 0, result.stdout + result.stderr);
  const times = readTimes(result.stdout);
  assert.equal(times.reduce((sum,t)=>sum+t.green,0),120);
  for (const t of times) {
    assert.ok(t.green>=10);
    assert.equal(t.green+t.red,120);
  }
  if (emergency!=='None') assert.equal(times[names.indexOf(emergency)].green,60);
  return times.map(t=>t.green);
}
async function apiCheck() {
  const port = 34000 + process.pid % 15000;
  const child = spawn(process.execPath, ['server.js'], { cwd: root, env: {...process.env, PORT:String(port)}, stdio:'ignore' });
  const base = `http://127.0.0.1:${port}`;
  try {
    let ready = false;
    for (let i=0;i<60;i++) {
      await new Promise(resolve=>setTimeout(resolve,65));
      try { if ((await fetch(base)).status===200) { ready=true;break; } } catch (_) {}
    }
    assert.ok(ready, 'Node web server did not start');
    const history = [[1,2,3],[4,5,6],[7,8,9],[10,11,12]];
    const payload={counts:[82,24,68,31],emergency:'South',history};
    const response=await fetch(base+'/api/optimize',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
    assert.equal(response.status,200);
    const data=await response.json();
    assert.equal(data.totalVehicles,205);
    assert.equal(data.cycleSeconds,120);
    assert.equal(data.emergencyIndex,1);
    assert.equal(data.lanes[1].greenTime,60);
    assert.deepEqual(data.history,history);
    assert.equal(data.lanes.reduce((sum,l)=>sum+l.greenTime,0),120);
    const bad=await fetch(base+'/api/optimize',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...payload,counts:[-1,0,0,0]})});
    assert.equal(bad.status,400);
    const missing=await fetch(base+'/missing');
    assert.equal(missing.status,404);
  } finally { child.kill(); }
}
(async () => {
  assert.deepEqual(check([40,40,40,40]),[30,30,30,30]);
  assert.deepEqual(check([90,0,0,0]),[90,10,10,10]);
  assert.deepEqual(check([90,0,0,0],'North'),[60,20,20,20]);
  assert.deepEqual(check([0,0,0,0]),[30,30,30,30]);
  for (const emergency of ['None',...names]) {
    for (const counts of [[0,0,0,0],[1,2,3,4],[999,0,0,0],[0,999,15,15],[75,102,28,88],[999,999,999,999]]) check(counts,emergency);
  }
  for (let j=0;j<40;j++) check([j*23%1000,j*49%1000,j*17%1000,j*91%1000],j%5===0?'None':names[j%4]);
  for (const input of ['-1 0 0 0 None', '1000 0 0 0 None', '0 0 0 0 NoLane', 'X 0 0 0 None']) {
    const failed = spawnSync(executable, [], { encoding: 'utf8', input: input+' 0 '.repeat(12)+'\n' });
    assert.notEqual(failed.status,0);
  }
  await apiCheck();
  console.log('PASS: C timing conservation, emergency priority, boundaries, history and Node API.');
})().catch(err=>{console.error(err);process.exitCode=1;});
