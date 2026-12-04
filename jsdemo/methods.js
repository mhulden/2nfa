// The three constructions of the paper, as regular expressions over
// Δ = Σ ∪ Γ, plus explanatory checkers and generators for encodings.
//
// Encoding strings are token arrays. Between two input symbols (a
// "position") come move triplets p q D: in state p, reading the symbol that
// follows, M goes to state q and moves D. The last position (after the last
// symbol) holds q q (Methods 1 and 3: a final state at the right edge) or
// q q C (Method 2: a nonfinal state at the right edge).

import * as F from "./fsa.js";
import { moves, explore, runDeterministic } from "./twoway.js";

export const METHOD_NAMES = {
  1: "Method 1: 2DFA → 1DFA",
  2: "Method 2: 2NFA → 1DFA by complement",
  3: "Method 3: 2NFA → 1DFA directly",
  4: "Method 1′: 2NFA → 1DFA by licensing, one move per configuration (post-publication)",
};

// Canonical orders.
const stateOrder = (m) => new Map(m.states.map((s, i) => [s, i]));
const DIR_ORDER = { L: 0, S: 1, R: 2 };
function sortedMoves(m, p, a) {
  const so = stateOrder(m);
  return moves(m, p, a).slice().sort((x, y) => so.get(x.q) - so.get(y.q) || DIR_ORDER[x.d] - DIR_ORDER[y.d]);
}
function transOn(m, a) {
  return m.states.flatMap((p) => sortedMoves(m, p, a));
}

// ---------------------------------------------------------------------------
// Alphabets and shared pieces
// ---------------------------------------------------------------------------

export function alphabets(m, method) {
  const dirs = method === 2 ? ["L", "S", "R", "C"] : ["L", "S", "R"];
  const gamma = [...m.states, ...dirs];
  return {
    gamma,
    dirs,
    alpha: new F.Alphabet([...gamma, ...m.sigma]),
    sigmaAlpha: new F.Alphabet(m.sigma),
  };
}

function pieces(m, gamma) {
  const Sigma = F.set(m.sigma, "Σ", "A");
  const Q = F.set(m.states, "𝒬", "Q");
  const G = F.set(gamma, "Γ", "G");
  const D = F.set([...gamma, ...m.sigma], "Δ", "D");
  const Ds = F.named("Δ<sup>*</sup>", F.star(D), "D*");
  const Gs = F.named("Γ<sup>*</sup>", F.star(G), "G*");
  return { Sigma, Q, G, D, Ds, Gs, s: F.sym };
}

const triplet = (t) => F.cat(F.sym(t.p), F.sym(t.q), F.sym(t.d));

// ---------------------------------------------------------------------------
// The constructions. Each returns
//   { method, alpha, sigmaAlpha, gamma, parts: [{id, label, ast, note}],
//     steps: [{id, label, op, ...}], final }
// where steps describe the order of computation for the pipeline view.
// ---------------------------------------------------------------------------

