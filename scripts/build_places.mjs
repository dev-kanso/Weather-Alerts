// Builds web place files and D1 seed SQL from Census files the owner downloads (see docs/LOCATION_RESOLUTION.md).
// node scripts/build_places.mjs <places.txt> <zcta.txt> <zcta_county_rel.txt> <outDir>
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { pathToFileURL } from 'node:url';

const FIPS = Object.fromEntries(('01AL 02AK 04AZ 05AR 06CA 08CO 09CT 10DE 11DC 12FL 13GA 15HI 16ID 17IL 18IN 19IA 20KS 21KY 22LA 23ME ' +
  '24MD 25MA 26MI 27MN 28MS 29MO 30MT 31NE 32NV 33NH 34NJ 35NM 36NY 37NC 38ND 39OH 40OK 41OR 42PA 44RI 45SC 46SD 47TN 48TX 49UT ' +
  '50VT 51VA 53WA 54WV 55WI 56WY').split(' ').map(s => [s.slice(0, 2), s.slice(2)]));
const STATES = new Set(Object.values(FIPS));

export function parseTable(text, required) {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/).filter(l => l.trim());
  const sep = lines[0].includes('|') ? '|' : '\t'; // 2025+ files use pipes, older ones tabs
  const head = lines[0].split(sep).map(s => s.trim());
  for (const c of required) if (!head.includes(c)) throw new Error(`Missing column ${c}`);
  return lines.slice(1).map(l => {
    const cells = l.split(sep);
    return Object.fromEntries(head.map((h, i) => [h, (cells[i] ?? '').trim()]));
  });
}

const coord = (r) => {
  const lat = Number(r.INTPTLAT), lon = Number(r.INTPTLONG);
  if (!r.INTPTLAT || !r.INTPTLONG || !(Math.abs(lat) <= 90) || !(Math.abs(lon) <= 180)) throw new Error(`Bad coordinates for ${r.GEOID}`);
  return { lat, lon };
};

export function build(placesText, zctaText, relText) {
  const places = parseTable(placesText, ['USPS', 'GEOID', 'NAME', 'INTPTLAT', 'INTPTLONG'])
    .filter(r => STATES.has(r.USPS))
    .map(r => {
      if (!/^\d{7}$/.test(r.GEOID)) throw new Error(`Bad place GEOID ${r.GEOID}`);
      const name = r.NAME.replace(/ (city and borough|consolidated government|metropolitan government|unified government|urban county|municipality|city|town|village|borough|CDP)( \(balance\))?$/, '');
      return { id: `p:${r.GEOID}`, kind: 'place', state: r.USPS, states: [r.USPS], name, full: r.NAME, ...coord(r) };
    });
  // ZCTA files carry no state, so take it from the counties each ZCTA touches (largest land share first).
  const share = new Map();
  for (const r of parseTable(relText, ['GEOID_ZCTA5_20', 'GEOID_COUNTY_20'])) {
    const state = FIPS[r.GEOID_COUNTY_20.slice(0, 2)];
    if (!r.GEOID_ZCTA5_20 || !state) continue;
    const m = share.get(r.GEOID_ZCTA5_20) ?? share.set(r.GEOID_ZCTA5_20, new Map()).get(r.GEOID_ZCTA5_20);
    m.set(state, (m.get(state) ?? 0) + Number(r.AREALAND_PART || 0));
  }
  const zips = [];
  for (const r of parseTable(zctaText, ['GEOID', 'INTPTLAT', 'INTPTLONG'])) {
    if (!share.has(r.GEOID)) continue; // outside the 50 states and DC
    if (!/^\d{5}$/.test(r.GEOID)) throw new Error(`Bad ZCTA ${r.GEOID}`);
    const states = [...share.get(r.GEOID)].sort((a, b) => b[1] - a[1]).map(x => x[0]);
    zips.push({ id: `z:${r.GEOID}`, kind: 'zip', state: states[0], states, name: `ZIP ${r.GEOID}`, ...coord(r) });
  }
  return { places, zips };
}

const sql = s => `'${String(s).replace(/'/g, "''")}'`;
export function write({ places, zips }, out) {
  mkdirSync(`${out}/web/places/zip`, { recursive: true });
  const sizes = [];
  const json = (file, value) => {
    const body = JSON.stringify(value);
    writeFileSync(`${out}/web/places/${file}`, body);
    sizes.push([file, gzipSync(body).length]);
  };
  for (const state of STATES) {
    const rows = places.filter(p => p.state === state);
    // Two places can share a short name in one state; show the full Census name for those.
    const seen = rows.reduce((m, p) => m.set(p.name, (m.get(p.name) ?? 0) + 1), new Map());
    json(`${state}.json`, rows.map(p => [p.id, seen.get(p.name) > 1 ? p.full : p.name]));
  }
  const prefixes = Map.groupBy(zips, z => z.id.slice(2, 5));
  for (const [prefix, rows] of prefixes) json(`zip/${prefix}.json`, Object.fromEntries(rows.map(z => [z.id.slice(2), z.states])));
  const statements = [...places, ...zips].map(p =>
    `INSERT INTO places (id,kind,state,states,name,lat,lon) VALUES (${[p.id, p.kind, p.state, p.states.join(','), p.name].map(sql).join(',')},${p.lat},${p.lon})` +
    ' ON CONFLICT (id) DO UPDATE SET state=excluded.state, states=excluded.states, name=excluded.name, lat=excluded.lat, lon=excluded.lon;');
  writeFileSync(`${out}/seed.sql`, statements.join('\n') + '\n');
  return sizes;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const [a, b, c, out] = process.argv.slice(2);
  if (!out) { console.error('usage: build_places.mjs <places.txt> <zcta.txt> <zcta_county_rel.txt> <outDir>'); process.exit(2); }
  const result = build(...[a, b, c].map(f => readFileSync(f, 'utf8')));
  const sizes = write(result, out);
  const largest = sizes.sort((x, y) => y[1] - x[1])[0];
  console.log(`${result.places.length} places, ${result.zips.length} ZIP areas. Largest file ${largest[0]}: ${largest[1]} bytes gzipped.`);
  if (largest[1] > 100_000) { console.error('A place file is over the 100 KB target.'); process.exit(1); }
}
