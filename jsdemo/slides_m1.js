// Method 1: 2DFA -> 1DFA by licensing.

import { MACHINES, compiled, $ } from "./common.js";
import { machineSVG, gridSVG, reachData, esc } from "./draw.js";
import { renderEncoding, encodingEditor, stagesHTML, resultSVG, tester, linkGrid, encodingGridData, licenseChain, traceCaption, mountTrace } from "./widgets.js";
import { explore, tokenize, wordText } from "./twoway.js";
import { encode1, encodingText, construct, check, tokenizeEncoding } from "./methods.js";
import * as F from "./fsa.js";

export const M1_SECTIONS = ["Idea", "Licensing", "Regular expressions", "Correctness", "Practice"];

const F1 = MACHINES.fig1;
const enc = (w) => encodingText(encode1(F1.m, [...w]), F1.m);

// Theorem 1's backward trace on Figure 2's encoding of bab.
const BAB = ["b", "a", "b"];
const BAB_TOKENS = encode1(F1.m, BAB);
const CHAIN = licenseChain(check(BAB_TOKENS, F1.m, 1));

const LICENSE_FORMULA = `
  <div class="formula">
    <i>L</i><sub>license<sub><i>q</i></sub></sub> = ¬(¬(<span class="brace cI"><span>𝒵</span><span class="under">initial</span></span> ∪
    <span class="brace cS"><span>Δ<sup>*</sup><span class="tk">q S</span>Γ<sup>*</sup></span><span class="under">stay move, same position, to the left</span></span> ∪
    <span class="brace cR"><span>Δ<sup>*</sup><span class="tk">q R</span>Γ<sup>*</sup>ΣΓ<sup>*</sup></span><span class="under">right move in the previous position</span></span>)
    &nbsp;<span class="tk">q</span>𝒬&nbsp;
    ¬(<span class="brace cL"><span>Γ<sup>*</sup>ΣΓ<sup>*</sup><span class="tk">q L</span>Δ<sup>*</sup></span><span class="under">left move in the following position</span></span> ∪
    <span class="brace cS"><span>Γ<sup>*</sup><span class="tk">q S</span>Δ<sup>*</sup></span><span class="under">stay move, same position, to the right</span></span>))
  </div>`;