export function construct(m, method) {
  const { alpha, sigmaAlpha, gamma } = alphabets(m, method);
  const P = pieces(m, gamma);
  const { Q, Sigma, Ds, Gs, s } = P;
  const parts = [];
  const add = (id, label, ast, note = "") => { parts.push({ id, label, ast, note }); return ast; };
  const steps = [];

  if (method === 1 || method === 4) {
    const T = {};
    for (const a of m.sigma) {
      const ts = transOn(m, a);
      T[a] = add(`T_${a}`, `T<sub>${a}</sub>`, ts.length ? F.or(...ts.map(triplet)) : F.EMPTY, `moves made while reading ${a}`);
    }
    const fin = m.states.filter((q) => m.finals.has(q));
    const Tend = add("Tend", "T<sub>end</sub>", fin.length ? F.or(...fin.map((q) => F.cat(s(q), s(q)))) : F.EMPTY, "a final state at the right edge");
    const Lbase = add("Lbase", "L<sub>base</sub>", F.cat(F.star(F.or(...m.sigma.map((a) => F.cat(F.plus(T[a]), s(a))))), Tend), "condition (1)");
    steps.push({ id: "Lbase", label: "L<sub>base</sub>", op: "compile", ast: Lbase });
    for (const q of m.states) {
      const Z = m.init.includes(q) ? F.EPS : F.EMPTY;
      const left = F.or(Z, F.cat(Ds, s(q), s("S"), Gs), F.cat(Ds, s(q), s("R"), Gs, Sigma, Gs));
      const right = F.or(F.cat(Gs, Sigma, Gs, s(q), s("L"), Ds), F.cat(Gs, s(q), s("S"), Ds));
      const lic = add(`Lic_${q}`, `L<sub>license<sub>${q}</sub></sub>`, F.not(F.cat(F.not(left), s(q), Q, F.not(right))),
        m.init.includes(q) ? `licensing for state ${q} (initial, so 𝒵 = ε)` : `licensing for state ${q}`);
      steps.push({ id: `Lic_${q}`, label: `∩ L<sub>license<sub>${q}</sub></sub>`, op: "and", ast: lic });
    }
    if (method === 4) {
      // Method 1′: at most one move from each state in each position, so the
      // string describes a partial function on configurations.
      const Dir = F.set(["L", "S", "R"], "{L,S,R}", "[L|S|R]");
      for (const p of m.states) {
        const one = add(`One_${p}`, `L<sub>one<sub>${p}</sub></sub>`, F.not(F.cat(Ds, s(p), Q, Dir, Gs, s(p), Q, Dir, Ds)),
          `at most one move from state ${p} in each position`);
        steps.push({ id: `One_${p}`, label: `∩ L<sub>one<sub>${p}</sub></sub>`, op: "and", ast: one });
      }
    }
    steps.push({ id: "h", label: "h(·): delete Γ", op: "h" });
  } else {
    // Methods 2 and 3 share the license conditions (2i-iii).
    const blocks = {};
    for (const a of m.sigma) {
      if (method === 2) {
        blocks[a] = F.cat(...m.states.map((p) => {
          const ts = sortedMoves(m, p, a);
          return F.opt(ts.length ? F.cat(...ts.map(triplet)) : F.cat(s(p), s(p), s("C")));
        }));
      } else {
        const ts = transOn(m, a);
        blocks[a] = ts.length ? F.cat(...ts.map((t) => F.opt(triplet(t)))) : F.EPS;
      }
      add(`B_${a}`, `T<sub>${a}</sub>`, blocks[a], method === 2
        ? `for each state p, either nothing or all of p's moves on ${a} (or p p C if there are none), in state order`
        : `any subset of the moves on ${a}, in a fixed order`);
    }
    const ends = method === 2
      ? m.states.filter((q) => !m.finals.has(q)).map((q) => F.opt(F.cat(s(q), s(q), s("C"))))
      : [F.opt(F.or(...m.states.filter((q) => m.finals.has(q)).map((q) => F.cat(s(q), s(q)))))];
    const Tend = add("Tend", "T<sub>end</sub>", F.cat(...ends), method === 2 ? "nonfinal states at the right edge, crashing" : "optionally, a final state at the right edge");
    const struct = F.cat(F.star(F.or(...m.sigma.map((a) => F.cat(blocks[a], s(a))))), Tend);
    const initOne = (p) => F.cat(Gs, s(p), Q, Ds);
    const init = method === 2 ? F.and(...m.init.map(initOne)) : F.or(...m.init.map(initOne));
    const Lbase = add("Lbase", "L<sub>base</sub>", F.and(struct, init),
      method === 2 ? "condition (1): structure, and every initial state is a source in the first position" : "condition (1): structure, and an initial state is a source in the first position");
    steps.push({ id: "Lbase", label: "L<sub>base</sub>", op: "compile", ast: Lbase });
    const targets = (d) => new Set(m.trans.filter((t) => t.d === d).map((t) => t.q));
    for (const p of m.states) {
      if (targets("R").has(p)) {
        const ast = add(`R_${p}`, `Req<sup>R</sup><sub>${p}</sub>`, F.not(F.cat(Ds, s(p), s("R"), F.not(F.cat(Gs, Sigma, Gs, s(p), Q, Ds)))),
          `(2ii) after a move to ${p} going right, ${p} is a source in the next position`);
        steps.push({ id: `R_${p}`, label: `∩ Req<sup>R</sup><sub>${p}</sub>`, op: "and", ast });
      }
      if (targets("L").has(p)) {
        const ctx = method === 2 ? F.or(F.cat(Ds, s(p), Q, Gs, Sigma, Gs), Gs) : F.cat(Ds, s(p), Q, Gs, Sigma, Gs);
        const ast = add(`L_${p}`, `Req<sup>L</sup><sub>${p}</sub>`, F.not(F.cat(F.not(ctx), s(p), s("L"), Ds)),
          method === 2 ? `(2i) after a move to ${p} going left, ${p} is a source in the previous position, or the move falls off the left edge`
            : `(2i) after a move to ${p} going left, ${p} is a source in the previous position`);
        steps.push({ id: `L_${p}`, label: `∩ Req<sup>L</sup><sub>${p}</sub>`, op: "and", ast });
      }
      if (targets("S").has(p)) {
        const ast = add(`S_${p}`, `Req<sup>S</sup><sub>${p}</sub>`,
          F.not(F.cat(F.not(F.or(F.cat(Ds, s(p), Q, Gs), F.cat(Ds, s(p)))), s(p), s("S"), F.not(F.cat(Gs, s(p), Q, Ds)))),
          `(2iii) after a move to ${p} staying, ${p} is a source in the same position`);
        steps.push({ id: `S_${p}`, label: `∩ Req<sup>S</sup><sub>${p}</sub>`, op: "and", ast });
      }
    }
    if (method === 2) {
      steps.push({ id: "h", label: "h(·): delete Γ", op: "h" });
      steps.push({ id: "co", label: "Σ<sup>*</sup> − ·", op: "complement" });
    } else {
      steps.push({ id: "ins", label: "Insert(L) ∩ L<sub>base</sub>", op: "insert" });
      steps.push({ id: "min", label: "L − Insert(L)", op: "minus" });
      const QQ = add("QQ", "Δ<sup>*</sup>𝒬𝒬", F.cat(Ds, Q, Q), "ends in a halting pair q q");
      steps.push({ id: "qq", label: "∩ Δ<sup>*</sup>𝒬𝒬", op: "and", ast: QQ });
      steps.push({ id: "h", label: "h(·): delete Γ", op: "h" });
    }
  }
  return { method, m, alpha, sigmaAlpha, gamma, parts, steps };
}

