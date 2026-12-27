/* Integration test: make real HTTP requests to the Node/C bridge. */
'use strict';
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const path = require('node:path');
const root = path.join(__dirname,'..');
const port = 34000 + process.pid % 15000;
const base = `http://127.0.0.1:${port}`;
const child = spawn(process.execPath,['server.js'],{cwd:root,env:{...process.env,PORT:String(port)},stdio:'ignore'});
const post = payload => fetch(base+'/api/optimize',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
(async()=>{
  try {
    let ready = false;
    for(let i=0;i<60;i++) {
      await new Promise(r=>setTimeout(r,65));
      try { if((await fetch(base)).ok){ready=true;break;} }catch(_){}
    }
    assert.ok(ready);
    const payload={counts:[90,0,0,0], arrivals:[0,0,0,0], cycles:1, emergency:'None',history:Array.from({length:4},()=>[-1,-1,-1]),recordSlot:1};
    const res=await post(payload);assert.equal(res.status,200);
    const data=await res.json();
    assert.deepEqual(data.lanes.map(l=>l.greenTime),[90,10,10,10]);
    assert.equal(data.adaptive.served,45);assert.equal(data.fixed.served,15);
    assert.equal(data.timeline.length,121);assert.deepEqual(data.timeline[120].queues,[45,0,0,0]);
    assert.deepEqual(data.slotTotals,[-1,90,-1]);
    const emergency=await (await post({...payload,emergency:'West'})).json();
    assert.equal(emergency.schedules[0][0].index,3);assert.equal(emergency.schedules[0][0].seconds,60);
    const multi=await (await post({...payload,counts:[100,0,0,0],arrivals:[18,2,14,1],cycles:5})).json();
    assert.equal(multi.adaptive.served,261);assert.equal(multi.fixed.served,152);
    assert.equal(multi.totalDemand,275);assert.equal(multi.timeline.length,601);
    assert.equal(multi.schedules.length,5);assert.equal(multi.comparisons[4].adaptiveRemaining,14);
    const max=await (await post({...payload,counts:[999,999,999,999],arrivals:[60,60,60,60],cycles:10})).json();
    assert.equal(max.timeline.length,1201);assert.equal(max.adaptive.served,600);
    assert.equal((await post({...payload,arrivals:[61,0,0,0]})).status,400);
    assert.equal((await post({...payload,cycles:11})).status,400);
    assert.equal((await post({...payload,counts:[-1,0,0,0]})).status,400);
    assert.equal((await post({...payload,recordSlot:3})).status,400);
    for(const route of ['/styles.css','/app.js','/junction.png'])assert.equal((await fetch(base+route)).status,200);
    assert.equal((await fetch(base+'/missing')).status,404);
    console.log('PASS: real HTTP requests, C results, priority, snapshot, validation and static assets.');
  } finally {child.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
