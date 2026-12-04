// The explanatory checkers must agree with the compiled languages on any
// string, not just generated ones: random mutations of real encodings.
import * as F from "../fsa.js";
import { parse2NFA, PRESETS, words } from "../twoway.js";
import { construct, compute, check, encode1, encode1p, encode2, encode3 } from "../methods.js";
let seed = 99, bad = 0, n = 0;
const rnd = (k) => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) % k);
for (const [name, p] of Object.entries(PRESETS)) {
  if (name === "sixth") continue;
  const { m } = parse2NFA(p.text);
  for (const method of [1, 2, 3, 4]) {
    const con = construct(m, method);
    const res = compute(con);
    // Method 3's checker covers conditions (1)-(2), i.e. L itself.
    const lang = res.L;
    const toks = con.alpha.tokens;
    const seeds = [];
    for (const w of words(m.sigma, 4)) {
      const e = method === 1 ? encode1(m, w) : method === 4 ? encode1p(m, w) : method === 2 ? encode2(m, w).tokens : encode3(m, w);
      if (e) seeds.push(e);
    }
    for (let i = 0; i < 3000; i++) {
      let t = [...seeds[rnd(seeds.length)]];
      for (let k = 1 + rnd(3); k > 0; k--) {
        const op = rnd(3), j = rnd(t.length + 1);
        if (op === 0 && t.length) t.splice(Math.min(j, t.length - 1), 1);
        else if (op === 1) t.splice(j, 0, toks[rnd(toks.length)]);
        else if (t.length) t[Math.min(j, t.length - 1)] = toks[rnd(toks.length)];
      }
      n++;
      const a = check(t, m, method).ok, b = F.accepts(lang, con.alpha, t);
      if (a !== b) { if (bad++ < 8) console.log(`${name} M${method}: checker ${a}, DFA ${b}: ${t.join(" ")}`); }
    }
  }
}
console.log(`${n} strings, ${bad} disagreements`);
process.exit(bad ? 1 : 0);