// Run the pipeline, reporting each stage. Returns
// { stages: [{id, label, n, ms}], L (the language over Δ before h), result }.
// L is Lbase ∩ licenses (Method 3: the minimal, qq-final strings).
// insert: "moves" (whole triplets, the default) or "symbols" (the paper's
// definition, which can also delete parts of neighbouring triplets).
export function compute(con, { onStage = () => {}, insert = "moves", order = "fixed" } = {}) {
  const { alpha, sigmaAlpha, gamma } = con;
  const memo = new WeakMap();
  const stages = [];
  const t0 = performance.now();
  const record = (step, d) => {
    const st = { id: step.id, label: step.label, n: d.n, trimmed: F.trimmedSize(d), ms: Math.round(performance.now() - t0) };
    stages.push(st);
    onStage(st);
    return d;
  };
  let cur = null, lbase = null, lang = null, inner = null;
  let steps = con.steps;
  if (order === "greedy") {
    // Intersect the conditions smallest-product-first (same language, smaller peaks).
    const ands = steps.filter((st) => st.op === "and" && st.id !== "QQ");
    const first = steps.filter((st) => st.op === "compile");
    let acc = F.compile(first[0].ast, alpha, memo);
    const order = [first[0]];
    const left = ands.map((st) => ({ st, d: F.compile(st.ast, alpha, memo) }));
    while (left.length) {
      let best = -1, bd = null;
      left.forEach((x, i) => { const p = F.product(acc, x.d, "and"); if (!bd || p.n < bd.n) { bd = p; best = i; } });
      order.push(left[best].st);
      left.splice(best, 1);
      acc = bd;
    }
    steps = [...order, ...steps.filter((st) => !order.includes(st))];
  }
  for (const step of steps) {
    switch (step.op) {
      case "compile": {
        const d = F.compile(step.ast, alpha, memo);
        if (step.id === "Lbase") lbase = d;
        cur = cur ? F.product(cur, d, "and") : d;
        break;
      }
      case "and": {
        const d = F.compile(step.ast, alpha, memo);
        cur = cur ? F.product(cur, d, "and") : d;
        break;
      }
      case "insert":
        lang = cur;
        cur = F.insertInto(lang, lbase, alpha, { level: insert, gamma, states: con.m.states, dirs: ["L", "S", "R"] });
        con.insertDFA = cur;
        break;
      case "minus": cur = F.product(lang, cur, "minus"); break;
      case "h":
        inner = cur;
        if (!lang) lang = cur;
        cur = F.deleteSymbols(cur, alpha, gamma, sigmaAlpha);
        break;
      case "complement": cur = F.complement(cur); break;
    }
    record(step, cur);
  }
  return { stages, L: lang, inner, result: cur, ms: Math.round(performance.now() - t0) };
}

