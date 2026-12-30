// Rough CPU cost of parsing and normalizing SYNTHETIC responses in Node. This is not a Workers
// measurement, and the payload sizes are assumptions. node scripts/measure-cpu.mjs
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { normalizeGrid } from '../backend/src/providers/nws-forecast.js';
import { normalizeAlerts } from '../backend/src/providers/nws-alerts.js';
import { grid, alert, collection } from '../tests/nws-mock.mjs';

const now = Math.floor(Date.now() / 1000);
const withExtraLayers = n => {
  const g = grid(now), layer = g.properties.maxTemperature;
  for (let i = 0; i < n; i++) g.properties[`unused${i}`] = { uom: layer.uom, values: [...layer.values, ...layer.values, ...layer.values] };
  return JSON.stringify(g);
};
const alerts = n => JSON.stringify(collection(...Array.from({ length: n }, (_, i) =>
  alert(now, ['CAC001', 'CAZ508'], { id: `a${i}`, description: 'Flooding is expected. '.repeat(90) }))));
const cases = [
  ['forecast grid', withExtraLayers(0), t => normalizeGrid(JSON.parse(t), { timeZone: 'America/Los_Angeles', now })],
  ['forecast grid', withExtraLayers(10), t => normalizeGrid(JSON.parse(t), { timeZone: 'America/Los_Angeles', now })],
  ['forecast grid', withExtraLayers(25), t => normalizeGrid(JSON.parse(t), { timeZone: 'America/Los_Angeles', now })],
  ['10 alerts', alerts(10), t => normalizeAlerts(JSON.parse(t))],
  ['200 alerts', alerts(200), t => normalizeAlerts(JSON.parse(t))],
];
const ms = work => { const a = process.cpuUsage(); work(); const d = process.cpuUsage(a); return (d.user + d.system) / 1000; };
// Each case runs in its own process, so "first" includes one-time costs such as loading time zone data.
const index = process.argv[2];
if (index === undefined) {
  for (let i = 0; i < cases.length; i++) process.stdout.write(execFileSync(process.execPath, [fileURLToPath(import.meta.url), String(i)]));
} else {
  const [name, text, work] = cases[index];
  const first = ms(() => work(text)), rest = ms(() => { for (let i = 0; i < 50; i++) work(text); }) / 50;
  console.log(`${name.padEnd(14)} ${String(Math.round(text.length / 1000)).padStart(4)} KB  first ${first.toFixed(1)} ms  warm ${rest.toFixed(1)} ms`);
}
