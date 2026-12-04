// Shared state for the slides: parsed example machines and cached compilations.

import { parse2NFA, PRESETS } from "./twoway.js";
import { construct, compute } from "./methods.js";

export const MACHINES = Object.fromEntries(Object.entries(PRESETS).map(([k, p]) => [k, { ...p, m: parse2NFA(p.text).m }]));

const cache = new Map();
// Compile `method` for a preset (or a machine object); cached.
export function compiled(key, method, opts = {}) {
  const k = `${key}|${method}|${opts.insert || "moves"}|${opts.order || "fixed"}`;
  if (!cache.has(k)) {
    const m = typeof key === "string" ? MACHINES[key].m : key;
    const con = construct(m, method);
    const res = compute(con, { insert: opts.insert || "moves", order: opts.order || "fixed" });
    cache.set(k, { con, res, m });
  }
  return cache.get(k);
}

export const $ = (sel, root = document) => root.querySelector(sel);
