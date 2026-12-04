// A small finite-state library: extended regular expressions (as syntax trees)
// compiled to complete, minimized DFAs over a fixed alphabet of tokens.
//
// Tokens are strings ("a", "0", "R", ...); an Alphabet maps them to indices.
// A DFA is { k, n, start, delta: Int32Array(n*k), fin: Uint8Array(n) } and is
// always complete (it may contain a sink state).

export class TooBig extends Error {
  constructor(limit) { super(`more than ${limit.toLocaleString()} states`); this.limit = limit; }
}

let LIMIT = 200000;
export function setStateLimit(n) { LIMIT = n; }
export function stateLimit() { return LIMIT; }

export class Alphabet {
  constructor(tokens) {
    this.tokens = [...tokens];
    this.index = new Map(this.tokens.map((t, i) => [t, i]));
    if (this.index.size !== this.tokens.length) throw new Error("duplicate alphabet symbol");
  }
  get size() { return this.tokens.length; }
  idx(t) {
    const i = this.index.get(t);
    if (i === undefined) throw new Error(`symbol ${t} is not in the alphabet`);
    return i;
  }
}

// ---------------------------------------------------------------------------
// Regular expression syntax trees
// ---------------------------------------------------------------------------

// A set of symbols; `name` (e.g. "Σ", "Γ") is used when printing.
export const set = (syms, name = null, foma = null) => ({ t: "set", syms: [...syms], name, foma });
export const sym = (s) => set([s]);
export const EPS = { t: "eps" };
export const EMPTY = { t: "empty" };
export const cat = (...xs) => {
  xs = xs.flatMap((x) => (x.t === "cat" ? x.xs : [x])).filter((x) => x.t !== "eps");
  if (xs.some((x) => x.t === "empty")) return EMPTY;
  return xs.length === 0 ? EPS : xs.length === 1 ? xs[0] : { t: "cat", xs };
};
export const or = (...xs) => {
  xs = xs.flatMap((x) => (x.t === "or" ? x.xs : [x])).filter((x) => x.t !== "empty");
  return xs.length === 0 ? EMPTY : xs.length === 1 ? xs[0] : { t: "or", xs };
};
export const and = (...xs) => (xs.length === 1 ? xs[0] : { t: "and", xs });
export const not = (x) => ({ t: "not", x });
export const minus = (a, b) => ({ t: "minus", a, b });
export const star = (x) => ({ t: "star", x });
export const plus = (x) => ({ t: "plus", x });
export const opt = (x) => ({ t: "opt", x });
// A named sub-expression: printed by name, compiled once.
export const named = (name, x, foma = null) => ({ t: "named", name, foma: foma || name, x });

// ---------------------------------------------------------------------------
// NFA -> DFA, products, minimization
// ---------------------------------------------------------------------------