// ---------------------------------------------------------------------------
// A foma script equivalent to the construction (in the style of 2nfa2foma.py)
// ---------------------------------------------------------------------------

// insert: "moves" (the corrected Insert, the default) or "symbols" (the paper's).
export function fomaScript(con, { insert = "moves" } = {}) {
  const { m, method } = con;
  const S = F.fomaSym;
  // Defined names must not clash with symbols (states, L, S, R, C, Σ).
  const nm = (id) => "X" + id.replace(/[^A-Za-z0-9]/g, "");
  const lines = [];
  lines.push(`# ${METHOD_NAMES[method].replace("→", "->")}, generated by the interactive demo`);
  lines.push(`define A [${m.sigma.map(S).join("|")}];  # Sigma`);
  lines.push(`define Q [${m.states.map(S).join("|")}];  # states`);
  lines.push(`define G [Q|${(method === 2 ? ["L", "S", "R", "C"] : ["L", "S", "R"]).join("|")}];  # Gamma`);
  lines.push(`define D [A|G];  # Delta`);
  lines.push(`define h(X) [X .o. G -> 0].2;  # delete Gamma`);
  for (const p of con.parts) {
    if (p.id === "QQ") continue;
    lines.push(`define ${nm(p.id)} ${F.toFoma(p.ast)};`);
  }
  const ids = con.parts.filter((p) => p.id === "Lbase" || /^(Lic|One|R|L|S)_/.test(p.id)).map((p) => nm(p.id));
  lines.push(`define Lang ${ids.join(" & ")};`);
  if (method === 1 || method === 4) lines.push("regex h(Lang);");
  if (method === 2) lines.push("regex A* - h(Lang);");
  if (method === 3) {
    lines.push(insert === "symbols"
      ? `define Insert(Z) [Z .o. [?* [0:G]+ ?*]+ .o. ${nm("Lbase")}].2;  # inserts single Gamma symbols (as in the paper)`
      : `define Insert(Z) [Z .o. [?* [0 .x. [Q Q (\\[A|Q])]]+ ?*]+ .o. ${nm("Lbase")}].2;  # inserts whole moves p q D or pairs q q`);
    lines.push("regex h([Lang - Insert(Lang)] & [D* Q Q]);");
  }
  lines.push("print size");
  return lines.join("\n") + "\n";
}

// ---------------------------------------------------------------------------
// Encodings: parsing, printing, generating
// ---------------------------------------------------------------------------

export function tokenizeEncoding(text, m, method) {
  const toks = [...m.states, ...(method === 2 ? ["L", "S", "R", "C"] : ["L", "S", "R"]), ...m.sigma].sort((a, b) => b.length - a.length);
  const out = [];
  const s = text.replace(/\s+/g, " ").trim();
  let i = 0;
  while (i < s.length) {
    if (s[i] === " ") { i++; continue; }
    const t = toks.find((x) => s.startsWith(x, i));
    if (!t) return { tokens: out, bad: s.slice(i, i + 1) };
    out.push(t);
    i += t.length;
  }
  return { tokens: out, bad: null };
}

// Split an encoding into positions. Returns
// { syms: [{tok, idx}], pos: [[chunk]] } where a chunk is
// { toks: [...], idx: first token index, p, q, d } (d = null for a pair).
export function segment(tokens, m) {
  const sig = new Set(m.sigma);
  const pos = [[]];
  const syms = [];
  let buf = [];
  let start = 0;
  const flush = () => {
    const cur = pos[pos.length - 1];
    for (let j = 0; j < buf.length;) {
      const take = buf.length - j >= 3 && !m.states.includes(buf[j + 2]) ? 3 : Math.min(2, buf.length - j);
      const toks = buf.slice(j, j + take);
      cur.push({ toks, idx: start + j, p: toks[0], q: toks[1], d: toks[2] ?? null });
      j += take;
    }
    buf = [];
  };
  tokens.forEach((t, i) => {
    if (sig.has(t)) {
      flush();
      syms.push({ tok: t, idx: i });
      pos.push([]);
      start = i + 1;
    } else {
      if (!buf.length) start = i;
      buf.push(t);
    }
  });
  flush();
  return { syms, pos };
}

