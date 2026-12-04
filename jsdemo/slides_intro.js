// Introduction: two-way automata, the string encoding, and an overview.

import { MACHINES, $ } from "./common.js";
import { machineSVG, gridSVG, reachData, esc } from "./draw.js";
import { runWidget, renderEncoding, linkGrid, encodingGridData } from "./widgets.js";
import { explore, parse2NFA, tokenize, wordText } from "./twoway.js";
import { encode1 } from "./methods.js";

export const INTRO_SECTIONS = ["Two-way automata", "The encoding", "Three methods"];

const F1 = MACHINES.fig1;
const BAB = ["b", "a", "b"];

// A one-way NFA for "the second-to-last symbol is a" (all moves R).
const ONE = parse2NFA("0 0 a R\n0 0 b R\n0 1 a R\n1 2 a R\n1 2 b R\n2").m;
const ONE_POS = { 0: [14, 38], 1: [50, 38], 2: [86, 38] };

// All runs of ONE on w from state 0, as state sequences.
function oneWayRuns(w) {
  let runs = [["0"]];
  for (const a of w) runs = runs.flatMap((r) => ONE.trans.filter((t) => t.p === r[r.length - 1] && t.a === a).map((t) => [...r, t.q]));
  return runs;
}
const runText = (r, w) => r.map((q, i) => (i < w.length ? `${q} <b>${esc(w[i])}</b>` : q)).join(" ");

function figure2(root, { arcs = true } = {}) {
  const tokens = encode1(F1.m, BAB);
  const enc = $(".f2-enc", root), grid = $(".f2-grid", root);
  const ex = explore(F1.m, BAB);
  const data = reachData(F1.m, BAB, ex, { pathCls: false });
  data.head = null;
  grid.innerHTML = gridSVG(F1.m, BAB, data);
  let setGrid = () => {};
  const ctl = renderEncoding(enc, { m: F1.m, method: 1, tokens, legend: arcs, onHover: (mid) => setGrid(mid) });
  setGrid = linkGrid(grid, ctl);
  if (!arcs) enc.querySelector(".enc-arcs").style.display = "none";
  return ctl;
}