export const M1_SLIDES = [
  {
    section: 0,
    title: "Method 1: license every move",
    builds: 4,
    html: () => `
      <p class="lead" data-b="0">For a <b>2DFA</b> M, describe its accepting computations as strings (as in Figure 2), and require that each move be <b>licensed</b>: something must explain why M is in that state at that position.</p>
      <ul class="points">
        <li data-b="1">The very first move may come from the initial state at the left edge.</li>
        <li data-b="2">Every other pair <code>p q</code> (M is in state <i>p</i> here) needs a move <b>into</b> <i>p</i> that ends at this position: <code>pR</code> one position to the left, <code>pL</code> one to the right, or <code>pS</code> in the same position.</li>
        <li data-b="3">The string ends in a halting pair <code>q q</code> with <i>q</i> final. With <i>h</i> erasing Γ:
          <div class="formula" style="font-size:1.3em"><i>L</i><sub>1</sub> = <i>h</i>(<i>L</i><sub>base</sub> ∩ <i>L</i><sub>license</sub>)</div></li>
      </ul>`,
  },
  {
    section: 0,
    title: "Condition (1): the shape of the string",
    builds: 3,
    html: () => {
      const { con } = compiled("fig1", 1);
      const part = (id) => con.parts.find((p) => p.id === id);
      return `
      <div class="cols wide-right">
        <div><div class="fig machine">${machineSVG(F1.m, { pos: F1.pos })}</div></div>
        <div>
          <p data-b="0">Group M's moves by the symbol read: <i>T<sub>a</sub></i> holds the triplets <code>p q D</code> with (<i>q</i>, <i>D</i>) ∈ δ(<i>p</i>, <i>a</i>).</p>
          <div data-b="0" class="fbox formula">${["T_a", "T_b", "Tend"].map((id) => `${part(id).label} = ${F.toPaper(part(id).ast)}`).join("<br>")}</div>
          <p data-b="1">Each position holds one or more moves on the symbol that follows it, and the string ends in a halting pair:</p>
          <div data-b="1" class="fbox formula"><i>L</i><sub>base</sub> = (<i>T</i><sub>a</sub><sup>+</sup> a ∪ <i>T</i><sub>b</sub><sup>+</sup> b)<sup>*</sup> <i>T</i><sub>end</sub></div>
        </div>
      </div>
      <div data-b="2">
        <p>The shape alone says nothing about whether the moves fit together. This string has the right shape but is not a computation:</p>
        <div class="m1-shape"></div>
      </div>`;
    },
    update(root) {
      if (root._done) return;
      root._done = true;
      const { tokens } = { tokens: ["1", "2", "L", "b", "0", "0", "R", "a", "0", "0"] };
      renderEncoding($(".m1-shape", root), { m: F1.m, method: 1, tokens, badText: "it satisfies (1) but not (2)" });
    },
  },
  {
    section: 1,
    title: "Condition (2): every pair is licensed",
    builds: 3,
    html: () => `
      <p data-b="0">When the string contains a pair <code>p q</code>, at least one of the following holds:</p>
      <table class="lit" data-b="0" style="font-size:1rem">
        <tr><td style="width:3rem">(i)</td><td><i>p</i> is initial and the pair is at the very start of the string</td><td style="color:var(--kI)">M starts there</td></tr>
        <tr><td>(ii)</td><td><code>p S</code> occurs in the <b>same</b> position</td><td style="color:var(--kS)">M stayed and entered <i>p</i></td></tr>
        <tr><td>(iii)</td><td><code>p L</code> occurs in the <b>following</b> position</td><td style="color:var(--kL)">M came from the right</td></tr>
        <tr><td>(iv)</td><td><code>p R</code> occurs in the <b>preceding</b> position</td><td style="color:var(--kR)">M came from the left</td></tr>
      </table>
      <div data-b="1" class="m1-enc" style="margin-top:1rem"></div>
      <div data-b="2" class="fig grid-fig m1-grid"></div>`,
    update(root) {
      if (root._done) return;
      root._done = true;
      const w = ["b", "a", "b"];
      const grid = $(".m1-grid", root);
      const ex = explore(F1.m, w);
      grid.innerHTML = gridSVG(F1.m, w, reachData(F1.m, w, ex, { pathCls: false }));
      let setGrid = () => {};
      const ctl = renderEncoding($(".m1-enc", root), { m: F1.m, method: 1, tokens: encode1(F1.m, w), onHover: (mid) => setGrid(mid) });
      setGrid = linkGrid(grid, ctl);
    },
  },
  {
    section: 1,
    title: "Try to forge an encoding",
    builds: 1,
    html: () => `
      <p>Edit the string (spaces are optional). The checker applies conditions (1) and (2) directly; hover over a move to see what licenses it. Order inside a position and repetitions do not matter.</p>
      <div class="m1-edit"></div>
      <h3>Which encodings does a word have?</h3>
      <p class="note">The compiled language <i>L</i><sub>base</sub> ∩ <i>L</i><sub>license</sub> as a DFA, searched for the shortest string whose input symbols spell the word.</p>
      <div class="minictl"><input type="text" class="m1-word" value="abab" spellcheck="false" aria-label="word"> <span class="m1-found"></span></div>`,
    update(root) {
      if (root._done) return;
      root._done = true;
      encodingEditor($(".m1-edit", root), {
        m: F1.m, method: 1, initial: enc("bab"),
        presets: [
          { label: "bab (Figure 2)", text: enc("bab") },
          { label: "shuffled, repeated", text: "01R b 20R 11R 11R a 01R 12L b 11" },
          { label: "abab", text: enc("abab") },
          { label: "a bb attempt", text: "01R b 12L b 11" },
          { label: "no halting pair", text: "01R b 11R a" },
        ],
      });
      const { con, res } = compiled("fig1", 1);
      const input = $(".m1-word", root), out = $(".m1-found", root);
      const upd = () => {
        const { word, bad } = tokenize(input.value, F1.m.sigma);
        if (bad) { out.innerHTML = `<span class="error">“${esc(bad)}” is not in Σ</span>`; return; }
        const e = F.shortestWithProjection(res.L, con.alpha, con.gamma, word);
        out.innerHTML = e ? `<code>${esc(encodingText(e, F1.m))}</code> <span class="verdict yes">M accepts ${esc(wordText(word))}</span>`
          : `no encoding <span class="verdict no">M rejects ${esc(wordText(word))}</span>`;
      };
      input.addEventListener("input", upd);
      upd();
    },
  },
  {
    section: 2,
    title: "Licensing as a regular expression",
    builds: 4,
    html: () => {
      const { con } = compiled("fig1", 1);
      const lic0 = con.parts.find((p) => p.id === "Lic_0");
      return `
      <p data-b="0">The idiom <span class="formula">¬(¬<i>S</i> <i>T</i> ¬<i>U</i>)</span> says: every occurrence of a string from <i>T</i> is preceded by a string from <i>S</i> or followed by a string from <i>U</i>. (A violation would be some <i>x t y</i> with <i>x</i> ∉ <i>S</i> and <i>y</i> ∉ <i>U</i>.)</p>
      <div data-b="1">${LICENSE_FORMULA}</div>
      <p data-b="2">Here <i>q</i>𝒬 is the pair (<i>q</i> followed by any state symbol), and 𝒵 = ε if <i>q</i> is initial, ∅ otherwise. <span class="brace cS" style="display:inline"><span></span></span>The stay move appears twice because, within a position, it may come before or after the pair.</p>
      <div data-b="3">
        <p>For Figure 1's state 0, generated from the construction:</p>
        <div class="fbox formula">${lic0.label} = ${F.toPaper(lic0.ast)}</div>
        <p class="note">In foma, the same constraint is a restriction: <code>[ %0 Q =&gt; _ $.A %0 L , %0 R $.A _ , _ \\A* %0 S , %0 S \\A* _ , .#. _ ]</code> (as in the reference implementation).</p>
        <div class="formula" style="font-size:1.2em"><i>L</i><sub>1</sub> = <i>h</i>(<i>L</i><sub>base</sub> ∩ <i>L</i><sub>license<sub>0</sub></sub> ∩ … ∩ <i>L</i><sub>license<sub>n</sub></sub>)</div>
      </div>`;
    },
  },
  {
    section: 2,
    title: "Compiling Figure 1's 2DFA",
    builds: 3,
    html: () => `
      <p data-b="0">Sizes of the minimal DFAs (states, counting a sink state) as the constraints are intersected, left to right, then <i>h</i>:</p>
      <div data-b="0" class="m1-stages"></div>
      <div class="cols" data-b="1">
        <div><div class="fig m1-dfa svgwrap"></div><p class="note" style="text-align:center">The resulting one-way DFA (sink state not drawn): a <code>b</code> must be followed by an <code>a</code>, i.e. (a|ba)*(b|ε).</p></div>
        <div data-b="2"><h3>Compare on any word</h3><div class="m1-test"></div><p class="note">The 2DFA is simulated directly; the 1DFA just reads the word once.</p></div>
      </div>`,
    update(root) {
      if (root._done) return;
      root._done = true;
      const { con, res, m } = compiled("fig1", 1);
      $(".m1-stages", root).innerHTML = stagesHTML(res.stages);
      $(".m1-dfa", root).innerHTML = resultSVG(res.result, con.sigmaAlpha, { dx: 110 });
      tester($(".m1-test", root), { m, dfa: res.result, sigmaAlpha: con.sigmaAlpha, word: "abbab" });
    },
  },
  {
    section: 3,
    title: "Theorem 1: M accepts w exactly when w ∈ L₁",
    builds: 3 + CHAIN.length,
    html: () => `
      <p data-b="0" class="lead">M accepts <i>w</i> if and only if <i>w</i> ∈ <i>L</i><sub>1</sub> = <i>h</i>(<i>L</i><sub>base</sub> ∩ <i>L</i><sub>license</sub>). Informally, in two directions:</p>
      <ul class="points">
        <li data-b="1"><b>If M accepts <i>w</i>:</b> write each move of the accepting computation at the position where it happens, and end with the halting pair. Every move is licensed by the move just before it in the computation, and the very first one by (2i). So the string is in <i>L</i><sub>base</sub> ∩ <i>L</i><sub>license</sub>, and erasing the annotations gives <i>w</i>.</li>
        <li data-b="2"><b>If a string of <i>L</i><sub>base</sub> ∩ <i>L</i><sub>license</sub> spells <i>w</i>:</b> follow the licenses <em>backwards</em> from the halting pair, one link at a time.</li>
      </ul>
      <div data-b="2" class="m1-tr-enc"></div>
      <div class="cols wide-right" data-b="2" style="align-items:center">
        <div class="fig grid-fig m1-tr-grid" style="max-width:420px"></div>
        <p class="m1-tr-cap" style="font-size:1.05rem"></p>
      </div>
      <p data-b="${2 + CHAIN.length}" class="takeaway">Read forwards, the chain is a computation of M on <i>w</i>: every triplet is a real move on the symbol at its position (condition 1), each move ends where the next one starts, and it runs from the initial state at the left edge to a final state at the right edge. So M accepts <i>w</i>. (A string may also contain other licensed moves; the trace simply ignores them.) One question remains: why must the backward trace reach the start at all, rather than go round in circles?</p>`,
    update(root, b) {
      if (!root._tr) root._tr = mountTrace({ m: F1.m, w: BAB, tokens: BAB_TOKENS, method: 1, chain: CHAIN, enc: $(".m1-tr-enc", root), grid: $(".m1-tr-grid", root) });
      const k = b < 2 ? -1 : Math.min(b - 2, CHAIN.length - 1);
      $(".m1-tr-cap", root).innerHTML = k >= 0 ? traceCaption(CHAIN, k, BAB.length) : "";
      root._tr.set(k);
    },
  },
  {
    section: 3,
    title: "Where the proof uses determinism",
    builds: 5,
    html: () => `
      <ul class="points">
        <li data-b="0"><b>Why the backward trace reaches the start.</b> Each step of the trace goes to a configuration (state, position) that moves into the current one. Could the trace instead go round in circles forever?</li>
        <li data-b="1"><b>The step that needs determinism:</b> in a 2DFA every configuration has exactly <b>one</b> successor. A configuration on a loop therefore leads only around the loop, never out of it to the halting pair. So the backward chain cannot cycle; there are only |<i>Q</i>|·<i>n</i> configurations, so it must end, and the only place it can end is the initial state, by (2i). The chain is an accepting computation of M.</li>
        <li data-b="2">To see that this step does real work, drop the hypothesis. Here is a 2NFA, outside Method 1's scope, that accepts the words with exactly one <code>b</code>, <code>a* b a*</code>:</li>
      </ul>
      <div class="cols" data-b="2">
        <div class="fig machine m1-cyc"></div>
        <div data-b="3"><p>The string below satisfies (1) and (2) and spells <code>aa</code>, which M rejects. It starts properly: <code>00R</code> is the initial move, licensed by (2i), and <code>00R</code> in position 1 continues M's real run, which leaves the right edge in state 0, not final. The halting pair <code>11</code> comes from elsewhere: <code>12R</code> and <code>21L</code> license <b>each other</b>, a real loop of M that the start never reaches.</p></div>
      </div>
      <div data-b="3" class="m1-cyc-enc"></div>
      <div class="cols" data-b="3">
        <div class="fig grid-fig m1-cyc-grid" style="max-width:420px"></div>
        <p data-b="4">The loop has an exit: configuration (position 0, state 1) has <b>two</b> successors, <code>12R</code> back into the loop and <code>11R</code> out towards the halting pair. That is precisely what determinism rules out. So this is not a flaw in Method 1; it shows why its hypothesis is needed. The paper turns to Methods 2 and 3 for 2NFAs; the next tab, Method 1′, shows that ruling out such configurations in the string is enough.</p>
      </div>`,
    update(root) {
      if (root._done) return;
      root._done = true;
      const C = MACHINES.cycle;
      $(".m1-cyc", root).innerHTML = machineSVG(C.m, { pos: C.pos });
      const { con, res } = compiled("cycle", 1);
      const w = ["a", "a"];
      const tokens = tokenizeEncoding(C.bad, C.m, 1).tokens;
      const grid = $(".m1-cyc-grid", root);
      grid.innerHTML = gridSVG(C.m, w, encodingGridData(C.m, w, tokens, 1));
      let setGrid = () => {};
      const ctl = renderEncoding($(".m1-cyc-enc", root), { m: C.m, method: 1, tokens, onHover: (mid) => setGrid(mid), okText: "satisfies (1) and (2), although M rejects aa" });
      setGrid = linkGrid(grid, ctl);
    },
  },
  {
    section: 4,
    title: "Practical concerns: the order of intersection",
    builds: 3,
    html: () => {
      const S = MACHINES.sixth;
      return `
      <div class="fig machine">${machineSVG(S.m, { pos: S.pos, wide: true })}</div>
      <p class="note" style="text-align:center">Figure 5: a 2DFA that accepts <code>#w#</code> when the 6th symbol of <i>w</i> from the end is <code>a</code>; a one-way DFA must remember six symbols.</p>
      <p data-b="1">Intersect the constraints <b>left to right, starting with <i>L</i><sub>base</sub></b>, minimizing as you go. Without <i>L</i><sub>base</sub>, the license languages alone multiply in size. <button type="button" class="small m1-go">Compute</button> <span class="note m1-status"></span></p>
      <div data-b="1" class="m1-table"></div>
      <p data-b="2" class="takeaway">With <i>L</i><sub>base</sub> first, the largest intermediate result stays small, and <i>h</i> gives the final minimal 1DFA with 66 states (67 counting the sink). The left column reproduces the paper's Table 1.</p>`;
    },
    update(root, b) {
      if (b >= 1 && !root._started) { root._started = true; table1(root); }
      $(".m1-go", root).onclick = () => table1(root);
    },
  },
];

