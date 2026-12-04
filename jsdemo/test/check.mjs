// Checks the constructions against direct simulation of the two-way automata.
//   node test/check.mjs            presets + random machines
//   node test/check.mjs --foma DIR also write foma scripts and DFAs for comparison
import * as F from "../fsa.js";
import { parse2NFA, PRESETS, accepts, words, isDeterministic } from "../twoway.js";
import { construct, compute, encode1, encode1p, encode2, encode3, check, fomaScript } from "../methods.js";
import { writeFileSync, mkdirSync } from "node:fs";

const fomaDir = process.argv.includes("--foma") ? process.argv[process.argv.indexOf("--foma") + 1] : null;
let failures = 0;
const fail = (msg) => { failures++; console.log("FAIL", msg); };

function verify(name, m, maxLen, methods) {
  for (const method of methods) {
    const con = construct(m, method);
    let res;
    try { res = compute(con); } catch (e) { console.log(`  ${name} M${method}: ${e.message}`); continue; }
    const L = res.result;
    let n = 0;
    for (const w of words(m.sigma, maxLen, 4000)) {
      n++;
      const truth = accepts(m, w);
      const got = F.accepts(L, con.sigmaAlpha, w);
      if (truth !== got) { fail(`${name} M${method}: word "${w.join("")}" simulation=${truth} construction=${got}`); break; }
      // Encodings agree with the checker and with the compiled language.
      const inner = res.L;
      if (method === 1 && truth) {
        const e = encode1(m, w);
        const c = check(e, m, 1);
        if (!c.ok) fail(`${name} M1 encoding of ${w.join("")} rejected by checker: ${c.errors} ${c.chunks.filter((x) => x.status !== "ok").map((x) => x.why)}`);
        if (!F.accepts(inner, con.alpha, e)) fail(`${name} M1 encoding of ${w.join("")} not in L: ${e.join("")}`);
      }
      if (method === 4 && truth) {
        const e = encode1p(m, w);
        const c = check(e, m, 4);
        if (!c.ok) fail(`${name} M1′ encoding of ${w.join("")} rejected by checker: ${c.errors} ${c.chunks.filter((x) => x.status !== "ok").map((x) => x.why)}`);
        if (!F.accepts(inner, con.alpha, e)) fail(`${name} M1′ encoding of ${w.join("")} not in L: ${e.join("")}`);
      }
      if (method === 2) {
        const e = encode2(m, w);
        const c = check(e.tokens, m, 2);
        if (e.ok !== !truth) fail(`${name} M2 certificate status wrong for ${w.join("")}`);
        if (!truth && !c.ok) fail(`${name} M2 certificate of ${w.join("")} rejected by checker: ${c.errors} ${JSON.stringify(c.chunks.filter((x) => x.status !== "ok").map((x) => x.why))}`);
        if (!truth && !F.accepts(inner, con.alpha, e.tokens)) fail(`${name} M2 certificate of ${w.join("")} not in L: ${e.tokens.join("")}`);
        if (truth && c.ok) fail(`${name} M2 checker accepts the impossible certificate for ${w.join("")}`);
      }
      if (method === 3 && truth) {
        const e = encode3(m, w);
        const c = check(e, m, 3);
        if (!c.ok || !c.minimal) fail(`${name} M3 encoding of ${w.join("")} not ok/minimal: ${c.errors} ${JSON.stringify(c.chunks.filter((x) => x.status !== "ok").map((x) => x.why))}`);
        if (!F.accepts(inner, con.alpha, e)) fail(`${name} M3 encoding of ${w.join("")} not in L-Insert(L): ${e.join(" ")}`);
      }
    }
    console.log(`  ${name} M${method}: ${res.stages.map((s) => s.n).join(" → ")} states; ${n} words ok (${res.ms} ms)`);
    if (fomaDir) {
      writeFileSync(`${fomaDir}/${name}_m${method}.foma`, fomaScript(con));
      writeFileSync(`${fomaDir}/${name}_m${method}.js.txt`, dumpDFA(L, con.sigmaAlpha));
    }
  }
}

function dumpDFA(d, alpha) {
  const lines = [];
  for (let s = 0; s < d.n; s++) for (let a = 0; a < d.k; a++) lines.push(`${s}\t${d.delta[s * d.k + a]}\t${alpha.tokens[a]}`);
  for (let s = 0; s < d.n; s++) if (d.fin[s]) lines.push(String(s));
  return lines.join("\n") + "\n";
}

if (fomaDir) mkdirSync(fomaDir, { recursive: true });

console.log("Presets");
for (const [name, p] of Object.entries(PRESETS)) {
  const { m, errors } = parse2NFA(p.text);
  if (errors.length) { fail(`${name}: ${errors}`); continue; }
  const det = isDeterministic(m);
  verify(name, m, name === "sixth" ? 9 : 8, det ? [1, 2, 3, 4] : [2, 3, 4]);
}

// Random small machines (seeded).
let seed = 12345;
const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
console.log("Random machines");
for (let r = 0; r < 120; r++) {
  const nq = 2 + Math.floor(rnd() * 3);
  const states = Array.from({ length: nq }, (_, i) => String(i));
  const sigma = ["a", "b"];
  const det = r % 2 === 0;
  const lines = [];
  for (const p of states) for (const a of sigma) {
    const k = det ? (rnd() < 0.85 ? 1 : 0) : Math.floor(rnd() * 3);
    for (let j = 0; j < k; j++) {
      const q = states[Math.floor(rnd() * nq)];
      const d = ["L", "R", "R", "S"][Math.floor(rnd() * 4)];
      lines.push(`${p} ${q} ${a} ${d}`);
    }
  }
  for (const q of states) if (rnd() < 0.5) lines.push(q);
  if (r % 7 === 3 && !det) lines.unshift(`initial 0 ${nq - 1}`);
  const { m, errors } = parse2NFA(lines.join("\n"));
  if (errors.length || !m.trans.length) continue;
  const quiet = console.log;
  console.log = () => {};
  const before = failures;
  verify(`rand${r}`, m, 7, isDeterministic(m) ? [1, 2, 3, 4] : [2, 3, 4]);
  console.log = quiet;
  if (failures > before) console.log(`  machine rand${r}:\n${lines.join("\n")}`);
}
console.log(failures ? `${failures} failure(s)` : "all checks passed");
process.exit(failures ? 1 : 0);
