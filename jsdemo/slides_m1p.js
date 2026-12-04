// Method 1′ (not in the paper; added to this companion after publication):
// Method 1 plus "at most one move from each state in each position" converts
// 2NFAs directly, with one determinization and no Insert or complement.

import { MACHINES, compiled, $ } from "./common.js";
import { machineSVG, gridSVG, esc } from "./draw.js";
import { renderEncoding, encodingEditor, stagesHTML, resultSVG, tester, linkGrid, encodingGridData, licenseChain, traceCaption, mountTrace } from "./widgets.js";
import { tokenize, wordText } from "./twoway.js";
import { encode1p, encodingText, check, tokenizeEncoding } from "./methods.js";
import * as F from "./fsa.js";

export const M1P_SECTIONS = ["Idea", "Correctness", "Regular expression", "Summary"];

const N = MACHINES.nfa;
const C = MACHINES.cycle;
const AA = ["a", "a"];
const AA_TOKENS = encode1p(N.m, AA);
const CHAIN = licenseChain(check(AA_TOKENS, N.m, 4));
const enc1p = (w) => encodingText(encode1p(N.m, [...w]), N.m);

const BADGE = `<p class="addendum">Not in the paper · added to this companion after publication</p>`;

// Shortest string of a compiled language spelling `word` (or null).
const shortest = (key, method, word) => {
  const { con, res } = compiled(key, method);
  return F.shortestWithProjection(res.L, con.alpha, con.gamma, word);
};