// Table 1: sizes of Lbase ∩ Lic_0..k and of Lic_0..k alone (capped).
function table1(root) {
  const S = MACHINES.sixth;
  const con = construct(S.m, 1);
  const memo = new WeakMap();
  const lbase = F.compile(con.parts.find((p) => p.id === "Lbase").ast, con.alpha, memo);
  const lics = S.m.states.map((q) => con.parts.find((p) => p.id === `Lic_${q}`).ast);
  const CAP = 30000;
  const rows = [];
  let withBase = lbase, alone = null, aloneDead = false;
  const out = $(".m1-table", root), status = $(".m1-status", root);
  const draw = () => {
    out.innerHTML = `<table class="cmp"><tr><th>k</th><th><i>L</i><sub>base</sub> ∩ <i>L</i><sub>license<sub>0</sub></sub> ∩ … ∩ <i>L</i><sub>license<sub>k</sub></sub></th><th><i>L</i><sub>license<sub>0</sub></sub> ∩ … ∩ <i>L</i><sub>license<sub>k</sub></sub></th></tr>` +
      rows.map((r) => `<tr><td>${r.k}</td><td>${r.a.toLocaleString()}</td><td class="${r.big ? "big" : ""}">${r.b}</td></tr>`).join("") + `</table>`;
  };
  let k = 0;
  const step = () => {
    if (k >= lics.length) {
      const fin = F.deleteSymbols(withBase, con.alpha, con.gamma, con.sigmaAlpha);
      status.textContent = `h(…) has ${fin.n} states (${F.trimmedSize(fin)} without the sink).`;
      return;
    }
    const lic = F.compile(lics[k], con.alpha, memo);
    withBase = F.product(withBase, lic, "and");
    let b;
    if (aloneDead) b = "—";
    else {
      try {
        F.setStateLimit(CAP);
        alone = alone ? F.product(alone, lic, "and") : lic;
        b = alone.n.toLocaleString();
      } catch (e) {
        aloneDead = true;
        b = `&gt; ${CAP.toLocaleString()}`;
      } finally { F.setStateLimit(200000); }
    }
    rows.push({ k, a: withBase.n, b, big: aloneDead });
    draw();
    k++;
    status.textContent = "computing…";
    setTimeout(step, 30);
  };
  draw();
  setTimeout(step, 30);
}