// nfa: { n, k, starts: number[], fin: Uint8Array, out: Array<Array<[sym, tgt]>> }
// with sym = -1 for an epsilon move.
// `out` may also be a function from a state to its moves, for NFAs that are
// generated lazily; then `fin` is a function too.
export function determinize(nfa) {
  const { k } = nfa;
  const rawOut = typeof nfa.out === "function" ? nfa.out : (s) => nfa.out[s];
  const rawFin = typeof nfa.fin === "function" ? nfa.fin : (s) => nfa.fin[s];
  // Materialize the reachable part, then keep only the states from which a
  // final state can be reached: dead NFA states would otherwise multiply the
  // number of subsets without changing the language.
  const idOf = new Map();
  const states = [];
  const intern = (s) => {
    let i = idOf.get(s);
    if (i === undefined) { i = states.length; idOf.set(s, i); states.push(s); }
    return i;
  };
  const out = [];
  const starts = nfa.starts.map(intern);
  for (let i = 0; i < states.length; i++) {
    if (states.length > 8 * LIMIT) throw new TooBig(LIMIT);
    out.push(rawOut(states[i]).map(([a, t]) => [a, intern(t)]));
  }
  const N = states.length;
  const fin = new Uint8Array(N);
  for (let i = 0; i < N; i++) fin[i] = rawFin(states[i]) ? 1 : 0;
  const rev = Array.from({ length: N }, () => []);
  for (let i = 0; i < N; i++) for (const [, t] of out[i]) rev[t].push(i);
  const useful = new Uint8Array(N);
  const stack = [];
  for (let i = 0; i < N; i++) if (fin[i]) { useful[i] = 1; stack.push(i); }
  while (stack.length) for (const p of rev[stack.pop()]) if (!useful[p]) { useful[p] = 1; stack.push(p); }
  for (let i = 0; i < N; i++) out[i] = useful[i] ? out[i].filter(([, t]) => useful[t]) : [];

  const closure = (set) => {
    const st = [...set];
    const seen = new Set(set);
    while (st.length) {
      const s = st.pop();
      for (const [a, t] of out[s]) if (a === -1 && !seen.has(t)) { seen.add(t); st.push(t); }
    }
    return [...seen].sort((x, y) => x - y);
  };
  const ids = new Map();
  const sets = [];
  const add = (set) => {
    const key = set.join(",");
    let id = ids.get(key);
    if (id === undefined) {
      id = sets.length;
      if (id >= LIMIT) throw new TooBig(LIMIT);
      ids.set(key, id);
      sets.push(set);
    }
    return id;
  };
  add(closure(starts.filter((s) => useful[s])));
  const delta = [];
  const buckets = Array.from({ length: k }, () => []);
  for (let i = 0; i < sets.length; i++) {
    for (const b of buckets) b.length = 0;
    for (const s of sets[i]) for (const [a, t] of out[s]) if (a >= 0) buckets[a].push(t);
    for (let a = 0; a < k; a++) delta[i * k + a] = add(closure([...new Set(buckets[a])]));
  }
  const n = sets.length;
  const dfin = new Uint8Array(n);
  sets.forEach((set, i) => { dfin[i] = set.some((s) => fin[s]) ? 1 : 0; });
  return minimize({ k, n, start: 0, delta: Int32Array.from(delta), fin: dfin });
}

export function toNFA(d, offset = 0) {
  const out = [];
  for (let s = 0; s < d.n; s++) {
    const o = [];
    for (let a = 0; a < d.k; a++) o.push([a, d.delta[s * d.k + a] + offset]);
    out.push(o);
  }
  return { n: d.n, k: d.k, starts: [d.start + offset], fin: Uint8Array.from(d.fin), out };
}

// Remove unreachable states, then merge equivalent states (Moore's algorithm).
export function minimize(d) {
  const { k } = d;
  // Reachable states, renumbered in BFS order.
  const order = [d.start];
  const ren = new Int32Array(d.n).fill(-1);
  ren[d.start] = 0;
  for (let i = 0; i < order.length; i++) {
    const s = order[i];
    for (let a = 0; a < k; a++) {
      const t = d.delta[s * k + a];
      if (ren[t] < 0) { ren[t] = order.length; order.push(t); }
    }
  }
  const n = order.length;
  const delta = new Int32Array(n * k);
  const fin = new Uint8Array(n);
  order.forEach((s, i) => {
    fin[i] = d.fin[s];
    for (let a = 0; a < k; a++) delta[i * k + a] = ren[d.delta[s * k + a]];
  });
  // Partition refinement.
  let cls = Int32Array.from(fin);
  let count = new Set(cls).size;
  for (;;) {
    const ids = new Map();
    const next = new Int32Array(n);
    for (let s = 0; s < n; s++) {
      let key = String(cls[s]);
      for (let a = 0; a < k; a++) key += "," + cls[delta[s * k + a]];
      let id = ids.get(key);
      if (id === undefined) { id = ids.size; ids.set(key, id); }
      next[s] = id;
    }
    cls = next;
    if (ids.size === count) break;
    count = ids.size;
  }
  // Renumber blocks in BFS order from the start.
  const blockId = new Int32Array(count).fill(-1);
  const rep = [];
  const q = [0];
  blockId[cls[0]] = 0; rep.push(0);
  for (let i = 0; i < q.length; i++) {
    const s = q[i];
    for (let a = 0; a < k; a++) {
      const t = delta[s * k + a];
      if (blockId[cls[t]] < 0) { blockId[cls[t]] = rep.length; rep.push(t); q.push(t); }
    }
  }
  const m = rep.length;
  const md = new Int32Array(m * k);
  const mf = new Uint8Array(m);
  rep.forEach((s, i) => {
    mf[i] = fin[s];
    for (let a = 0; a < k; a++) md[i * k + a] = blockId[cls[delta[s * k + a]]];
  });
  return { k, n: m, start: 0, delta: md, fin: mf };
}

