// Method 2: 2NFA -> 1DFA by describing rejection and complementing.

import { MACHINES, compiled, $ } from "./common.js";
import { machineSVG, gridSVG, reachData, esc } from "./draw.js";
import { renderEncoding, encodingEditor, stagesHTML, resultSVG, tester, linkGrid } from "./widgets.js";
import { explore, tokenize, wordText } from "./twoway.js";
import { encode2, encodingText } from "./methods.js";
import * as F from "./fsa.js";

export const M2_SECTIONS = ["Idea", "Certificates", "Regular expressions", "Vardi's lemma"];

const N = MACHINES.nfa;
const cert = (w) => encodingText(encode2(N.m, [...w]).tokens, N.m);

// A word, its reachable configurations, and its certificate (or why none exists).
function certificateView(root, word) {
  const tk = tokenize(word, N.m.sigma);
  const grid = $(".m2-grid", root), encEl = $(".m2-enc", root), msg = $(".m2-msg", root);
  if (tk.bad) { msg.innerHTML = `<span class="error">“${esc(tk.bad)}” is not in Σ</span>`; return; }
  const w = tk.word;
  const e = encode2(N.m, w);
  grid.innerHTML = gridSVG(N.m, w, reachData(N.m, w, e.explore, { pathCls: false }));
  let setGrid = () => {};
  const ctl = renderEncoding(encEl, {
    m: N.m, method: 2, tokens: e.tokens, onHover: (mid) => setGrid(mid),
    okText: "a valid certificate: M rejects " + wordText(w),
    badText: "not a certificate",
  });
  setGrid = linkGrid(grid, ctl);
  msg.innerHTML = e.ok
    ? `Every computation from the initial state crashes or loops. The closure of all reachable configurations is a certificate, so <b>${esc(wordText(w))}</b> ∈ <i>h</i>(<i>L</i>) and ∉ <i>L</i><sub>2</sub>.`
    : `State ${e.accepting.map(esc).join(", ")} reaches the right edge and is final (green ring), but the right edge may only hold nonfinal crash triplets <code>q q C</code>. So <b>no</b> certificate exists: ${esc(wordText(w))} ∉ <i>h</i>(<i>L</i>), hence ${esc(wordText(w))} ∈ <i>L</i><sub>2</sub>.`;
}

