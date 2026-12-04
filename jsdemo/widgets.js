// Interactive pieces shared by the slides and the playground.

import { esc, gridSVG, machineSVG, reachData, dfaSVG } from "./draw.js";
import { runDeterministic, explore, tokenize, wordText, moves } from "./twoway.js";
import { check, segment, tokenizeEncoding, encodingText } from "./methods.js";
import * as F from "./fsa.js";

// ---------------------------------------------------------------------------
// Encoding strip: chips for the moves, grouped by position, with arcs.
// ---------------------------------------------------------------------------

const ARC_LABEL = {
  1: { R: "licensed by a right move from the preceding position", L: "licensed by a left move from the following position", S: "licensed by a stay move in the same position" },
  2: { R: "requires the target as a source in the next position", L: "requires the target in the previous position", S: "requires the target in the same position" },
};
ARC_LABEL[3] = ARC_LABEL[2];

export function chipHTML(c, extra = "") {
  const t = c.toks;
  const d = t[2] !== undefined ? `<span class="d ${t[2] === "C" ? "C" : ""}">${esc(t[2])}</span>` : "";
  return `<span class="chip ${extra}" data-cid="${c.id}" data-mid="${c.d && c.d !== "C" ? `${c.pos}:${c.p}:${c.q}:${c.d}` : ""}"><span class="s">${esc(t[0] ?? "")}</span><span class="t">${esc(t[1] ?? "")}</span>${d}</span>`;
}