export function product(x, y, op) {
  const { k } = x;
  const ids = new Map();
  const pairs = [];
  const add = (a, b) => {
    const key = a * y.n + b;
    let id = ids.get(key);
    if (id === undefined) {
      id = pairs.length / 2;
      if (id >= LIMIT) throw new TooBig(LIMIT);
      ids.set(key, id);
      pairs.push(a, b);
    }
    return id;
  };
  add(x.start, y.start);
  const delta = [];
  for (let i = 0; i < pairs.length / 2; i++) {
    const a = pairs[2 * i], b = pairs[2 * i + 1];
    for (let c = 0; c < k; c++) delta[i * k + c] = add(x.delta[a * k + c], y.delta[b * k + c]);
  }
  const n = pairs.length / 2;
  const fin = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const fa = x.fin[pairs[2 * i]], fb = y.fin[pairs[2 * i + 1]];
    fin[i] = op === "and" ? fa & fb : op === "or" ? fa | fb : fa & (1 - fb);
  }
  return minimize({ k, n, start: 0, delta: Int32Array.from(delta), fin });
}

export const complement = (d) => ({ ...d, fin: d.fin.map((f) => 1 - f) });

function concatDFA(x, y) {
  const a = toNFA(x), b = toNFA(y, x.n);
  const out = a.out.concat(b.out);
  for (let s = 0; s < x.n; s++) if (x.fin[s]) out[s].push([-1, b.starts[0]]);
  const fin = new Uint8Array(x.n + y.n);
  fin.set(b.fin, x.n);
  return determinize({ n: x.n + y.n, k: x.k, starts: a.starts, fin, out });
}

function starDFA(x, plusOnly) {
  const a = toNFA(x, 1);
  const out = [[[-1, a.starts[0]]], ...a.out];
  for (let s = 0; s < x.n; s++) if (x.fin[s]) out[s + 1].push([-1, a.starts[0]]);
  const fin = new Uint8Array(x.n + 1);
  fin.set(a.fin, 1);
  if (!plusOnly) fin[0] = 1;
  return determinize({ n: x.n + 1, k: x.k, starts: [0], fin, out });
}

export function symbolsDFA(alpha, syms) {
  const k = alpha.size;
  const delta = new Int32Array(3 * k).fill(2);
  for (const s of syms) delta[alpha.idx(s)] = 1;
  return { k, n: 3, start: 0, delta, fin: Uint8Array.from([0, 1, 0]) };
}
const epsDFA = (k) => ({ k, n: 2, start: 0, delta: new Int32Array(2 * k).fill(1), fin: Uint8Array.from([1, 0]) });
const emptyDFA = (k) => ({ k, n: 1, start: 0, delta: new Int32Array(k), fin: Uint8Array.from([0]) });

// Compile a syntax tree. `memo` (a WeakMap) caches shared sub-trees.
export function compile(ast, alpha, memo = new WeakMap()) {
  if (memo.has(ast)) return memo.get(ast);
  const k = alpha.size;
  const c = (x) => compile(x, alpha, memo);
  let d;
  switch (ast.t) {
    case "set": d = minimize(symbolsDFA(alpha, ast.syms)); break;
    case "eps": d = epsDFA(k); break;
    case "empty": d = emptyDFA(k); break;
    case "cat": d = ast.xs.map(c).reduce(concatDFA); break;
    case "or": d = ast.xs.map(c).reduce((x, y) => product(x, y, "or")); break;
    case "and": d = ast.xs.map(c).reduce((x, y) => product(x, y, "and")); break;
    case "not": d = complement(c(ast.x)); break;
    case "minus": d = product(c(ast.a), c(ast.b), "minus"); break;
    case "star": d = starDFA(c(ast.x), false); break;
    case "plus": d = starDFA(c(ast.x), true); break;
    case "opt": d = product(c(ast.x), epsDFA(k), "or"); break;
    case "named": d = c(ast.x); break;
    default: throw new Error(`unknown node ${ast.t}`);
  }
  memo.set(ast, d);
  return d;
}

