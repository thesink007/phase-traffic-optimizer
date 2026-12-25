/* PHASE: built-in Node.js HTTP server. No npm packages needed. */
'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');

const PORT = Number(process.env.PORT || 3000);
const EXECUTABLE = path.join(__dirname, process.platform === 'win32' ? 'simulation.exe' : 'simulation');
const files = new Map([
  ['/', ['index.html', 'text/html; charset=utf-8']],
  ['/styles.css', ['styles.css', 'text/css; charset=utf-8']],
  ['/app.js', ['app.js', 'text/javascript; charset=utf-8']]
]);
const laneNames = ['North', 'South', 'East', 'West'];

function sendJSON(res, status, obj) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(obj));
}
function validCount(x) {
  return Number.isInteger(x) && x >= 0 && x <= 999;
}
function isValid(payload) {
  if (!payload || !Array.isArray(payload.counts) || payload.counts.length !== 4 ||
      !payload.counts.every(validCount) ||
      !['None', ...laneNames].includes(payload.emergency) ||
      !Array.isArray(payload.history) || payload.history.length !== 4) return false;
  return payload.history.every(row => Array.isArray(row) && row.length === 3 && row.every(validCount));
}
function parseOutput(text) {
  const lines = text.trim().split(/\r?\n/);
  if (lines.length !== 9) throw new Error('Unexpected C program output.');
  const header = lines[0].split(' ');
  if (header.length !== 3 || header[0] !== 'OK') throw new Error('The C engine could not calculate timings.');
  const cycleSeconds = Number(header[1]);
  const emergencyIndex = Number(header[2]);
  if (cycleSeconds !== 120 || !Number.isInteger(emergencyIndex) || emergencyIndex < -1 || emergencyIndex > 3) {
    throw new Error('Invalid cycle information.');
  }
  const lanes = lines.slice(1, 5).map((line, i) => {
    const parts = line.trim().split(/\s+/);
    const values = parts.slice(1).map(Number);
    if (parts.length !== 4 || parts[0] !== laneNames[i] || values.some(v => !validCount(v))) {
      throw new Error('Invalid lane information.');
    }
    return { name: parts[0], vehicles: values[0], greenTime: values[1], redTime: values[2] };
  });
  const history = lines.slice(5, 9).map(line => {
    const values = line.trim().split(/\s+/).map(Number);
    if (values.length !== 3 || values.some(v => !validCount(v))) throw new Error('Invalid traffic log.');
    return values;
  });
  if (lanes.reduce((sum, lane) => sum + lane.greenTime, 0) !== 120 ||
      lanes.some(lane => lane.greenTime < 10 || lane.greenTime + lane.redTime !== 120) ||
      (emergencyIndex >= 0 && lanes[emergencyIndex].greenTime !== 60)) {
    throw new Error('C engine returned inconsistent signal timings.');
  }
  return {
    cycleSeconds, emergencyIndex,
    totalVehicles: lanes.reduce((sum, lane) => sum + lane.vehicles, 0),
    mode: emergencyIndex >= 0 ? 'emergency' : 'adaptive', lanes, history
  };
}

function calculate(payload, res) {
  if (!isValid(payload)) {
    sendJSON(res, 400, { error: 'Enter four vehicle counts (0-999), a valid emergency lane, and a 4 x 3 history.' });
    return;
  }
  const input = [...payload.counts, payload.emergency, ...payload.history.flat()].join(' ') + '\n';
  const child = spawn(EXECUTABLE, [], { stdio: ['pipe', 'pipe', 'pipe'] });
  let stdout = '';
  let stderr = '';
  let finished = false;
  const timeout = setTimeout(() => child.kill(), 3000);
  function finish(status, value) {
    if (finished) return;
    finished = true;
    clearTimeout(timeout);
    sendJSON(res, status, value);
  }
  child.stdout.setEncoding('utf8');
  child.stdout.on('data', chunk => { stdout += chunk; if (stdout.length > 15000) child.kill(); });
  child.stderr.setEncoding('utf8');
  child.stderr.on('data', chunk => { stderr += chunk; if (stderr.length > 2000) child.kill(); });
  child.on('error', () => finish(500, { error: 'C engine missing. Compile simulation.c first.' }));
  child.on('close', code => {
    if (finished) return;
    if (code !== 0) return finish(500, { error: 'The C program could not process these values.' });
    try { finish(200, parseOutput(stdout)); }
    catch (err) { finish(500, { error: err.message }); }
  });
  child.stdin.on('error', () => {});
  child.stdin.end(input);
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname === '/api/optimize') {
    if (req.method !== 'POST') return sendJSON(res, 405, { error: 'Use POST for the optimizer.' });
    let body = '';
    req.on('data', chunk => {
      body += chunk;
      if (body.length > 10000) req.destroy();
    });
    req.on('end', () => {
      try { calculate(JSON.parse(body), res); }
      catch (_) { sendJSON(res, 400, { error: 'Invalid JSON request.' }); }
    });
    return;
  }
  if (req.method !== 'GET') return sendJSON(res, 405, { error: 'Method not allowed.' });
  if (!files.has(url.pathname)) return sendJSON(res, 404, { error: 'Page not found.' });
  const [file, type] = files.get(url.pathname);
  fs.readFile(path.join(__dirname, 'public', file), (err, data) => {
    if (err) return sendJSON(res, 500, { error: 'Missing website file.' });
    res.writeHead(200, { 'Content-Type': type });
    res.end(data);
  });
});
server.listen(PORT, '0.0.0.0', () => {
  console.log('PHASE dashboard: http://localhost:' + PORT);
});
