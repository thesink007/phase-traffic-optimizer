/* Web bridge only: validate input, run C, translate its output to JSON. */
'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { execFile } = require('node:child_process');
const names = ['North', 'South', 'East', 'West'];
const port = Number(process.env.PORT || 3000);
const binary = path.join(__dirname, process.platform === 'win32' ? 'simulation.exe' : 'simulation');
const routes = {
  '/': ['index.html', 'text/html'], '/styles.css': ['styles.css', 'text/css'],
  '/app.js': ['app.js', 'text/javascript'], '/junction.png': ['junction.png', 'image/png']
};
const isInt = (n, low, high) => Number.isInteger(n) && n >= low && n <= high;
function valid(p) {
  return p && Array.isArray(p.counts) && p.counts.length === 4 &&
    p.counts.every(n => isInt(n, 0, 999)) && ['None', ...names].includes(p.emergency) &&
    Array.isArray(p.arrivals) && p.arrivals.length === 4 && p.arrivals.every(n => isInt(n, 0, 60)) &&
    isInt(p.cycles, 1, 10) && isInt(p.recordSlot, -1, 2) && Array.isArray(p.history) && p.history.length === 4 &&
    p.history.every(row => Array.isArray(row) && row.length === 3 && row.every(n => isInt(n, -1, 999)));
}
function reply(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(data));
}
function parseOutput(text) {
  const lines = text.trim().split(/\r?\n/).map(line => line.trim().split(/\s+/));
  const [cycleSeconds, emergencyIndex, totalVehicles, busiestLane, cycles, totalDemand] = lines[0].slice(1).map(Number);
  const duration = cycles * cycleSeconds;
  if (lines[0][0] !== 'OK' || cycleSeconds !== 120 || !isInt(cycles, 1, 10) || lines.length !== 20 + cycles * 5 + duration + 1)
    throw Error('Unexpected C output; recompile the current source.');
  const numbers = i => lines[i].map(Number);
  const lanes = lines.slice(1, 5).map(([name, v, g, r, c, a]) => ({
    name, vehicles: +v, greenTime: +g, redTime: +r, congestion: +c, arrivals: +a
  }));
  const history = lines.slice(5, 9).map(row => row.map(Number));
  const [morning, afternoon, evening, busiestSlot] = numbers(9);
  function summary(offset) {
    const [served, remaining, waitingSeconds, averageWait, unusedGreen] = numbers(offset);
    const perLane = lines.slice(offset + 1, offset + 5).map(row => {
      const [served, remaining, waitingSeconds, unusedGreen] = row.map(Number);
      return {served, remaining, waitingSeconds, unusedGreen};
    });
    return {served, remaining, waitingSeconds, averageWait, unusedGreen, perLane};
  }
  const schedules = [], comparisons = [];
  for (let i = 0; i < cycles; i++) {
    const offset = 20 + i * 5;
    schedules.push(lines.slice(offset, offset + 4).map(([index, start, seconds]) => ({index: +index, start: +start, seconds: +seconds})));
    const [adaptiveServed, fixedServed, adaptiveRemaining, fixedRemaining] = numbers(offset + 4);
    comparisons.push({adaptiveServed, fixedServed, adaptiveRemaining, fixedRemaining});
  }
  const timeline = lines.slice(20 + cycles * 5).map(row => ({active: +row[0], queues: row.slice(1).map(Number)}));
  return {cycleSeconds, duration, cycles, emergencyIndex, totalVehicles, totalDemand, busiestLane, lanes, history,
    slotTotals: [morning, afternoon, evening], busiestSlot, schedules, comparisons,
    adaptive: summary(10), fixed: summary(15), timeline};
}
function optimize(payload, res) {
  if (!valid(payload)) return reply(res, 400, {error: 'Invalid counts, arrival rates, cycles, emergency lane, history or time slot.'});
  const input = [2, ...payload.counts, ...payload.arrivals, payload.cycles, payload.emergency, ...payload.history.flat(), payload.recordSlot].join(' ') + '\n';
  const child = execFile(binary, [], {timeout: 3000, maxBuffer: 131072}, (error, stdout) => {
    if (error) return reply(res, 500, {error: 'C engine failed. Compile the source in src/ first.'});
    try { reply(res, 200, parseOutput(stdout)); }
    catch (e) { reply(res, 500, {error: e.message}); }
  });
  child.stdin.on('error', () => {});
  child.stdin.end(input);
}
http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname === '/api/optimize') {
    if (req.method !== 'POST') return reply(res, 405, {error: 'Use POST.'});
    let body = '';
    req.on('data', chunk => { body += chunk; if (body.length > 10000) req.destroy(); });
    req.on('end', () => {
      let payload;
      try { payload = JSON.parse(body); }
      catch (_) { return reply(res, 400, {error: 'Invalid JSON.'}); }
      optimize(payload, res);
    });
    return;
  }
  if (req.method !== 'GET') return reply(res, 405, {error: 'Method not allowed.'});
  const route = Object.hasOwn(routes, url.pathname) ? routes[url.pathname] : null;
  if (!route) return reply(res, 404, {error: 'Not found.'});
  fs.readFile(path.join(__dirname, 'public', route[0]), (err, data) => {
    if (err) return reply(res, 500, {error: 'Missing website file.'});
    res.writeHead(200, {'Content-Type': route[1]});
    res.end(data);
  });
}).listen(port, '0.0.0.0', () => console.log(`PHASE dashboard: http://localhost:${port}`));
