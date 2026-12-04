// Writes a foma script per preset and method into DIR, plus the expected size
// (states without a sink) from this implementation:
//   node test/foma.mjs DIR && for f in DIR/*.foma; do foma -q -f $f; done
import { parse2NFA, PRESETS } from "../twoway.js";
import { construct, compute, fomaScript } from "../methods.js";
import { trimmedSize } from "../fsa.js";
import { writeFileSync, mkdirSync } from "node:fs";
const dir = process.argv[2] || "foma-out";
mkdirSync(dir, { recursive: true });
for (const [name, p] of Object.entries(PRESETS)) {
  const { m } = parse2NFA(p.text);
  for (const method of [1, 2, 3]) {
    const con = construct(m, method);
    const n = trimmedSize(compute(con).result);
    writeFileSync(`${dir}/${name}_m${method}.foma`, fomaScript(con));
    console.log(`${name}_m${method} expect ${n}`);
  }
}