export function encodingText(tokens, m) {
  const { syms, pos } = segment(tokens, m);
  const parts = [];
  pos.forEach((chunks, i) => {
    if (chunks.length) parts.push(chunks.map((c) => c.toks.join("")).join(" "));
    if (i < syms.length) parts.push(syms[i].tok);
  });
  return parts.join("  ");
}

// Method 1: the triplets of the deterministic run, by position in order of
// first use, then the halting pair. null if M does not accept.
export function encode1(m, w) {
  const run = runDeterministic(m, w);
  if (run.outcome !== "accept") return null;
  const pos = Array.from({ length: w.length + 1 }, () => []);
  for (const st of run.steps) {
    if (st.t) {
      const k = `${st.t.p}${st.t.q}${st.t.d}`;
      if (!pos[st.i].some((t) => `${t.p}${t.q}${t.d}` === k)) pos[st.i].push(st.t);
    }
  }
  const last = run.steps[run.steps.length - 1];
  const toks = [];
  pos.forEach((ts, i) => {
    for (const t of ts) toks.push(t.p, t.q, t.d);
    if (i < w.length) toks.push(w[i]);
  });
  toks.push(last.q, last.q);
  return toks;
}

// Method 1′: the moves of a shortest accepting computation of a 2NFA, by
// position in order of first use (so the initial move comes first), then the
// halting pair. A shortest computation visits no configuration twice, so each
// configuration contributes one move. null if M rejects.
export function encode1p(m, w) {
  const ex = explore(m, w);
  if (!ex.accepted) return null;
  const pos = Array.from({ length: w.length + 1 }, () => []);
  for (const st of ex.path) if (st.t) pos[st.i].push(st.t);
  const toks = [];
  pos.forEach((ts, i) => {
    for (const t of ts) toks.push(t.p, t.q, t.d);
    if (i < w.length) toks.push(w[i]);
  });
  const last = ex.path[ex.path.length - 1];
  toks.push(last.q, last.q);
  return toks;
}

// Method 2: the closure of the initial configurations (all reachable
// configurations, each with all its moves), as a rejection certificate.
// Final states that reach the right edge cannot be written down (there is no
// halting triplet for them); they are returned in `accepting`, and the tokens
// are then not a valid certificate.
export function encode2(m, w) {
  const ex = explore(m, w);
  const n = w.length;
  const toks = [];
  const accepting = [];
  for (let i = 0; i <= n; i++) {
    for (const q of m.states) {
      if (!ex.reach.has(ex.key(i, q))) continue;
      if (i === n) {
        if (m.finals.has(q)) accepting.push(q);
        else toks.push(q, q, "C");
      } else {
        const ts = sortedMoves(m, q, w[i]);
        if (ts.length) for (const t of ts) toks.push(t.p, t.q, t.d);
        else toks.push(q, q, "C");
      }
    }
    if (i < n) toks.push(w[i]);
  }
  return { tokens: toks, ok: !accepting.length, accepting, explore: ex };
}

// Method 3: the moves of a shortest accepting computation, then the halting pair.
export function encode3(m, w) {
  const ex = explore(m, w);
  if (!ex.accepted) return null;
  const n = w.length;
  const so = stateOrder(m);
  const pos = Array.from({ length: n + 1 }, () => []);
  for (const st of ex.path) if (st.t) pos[st.i].push(st.t);
  const toks = [];
  pos.forEach((ts, i) => {
    ts.sort((x, y) => so.get(x.p) - so.get(y.p) || so.get(x.q) - so.get(y.q) || DIR_ORDER[x.d] - DIR_ORDER[y.d]);
    for (const t of ts) toks.push(t.p, t.q, t.d);
    if (i < n) toks.push(w[i]);
  });
  const last = ex.path[ex.path.length - 1];
  toks.push(last.q, last.q);
  return toks;
}

// ---------------------------------------------------------------------------
// Checkers: explain whether an encoding satisfies the conditions.
// Returns { ok, errors: [string], chunks: [...], arcs: [{from, to, kind}] }
// where chunks are the segment() chunks annotated with { pos, status, why }
// (status "ok" | "bad" | "spurious") and arcs connect chunk ids.
// ---------------------------------------------------------------------------

