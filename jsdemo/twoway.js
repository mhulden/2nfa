// Two-way finite automata (2DFA/2NFA) as in Section 2 of the paper: no
// endmarkers; the machine accepts by moving off the right edge of the input in
// a final state. Moving off the left edge, having no transition, or arriving
// at the right edge in a nonfinal state is a crash.

export const DIRS = ["L", "S", "R"];
const RESERVED = new Set(["L", "S", "R", "C"]);

// M = { states: string[], sigma: string[], init: string[], finals: Set,
//       trans: [{p, q, a, d}] }  (p --a--> q, moving d)
export function parse2NFA(text) {
  const states = [];
  const seen = new Set();
  const addState = (s) => { if (!seen.has(s)) { seen.add(s); states.push(s); } };
  const sigma = [];
  const trans = [];
  const finals = new Set();
  let init = null;
  const errors = [];
  text.split("\n").forEach((raw, i) => {
    const line = raw.replace(/^\s*(#|\/\/).*$/, "").replace(/\s\/\/.*$/, "").trim();
    if (!line) return;
    const f = line.split(/\s+/);
    if (/^(initial|init|start)$/i.test(f[0])) {
      init = f.slice(1);
      init.forEach(addState);
    } else if (f.length === 4) {
      const [p, q, a, d] = f;
      if (!DIRS.includes(d)) errors.push(`line ${i + 1}: direction must be L, S or R`);
      addState(p); addState(q);
      if (!sigma.includes(a)) sigma.push(a);
      if (!trans.some((t) => t.p === p && t.q === q && t.a === a && t.d === d)) trans.push({ p, q, a, d });
    } else if (f.length === 1) {
      addState(f[0]);
      finals.add(f[0]);
    } else {
      errors.push(`line ${i + 1}: expected "source target symbol direction" or a single final state`);
    }
  });
  if (!init) init = seen.has("0") ? ["0"] : states.slice(0, 1);
  for (const a of sigma) {
    if (seen.has(a)) errors.push(`symbol "${a}" is also a state name; the alphabets must be disjoint`);
    if (RESERVED.has(a)) errors.push(`symbol "${a}" is reserved for directions (L, S, R, C)`);
  }
  for (const s of states) if (RESERVED.has(s)) errors.push(`state "${s}" clashes with a direction symbol`);
  if (!states.length) errors.push("no states");
  sigma.sort();
  states.sort((x, y) => (/^\d+$/.test(x) && /^\d+$/.test(y) ? Number(x) - Number(y) : x < y ? -1 : x > y ? 1 : 0));
  return { m: { states, sigma, init, finals, trans }, errors };
}

export function format2NFA(m) {
  const lines = m.trans.map((t) => `${t.p}\t${t.q}\t${t.a}\t${t.d}`);
  if (!(m.init.length === 1 && m.init[0] === "0")) lines.unshift(`initial ${m.init.join(" ")}`);
  for (const f of m.states) if (m.finals.has(f)) lines.push(f);
  return lines.join("\n");
}

export function moves(m, p, a) { return m.trans.filter((t) => t.p === p && t.a === a); }

export function isDeterministic(m) {
  if (m.init.length !== 1) return false;
  const seen = new Set();
  for (const t of m.trans) {
    const k = `${t.p}\u0000${t.a}`;
    if (seen.has(k)) return false;
    seen.add(k);
  }
  return true;
}

// The configuration graph of M on the word w (an array of symbols).
// A configuration is (i, q): state q scanning position i (i = n: past the end).
export function explore(m, w) {
  const n = w.length;
  const key = (i, q) => `${i}:${q}`;
  const reach = new Map();       // key -> {i, q, dist, prev}
  const edges = [];              // {from: {i,q}, to: {i,q} | null, t, crash}
  const queue = [];
  for (const q of m.init) {
    if (!reach.has(key(0, q))) { reach.set(key(0, q), { i: 0, q, dist: 0, prev: null }); queue.push([0, q]); }
  }
  for (let h = 0; h < queue.length; h++) {
    const [i, q] = queue[h];
    if (i === n) continue;
    const ms = moves(m, q, w[i]);
    for (const t of ms) {
      const j = i + (t.d === "R" ? 1 : t.d === "L" ? -1 : 0);
      if (j < 0) { edges.push({ from: { i, q }, to: null, t, crash: "left" }); continue; }
      edges.push({ from: { i, q }, to: { i: j, q: t.q }, t });
      if (!reach.has(key(j, t.q))) {
        reach.set(key(j, t.q), { i: j, q: t.q, dist: reach.get(key(i, q)).dist + 1, prev: { i, q, t } });
        queue.push([j, t.q]);
      }
    }
  }
  // Accepting configurations, and a shortest accepting path.
  const acc = m.states.filter((q) => m.finals.has(q) && reach.has(key(n, q)));
  let path = null;
  if (acc.length) {
    const best = acc.map((q) => reach.get(key(n, q))).sort((x, y) => x.dist - y.dist)[0];
    path = [];
    for (let c = best; c.prev; c = reach.get(key(c.prev.i, c.prev.q))) path.push({ i: c.prev.i, q: c.prev.q, t: c.prev.t });
    path.reverse();
    path.push({ i: n, q: best.q, t: null });
  }
  const stuck = [...reach.values()].filter((c) => c.i < n && moves(m, c.q, w[c.i]).length === 0);
  const endNonfinal = [...reach.values()].filter((c) => c.i === n && !m.finals.has(c.q));
  return { n, reach, edges, accepted: acc.length > 0, path, stuck, endNonfinal, key };
}

export function accepts(m, w) { return explore(m, w).accepted; }

// The run of a deterministic machine, configuration by configuration, until it
// halts, crashes or repeats a configuration.
export function runDeterministic(m, w, limit = 500) {
  const n = w.length;
  const steps = [];
  const seen = new Map();
  let i = 0, q = m.init[0];
  for (;;) {
    const k = `${i}:${q}`;
    if (seen.has(k)) return { steps, outcome: "loop", loopFrom: seen.get(k) };
    seen.set(k, steps.length);
    if (i === n) {
      steps.push({ i, q, t: null });
      return { steps, outcome: m.finals.has(q) ? "accept" : "reject-end" };
    }
    const ms = moves(m, q, w[i]);
    if (ms.length === 0) { steps.push({ i, q, t: null }); return { steps, outcome: "stuck" }; }
    const t = ms[0];
    steps.push({ i, q, t });
    const j = i + (t.d === "R" ? 1 : t.d === "L" ? -1 : 0);
    if (j < 0) return { steps, outcome: "left" };
    i = j; q = t.q;
    if (steps.length > limit) return { steps, outcome: "limit" };
  }
}

// All words over sigma up to length maxLen (shortlex order), capped.
export function* words(sigma, maxLen, cap = 20000) {
  let count = 0;
  let layer = [[]];
  for (let len = 0; len <= maxLen; len++) {
    for (const w of layer) { if (count++ >= cap) return; yield w; }
    if (len < maxLen) layer = layer.flatMap((w) => sigma.map((a) => [...w, a]));
  }
}

// Split an input string into symbols: by spaces if it contains any, otherwise
// greedily by the longest matching symbol.
export function tokenize(text, sigma) {
  text = text.trim();
  if (!text || text === "ε" || text === "-") return { word: [], bad: null };
  if (/\s/.test(text)) {
    const word = text.split(/\s+/);
    const bad = word.find((s) => !sigma.includes(s));
    return { word, bad: bad ?? null };
  }
  const word = [];
  const byLen = [...sigma].sort((x, y) => y.length - x.length);
  let i = 0;
  while (i < text.length) {
    const s = byLen.find((x) => text.startsWith(x, i));
    if (!s) return { word, bad: text[i] };
    word.push(s);
    i += s.length;
  }
  return { word, bad: null };
}

export const wordText = (w) => (w.length === 0 ? "ε" : w.every((s) => s.length === 1) ? w.join("") : w.join(" "));

// ---------------------------------------------------------------------------
// Example machines
// ---------------------------------------------------------------------------

// Hand-placed coordinates (in a 0..100 x 0..60 box) for drawing.
export const PRESETS = {
  fig1: {
    title: "Figure 1: 2DFA for (a|ba)*(b|ε)",
    text: "0 0 a R\n0 1 b R\n1 1 a R\n1 2 b L\n2 0 a R\n2 2 b L\n0\n1\n2",
    pos: { 0: [14, 38], 1: [50, 38], 2: [86, 38] },
    word: "bab",
    note: "The paper's running example. All states are final, so the machine accepts unless it crashes off the left edge or loops; it does both exactly on the words that contain bb.",
  },
  nfa: {
    title: "Nondeterministic (repository example 2)",
    text: "0 0 a R\n0 1 a L\n0 1 b R\n1 1 a R\n1 2 b L\n2 0 a R\n2 2 b L\n1\n2",
    pos: { 0: [14, 42], 1: [50, 42], 2: [86, 42] },
    word: "abab",
    note: "Figure 1's machine with one extra nondeterministic move, 0 –a,L→ 1, and state 0 made nonfinal. This is example2.att in the reference implementation (the appendix's automaton (b), renumbered).",
  },
  cycle: {
    title: "A 2NFA outside Method 1's scope",
    text: "0 0 a R\n0 1 b R\n1 1 a R\n1 2 a R\n2 1 a L\n1",
    pos: { 0: [14, 38], 1: [50, 38], 2: [86, 38] },
    word: "aa",
    // A string of Method 1's language for aa, which M rejects: the start's own
    // run (00R, 00R) plus a loop of states 1 and 2 that licenses itself.
    bad: "00R 11R 12R a 00R 11R 21L a 11",
    note: "State 0 skips a's until it reads a b; it accepts exactly the words with one b, a* b a*. States 1 and 2 can bounce between two positions forever. Method 1 assumes determinism; here that loop can license itself in its encoding, so Method 1 (try it) accepts too much, for example aa, while Methods 1′, 2 and 3 are exact.",
  },
  sixth: {
    title: "Figure 5: 6th symbol from the end is a",
    text: "0 1 # R\n1 1 a R\n1 1 b R\n1 2 # L\n2 3 a L\n2 3 b L\n3 4 a L\n3 4 b L\n4 5 a L\n4 5 b L\n5 6 a L\n5 6 b L\n6 7 a L\n6 7 b L\n7 8 a R\n8 8 a R\n8 8 b R\n8 9 # R\n9",
    pos: { 0: [4, 34], 1: [14.5, 34], 2: [25, 34], 3: [35.5, 34], 4: [46, 34], 5: [56.5, 34], 6: [67, 34], 7: [77.5, 34], 8: [88, 34], 9: [98, 34] },
    wide: true,
    word: "#abbbbbb#",
    note: "The machine of the paper's Figure 5 (and Table 1), with # as explicit endmarkers: it walks to the right end, steps back six symbols and checks for an a. A one-way DFA needs to remember the last six symbols.",
  },
  stay: {
    title: "A 2DFA with a stay move: every b follows an a",
    text: "0 0 a R\n0 1 b S\n1 2 b L\n2 3 a R\n3 0 b R\n0",
    pos: { 0: [12, 30], 1: [40, 52], 2: [68, 30], 3: [40, 8] },
    word: "aab",
    note: "On a b, the machine stays put to switch into checking mode (state 1), steps back to make sure the previous symbol is an a, and returns. It accepts (a|ab)*.",
  },
};