// Render an encoding. Returns a controller { setHover(mid) } for linking.
// opts: { m, method, tokens, onHover(mid|null), legend: true, verdictText }
export function renderEncoding(root, opts) {
  const { m, method, tokens } = opts;
  const lic = method === 1 || method === 4;  // licensing methods: arrows point to the licensed pair
  const res = check(tokens, m, method);
  const { seg, chunks, arcs } = res;
  let html = `<div class="enc"><svg class="enc-arcs"></svg><div class="enc-strip">`;
  seg.pos.forEach((cs, i) => {
    html += `<span class="enc-pos ${cs.length ? "" : "empty"}" data-pos="${i}">`;
    for (const c of cs) {
      const cls = [c.status === "bad" ? "bad" : c.status === "spurious" ? "spurious" : "", c.d ? "" : "end", (lic ? c.licensers?.some((l) => l.kind === "init") : c.initial) ? "init" : ""].join(" ");
      html += chipHTML(c, cls);
    }
    html += `</span>`;
    if (i < seg.syms.length) html += `<span class="enc-sym">${esc(seg.syms[i].tok)}</span>`;
  });
  html += `</div>`;
  if (opts.legend !== false) {
    html += `<div class="enc-legend"><span><i style="border-color:var(--kR)"></i>R move</span><span><i style="border-color:var(--kL)"></i>L move</span><span><i style="border-color:var(--kS)"></i>S move</span>` +
      `<span>arrows: ${lic ? "licensing move → licensed pair" : "move → the move it requires next"}</span>` +
      `<span><span class="chip init" style="cursor:default;font-size:.75rem">pq</span> ${lic ? "licensed as the initial move" : "initial state"}</span></div>`;
  }
  html += `<div class="enc-msg"></div></div>`;
  root.innerHTML = html;
  const enc = root.querySelector(".enc");
  const svg = enc.querySelector(".enc-arcs");
  const msg = enc.querySelector(".enc-msg");
  const chipEl = (cid) => enc.querySelector(`.chip[data-cid="${cid}"]`);

  const summary = () => {
    const bad = chunks.filter((c) => c.status === "bad");
    let s = res.ok
      ? `<span class="ok">✓ ${opts.okText || "satisfies all conditions"}</span>`
      : `<span class="no">✗ ${opts.badText || "violates"}:</span>`;
    if (method === 3 && res.ok) s += ` <span class="verdict ${res.halts ? "yes" : "no"}">${res.halts ? "ends in a halting pair" : "no halting pair"}</span>`;
    if (method === 3 && res.ok && res.spurious.length) s += ` <span class="verdict maybe">not minimal: ${res.spurious.length} spurious move${res.spurious.length > 1 ? "s" : ""}</span>`;
    else if (method === 3 && res.ok && res.branching.length) s += ` <span class="verdict maybe">not minimal: two moves from one configuration</span>`;
    else if (method === 3 && res.ok) s += ` <span class="verdict yes">minimal</span>`;
    const items = [...res.errors, ...bad.map((c) => `<code>${esc(c.toks.join(""))}</code> at position ${c.pos}: ${c.why.join("; ")}`)];
    if (items.length) s += `<ul>${items.slice(0, 6).map((x) => `<li>${x}</li>`).join("")}${items.length > 6 ? `<li>… ${items.length - 6} more</li>` : ""}</ul>`;
    if (!items.length) s += ` <span class="muted">Hover over a move to see what ${lic ? "licenses it" : "it requires"}.</span>`;
    return s;
  };
  msg.innerHTML = summary();

  const layout = () => {
    const box = enc.getBoundingClientRect();
    const strip = enc.querySelector(".enc-strip").getBoundingClientRect();
    let maxH = 0;
    let paths = `<defs>${["R", "L", "S"].map((k) => `<marker id="ea-${k}-${uidOf(root)}" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0,0 L10,5 L0,10 z" class="ah-${k}"/></marker>`).join("")}</defs>`;
    const geo = arcs.map((a) => {
      const A = chipEl(a.from)?.getBoundingClientRect(), B = chipEl(a.to)?.getBoundingClientRect();
      if (!A || !B) return null;
      const x1 = A.left + A.width / 2 - box.left, y1 = A.top - box.top;
      const x2 = B.left + B.width / 2 - box.left + (a.from === a.to ? 6 : 0), y2 = B.top - box.top;
      const h = Math.min(70, 14 + Math.abs(x2 - x1) * 0.28);
      maxH = Math.max(maxH, h);
      return { a, x1, y1, x2, y2, h };
    });
    // Leave room above the strip for the arcs.
    enc.style.paddingTop = `${Math.max(8, maxH * 0.78 + 6)}px`;
    const box2 = enc.getBoundingClientRect();
    for (const g of geo) {
      if (!g) continue;
      const A = chipEl(g.a.from).getBoundingClientRect(), B = chipEl(g.a.to).getBoundingClientRect();
      const x1 = A.left + A.width / 2 - box2.left - 4, y1 = A.top - box2.top;
      const x2 = B.left + B.width / 2 - box2.left + 4, y2 = B.top - box2.top - 1;
      const top = Math.min(y1, y2) - g.h;
      paths += `<path d="M ${x1} ${y1} C ${x1} ${top}, ${x2} ${top}, ${x2} ${y2}" class="arc ${g.a.kind}" data-from="${g.a.from}" data-to="${g.a.to}" marker-end="url(#ea-${g.a.kind}-${uidOf(root)})"/>`;
    }
    svg.setAttribute("height", box2.height);
    svg.innerHTML = paths;
    opts.afterLayout?.();
    void strip;
  };
  requestAnimationFrame(layout);
  if (!root._ro) {
    root._ro = new ResizeObserver(() => root._layout && root._layout());
    root._ro.observe(root);
  }
  root._layout = layout;

  const hover = (cid) => {
    enc.querySelectorAll(".chip").forEach((el) => el.classList.remove("hl", "rel"));
    enc.querySelectorAll(".arc").forEach((el) => el.classList.remove("hl", "dim"));
    if (cid === null) { msg.innerHTML = summary(); opts.onHover?.(null); return; }
    const c = chunks[cid];
    chipEl(cid)?.classList.add("hl");
    const rel = arcs.filter((a) => a.from === cid || a.to === cid);
    enc.querySelectorAll(".arc").forEach((el) => {
      const on = Number(el.dataset.from) === cid || Number(el.dataset.to) === cid;
      el.classList.add(on ? "hl" : "dim");
    });
    for (const a of rel) chipEl(a.from === cid ? a.to : a.from)?.classList.add("rel");
    msg.innerHTML = describeChunk(c, res, method, m, seg);
    opts.onHover?.(chipEl(cid)?.dataset.mid || null);
  };
  enc.querySelectorAll(".chip").forEach((el) => {
    el.addEventListener("mouseenter", () => hover(Number(el.dataset.cid)));
    el.addEventListener("mouseleave", () => hover(null));
    el.addEventListener("click", () => hover(Number(el.dataset.cid)));
  });
  return {
    res,
    setHover(mid) {
      enc.querySelectorAll(".chip").forEach((el) => el.classList.toggle("hl", Boolean(mid) && el.dataset.mid === mid));
    },
  };
}