function annotate(tokens, m) {
  const seg = segment(tokens, m);
  const chunks = [];
  seg.pos.forEach((cs, i) => cs.forEach((c) => { c.pos = i; c.id = chunks.length; chunks.push(c); }));
  return { seg, chunks, n: seg.syms.length };
}

const symAt = (seg, i) => seg.syms[i]?.tok;
const isState = (m, x) => m.states.includes(x);
const isMove = (m, c, a) => c.d && moves(m, c.p, a).some((t) => t.q === c.q && t.d === c.d);

export function check1(tokens, m, { one = false } = {}) {
  const { seg, chunks, n } = annotate(tokens, m);
  const errors = [];
  const arcs = [];
  // Condition (1).
  for (const c of chunks) {
    c.status = "ok"; c.why = [];
    if (c.pos < n) {
      if (!(c.toks.length === 3 && isState(m, c.p) && isState(m, c.q) && ["L", "S", "R"].includes(c.d))) { c.status = "bad"; c.why.push("not a triplet p q D"); }
      else if (!isMove(m, c, symAt(seg, c.pos))) { c.status = "bad"; c.why.push(`M has no move ${c.p} –${symAt(seg, c.pos)},${c.d}→ ${c.q}`); }
    } else if (!(c.toks.length === 2 && c.p === c.q && m.finals.has(c.p))) {
      c.status = "bad"; c.why.push(c.toks.length === 2 && c.p === c.q ? `${c.p} is not a final state` : "the last position may only hold a pair q q with q final");
    }
  }
  for (let i = 0; i < n; i++) if (!seg.pos[i].length) errors.push(`(1) position ${i} (before ${symAt(seg, i)}) needs at least one move`);
  const endc = seg.pos[n] || [];
  if (endc.length !== 1) errors.push(endc.length ? "(1) the last position must hold exactly one pair q q" : "(1) the string must end in a pair q q, q final");
  // Condition (2): every pair p q is licensed.
  const at = (i) => (i >= 0 && i <= n ? seg.pos[i] : []);
  for (const c of chunks) {
    if (c.status === "bad") continue;
    const lic = [];
    if (c.idx === 0 && m.init.includes(c.p)) lic.push({ kind: "init" });
    for (const o of at(c.pos)) if (o !== c && o.d === "S" && o.q === c.p) lic.push({ kind: "S", from: o.id });
    for (const o of at(c.pos + 1)) if (o.d === "L" && o.q === c.p) lic.push({ kind: "L", from: o.id });
    for (const o of at(c.pos - 1)) if (o.d === "R" && o.q === c.p) lic.push({ kind: "R", from: o.id });
    c.licensers = lic;
    if (!lic.length) { c.status = "bad"; c.why.push(`nothing licenses state ${c.p} here: no ${c.p}R in the preceding position, no ${c.p}L in the following one, no ${c.p}S in this one${c.idx === 0 ? "" : ", and it is not the first move of the string"}`); }
    for (const l of lic) if (l.from !== undefined) arcs.push({ from: l.from, to: c.id, kind: l.kind });
  }
  // Method 1′, condition (3): at most one move from each state in each position.
  if (one) {
    const seen = new Map();
    for (const c of chunks) {
      if (!c.d) continue;
      const k = `${c.pos}:${c.p}`;
      if (!seen.has(k)) { seen.set(k, c); continue; }
      c.status = "bad";
      c.why.push(`a second move from state ${c.p} in this position (after ${seen.get(k).toks.join("")}): condition (3) allows one`);
    }
  }
  const bad = chunks.filter((c) => c.status === "bad");
  return { ok: !errors.length && !bad.length, errors, chunks, arcs, seg };
}