export const M1P_SLIDES = [
  {
    section: 0,
    title: "Method 1′: licensing for 2NFAs",
    builds: 5,
    html: () => `
      ${BADGE}
      <ul class="points">
        <li data-b="0">Method 1 is exact for 2DFAs. For a 2NFA it can accept too much. At the end of Method 1, two moves of a 2NFA licensed <b>each other</b> in a loop, and the loop had an exit to the halting pair: a configuration with <b>two</b> moves in the string.</li>
        <li data-b="1">The proof of Theorem 1 uses determinism at exactly one point: each configuration has <b>one</b> successor, so the backward trace cannot go round in circles. Instead of asking this of the machine, ask it of the <b>string</b>:</li>
      </ul>
      <div data-b="2" class="fbox" style="font-size:1.1rem"><b>Condition (3).</b> In each position, each state is the source of at most one move.</div>
      <p data-b="3">Asking this of the string costs nothing. A run that comes back to the same state in the same position has just gone round in a circle, and skipping the circle still accepts. So the shortest accepting run never makes two moves from one state in one position.</p>
      <p data-b="3">We are after the set of words M accepts, not its runs: a string only has to witness that its word is accepted, and one witness per word is enough. So we may keep only the easiest witnesses, runs that never go round in a circle. Each fixes M's choices position by position, like a 2DFA made for this one word, and Method 1 already handles deterministic machines.</p>
      <div data-b="4">
        <p>Conditions (1) and (2) are Method 1's, with <i>T<sub>a</sub></i> now holding all of the 2NFA's moves on <i>a</i>:</p>
        <div class="formula" style="font-size:1.3em"><i>L</i><sub>1′</sub> = <i>h</i>(<i>L</i><sub>base</sub> ∩ <i>L</i><sub>license</sub> ∩ <i>L</i><sub>one</sub>)</div>
        <p class="takeaway">One determinization, at <i>h</i>. No complement (Method 2) and no Insert (Method 3). For a 2DFA, (3) only removes repeated copies of a move, so Method 1′ gives the same automaton as Method 1.</p>
      </div>`,
  },
  {
    section: 0,
    title: "The loop's exit is cut",
    builds: 3,
    html: () => `
      <div class="cols">
        <div class="fig machine m1p-cyc"></div>
        <div>
          <p data-b="0">The 2NFA for <code>a* b a*</code> from Method 1. Method 1's language contains this string for <code>aa</code>, which M rejects, although it starts with the initial move <code>00R</code>. Checked with condition (3):</p>
        </div>
      </div>
      <div data-b="0" class="m1p-cyc-enc"></div>
      <div class="cols" data-b="1">
        <div class="fig grid-fig m1p-cyc-grid" style="max-width:420px"></div>
        <p>In position 0, state 1 has two moves: <code>12R</code> into the loop and <code>11R</code> out of it. The string may keep only one. Without <code>12R</code>, nothing licenses <code>21L</code>, and then nothing licenses <code>11R</code>. Without <code>11R</code>, nothing leads to the halting pair.</p>
      </div>
      <div data-b="2">
        <p>Shortest string of the compiled language <i>L</i><sub>base</sub> ∩ <i>L</i><sub>license</sub> ∩ <i>L</i><sub>one</sub> for a word:</p>
        <div class="minictl"><input type="text" class="m1p-word" value="aa" spellcheck="false" aria-label="word"> <span class="m1p-found"></span></div>
      </div>`,
    update(root) {
      if (root._done) return;
      root._done = true;
      $(".m1p-cyc", root).innerHTML = machineSVG(C.m, { pos: C.pos });
      const tokens = tokenizeEncoding(C.bad, C.m, 1).tokens;
      const grid = $(".m1p-cyc-grid", root);
      grid.innerHTML = gridSVG(C.m, AA, encodingGridData(C.m, AA, tokens, 1));
      let setGrid = () => {};
      const ctl = renderEncoding($(".m1p-cyc-enc", root), { m: C.m, method: 4, tokens, onHover: (mid) => setGrid(mid), badText: "satisfies (1) and (2), but violates (3)" });
      setGrid = linkGrid(grid, ctl);
      const input = $(".m1p-word", root), out = $(".m1p-found", root);
      const upd = () => {
        const { word, bad } = tokenize(input.value, C.m.sigma);
        if (bad) { out.innerHTML = `<span class="error">“${esc(bad)}” is not in Σ</span>`; return; }
        const e = shortest("cycle", 4, word);
        out.innerHTML = e ? `<code>${esc(encodingText(e, C.m))}</code> <span class="verdict yes">M accepts ${esc(wordText(word))}</span>`
          : `no string <span class="verdict no">M rejects ${esc(wordText(word))}</span>`;
      };
      input.addEventListener("input", upd);
      upd();
    },
  },
  {
    section: 0,
    title: "Try it on a 2NFA",
    builds: 2,
    html: () => `
      <div class="cols wide-right">
        <div><div class="fig machine">${machineSVG(N.m, { pos: N.pos })}</div><p class="note" style="text-align:center">Repository example 2: state 0 has two moves on <code>a</code>, <code>00R</code> and <code>01L</code>.</p></div>
        <div data-b="0"><p>The checker applies conditions (1), (2) and (3); hover over a move to see what licenses it. Order inside a position does not matter, but a state may be the source of only one move per position, so a repeated move also counts as two.</p></div>
      </div>
      <div data-b="1" class="m1p-edit"></div>`,
    update(root, b) {
      if (b < 1 || root._done) return;
      root._done = true;
      encodingEditor($(".m1p-edit", root), {
        m: N.m, method: 4, initial: enc1p("aa"),
        presets: [
          { label: "aa", text: enc1p("aa") },
          { label: "aa, both moves of 0 in position 1", text: "00R 11R a 00R 01L 11R a 11" },
          { label: "abab", text: enc1p("abab") },
          { label: "repeated move", text: "00R 00R 11R a 01L 11R a 11" },
        ],
      });
    },
  },
  {
    section: 1,
    title: "Theorem 1′: M accepts w exactly when w ∈ L₁′",
    builds: 3 + CHAIN.length,
    html: () => `
      <p data-b="0" class="lead">For any 2NFA M: M accepts <i>w</i> if and only if <i>w</i> ∈ <i>L</i><sub>1′</sub>. The argument is Method 1's, in the same two directions.</p>
      <ul class="points">
        <li data-b="1"><b>If M accepts <i>w</i>:</b> take a <em>shortest</em> accepting computation. It never visits a configuration twice (a repeat could be cut out), so each configuration contributes one move, and (3) holds. Every move is licensed by the one before it, the first by (2i).</li>
        <li data-b="2"><b>If a string of <i>L</i><sub>base</sub> ∩ <i>L</i><sub>license</sub> ∩ <i>L</i><sub>one</sub> spells <i>w</i>:</b> follow the licenses backwards from the halting pair. Here on <code>aa</code>, which uses the nondeterministic move <code>01L</code>:</li>
      </ul>
      <div data-b="2" class="m1p-tr-enc"></div>
      <div class="cols wide-right" data-b="2" style="align-items:center">
        <div class="fig grid-fig m1p-tr-grid" style="max-width:420px"></div>
        <p class="m1p-tr-cap" style="font-size:1.05rem"></p>
      </div>
      <p data-b="${2 + CHAIN.length}" class="takeaway">Read forwards, the chain is an accepting computation of M on <code>aa</code>. In position 1, state 0 could also have moved right (<code>00R</code>); the string records only the move this computation makes. As in Method 1, one question remains: why must the trace reach the start rather than go round in circles?</p>`,
    update(root, b) {
      if (!root._tr) root._tr = mountTrace({ m: N.m, w: AA, tokens: AA_TOKENS, method: 4, chain: CHAIN, enc: $(".m1p-tr-enc", root), grid: $(".m1p-tr-grid", root) });
      const k = b < 2 ? -1 : Math.min(b - 2, CHAIN.length - 1);
      $(".m1p-tr-cap", root).innerHTML = k >= 0 ? traceCaption(CHAIN, k, AA.length) : "";
      root._tr.set(k);
    },
  },
  {
    section: 1,
    title: "Why the trace cannot go round in circles",
    builds: 8,
    html: () => `
      <div class="proofidea">
        <p data-b="0"><b>Proof idea.</b> Think of the moves in the string as water flowing from one configuration to the next. By (2), every stretch is fed from upstream; only the spring, the initial move (2i), needs no feed. By (3), streams may <b>merge</b> but never <b>split</b>: several moves may lead into a configuration, but only one leads out.</p>
        <p data-b="1">A loop is then a closed pond. Water circling in it cannot drain, because draining would need a split: one move going round the loop and another leaving it. In the <code>aa</code> string for <code>a* b a*</code>, <code>12R</code> and <code>21L</code> form the pond and <code>11R</code> is its outflow; that split is what (3) cuts.</p>
        <p data-b="2">So walk upstream from the mouth, the halting pair. No pond's water reaches the mouth, so the walk never enters a pond. It must end, and it can only end at the spring. Read downstream, the walk is an accepting computation of M.</p>
      </div>
      <p data-b="3" style="margin-bottom:0"><b>Proof.</b></p>
      <ol class="conds">
        <li data-b="3">Number the trace <i>c</i><sub>0</sub>, <i>c</i><sub>1</sub>, <i>c</i><sub>2</sub>, …: <i>c</i><sub>0</sub> is the halting pair, and the move of <i>c</i><sub><i>i</i>+1</sub> goes into <i>c<sub>i</sub></i>.</li>
        <li data-b="4">Suppose a configuration comes back: <i>c<sub>j</sub></i> = <i>c<sub>k</sub></i> with <i>j</i> &lt; <i>k</i>. By (3), that configuration has only one move in the string, so both visits use the same move and go to the same place: <i>c</i><sub><i>j</i>−1</sub> = <i>c</i><sub><i>k</i>−1</sub>.</li>
        <li data-b="5">Repeat: <i>c</i><sub><i>j</i>−2</sub> = <i>c</i><sub><i>k</i>−2</sub>, and so on down to <i>c</i><sub>0</sub> = <i>c</i><sub><i>k</i>−<i>j</i></sub>. But <i>c</i><sub>0</sub> is the halting pair, which has no move, and <i>c</i><sub><i>k</i>−<i>j</i></sub> has one. A contradiction.</li>
        <li data-b="6">So the trace never repeats a configuration. There are only |<i>Q</i>|·(<i>n</i>+1) of them, so it ends, and it can only end at a pair with no license but (2i): the first move of the string, from an initial state. Read forwards, it is an accepting computation of M.</li>
      </ol>
      <p data-b="7" class="takeaway">Method 1 needed “one successor per configuration” from M, which only a 2DFA guarantees. Method 1′ gets it from the string.</p>`,
  },
  {
    section: 2,
    title: "One move per configuration as a regular expression",
    builds: 3,
    html: () => {
      const { con } = compiled("nfa", 4);
      const one0 = con.parts.find((p) => p.id === "One_0");
      return `
      <p data-b="0">No two moves from <i>q</i> in the same position: Γ<sup>*</sup> between them contains no input symbol.</p>
      <div data-b="0" class="formula" style="font-size:1.2em"><i>L</i><sub>one<sub><i>q</i></sub></sub> = ¬(Δ<sup>*</sup> <span class="tk">q</span>𝒬{L,S,R} Γ<sup>*</sup> <span class="tk">q</span>𝒬{L,S,R} Δ<sup>*</sup>)</div>
      <div data-b="0" class="fbox formula">${one0.label} = ${F.toPaper(one0.ast)}</div>
      <div data-b="1">
        <p>Repository example 2, intersected left to right as in Method 1 (states of each minimal DFA, counting a sink), then <i>h</i>:</p>
        <div class="m1p-stages"></div>
      </div>
      <div class="cols" data-b="2">
        <div><div class="fig m1p-dfa svgwrap"></div><p class="note" style="text-align:center">The resulting one-way DFA (sink state not drawn).</p></div>
        <div><h3>Compare on any word</h3><div class="m1p-test"></div><p class="note">The 2NFA is simulated directly; the 1DFA reads the word once.</p></div>
      </div>`;
    },
    update(root) {
      if (root._done) return;
      root._done = true;
      const { con, res, m } = compiled("nfa", 4);
      $(".m1p-stages", root).innerHTML = stagesHTML(res.stages);
      $(".m1p-dfa", root).innerHTML = resultSVG(res.result, con.sigmaAlpha, { dx: 100 });
      tester($(".m1p-test", root), { m, dfa: res.result, sigmaAlpha: con.sigmaAlpha, word: "abab" });
    },
  },
  {
    section: 3,
    title: "What Method 1′ buys",
    builds: 3,
    html: () => `
      <ul class="points">
        <li data-b="0"><b>One determinization</b>, at <i>h</i>. No complement (Method 2) and no Insert (Method 3), and every condition is local: it looks at one position or at two neighbouring ones.</li>
        <li data-b="1"><b>Nothing to minimize.</b> Each string follows one computation but need not be minimal: a loop of moves that license each other may remain, as long as it is closed. By (3) it cannot reach the halting pair, and <i>h</i> erases it.</li>
        <li data-b="1"><b>Method 1 for 2DFAs.</b> For a 2DFA, (3) holds automatically, and Method 1′ gives the same automaton as Method 1 (Figure 5: exactly Table 1).</li>
      </ul>
      <p data-b="2" class="takeaway">In our experiments its intermediate automata were often, though not always, the smallest of the three 2NFA methods. The comparison comes at the end of Method 3, once all the methods have been presented.</p>
      <div data-b="2" class="gotos"><button type="button" class="big" data-action="m2">Method 2 →</button></div>`,
  },
];
