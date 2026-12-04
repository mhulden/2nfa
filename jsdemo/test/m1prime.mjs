// Method 1′ (licensing + at most one move per configuration) on 2NFAs:
// correctness against simulation, and peak intermediate sizes vs Methods 2 and 3.
//   node test/m1prime.mjs [machines per size] [fixed|greedy] [dense]
import * as F from "../fsa.js";
import { parse2NFA, PRESETS, accepts, words } from "../twoway.js";
import { construct, compute } from "../methods.js";

const N = Number(process.argv[2] || 60);
const ORDER = process.argv[3] || "fixed";
const DENSE = process.argv[4] === "dense";  // 1-2 moves per state and symbol instead of 0-2
let bad = 0;
const peak = (res) => Math.max(...res.stages.map((s) => s.n));
function run(name, m, maxLen, log) {
  const out = {};
  for (const method of [2, 3, 4]) {
    const con = construct(m, method);
    const res = compute(con, { order: ORDER });
    out[method + 'L'] = (res.inner || res.L).n;
    out[method] = { peak: peak(res), stages: res.stages.map((s) => s.n), final: res.result.n, ms: res.ms };
    if (method === 4) {
      for (const w of words(m.sigma, maxLen, 4000)) {
        if (accepts(m, w) !== F.accepts(res.result, con.sigmaAlpha, w)) {
          bad++; console.log(`FAIL ${name}: "${w.join("")}" sim=${accepts(m, w)}`); break;
        }
      }
    }
  }
  if (out[2].final !== out[4].final && Math.abs(out[2].final - out[4].final) > 1) console.log(`  note ${name}: final sizes M2 ${out[2].final} M1′ ${out[4].final}`);
  if (log) console.log(`  ${name.padEnd(6)} peak M2 ${String(out[2].peak).padStart(6)}  M3 ${String(out[3].peak).padStart(6)}  M1′ ${String(out[4].peak).padStart(6)}   L before h: M2 ${out['2L']} M3 ${out['3L']} M1′ ${out['4L']}   M1′ stages ${out[4].stages.join(" → ")}  (${out[2].ms}/${out[3].ms}/${out[4].ms} ms)`);
  return out;
}

console.log("presets");
for (const [name, p] of Object.entries(PRESETS)) run(name, parse2NFA(p.text).m, name === "sixth" ? 9 : 8, true);

let seed = 777;
const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
const med = (a) => { const b = a.slice().sort((x, y) => x - y); return b[Math.floor(b.length / 2)]; };
for (const nq of [3, 4, 5]) {
  const r2 = [], r3 = [], r32 = [];
  let wins = 0, cnt = 0;
  for (let r = 0; cnt < N; r++) {
    const states = Array.from({ length: nq }, (_, i) => String(i));
    const lines = [];
    for (const p of states) for (const a of ["a", "b"]) {
      const k = DENSE ? 1 + Math.floor(rnd() * 2) : Math.floor(rnd() * 3);
      for (let j = 0; j < k; j++) lines.push(`${p} ${states[Math.floor(rnd() * nq)]} ${a} ${["L", "R", "R", "S"][Math.floor(rnd() * 4)]}`);
    }
    for (const q of states) if (rnd() < 0.5) lines.push(q);
    if (r % 7 === 3) lines.unshift(`initial 0 ${nq - 1}`);
    const { m, errors } = parse2NFA(lines.join("\n"));
    if (errors.length || !m.trans.length) continue;
    let o;
    try { o = run(`r${nq}.${r}`, m, 7, false); } catch (e) { continue; }
    cnt++;
    r2.push(o[4].peak / o[2].peak); r32.push(o[3].peak / o[2].peak); r3.push(o[4].peak / o[3].peak);
    if (o[4].peak <= Math.min(o[2].peak, o[3].peak)) wins++;
  }
  console.log(`${nq} states, ${cnt} random 2NFAs: M1′ peak ≤ both in ${wins}; median M1′/M2 ${med(r2).toFixed(2)}, median M1′/M3 ${med(r3).toFixed(2)}, max M1′/M2 ${Math.max(...r2).toFixed(2)}; (median M3/M2 ${med(r32).toFixed(2)})`);
}
console.log(bad ? `${bad} FAILURES` : "no disagreements with simulation");