// Methods 2 and 3.
export function check23(tokens, m, method) {
  const { seg, chunks, n } = annotate(tokens, m);
  const errors = [];
  const arcs = [];
  const so = stateOrder(m);
  for (const c of chunks) { c.status = "ok"; c.why = []; }
  // Condition (1): structure of each position.
  for (let i = 0; i <= n; i++) {
    const cs = seg.pos[i];
    const a = symAt(seg, i);
    if (i < n) {
      for (const c of cs) {
        if (c.toks.length !== 3 || !isState(m, c.p) || !isState(m, c.q)) { c.status = "bad"; c.why.push("not a triplet p q D"); continue; }
        if (c.d === "C") {
          if (method === 3) { c.status = "bad"; c.why.push("Method 3 has no crash triplets"); }
          else if (c.p !== c.q) { c.status = "bad"; c.why.push("a crash triplet has the form p p C"); }
          else if (moves(m, c.p, a).length) { c.status = "bad"; c.why.push(`${c.p} does have moves on ${a}; list those instead`); }
        } else if (!isMove(m, c, a)) { c.status = "bad"; c.why.push(`M has no move ${c.p} –${a},${c.d}→ ${c.q}`); }
      }
      const good = cs.filter((c) => c.status === "ok");
      // Canonical order, no repetitions.
      const rank = (c) => so.get(c.p) * 1e6 + so.get(c.q) * 10 + (c.d === "C" ? 3 : DIR_ORDER[c.d]);
      for (let j = 1; j < good.length; j++) {
        if (rank(good[j]) <= rank(good[j - 1])) { errors.push(`(1) position ${i}: triplets must be in state order without repeats (the fixed order keeps the expression small)`); break; }
      }
      if (method === 2) {
        const srcs = new Set(good.map((c) => c.p));
        for (const p of srcs) {
          const need = moves(m, p, a);
          const have = good.filter((c) => c.p === p && c.d !== "C");
          if (need.length && have.length !== need.length) {
            errors.push(`(1) position ${i}: state ${p} is present, so all ${need.length} of its moves on ${a} must be listed`);
            for (const c of good.filter((c) => c.p === p)) { c.status = "bad"; c.why.push(`${p} has ${need.length} moves on ${a}; all must be listed`); }
          }
        }
      }
    } else {
      for (const c of cs) {
        if (method === 2) {
          if (!(c.toks.length === 3 && c.p === c.q && c.d === "C" && isState(m, c.p))) { c.status = "bad"; c.why.push("the last position may only hold crash triplets q q C"); }
          else if (m.finals.has(c.p)) { c.status = "bad"; c.why.push(`${c.p} is final: reaching the right edge in ${c.p} accepts, so it cannot be part of a rejection`); }
        } else if (!(c.toks.length === 2 && c.p === c.q && isState(m, c.p))) { c.status = "bad"; c.why.push("the last position may only hold a pair q q"); }
        else if (!m.finals.has(c.p)) { c.status = "bad"; c.why.push(`${c.p} is not final`); }
      }
      if (method === 3 && cs.length > 1) errors.push("(1) at most one halting pair");
    }
  }
  // Initial states in the first position.
  const firstSrc = new Set(seg.pos[0].filter((c) => c.status === "ok").map((c) => c.p));
  if (method === 2) {
    for (const p of m.init) if (!firstSrc.has(p)) errors.push(`(1) the initial state ${p} must be a source in the first position`);
  } else if (!m.init.some((p) => firstSrc.has(p))) {
    errors.push(`(1) an initial state (${m.init.join(", ")}) must be a source in the first position`);
  }
  for (const c of seg.pos[0]) if (c.status === "ok" && m.init.includes(c.p)) c.initial = true;
  // Condition (2): every move's target is a source where the move lands.
  const at = (i) => (i >= 0 && i <= n ? seg.pos[i] : []);
  for (const c of chunks) {
    if (c.status !== "ok" || !c.d || c.d === "C") continue;
    const j = c.pos + (c.d === "R" ? 1 : c.d === "L" ? -1 : 0);
    if (j < 0) {
      if (method === 2) { c.fallsOff = true; continue; }
      c.status = "bad"; c.why.push("this move falls off the left edge"); continue;
    }
    const succ = at(j).filter((o) => o.p === c.q && o.status !== "bad");
    if (!succ.length) {
      c.status = "bad";
      const where = c.d === "R" ? "following" : c.d === "L" ? "preceding" : "same";
      c.why.push(j === n && c.d === "R" && method === 2 && m.finals.has(c.q)
        ? `${c.q} reaches the right edge and is final: this is an accepting computation, which a rejection certificate cannot contain`
        : j === n && method === 3 && !m.finals.has(c.q) ? `${c.q} reaches the right edge but is not final`
          : `requires ${c.q} as a source in the ${where} position`);
    }
    for (const o of succ) arcs.push({ from: c.id, to: o.id, kind: c.d });
  }
  const res = { errors, chunks, arcs, seg };
  if (method === 3) {
    res.halts = seg.pos[n].some((c) => !c.d && c.status !== "bad");
    // Spurious moves: not reachable from an initial move.
    const reach = new Set();
    const st = chunks.filter((c) => c.initial);
    st.forEach((c) => reach.add(c.id));
    while (st.length) {
      const c = st.pop();
      for (const a of arcs) if (a.from === c.id && !reach.has(a.to)) { reach.add(a.to); st.push(chunks[a.to]); }
    }
    for (const c of chunks) if (c.status === "ok" && !reach.has(c.id)) { c.status = "spurious"; c.why.push("not reachable from the initial move: deleting it leaves a string that is still in L"); }
    // Several moves from one configuration: all but one can go.
    const bySrc = new Map();
    for (const c of chunks) if (c.status === "ok" && c.d) { const k = `${c.pos}:${c.p}`; bySrc.set(k, [...(bySrc.get(k) || []), c]); }
    res.branching = [...bySrc.values()].filter((v) => v.length > 1);
    res.spurious = chunks.filter((c) => c.status === "spurious");
  }
  res.ok = !errors.length && !chunks.some((c) => c.status === "bad");
  res.minimal = method === 3 ? res.ok && !res.spurious.length && !res.branching.length : undefined;
  return res;
}