export const INTRO_SLIDES = [
  {
    section: null,
    builds: 1,
    html: () => `
      <div class="titleslide">
        <h1 class="big">From Two-Way to One-Way Finite Automata</h1>
        <p class="lead">Three Regular Expression-Based Methods</p>
        <p class="authors">Mans Hulden</p>
        <p class="note">CIAA 2015 · LNCS 9223, pp. 176–187 · an interactive companion</p>
        <div class="outline">
          <p><b>Introduction</b> (this tab): two-way automata, and how a computation becomes a string.</p>
          <p><b>Method 1</b>: 2DFA → 1DFA by <em>licensing</em> each move.</p>
          <p><b>Method 1′</b> (added after publication): 2NFA → 1DFA by licensing, with at most one move per configuration.</p>
          <p><b>Method 2</b>: 2NFA → 1DFA by describing the <em>rejections</em> and complementing.</p>
          <p><b>Method 3</b>: 2NFA → 1DFA directly, keeping only <em>minimal</em> descriptions; it ends by comparing all the methods.</p>
          <p><b>Playground</b>: write your own 2DFA/2NFA and convert it with any method.</p>
          <p class="note">→ / ← step through a slide, Shift+→ / Shift+← jump a slide, Play runs the current slide.</p>
        </div>
      </div>`,
  },
  {
    section: 0,
    title: "Two-way finite automata",
    builds: 4,
    html: () => `
      <div class="cols wide-right">
        <div>
          <div class="fig machine">${machineSVG(F1.m, { pos: F1.pos })}</div>
          <p class="note" style="text-align:center">Figure 1: a 2DFA M with initial state 0 (all states final).</p>
        </div>
        <div>
          <ul class="points">
            <li data-b="0">A 2NFA is <i>M</i> = (Σ, <i>Q</i>, <i>Q</i><sub>0</sub>, δ, <i>F</i>) with δ : <i>Q</i> × Σ → 2<sup><i>Q</i> × {L, S, R}</sup>: after reading a symbol, the head moves <b>left</b>, <b>stays</b>, or moves <b>right</b>. It is a 2DFA if |δ(<i>q</i>, <i>a</i>)| ≤ 1 and there is one initial state.</li>
            <li data-b="1">There are no endmarkers. M starts on the first symbol and <b>accepts</b> by moving off the <b>right edge</b> in a final state.</li>
            <li data-b="2">M <b>crashes</b> if it has no move, moves off the left edge, or arrives at the right edge in a nonfinal state. A computation that loops forever never accepts.</li>
            <li data-b="3">This M accepts (a|ba)*(b|ε): exactly the words without <code>bb</code>. On <code>bb</code> it walks back off the left edge; on <code>abb</code> it loops.</li>
          </ul>
        </div>
      </div>`,
  },
  {
    section: 0,
    title: "Running a two-way automaton",
    builds: 1,
    html: () => `
      <p>A <b>configuration</b> <i>w q x</i> means: the input is <i>wx</i>, and M is in state <i>q</i> scanning the first symbol of <i>x</i>. Step through the run, or type another word.</p>
      <div class="run"></div>`,
    update(root) {
      if (root._run) return;
      root._run = runWidget($(".run", root), { m: F1.m, word: "bab", pos: F1.pos, examples: ["bab", "abab", "bb", "abb", ""] });
      root._run.step(0);
    },
  },
  {
    section: 0,
    title: "Two-way is no more powerful than one-way",
    builds: 3,
    html: () => `
      <ul class="points">
        <li data-b="0">Rabin and Scott (1959) and Shepherdson (1959): two-way automata accept only regular languages. The proof analyses <b>crossing sequences</b>, the sequences of states in which a computation crosses each boundary between two symbols.</li>
        <li data-b="0">Vardi (1989): a subset construction for the <b>complement</b> of a 2NFA's language.</li>
        <li data-b="1">Much work on the size of the conversion; few practical algorithms, and few implementations. The constructions above take laborious bookkeeping.</li>
        <li data-b="2"><b>This paper:</b> write the accepting (or rejecting) computations of M as strings, check them with <b>regular expressions</b>, and erase the annotations with a homomorphism. Any regular expression compiler then produces the one-way automaton.</li>
      </ul>`,
  },
  {
    section: 1,
    title: "The one-way case: encode, check locally, erase",
    builds: 3,
    html: () => `
      <div class="cols">
        <div><div class="fig machine">${machineSVG(ONE, { pos: ONE_POS, oneway: true })}</div><p class="note" style="text-align:center">A one-way NFA: the second-to-last symbol is <code>a</code>.</p></div>
        <div data-b="0">
          <p>Write a run as a string with the states between the symbols: <code>0 <b>b</b> 0 <b>a</b> 1 <b>b</b> 2</code> starts in 0, reads <code>b</code> and stays in 0, reads <code>a</code> and goes to 1, reads <code>b</code> and goes to 2. A string is an accepting run exactly when</p>
          <ol class="conds">
            <li>it starts with the initial state 0,</li>
            <li>every window <i>p a q</i> of three symbols is a move of M, and</li>
            <li>it ends with a final state.</li>
          </ol>
          <p>No condition looks at more than three symbols at a time: the accepting runs form a <b>strictly locally testable</b> language.</p>
        </div>
      </div>
      <div data-b="1">
        <p>Runs of M on <span class="minictl"><input type="text" class="ow-word" value="bab" spellcheck="false" aria-label="word"></span> and what <i>h</i>, which erases the states, makes of them:</p>
        <div class="ow-runs"></div>
        <p class="note">A word can have several runs; <i>h</i> maps every accepting one to it, so one witness per word is enough. Every regular language arises in this way, as the image under a homomorphism of a strictly locally testable language (Medvedev 1964).<br>Yu. T. Medvedev, On the class of events representable in a finite automaton, in E. F. Moore (ed.), <i>Sequential Machines</i>, pp. 215–227, Addison-Wesley, 1964.</p>
      </div>
      <p data-b="2" class="takeaway">Two-way automata get the same treatment: encode a computation as a string, check it with local conditions, erase with <i>h</i>. But a two-way computation can visit a position many times, so the states no longer fit between the symbols. Instead, each position will hold the <b>moves</b> M makes there. And the local checks become harder to get right: moves can look consistent everywhere without coming from one computation that starts at the beginning. The three methods deal with this in different ways.</p>`,
    update(root) {
      if (root._ow) return;
      root._ow = true;
      const input = $(".ow-word", root), out = $(".ow-runs", root);
      const upd = () => {
        const { word, bad } = tokenize(input.value, ONE.sigma);
        if (bad) { out.innerHTML = `<p class="error">“${esc(bad)}” is not in Σ</p>`; return; }
        if (word.length > 10) { out.innerHTML = `<p class="note">Try a word of at most 10 symbols.</p>`; return; }
        const runs = oneWayRuns(word);
        const rows = runs.map((r) => {
          const ok = ONE.finals.has(r[r.length - 1]);
          return `<tr><td class="lab mono">${runText(r, word)}</td><td class="lab">${ok ? `<span class="verdict yes">accepting</span>` : `<span class="verdict no">fails (3)</span>`}</td><td class="lab mono">${ok ? `<i>h</i> → <b>${esc(wordText(word))}</b>` : ""}</td></tr>`;
        });
        const acc = runs.some((r) => ONE.finals.has(r[r.length - 1]));
        out.innerHTML = (runs.length ? `<table class="cmp">${rows.join("")}</table>` : `<p>No run: M gets stuck.</p>`) +
          `<p>${acc ? `<span class="verdict yes">M accepts ${esc(wordText(word))}</span>` : `<span class="verdict no">M rejects ${esc(wordText(word))}</span>: no accepting run, so no string of the language maps to it`}</p>`;
      };
      input.addEventListener("input", upd);
      upd();
    },
  },
  {
    section: 1,
    title: "A computation as a string",
    builds: 4,
    html: () => `
      <p data-b="0">Between the input symbols we write <b>triplets</b>: <span class="mono"><span style="color:var(--src);font-weight:700">source</span> <span style="color:var(--tgt);font-weight:700">target</span> <b>direction</b></span>. A triplet just before a symbol <i>a</i> means: <i>in the source state, reading a, M went to the target state and moved in the direction</i>.</p>
      <div data-b="1" class="f2-enc"></div>
      <p data-b="2" class="note">(a) Figure 2's encoding of M's accepting computation on <code>bab</code>. The arcs show which triplets <em>license</em> which (Method 1).&nbsp; (b) Below, the same computation, one column per position; hover over a triplet or an arrow to link them.</p>
      <div data-b="2" class="fig grid-fig f2-grid"></div>
      <p data-b="3" class="takeaway">The triplets are not in time order: within a position they can come in any order, and a triplet used twice need only be written once. What matters is <em>which</em> moves happen <em>where</em>. The last position holds <code>11</code>: M halts there in the final state 1.</p>`,
    update(root) { if (!root._f2) root._f2 = figure2(root); },
  },
  {
    section: 1,
    title: "Positions",
    builds: 3,
    html: () => `
      <p data-b="0">Triplets with no input symbol between them are in the same <b>position</b>. Position <i>i</i> holds the moves M makes while scanning the <i>i</i>-th symbol; the last position, after the last symbol, is the right edge.</p>
      <div class="f2-enc"></div>
      <p data-b="1">For example, <code>11R</code> and <code>20R</code> are in the same position (position 1), and position 1 is the position <b>preceding</b> the one with <code>12L</code>.</p>
      <p data-b="2" class="takeaway">Each move connects neighbouring positions only: R goes to the following position, L to the preceding one, S stays in the same one. So whether a string describes a legal computation can be checked <b>locally</b>, by a one-way automaton reading the string once.</p>
      <div class="fig grid-fig f2-grid" style="display:none"></div>`,
    update(root, b) {
      if (!root._f2) root._f2 = figure2(root, { arcs: false });
      root.querySelectorAll(".enc-pos").forEach((el) => el.classList.toggle("focus", b >= 1 && (el.dataset.pos === "1" || el.dataset.pos === "2")));
    },
  },
  {
    section: 1,
    title: "Check locally, then erase",
    builds: 3,
    html: () => `
      <ol class="conds">
        <li data-b="0">Describe the strings over Δ = Σ ∪ Γ that encode computations of M, with Γ = <i>Q</i> ∪ {L, S, R, C}, by <b>regular expressions</b>. Each condition is local, so the language <i>L</i> is regular.</li>
        <li data-b="1">Erase the annotations with the homomorphism <i>h</i>(<i>x</i>) = ε for <i>x</i> ∈ Γ, <i>h</i>(<i>a</i>) = <i>a</i> for <i>a</i> ∈ Σ:
          <div class="fbox mono" style="font-size:1rem"><i>h</i>( 01R <b>b</b> 11R 20R <b>a</b> 12L 01R <b>b</b> 11 ) = <b>bab</b></div>
          Regular languages are closed under homomorphisms, so <i>h</i>(<i>L</i>) is regular too. A string of <i>L</i> only has to <b>witness</b> that its word is accepted (in Method 2, rejected); <i>h</i> forgets which witness it was, so one witness per word is enough.</li>
        <li data-b="2">Compile: regular expression → DFA over Δ → erase Γ → determinize and minimize → a <b>one-way DFA</b> for the language of M.</li>
      </ol>`,
  },
  {
    section: 2,
    title: "Three methods",
    builds: 5,
    html: () => `
      <table class="lit">
        <tr><th></th><th>converts</th><th>a string of <i>L</i> describes</th><th>key condition</th><th>result</th></tr>
        <tr data-b="0"><td><b>Method 1</b></td><td>2DFA</td><td>an accepting computation</td><td>every move is <em>licensed</em> by a move into its source</td><td><i>h</i>(<i>L</i><sub>base</sub> ∩ <i>L</i><sub>license</sub>)</td></tr>
        <tr data-b="1"><td><b>Method 2</b></td><td>2NFA</td><td>all computations, none accepting</td><td>every move <em>requires</em> all moves of its target</td><td>Σ<sup>*</sup> − <i>h</i>(<i>L</i><sub>base</sub> ∩ <i>L</i><sub>license</sub>)</td></tr>
        <tr data-b="2"><td><b>Method 3</b></td><td>2NFA</td><td>an accepting computation</td><td>every move <em>requires</em> a next move; only minimal strings</td><td><i>h</i>((<i>L</i> − Insert(<i>L</i>)<sup>†</sup>) ∩ Δ<sup>*</sup>𝒬𝒬)</td></tr>
      </table>
      <p data-b="2" class="note"><sup>†</sup> Insert as corrected in this demo: it inserts whole moves, not single symbols (see Method 3).</p>
      <p data-b="3"><span class="addendum" style="margin:0">Not in the paper</span> <b>Method 1′</b> converts 2NFAs with Method 1's licensing plus one more local condition: at most one move per state in each position. Result <i>h</i>(<i>L</i><sub>base</sub> ∩ <i>L</i><sub>license</sub> ∩ <i>L</i><sub>one</sub>); it has its own tab after Method 1 and joins the size comparison at the end of Method 3.</p>
      <div data-b="4" class="gotos">
        <button type="button" class="big" data-action="m1">Method 1 →</button>
        <button type="button" class="big" data-action="m1p">Method 1′ →</button>
        <button type="button" class="big" data-action="m2">Method 2 →</button>
        <button type="button" class="big" data-action="m3">Method 3 →</button>
        <button type="button" class="big" data-action="pg">Playground →</button>
      </div>`,
  },
];