// ---------------------------------------------------------------------------
// Operations specific to the paper
// ---------------------------------------------------------------------------

// h: delete the symbols in `gamma`, keeping the others; the result is a DFA
// over the alphabet `target` (the kept symbols).
export function deleteSymbols(d, alpha, gamma, target) {
  const g = new Set(gamma.map((s) => alpha.idx(s)));
  const map = alpha.tokens.map((t) => (g.has(alpha.index.get(t)) ? -1 : target.idx(t)));
  const out = [];
  for (let s = 0; s < d.n; s++) {
    const o = [];
    for (let a = 0; a < d.k; a++) o.push([map[a], d.delta[s * d.k + a]]);
    out.push(o);
  }
  return determinize({ n: d.n, k: target.size, starts: [d.start], fin: d.fin, out });
}

// Insert(L) ∩ R: the strings of R obtained from a string of L by inserting
// symbols. This is the transducer Ins of Figure 4, composed with L and
// projected, then intersected with R. R (in practice L_base) is applied
// during the subset construction, so that only prefixes of R are explored.
//
// level "symbols": insert at least one symbol of `gamma` anywhere (the
// paper's definition). level "moves": insert at least one complete triplet
// p q D or halting pair q q; `states` and `dirs` identify the chunks.
export function insertInto(d, r, alpha, { level, gamma, states, dirs }) {
  const { k } = d;
  const kind = new Uint8Array(alpha.size);  // 0 Σ, 1 state, 2 direction
  for (const s of states) kind[alpha.idx(s)] = 1;
  for (const s of dirs) kind[alpha.idx(s)] = 2;
  const isGamma = new Uint8Array(alpha.size);
  for (const s of gamma) isGamma[alpha.idx(s)] = 1;
  // NFA state = (((rs * d.n + s) * 2 + f) * 2 + mode) * 3 + c: rs = state of r,
  // s = state of d, f = something inserted, mode 1 = the current chunk is
  // being inserted, c = state symbols read in the current chunk.
  const enc = (rs, s, f, mode, c) => (((rs * d.n + s) * 2 + f) * 2 + mode) * 3 + c;
  const dec = (x) => {
    const c = x % 3; x = (x - c) / 3;
    const mode = x % 2; x = (x - mode) / 2;
    const f = x % 2; x = (x - f) / 2;
    const s = x % d.n;
    return [(x - s) / d.n, s, f, mode, c];
  };
  const out = (x) => {
    const [rs, s, f, mode, c] = dec(x);
    const o = [];
    for (let a = 0; a < k; a++) {
      const r2 = r.delta[rs * k + a];
      const t = d.delta[s * k + a];
      if (level === "symbols") {
        o.push([a, enc(r2, t, f, 0, 0)]);
        if (isGamma[a]) o.push([a, enc(r2, s, 1, 0, 0)]);
      } else if (kind[a] === 1) {
        // c = 2: the previous chunk was a pair q q, and a new one starts.
        if (c === 0 || c === 2) { o.push([a, enc(r2, t, f, 0, 1)]); o.push([a, enc(r2, s, 1, 1, 1)]); }
        else o.push([a, mode ? enc(r2, s, f, 1, 2) : enc(r2, t, f, 0, 2)]);
      } else if (kind[a] === 2) {
        if (c === 2) o.push([a, mode ? enc(r2, s, f, 0, 0) : enc(r2, t, f, 0, 0)]);
      } else if (c === 0 && mode === 0) {
        o.push([a, enc(r2, t, f, 0, 0)]);
      }
    }
    return o;
  };
  const fin = (x) => {
    const [rs, s, f, mode, c] = dec(x);
    return r.fin[rs] && f && d.fin[s] && (level === "symbols" || (c === 0 && mode === 0) || c === 2);
  };
  return determinize({ k, starts: [enc(r.start, d.start, 0, 0, 0)], fin, out });
}