const uids = new WeakMap();
let uidCounter = 0;
function uidOf(el) { if (!uids.has(el)) uids.set(el, uidCounter++); return uids.get(el); }

function describeChunk(c, res, method, m, seg) {
  const tok = `<code>${esc(c.toks.join(""))}</code>`;
  const a = seg.syms[c.pos]?.tok;
  let s = "";
  if (!c.d) s = `${tok}: M halts at the right edge in state ${esc(c.p)}${m.finals.has(c.p) ? " (final)" : ""}. `;
  else if (c.d === "C") s = c.pos === seg.syms.length ? `${tok}: state ${esc(c.p)} reaches the right edge but is not final, a crash. ` : `${tok}: state ${esc(c.p)} has no move on ${esc(a)}, a crash. `;
  else s = `${tok}: in state ${esc(c.p)}, reading ${esc(a)} at position ${c.pos}, go to ${esc(c.q)} and ${c.d === "R" ? "move right" : c.d === "L" ? "move left" : "stay"}. `;
  if ((method === 1 || method === 4) && c.licensers) {
    if (c.licensers.length) {
      const parts = c.licensers.map((l) => l.kind === "init"
        ? `(2i) it is the first move and ${esc(c.p)} is initial`
        : `(2${l.kind === "S" ? "ii" : l.kind === "L" ? "iii" : "iv"}) <code>${esc(res.chunks[l.from].toks.join(""))}</code> ${l.kind === "S" ? "in the same position" : l.kind === "L" ? "in the following position" : "in the preceding position"} moves into ${esc(c.p)}`);
      s += `The pair <code>${esc(c.p + c.q)}</code> is licensed: ${parts.join("; ")}.`;
    }
  }
  if (method !== 1 && method !== 4 && c.d && c.d !== "C") {
    const succ = res.arcs.filter((x) => x.from === c.id).map((x) => `<code>${esc(res.chunks[x.to].toks.join(""))}</code>`);
    if (c.fallsOff) s += "It falls off the left edge, a crash; nothing further is required.";
    else if (succ.length) s += `Its target ${esc(c.q)} is a source at the landing position: ${succ.join(", ")}.`;
  }
  if (c.why?.length) s += ` <span class="${c.status === "bad" ? "no" : ""}">${c.why.join("; ")}.</span>`;
  return s;
}

// ---------------------------------------------------------------------------
// An editable encoding with a checker. opts: { m, method, initial, presets:
// [{label, text}], onChange(tokens), extraCheck(tokens) -> html }
// ---------------------------------------------------------------------------

export function encodingEditor(root, opts) {
  const { m, method } = opts;
  root.innerHTML = `<div class="enc-edit"><input type="text" spellcheck="false" aria-label="encoding">` +
    `${(opts.presets || []).map((p, i) => `<button type="button" class="small" data-p="${i}">${p.label}</button>`).join("")}</div><div class="enc-view"></div><div class="enc-extra"></div>`;
  const input = root.querySelector("input");
  const view = root.querySelector(".enc-view");
  const extra = root.querySelector(".enc-extra");
  const update = () => {
    const { tokens, bad } = tokenizeEncoding(input.value, m, method);
    if (bad) { view.innerHTML = `<p class="error">Unknown symbol “${esc(bad)}”. Use states (${m.states.join(", ")}), directions (L S R${method === 2 ? " C" : ""}) and input symbols (${m.sigma.join(", ")}).</p>`; extra.innerHTML = ""; return; }
    const ctl = renderEncoding(view, { m, method, tokens, onHover: opts.onHover, okText: opts.okText, badText: opts.badText });
    extra.innerHTML = opts.extraCheck ? opts.extraCheck(tokens, ctl.res) : "";
    opts.onChange?.(tokens, ctl.res);
  };
  input.value = opts.initial;
  input.addEventListener("input", update);
  root.querySelectorAll("button[data-p]").forEach((b) => {
    b.onclick = () => { input.value = opts.presets[Number(b.dataset.p)].text; update(); };
  });
  update();
  return { set(text) { input.value = text; update(); } };
}