export function check(tokens, m, method) {
  return method === 1 ? check1(tokens, m) : method === 4 ? check1(tokens, m, { one: true }) : check23(tokens, m, method);
}

// A Γ-subsequence of `tokens` that is in the DFA `d` (deleting at least one
// Γ symbol), or null: a witness that tokens ∈ Insert(L).
export function shorterInL(tokens, d, alpha, gamma) {
  const g = new Set(gamma);
  const n = tokens.length;
  // BFS over (index in tokens, DFA state, deleted?) maximizing nothing; we
  // just want any accepted path with a deletion, preferring more deletions.
  const key = (i, s, f) => (i * d.n + s) * 2 + f;
  const prev = new Map([[key(0, d.start, 0), null]]);
  const q = [[0, d.start, 0]];
  let found = null;
  for (let h = 0; h < q.length && !found; h++) {
    const [i, s, f] = q[h];
    if (i === n) { if (f && d.fin[s]) found = [i, s, f]; continue; }
    const t = tokens[i];
    const opts = [];
    if (g.has(t)) opts.push([i + 1, s, 1, false]);
    const a = alpha.index.get(t);
    if (a !== undefined) opts.push([i + 1, d.delta[s * d.k + a], f, true]);
    for (const [j, s2, f2, kept] of opts) {
      const kk = key(j, s2, f2);
      if (!prev.has(kk)) { prev.set(kk, { i, s, f, kept }); q.push([j, s2, f2]); }
    }
  }
  if (!found) return null;
  const keep = new Array(n).fill(false);
  let [i, s, f] = found;
  for (let p = prev.get(key(i, s, f)); p; p = prev.get(key(p.i, p.s, p.f))) { keep[p.i] = p.kept; }
  return tokens.filter((_, j) => keep[j]);
}

// The same, deleting whole moves only (matching insert = "moves").
export function shorterInLMoves(tokens, d, alpha, m) {
  const { syms, pos } = segment(tokens, m);
  const units = [];
  pos.forEach((cs, i) => { for (const c of cs) units.push({ toks: c.toks, del: true }); if (i < syms.length) units.push({ toks: [syms[i].tok], del: false }); });
  const step = (s, toks) => { for (const t of toks) { const a = alpha.index.get(t); if (a === undefined) return -1; s = d.delta[s * d.k + a]; } return s; };
  const key = (i, s, f) => (i * d.n + s) * 2 + f;
  const prev = new Map([[key(0, d.start, 0), null]]);
  const q = [[0, d.start, 0]];
  for (let h = 0; h < q.length; h++) {
    const [i, s, f] = q[h];
    if (i === units.length) {
      if (!f || !d.fin[s]) continue;
      const keep = [];
      for (let p = prev.get(key(i, s, f)), j = i; p; p = prev.get(key(p.i, p.s, p.f))) keep.push(p.kept ? units[p.i].toks : []);
      return keep.reverse().flat();
    }
    const u = units[i];
    const opts = u.del ? [[s, 1, false], [step(s, u.toks), f, true]] : [[step(s, u.toks), f, true]];
    for (const [s2, f2, kept] of opts) {
      if (s2 < 0) continue;
      const kk = key(i + 1, s2, f2);
      if (!prev.has(kk)) { prev.set(kk, { i, s, f, kept }); q.push([i + 1, s2, f2]); }
    }
  }
  return null;
}