// ---------------------------------------------------------------------------
// Queries
// ---------------------------------------------------------------------------

export function accepts(d, alpha, tokens) {
  let s = d.start;
  for (const t of tokens) {
    const i = alpha.index.get(t);
    if (i === undefined) return false;
    s = d.delta[s * d.k + i];
  }
  return d.fin[s] === 1;
}

// States from which no final state is reachable.
export function deadStates(d) {
  const { k, n } = d;
  const rev = Array.from({ length: n }, () => []);
  for (let s = 0; s < n; s++) for (let a = 0; a < k; a++) rev[d.delta[s * k + a]].push(s);
  const live = new Uint8Array(n);
  const q = [];
  for (let s = 0; s < n; s++) if (d.fin[s]) { live[s] = 1; q.push(s); }
  while (q.length) for (const p of rev[q.pop()]) if (!live[p]) { live[p] = 1; q.push(p); }
  const dead = new Set();
  for (let s = 0; s < n; s++) if (!live[s]) dead.add(s);
  return dead;
}

// Number of states not counting a sink (a dead non-start state).
export function trimmedSize(d) {
  const dead = deadStates(d);
  return d.n - [...dead].filter((s) => s !== d.start).length;
}

export function isEmpty(d) { return deadStates(d).has(d.start); }

// The shortest (then lexicographically first by alphabet order) string
// accepted, or null.
export function shortest(d, alpha) {
  const { k } = d;
  const prev = new Int32Array(d.n).fill(-2);
  const via = new Int32Array(d.n);
  prev[d.start] = -1;
  const q = [d.start];
  for (let i = 0; i < q.length; i++) {
    const s = q[i];
    if (d.fin[s]) {
      const out = [];
      for (let t = s; prev[t] !== -1; t = prev[t]) out.push(alpha.tokens[via[t]]);
      return out.reverse();
    }
    for (let a = 0; a < k; a++) {
      const t = d.delta[s * k + a];
      if (prev[t] === -2) { prev[t] = s; via[t] = a; q.push(t); }
    }
  }
  return null;
}

// Are two DFAs over the same alphabet equivalent? Returns null or a
// shortest string accepted by exactly one of them.
export function difference(x, y, alpha) {
  return shortest(product(product(x, y, "minus"), product(y, x, "minus"), "or"), alpha);
}

// The shortest string accepted by d whose symbols outside `gamma` spell
// `word` (an array of tokens): an encoding of `word` in the language of d.
export function shortestWithProjection(d, alpha, gamma, word) {
  const g = new Set(gamma.map((s) => alpha.idx(s)));
  const { k } = d;
  const n = word.length;
  const key = (s, i) => s * (n + 1) + i;
  const prev = new Map([[key(d.start, 0), null]]);
  const q = [[d.start, 0]];
  for (let h = 0; h < q.length; h++) {
    const [s, i] = q[h];
    if (i === n && d.fin[s]) {
      const out = [];
      for (let p = prev.get(key(s, i)); p; p = prev.get(key(p.s, p.i))) out.push(alpha.tokens[p.a]);
      return out.reverse();
    }
    for (let a = 0; a < k; a++) {
      let j;
      if (g.has(a)) j = i;
      else if (i < n && alpha.tokens[a] === word[i]) j = i + 1;
      else continue;
      const t = d.delta[s * k + a];
      const kk = key(t, j);
      if (!prev.has(kk)) { prev.set(kk, { s, i, a }); q.push([t, j]); }
    }
  }
  return null;
}

// Edges of a DFA as [source, symbol, target] triples, optionally leaving out
// the dead states.
export function edges(d, alpha, { hideDead = true } = {}) {
  const dead = hideDead ? deadStates(d) : new Set();
  const states = [];
  for (let s = 0; s < d.n; s++) if (!dead.has(s) || s === d.start) states.push(s);
  const es = [];
  for (const s of states) {
    for (let a = 0; a < d.k; a++) {
      const t = d.delta[s * d.k + a];
      if (!dead.has(t) || t === d.start) es.push([s, alpha.tokens[a], t]);
    }
  }
  return { states, edges: es, finals: states.filter((s) => d.fin[s]), start: d.start };
}