// ---------------------------------------------------------------------------
// Run widget: a 2DFA/2NFA on a word, configuration by configuration.
// ---------------------------------------------------------------------------

const OUTCOME = {
  accept: ["acc", "accepted: M leaves the right edge in a final state"],
  "reject-end": ["rej", "rejected: M reaches the right edge in a nonfinal state"],
  stuck: ["rej", "rejected: no move for this state and symbol"],
  left: ["rej", "rejected: M falls off the left edge"],
  loop: ["rej", "rejected: M repeats a configuration, so it loops forever"],
  limit: ["rej", "stopped"],
};

export function runWidget(root, { m, word, pos, wide, examples = [] }) {
  root.innerHTML = `<div class="minictl"><input type="text" spellcheck="false" aria-label="input word"> ` +
    `<button type="button" class="small" data-a="first">⏮</button><button type="button" class="small" data-a="prev">◀</button>` +
    `<button type="button" class="small" data-a="next">▶</button><button type="button" class="small" data-a="last">⏭</button>` +
    `${examples.map((e) => `<button type="button" class="small" data-w="${esc(e)}">${esc(e || "ε")}</button>`).join("")}</div>` +
    `<div class="cols wide-right" style="margin-top:.6rem"><div class="fig machine run-m"></div><div><div class="run-tape"></div><p class="cfg"></p><p class="outcome"></p><p class="note run-move"></p></div></div>`;
  const input = root.querySelector("input");
  input.value = word;
  let w = [], run = null, k = 0;
  const draw = () => {
    if (!run) return;
    const st = run.steps[Math.min(k, run.steps.length - 1)];
    const n = w.length;
    root.querySelector(".run-m").innerHTML = machineSVG(m, { pos, wide, cur: st.q, curMove: st.t });
    let tape = `<div class="tape">`;
    for (let i = 0; i <= n; i++) tape += `<span class="cell ${i === n ? "end" : ""} ${i === st.i ? "at" : ""}"><span class="idx">${i < n ? i : ""}</span>${i < n ? esc(w[i]) : "⊣"}</span>`;
    tape += `</div><div class="headrow">${Array.from({ length: n + 1 }, (_, i) => `<span class="hcell">${i === st.i ? "▲" + esc(st.q) : ""}</span>`).join("")}</div>`;
    root.querySelector(".run-tape").innerHTML = tape;
    root.querySelector(".cfg").innerHTML = `configuration ${k + 1} of ${run.steps.length}: <span>${esc(w.slice(0, st.i).join(""))}<span class="st">${esc(st.q)}</span>${esc(w.slice(st.i).join(""))}</span>`;
    const last = k === run.steps.length - 1;
    const [cls, text] = OUTCOME[run.outcome];
    root.querySelector(".outcome").className = `outcome ${last ? cls : ""}`;
    root.querySelector(".outcome").textContent = last ? text : "";
    root.querySelector(".run-move").innerHTML = st.t
      ? `next move: in state ${esc(st.q)} reading <b>${esc(w[st.i])}</b>, go to ${esc(st.t.q)} and ${st.t.d === "R" ? "move right" : st.t.d === "L" ? "move left" : "stay"}${st.t.d === "L" && st.i === 0 ? " (off the left edge)" : ""}`
      : "";
  };
  const reset = () => {
    const tk = tokenize(input.value, m.sigma);
    if (tk.bad) { root.querySelector(".outcome").textContent = `“${tk.bad}” is not in the alphabet`; return; }
    w = tk.word;
    run = runDeterministic(m, w);
    k = 0;
    draw();
  };
  input.addEventListener("input", reset);
  root.querySelectorAll("button[data-a]").forEach((b) => {
    b.onclick = () => {
      if (!run) return;
      const a = b.dataset.a;
      k = a === "first" ? 0 : a === "last" ? run.steps.length - 1 : a === "prev" ? Math.max(0, k - 1) : Math.min(run.steps.length - 1, k + 1);
      draw();
    };
  });
  root.querySelectorAll("button[data-w]").forEach((b) => { b.onclick = () => { input.value = b.dataset.w; reset(); }; });
  reset();
  return { step(i) { if (run) { k = Math.max(0, Math.min(run.steps.length - 1, i)); draw(); } }, get length() { return run ? run.steps.length : 0; } };
}

