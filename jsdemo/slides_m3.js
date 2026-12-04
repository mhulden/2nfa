// Method 3: 2NFA -> 1DFA directly, keeping only minimal strings.

import { MACHINES, compiled, $ } from "./common.js";
import { machineSVG, gridSVG, reachData, esc } from "./draw.js";
import { renderEncoding, encodingEditor, stagesHTML, resultSVG, tester, linkGrid, encodingGridData } from "./widgets.js";
import { explore, tokenize, wordText } from "./twoway.js";
import { encode3, encodingText, tokenizeEncoding, shorterInLMoves } from "./methods.js";
import * as F from "./fsa.js";

export const M3_SECTIONS = ["Idea", "Minimality", "Regular expressions", "Result"];

const N = MACHINES.nfa;
const SPURIOUS = "00R 20R a 01R 22L b 01R 12L b 11";
const MINIMAL = "00R 20R a 01R 22L b 12L b";

function encodingWithGrid(root, sel, gridSel, text, opts = {}) {
  const { tokens } = tokenizeEncoding(text, N.m, 3);
  const w = tokens.filter((t) => N.m.sigma.includes(t));
  const grid = $(gridSel, root);
  grid.innerHTML = gridSVG(N.m, w, encodingGridData(N.m, w, tokens, 3));
  let setGrid = () => {};
  const ctl = renderEncoding($(sel, root), { m: N.m, method: 3, tokens, onHover: (mid) => setGrid(mid), ...opts });
  setGrid = linkGrid(grid, ctl);
  return ctl;
}

// Figure 4: the insertion transducer Ins.
const INS_SVG = `
<svg viewBox="0 0 360 150" class="mfig" style="max-width:420px" role="img" aria-label="insertion transducer">
  <defs><marker id="insah" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" class="m-ah"/></marker></defs>
  <path d="M 40 100 L 72 100" class="m-edge" marker-end="url(#insah)"/>
  <circle cx="95" cy="100" r="22" class="m-node body" style="fill:var(--node);stroke:var(--ink);stroke-width:1.6"/><text x="95" y="100" text-anchor="middle" dominant-baseline="central">0</text>
  <circle cx="265" cy="100" r="22" style="fill:var(--node);stroke:var(--ink);stroke-width:1.6"/><circle cx="265" cy="100" r="18" style="fill:none;stroke:var(--ink);stroke-width:1.2"/><text x="265" y="100" text-anchor="middle" dominant-baseline="central">1</text>
  <path d="M 117 100 L 243 100" class="m-edge" marker-end="url(#insah)"/><text x="180" y="90" text-anchor="middle" class="m-label">ε:T</text>
  <path d="M 86 80 C 66 30, 124 30, 104 80" class="m-edge" marker-end="url(#insah)"/><text x="95" y="30" text-anchor="middle" class="m-label">Id(Σ), Id(Γ)</text>
  <path d="M 256 80 C 236 30, 294 30, 274 80" class="m-edge" marker-end="url(#insah)"/><text x="265" y="30" text-anchor="middle" class="m-label">Id(Σ), Id(Γ), ε:T</text>
</svg>`;