export const M2_SLIDES = [
  {
    section: 0,
    title: "Method 2: describe the rejections",
    builds: 4,
    html: () => `
      <p class="lead" data-b="0">Method 1 accepts strings whose moves merely <em>license</em> each other, looking backwards. With nondeterminism that admits cycles that never started. Method 2 turns the direction around and describes the words M <b>rejects</b>.</p>
      <ul class="points">
        <li data-b="1">Start from <b>all</b> initial states at the left edge. Every move <b>requires</b> its target state to appear where the move lands, together with <b>all</b> of that state's moves.</li>
        <li data-b="2">A state with no move on the symbol is marked by a crash triplet <code>p p C</code>; a move off the left edge is a crash too. At the right edge only <b>nonfinal</b> states may appear, as <code>q q C</code>.</li>
        <li data-b="3">Such a string, a <b>rejection certificate</b>, exists exactly when no computation accepts. So
          <div class="formula" style="font-size:1.3em"><i>L</i><sub>2</sub> = Σ<sup>*</sup> − <i>h</i>(<i>L</i><sub>base</sub> ∩ <i>L</i><sub>license</sub>)</div></li>
      </ul>`,
  },
  {
    section: 1,
    title: "A rejection certificate",
    builds: 3,
    html: () => `
      <div class="cols wide-right">
        <div><div class="fig machine">${machineSVG(N.m, { pos: N.pos })}</div><p class="note">${N.note}</p></div>
        <div>
          <p data-b="0">The certificate lists <b>every</b> configuration reachable from the start (the dots), with all of its moves: the computation is explored in parallel.</p>
          <div class="minictl" data-b="0"><input type="text" class="m2-word" value="abb" spellcheck="false" aria-label="word">
            <button type="button" class="small" data-w="abb">abb</button><button type="button" class="small" data-w="a">a</button><button type="button" class="small" data-w="bba">bba</button><button type="button" class="small" data-w="ab">ab</button><button type="button" class="small" data-w="abab">abab</button></div>
          <p data-b="2" class="m2-msg"></p>
        </div>
      </div>
      <div data-b="1" class="m2-enc"></div>
      <div data-b="1" class="fig grid-fig m2-grid"></div>`,
    update(root) {
      if (root._done) return;
      root._done = true;
      const input = $(".m2-word", root);
      const upd = () => certificateView(root, input.value);
      input.addEventListener("input", upd);
      root.querySelectorAll("button[data-w]").forEach((b) => { b.onclick = () => { input.value = b.dataset.w; upd(); }; });
      upd();
    },
  },
  {
    section: 1,
    title: "The conditions",
    builds: 2,
    html: () => `
      <ol class="conds" data-b="0">
        <li><b>(1)</b> Each position holds, for some set of states, <b>all</b> of each state's moves on the next symbol (or <code>p p C</code> if it has none). Every initial state is a source in the first position. The right edge holds crash triplets <code>q q C</code> for nonfinal <i>q</i> only.</li>
        <li><b>(2)</b> For each move into <i>p</i>: if it goes <b>R</b>, <i>p</i> is a source in the following position; if <b>L</b>, in the preceding position (or the move falls off the left edge); if <b>S</b>, in the same position.</li>
      </ol>
      <div data-b="1">
        <p>Edit a certificate. Note that it need not be the <em>least</em> closed set: adding more states (with all their moves, and everything they require) is harmless. Only existence matters.</p>
        <div class="m2-edit"></div>
      </div>`,
    update(root) {
      if (root._done) return;
      root._done = true;
      encodingEditor($(".m2-edit", root), {
        m: N.m, method: 2, initial: cert("abb"),
        okText: "a valid rejection certificate", badText: "not a certificate",
        presets: [
          { label: "abb", text: cert("abb") },
          { label: "abb, bigger closed set", text: "00R 01L 11R 20R a 01R 12L 22L b 12L 22L b" },
          { label: "abb, a move missing", text: "00R 20R a 01R 22L b 12L b" },
          { label: "ab (accepted)", text: "00R 01L a 01R b 11C" },
        ],
      });
    },
  },
  {
    section: 2,
    title: "The regular expressions",
    builds: 3,
    html: () => {
      const { con } = compiled("nfa", 2);
      const show = (pred) => con.parts.filter(pred).map((p) => `<div class="part"><span class="pl">${p.label}</span><span class="formula">${F.toPaper(p.ast)}</span><span class="note">${p.note}</span></div>`).join("");
      return `
      <div data-b="0"><h3>Structure, condition (1)</h3><p class="note">Fixing the order of states inside a position keeps the expression small: each state's block of moves is optional.</p><div class="parts">${show((p) => /^B_|Tend|Lbase/.test(p.id))}</div></div>
      <div data-b="1"><h3>Requirements, condition (2)</h3><p class="note">The same ¬(¬<i>S</i> <i>T</i> ¬<i>U</i>) idiom as in Method 1, but now pointing <em>forward</em> from a move to the state it reaches.</p><div class="parts">${show((p) => /^[RLS]_/.test(p.id))}</div></div>
      <div data-b="2" class="formula" style="font-size:1.2em;margin-top:.8rem"><i>L</i><sub>2</sub> = Σ<sup>*</sup> − <i>h</i>(<i>L</i><sub>base</sub> ∩ ${con.parts.filter((p) => /^[RLS]_/.test(p.id)).map((p) => p.label).join(" ∩ ")})</div>`;
    },
  },
  {
    section: 2,
    title: "Compiling and complementing",
    builds: 3,
    html: () => `
      <div data-b="0" class="m2-stages"></div>
      <div class="cols" data-b="1">
        <div><div class="fig m2-dfa svgwrap"></div><p class="note" style="text-align:center">The 1DFA for <i>L</i><sub>2</sub> (sink not drawn). The 2NFA accepts the nonempty words other than <code>a</code> that contain no <code>bb</code>.</p></div>
        <div data-b="2"><h3>Compare on any word</h3><div class="m2-test"></div></div>
      </div>`,
    update(root) {
      if (root._done) return;
      root._done = true;
      const { con, res, m } = compiled("nfa", 2);
      $(".m2-stages", root).innerHTML = stagesHTML(res.stages);
      $(".m2-dfa", root).innerHTML = resultSVG(res.result, con.sigmaAlpha, { dx: 100 });
      tester($(".m2-test", root), { m, dfa: res.result, sigmaAlpha: con.sigmaAlpha, word: "abab" });
    },
  },
  {
    section: 3,
    title: "Relation to Vardi (1989)",
    builds: 4,
    html: () => `
      <p data-b="0" style="margin-top:0">Vardi's note (IPL 1989) gives an elementary proof that two-way automata are regular, by a subset construction rather than crossing sequences. He needed a one-way automaton for the <b>complement</b> of a 2NFA's language, for optimizing database logic programs, with a single exponential blow-up instead of two. His one-way automaton guesses sets <i>T<sub>i</sub></i> that characterize <em>non</em>-acceptance:</p>
      <div data-b="0" class="fbox" style="font-size:1rem">
        <p><b>Lemma 3.1</b> (Vardi 1989). A does not accept <i>w</i> = <i>a</i><sub>0</sub>…<i>a</i><sub><i>n</i>−1</sub> if and only if there is a sequence <i>T</i><sub>0</sub>, …, <i>T</i><sub><i>n</i></sub> of subsets of <i>S</i> such that</p>
        <ol style="margin:.2rem 0"><li><i>S</i><sub>0</sub> ⊆ <i>T</i><sub>0</sub>,</li><li><i>T</i><sub><i>n</i></sub> ∩ <i>F</i> = ∅, and</li><li>for 0 ≤ <i>i</i> &lt; <i>n</i>, if <i>s</i> ∈ <i>T<sub>i</sub></i>, (<i>s</i>′, <i>k</i>) ∈ ρ(<i>s</i>, <i>a<sub>i</sub></i>), and <i>i</i> + <i>k</i> ≥ 0, then <i>s</i>′ ∈ <i>T</i><sub><i>i</i>+<i>k</i></sub>.</li></ol>
        <p class="note" style="margin:0">(<i>k</i> ∈ {−1, 0, 1} for L, S, R. Positions are numbered as in the grids here: 0 … <i>n</i>−1, and <i>n</i> is the right edge.)</p>
      </div>
      <p data-b="1">A certificate is exactly such a sequence: <i>T<sub>i</sub></i> is the set of source states in position <i>i</i>, and conditions (1) and (2) are the three clauses, each checkable locally. The sets may be <b>larger</b> than what A reaches: an accepting run starts in <i>T</i><sub>0</sub> and, by clause 3, never leaves the sets, so clause 2 rules it out anyway. No minimality is needed.</p>
      <div data-b="2" class="takeaway">
        <p style="margin-top:0">For acceptance, Vardi considers the obvious variant and rejects it:</p>
        <p style="margin:.4rem 1.2rem;font-style:italic">“At first it seems that all we have to do is to change the second clause in Lemma 3.1 to <i>T<sub>n</sub></i> ∩ <i>F</i> ≠ ∅. Unfortunately, this is not the case; to characterize acceptance we also have to demand that the <i>T<sub>i</sub></i>’s be minimal. While the conditions in the lemma are local, and therefore checkable by a finite-state automaton, minimality is a global condition. Hence, this characterization of acceptance seems not to be useful …”</p>
        <p class="note" style="margin:0 1.2rem .4rem">Quoted from the published version (IPL). The paper quotes Vardi’s typeset manuscript, which begins “It may be tempting to think that …” and ends at “global condition.” The manuscript also states the lemma with <i>i</i> + <i>k</i> &gt; 0, corrected to ≥ in print.</p>
        <p style="margin-bottom:0">He reaches a deterministic automaton by another route (Shepherdson-style labelling of backward runs).</p>
      </div>
      <p data-b="3">Why minimality: <i>T<sub>i</sub></i> = <i>S</i> for all <i>i</i> satisfies clauses 1 and 3 on every word, and meets <i>F</i>. Only the <em>least</em> such sequence, what A actually reaches, shows acceptance. <b>Method 3</b> takes up this variant, with two changes: each move requires just <em>one</em> next move, so a string follows a single computation; and “minimal” becomes “no move can be deleted”, which is <b>regular</b>, <i>L</i> − Insert(<i>L</i>). Global, but not non-regular. The cost is a second determinization (see “Method 2 or Method 3?” at the end of Method 3).</p>`,
  },
];