// ---------------------------------------------------------------------------
// Pipeline view: the size (states, including a sink) after each stage.
// ---------------------------------------------------------------------------

export function stagesHTML(stages, { pending = [], hlLast = true, scaleMax = 0 } = {}) {
  const max = Math.max(1, scaleMax, ...stages.map((s) => s.n));
  const rows = stages.map((s, i) => `<div class="stage ${hlLast && i === stages.length - 1 ? "final" : ""}"><span class="lab">${s.label}</span><span class="bar" style="width:${(100 * s.n) / max}%"></span><span class="num">${s.n.toLocaleString()}</span></div>`);
  for (const p of pending) rows.push(`<div class="stage pending"><span class="lab">${p}</span><span class="bar" style="width:0"></span><span class="num">…</span></div>`);
  return `<div class="stages">${rows.join("")}</div>`;
}

// The result DFA (without its sink) as SVG.
export function resultSVG(d, sigmaAlpha, opts) {
  const e = F.edges(d, sigmaAlpha);
  return dfaSVG(e, sigmaAlpha.tokens, opts);
}

// A word tester comparing the two-way automaton with a one-way DFA.
export function tester(root, { m, dfa, sigmaAlpha, word = "", label = "1DFA" }) {
  root.innerHTML = `<div class="minictl"><input type="text" spellcheck="false" aria-label="word"> <span class="t-out"></span></div>`;
  const input = root.querySelector("input");
  const out = root.querySelector(".t-out");
  input.value = word;
  const upd = () => {
    const tk = tokenize(input.value, m.sigma);
    if (tk.bad) { out.innerHTML = `<span class="error">“${esc(tk.bad)}” is not in Σ</span>`; return; }
    const a = explore(m, tk.word).accepted;
    const b = F.accepts(dfa, sigmaAlpha, tk.word);
    out.innerHTML = `2-way: <span class="verdict ${a ? "yes" : "no"}">${a ? "accepts" : "rejects"}</span> &nbsp; ${label}: <span class="verdict ${b ? "yes" : "no"}">${b ? "accepts" : "rejects"}</span> ${a === b ? "" : '<span class="verdict maybe">they disagree</span>'}`;
  };
  input.addEventListener("input", upd);
  upd();
}

// Linking: hovering a move in a grid highlights the chip, and vice versa.
export function linkGrid(gridRoot, encCtl) {
  gridRoot.querySelectorAll(".g-move[data-mid]").forEach((p) => {
    p.style.pointerEvents = "stroke";
    p.addEventListener("mouseenter", () => { p.classList.add("hl"); encCtl?.setHover(p.dataset.mid); });
    p.addEventListener("mouseleave", () => { p.classList.remove("hl"); encCtl?.setHover(null); });
  });
  return (mid) => {
    gridRoot.querySelectorAll(".g-move").forEach((p) => {
      p.classList.toggle("hl", Boolean(mid) && p.dataset.mid === mid);
      p.classList.toggle("dim", Boolean(mid) && p.dataset.mid !== mid);
    });
  };
}