export const M3_SLIDES = [
  {
    section: 0,
    title: "Method 3: accepting computations of a 2NFA",
    builds: 4,
    html: () => `
      <p class="lead" data-b="0">Can we describe the <b>accepting</b> computations of a 2NFA directly, combining Methods 1 and 2?</p>
      <ul class="points">
        <li data-b="1">As in Method 2, start at an initial state, and let each move <b>require</b> a next move from its target where it lands. But one move suffices, not all of them: we follow a single computation, not all in parallel.</li>
        <li data-b="2">No crash triplets. A computation ends only with a halting pair <code>q q</code>, <i>q</i> final, at the right edge, as in Method 1.</li>
        <li data-b="3">Here is the encoding of a shortest accepting computation of the 2NFA on <code>abab</code>; the arcs point from each move to the move it requires next.</li>
      </ul>
      <div data-b="3" class="m3-enc"></div>
      <div data-b="3" class="fig grid-fig m3-grid"></div>`,
    update(root) {
      if (root._done) return;
      root._done = true;
      encodingWithGrid(root, ".m3-enc", ".m3-grid", encodingText(encode3(N.m, ["a", "b", "a", "b"]), N.m));
    },
  },
  {
    section: 1,
    title: "The problem: loops and spurious paths",
    builds: 3,
    html: () => `
      <p data-b="0">Requiring a next move is satisfied by a computation that <b>loops</b>. And nothing stops the string from also containing moves that M never makes, such as a <b>spurious path</b> that starts elsewhere and ends in a halting pair. On <code>abb</code>, which M rejects:</p>
      <div data-b="0" class="m3-u"></div>
      <div data-b="0" class="fig grid-fig m3-ugrid" style="max-width:520px"></div>
      <p data-b="1">The moves from the initial state loop: 0 → 0 → 1 → 2 → 2 → 0 → … The dashed moves are not reachable from the start. Delete them, and the result still satisfies every condition:</p>
      <div data-b="1" class="m3-x"></div>
      <p data-b="2" class="takeaway">This is the minimality that Vardi named but set aside (end of Method 2), and Figure 3 of the paper: (a) a non-minimal string that ends in a halting pair, (b) the minimal string inside it, which does not. A string describes a real accepting computation only if it is <b>minimal</b>.</p>`,
    update(root) {
      if (root._done) return;
      root._done = true;
      encodingWithGrid(root, ".m3-u", ".m3-ugrid", SPURIOUS, { okText: "satisfies (1) and (2) and ends in a halting pair" });
      renderEncoding($(".m3-x", root), { m: N.m, method: 3, tokens: tokenizeEncoding(MINIMAL, N.m, 3).tokens, legend: false, okText: "also satisfies (1) and (2), but has no halting pair" });
    },
  },
  {
    section: 1,
    title: "Minimality as a regular operation",
    builds: 3,
    html: () => `
      <div class="cols wide-left">
        <div>
          <p data-b="0">Let <i>L</i> be the strings that satisfy the conditions. <b>Insert</b>(<i>L</i>)<sup>†</sup> contains every string obtained from a string of <i>L</i> by inserting at least one more <b>complete move</b>: a triplet <code>p q D</code> or a halting pair <code>q q</code>. It is regular: compose <i>L</i> with the transducer <i>Ins</i> and project.</p>
          <p data-b="1">Then <i>L</i> − Insert(<i>L</i>) keeps only the <b>minimal</b> strings, those with no smaller string of <i>L</i> inside:</p>
          <div data-b="1" class="formula" style="font-size:1.25em"><i>L</i><sub>3</sub> = <i>h</i>((<i>L</i> − Insert(<i>L</i>)<sup>†</sup>) ∩ Δ<sup>*</sup>𝒬𝒬)</div>
          <p data-b="1" class="note">Global is not the same as non-regular: “no smaller string of <i>L</i> inside” is a <em>for all</em>, which becomes a complement (<i>L</i> − …), at the price of a determinization.</p>
        </div>
        <div data-b="0"><div class="fig">${INS_SVG}</div><p class="note" style="text-align:center">Figure 4 (corrected<sup>†</sup>): <i>Ins</i> copies its input and inserts at least one complete move <i>T</i>.</p></div>
      </div>
      <div data-b="2">
        <p>Test strings: is it in <i>L</i>, and is it minimal? For a non-minimal one, the smaller string of <i>L</i> inside it is shown.</p>
        <div class="m3-edit"></div>
      </div>
      <p class="note" style="margin-top:1rem;border-top:1px solid var(--line);padding-top:.5rem"><sup>†</sup> Corrected from the original paper, which defines Insert by inserting single symbols of Γ. That was an oversight: deleting single symbols can splice the pieces of two neighbouring triplets into a different move (deleting <code>0 1 S 1 R 0</code> from <code>01S12R20S</code> leaves <code>22S</code>), and with stay moves this can throw out the only encoding of a word that M accepts. Inserting whole moves avoids this, and is what this demo does.</p>`,
    update(root) {
      if (root._done) return;
      root._done = true;
      const { con, res } = compiled("nfa", 3);
      encodingEditor($(".m3-edit", root), {
        m: N.m, method: 3, initial: SPURIOUS,
        presets: [
          { label: "abb, spurious path", text: SPURIOUS },
          { label: "abb, minimal loop", text: MINIMAL },
          { label: "abab, accepting", text: encodingText(encode3(N.m, ["a", "b", "a", "b"]), N.m) },
          { label: "abab, with an extra move", text: "00R a 01R b 00R 11R 20R a 01R 12L b 11" },
        ],
        extraCheck: (tokens, r) => {
          if (!r.ok) return "";
          const inL = F.accepts(res.L, con.alpha, tokens);
          const inIns = F.accepts(con.insertDFA, con.alpha, tokens);
          const x = inIns ? shorterInLMoves(tokens, res.L, con.alpha, N.m) : null;
          const qq = tokens.length >= 2 && N.m.states.includes(tokens[tokens.length - 1]) && N.m.states.includes(tokens[tokens.length - 2]);
          return `<p>In <i>L</i>: <span class="verdict ${inL ? "yes" : "no"}">${inL ? "yes" : "no"}</span> &nbsp; in Insert(<i>L</i>): <span class="verdict ${inIns ? "no" : "yes"}">${inIns ? "yes, not minimal" : "no, minimal"}</span> &nbsp; ends in <i>q q</i>: <span class="verdict ${qq ? "yes" : "no"}">${qq ? "yes" : "no"}</span> &nbsp; ⇒ in <i>L</i> − Insert(<i>L</i>) ∩ Δ<sup>*</sup>𝒬𝒬: <span class="verdict ${inL && !inIns && qq ? "yes" : "no"}">${inL && !inIns && qq ? "yes" : "no"}</span></p>` +
            (x ? `<p class="note">Smaller string of <i>L</i> inside it: <code>${esc(encodingText(x, N.m))}</code></p>` : "");
        },
      });
    },
  },
  {
    section: 2,
    title: "The regular expressions",
    builds: 3,
    html: () => {
      const { con } = compiled("nfa", 3);
      const show = (pred) => con.parts.filter(pred).map((p) => `<div class="part"><span class="pl">${p.label}</span><span class="formula">${F.toPaper(p.ast)}</span><span class="note">${p.note}</span></div>`).join("");
      return `
      <div data-b="0"><h3>Structure, condition (1)</h3><p class="note">Any subset of the moves in each position (in a fixed order); an optional halting pair; an initial state is a source in the first position.</p><div class="parts">${show((p) => /^B_|Tend|Lbase/.test(p.id))}</div></div>
      <div data-b="1"><h3>Requirements, condition (2)</h3><p class="note">As in Method 2, except that a left move may not fall off the left edge.</p><div class="parts">${show((p) => /^[RLS]_/.test(p.id))}</div></div>
      <div data-b="2" class="formula" style="font-size:1.2em;margin-top:.8rem"><i>L</i> = <i>L</i><sub>base</sub> ∩ ${con.parts.filter((p) => /^[RLS]_/.test(p.id)).map((p) => p.label).join(" ∩ ")}, &nbsp; <i>L</i><sub>3</sub> = <i>h</i>((<i>L</i> − Insert(<i>L</i>)) ∩ Δ<sup>*</sup>𝒬𝒬)</div>`;
    },
  },
  {
    section: 3,
    title: "Compiling",
    builds: 3,
    html: () => `
      <div data-b="0" class="m3-stages"></div>
      <div class="cols" data-b="1">
        <div><div class="fig m3-dfa svgwrap"></div><p class="note m3-same" style="text-align:center"></p></div>
        <div data-b="2"><h3>Compare on any word</h3><div class="m3-test"></div></div>
      </div>`,
    update(root) {
      if (root._done) return;
      root._done = true;
      const { con, res, m } = compiled("nfa", 3);
      const r2 = compiled("nfa", 2).res;
      $(".m3-stages", root).innerHTML = stagesHTML(res.stages);
      $(".m3-dfa", root).innerHTML = resultSVG(res.result, con.sigmaAlpha, { dx: 100 });
      const diff = F.difference(res.result, r2.result, con.sigmaAlpha);
      $(".m3-same", root).innerHTML = diff === null
        ? "The 1DFA for <i>L</i><sub>3</sub>: the same minimal DFA as Method 2 produced, by a different route."
        : `Differs from Method 2 on ${esc(wordText(diff))}!`;
      tester($(".m3-test", root), { m, dfa: res.result, sigmaAlpha: con.sigmaAlpha, word: "abba" });
    },
  },
  {
    section: 3,
    title: "Method 2 or Method 3?",
    builds: 3,
    html: () => `
      <p data-b="0">Both methods end in the same minimal 1DFA, but they get there through different intermediate automata. Sizes after each stage, on a common scale per example:</p>
      <div data-b="0"><h3>Repository example 2 (3 states)</h3><div class="cols m3-cmp-nfa"><div></div><div></div></div></div>
      <div data-b="1"><h3>Figure 5: 6th symbol from the end (10 states)</h3><div class="cols m3-cmp-sixth"><div><p class="note">computing…</p></div><div></div></div></div>
      <p data-b="2" class="takeaway">Neither method dominates. Method 2 pays for <i>L</i> itself: it admits any closed set of configurations, including crash triplets for states without a move, and the complement afterwards is free. Method 3's <i>L</i> follows single computations and is usually about the same size, but Insert adds a second determinization on top. On Figure 5, with long deterministic stretches, Method 3 wins by a wide margin. Random machines and Method 1′ come next.</p>`,
    update(root, b) {
      const show = (sel, key) => {
        const r2 = compiled(key, 2).res, r3 = compiled(key, 3).res;
        const scaleMax = Math.max(...r2.stages.map((x) => x.n), ...r3.stages.map((x) => x.n));
        const peak = (r) => Math.max(...r.stages.map((x) => x.n)).toLocaleString();
        const [c2, c3] = root.querySelectorAll(`${sel} > div`);
        c2.innerHTML = `<p><b>Method 2</b> <span class="note">largest: ${peak(r2)} states</span></p>${stagesHTML(r2.stages, { scaleMax })}`;
        c3.innerHTML = `<p><b>Method 3</b> <span class="note">largest: ${peak(r3)} states</span></p>${stagesHTML(r3.stages, { scaleMax })}`;
      };
      if (!root._nfa) { root._nfa = true; show(".m3-cmp-nfa", "nfa"); }
      if (b >= 1 && !root._sixth) { root._sixth = true; setTimeout(() => show(".m3-cmp-sixth", "sixth"), 30); }
    },
  },
  {
    section: 3,
    title: "All the methods compared",
    builds: 3,
    html: () => `
      <p data-b="0">The largest intermediate automaton of each method, in states of minimal DFAs counting a sink. Each method runs in two orders: the order of its slides (for Methods 1–3 the paper's), and <b>smallest product first</b> (greedy). All end in the same minimal 1DFA.</p>
      <div data-b="0" class="m3-all"></div>
      <div data-b="2" class="takeaway">
        <p style="margin-top:0">The order matters most for Method 1′, whose largest automaton is always one of the intersections, and greedy is not always best (Figure 5: 300 against 238). On random 2NFAs with up to 5 states, all intersected greedily:</p>
        <ul style="margin:.3rem 0">
          <li>when many states have no move on some symbol, Method 1′'s peak was at most both others' in about three cases out of four, and Method 3's was typically below Method 2's;</li>
          <li>with one or two moves for every state and symbol, Method 2's was typically smallest, 2 to 3 times below Method 3's, with Method 1′ in between at about half of Method 3's.</li>
        </ul>
      </div>`,
    update(root, b) {
      const el = $(".m3-all", root);
      const rows = [[1, "Method 1 <span class=\"note\">(2DFA only)</span>"], [4, "Method 1′ <span class=\"addendum\" style=\"margin:0;font-size:.7rem\">after publication</span>"], [2, "Method 2"], [3, "Method 3"]];
      const cols = [["nfa", "fixed"], ["nfa", "greedy"], ["sixth", "fixed"], ["sixth", "greedy"]];
      const val = (meth, key, order) => {
        if (meth === 1 && key === "nfa") return null;
        const r = compiled(key, meth, order === "greedy" ? { order } : {}).res;
        return Math.max(...r.stages.map((x) => x.n));
      };
      const draw = (withSixth) => {
        const cells = rows.map(([meth]) => cols.map(([key, order]) => (key === "sixth" && !withSixth) ? undefined : val(meth, key, order)));
        const mins = cols.map((_, j) => Math.min(...cells.map((r) => r[j]).filter((v) => typeof v === "number")));
        const td = (v, j) => v === undefined ? `<td class="note">…</td>` : v === null ? `<td>—</td>` : `<td>${v === mins[j] ? `<b>${v.toLocaleString()}</b>` : v.toLocaleString()}</td>`;
        el.innerHTML = `<table class="cmp">
          <tr><th rowspan="2"></th><th colspan="2">Repository example 2 (2NFA)</th><th colspan="2">Figure 5 (2DFA)</th></tr>
          <tr><th>slides' order</th><th>greedy</th><th>slides' order</th><th>greedy</th></tr>
          ${rows.map(([, name], i) => `<tr><td class="lab">${name}</td>${cells[i].map(td).join("")}</tr>`).join("")}
          <tr><td class="lab">final 1DFA</td><td colspan="2">${compiled("nfa", 2).res.result.n}</td><td colspan="2">${withSixth ? compiled("sixth", 2).res.result.n : "…"}</td></tr>
        </table>${withSixth ? "" : `<p class="note">Figure 5: computing… (a few seconds)</p>`}`;
      };
      if (!root._nfa) { root._nfa = true; draw(false); }
      if (b >= 1 && !root._sixth) { root._sixth = true; setTimeout(() => draw(true), 30); }
    },
  },
  {
    section: 3,
    title: "Summary",
    builds: 4,
    html: () => `
      <table class="lit">
        <tr><th></th><th>describes</th><th>moves point</th><th>extra operation</th></tr>
        <tr data-b="0"><td><b>Method 1</b> (2DFA)</td><td>one accepting computation</td><td>backwards: each pair is licensed</td><td>none: <i>h</i> only</td></tr>
        <tr data-b="1"><td><b>Method 2</b> (2NFA)</td><td>all computations, rejecting</td><td>forwards, to <em>all</em> next moves</td><td>complement</td></tr>
        <tr data-b="2"><td><b>Method 3</b> (2NFA)</td><td>one accepting computation</td><td>forwards, to <em>some</em> next move</td><td>minimality via Insert<sup>†</sup></td></tr>
        <tr data-b="3"><td><b>Method 1′</b> (2NFA) <span class="addendum" style="margin:0;font-size:.7rem">after publication</span></td><td>one accepting computation</td><td>backwards, at most one move per configuration</td><td>none: <i>h</i> only</td></tr>
      </table>
      <p data-b="2" class="note"><sup>†</sup> With Insert adding whole moves, correcting an oversight in the original paper (see Minimality).</p>
      <div data-b="3" class="gotos"><button type="button" class="big" data-action="pg">Try your own automaton in the Playground →</button></div>`,
  },
];