// ---------------------------------------------------------------------------
// Printing
// ---------------------------------------------------------------------------

const PREC = { or: 1, minus: 1, and: 2, cat: 3, not: 4, star: 5, plus: 5, opt: 5, set: 6, eps: 6, empty: 6, named: 6 };

// Paper-style notation as HTML. `cls(token)` may return a CSS class per symbol.
export function toPaper(ast, cls = () => "") {
  const esc = (s) => String(s).replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]);
  const tok = (s) => `<span class="tk ${cls(s)}">${esc(s)}</span>`;
  const go = (x, ctx) => {
    let s;
    switch (x.t) {
      case "named": return `<span class="nm">${x.name}</span>`;
      case "set":
        if (x.name) return `<span class="nm">${x.name}</span>`;
        s = x.syms.length === 1 ? tok(x.syms[0]) : `{${x.syms.map(tok).join(", ")}}`;
        return s;
      case "eps": return "ε";
      case "empty": return "∅";
      case "cat": {
        // A little space after each direction symbol separates the triplets.
        const isDir = (y) => y.t === "set" && !y.name && y.syms.length === 1 && ["L", "S", "R", "C"].includes(y.syms[0]);
        s = x.xs.map((y, i) => go(y, PREC.cat) + (i < x.xs.length - 1 ? (isDir(y) ? "&ensp;" : "&#8202;") : "")).join("");
        break;
      }
      case "or": s = x.xs.map((y) => go(y, PREC.or + 0.5)).join(" ∪ "); break;
      case "and": s = x.xs.map((y) => go(y, PREC.and + 0.5)).join(" ∩ "); break;
      case "minus": s = `${go(x.a, PREC.minus)} − ${go(x.b, PREC.minus + 0.5)}`; break;
      case "not": s = `¬${go(x.x, PREC.not)}`; break;
      case "star": s = `${go(x.x, PREC.star + 0.5)}<sup>*</sup>`; break;
      case "plus": s = `${go(x.x, PREC.plus + 0.5)}<sup>+</sup>`; break;
      case "opt": return `(${go(x.x, 0)} ∪ ε)`;
      default: s = "?";
    }
    return PREC[x.t] < ctx ? `(${s})` : s;
  };
  return go(ast, 0);
}

// foma/xfst notation.
export function fomaSym(s) {
  return /^[A-Za-z][A-Za-z0-9_]*$|^[1-9][0-9]*$/.test(s) ? s : [...s].map((c) => (/[A-Za-z1-9]/.test(c) ? c : "%" + c)).join("");
}
export function toFoma(ast) {
  const go = (x, ctx) => {
    let s;
    switch (x.t) {
      case "named": return x.foma;
      case "set":
        if (x.name && x.foma) return x.foma;
        return x.syms.length === 1 ? fomaSym(x.syms[0]) : `[${x.syms.map(fomaSym).join("|")}]`;
      case "eps": return "0";
      case "empty": return "~[?*]";
      case "cat": s = x.xs.map((y) => go(y, PREC.cat)).join(" "); break;
      case "or": s = x.xs.map((y) => go(y, PREC.or + 0.5)).join(" | "); break;
      case "and": s = x.xs.map((y) => go(y, PREC.and + 0.5)).join(" & "); break;
      case "minus": s = `${go(x.a, PREC.minus)} - ${go(x.b, PREC.minus + 0.5)}`; break;
      case "not": s = `~${go(x.x, PREC.not)}`; break;
      case "star": s = `${go(x.x, PREC.star + 0.5)}*`; break;
      case "plus": s = `${go(x.x, PREC.plus + 0.5)}+`; break;
      case "opt": return `(${go(x.x, 0)})`;
      default: s = "?";
    }
    return PREC[x.t] < ctx ? `[${s}]` : s;
  };
  return go(ast, 0);
}