// Grid data for the moves of an encoding (each chunk becomes an arrow).
export function encodingGridData(m, w, tokens, method) {
  const { pos } = segment(tokens, m);
  const moves = [];
  const configs = new Set();
  const n = w.length;
  pos.forEach((cs, i) => cs.forEach((c) => {
    if (!c.p) return;
    configs.add(`${i}:${c.p}`);
    if (c.d && c.d !== "C") {
      moves.push({ i, p: c.p, q: c.q, d: c.d, mid: `${i}:${c.p}:${c.q}:${c.d}` });
      const j = i + (c.d === "R" ? 1 : c.d === "L" ? -1 : 0);
      if (j >= 0) configs.add(`${j}:${c.q}`);
    }
  }));
  const endPairs = (pos[n] || []).filter((c) => !c.d || c.d === "C").map((c) => c.p);
  return {
    configs,
    starts: m.init.map((q) => `0:${q}`),
    moves,
    accept: method === 2 ? [] : endPairs.filter((q) => m.finals.has(q)),
    endBad: method === 2 ? endPairs : [],
    stuck: pos.flatMap((cs, i) => (i < n ? cs.filter((c) => c.d === "C").map((c) => ({ i, q: c.p })) : [])),
  };
}

export { wordText, encodingText };

// ---------------------------------------------------------------------------
// Theorem 1's backward trace (Methods 1 and 1′): from the halting pair, follow
// licenses back until a pair licensed as the initial move (2i).
// ---------------------------------------------------------------------------

export function licenseChain(res) {
  let c = res.chunks[res.chunks.length - 1];
  const chain = [c];
  for (;;) {
    const ls = c.licensers || [];
    if (ls.some((l) => l.kind === "init")) break;
    const l = ls.find((x) => x.from !== undefined);
    if (!l || chain.includes(res.chunks[l.from])) break;
    c = res.chunks[l.from];
    chain.push(c);
  }
  return chain;
}

export function traceCaption(chain, k, n) {
  const at = (c) => (c.pos === n ? "the right edge" : `position ${c.pos}`);
  const code = (c) => `<code>${esc(c.toks.join(""))}</code>`;
  if (k === 0) return `Start at the halting pair ${code(chain[0])}: M ends in the final state ${esc(chain[0].p)} at the right edge. Which move put it there?`;
  const prev = chain[k - 1], cur = chain[k];
  const kind = prev.licensers.find((l) => l.from === cur.id).kind;
  const where = kind === "R" ? "preceding" : kind === "L" ? "following" : "same";
  const how = kind === "R" ? "moving right" : kind === "L" ? "moving left" : "staying";
  let t = `State ${esc(prev.p)} at ${at(prev)} is licensed by ${code(cur)} in the ${where} position: in state ${esc(cur.p)} at ${at(cur)}, M went to ${esc(prev.p)}, ${how}.`;
  if (k === chain.length - 1) t += ` And ${code(cur)} is the first move of the string, with ${esc(cur.p)} the initial state: licensed by (2i). The trace has reached the start.`;
  else t += " Step back to there.";
  return t;
}

// Draws the encoding and the configuration grid; set(k) marks the first k+1
// links of the chain (k = -1: none).
export function mountTrace({ m, w, tokens, method, chain, enc, grid }) {
  grid.innerHTML = gridSVG(m, w, reachData(m, w, explore(m, w), { pathCls: false }));
  let k = -1;
  const mark = () => {
    const e = enc.querySelector(".enc");
    if (!e) return;
    e.classList.toggle("tracing", k >= 1);
    e.querySelectorAll(".chip").forEach((el) => {
      const i = chain.findIndex((c) => c.id === Number(el.dataset.cid));
      el.classList.toggle("chain", i >= 0 && i <= k);
      el.classList.toggle("now", i >= 0 && i === k);
    });
    e.querySelectorAll(".arc").forEach((el) => {
      const i = chain.findIndex((c) => c.id === Number(el.dataset.to));
      el.classList.toggle("chain", i >= 0 && i < k && chain[i + 1].id === Number(el.dataset.from));
    });
    const mids = new Set(chain.slice(0, k + 1).filter((c) => c.d).map((c) => `${c.pos}:${c.p}:${c.q}:${c.d}`));
    grid.querySelectorAll(".g-move").forEach((el) => el.classList.toggle("path", mids.has(el.dataset.mid)));
  };
  renderEncoding(enc, { m, method, tokens, legend: false, afterLayout: mark });
  return { set(j) { k = j; mark(); } };
}
