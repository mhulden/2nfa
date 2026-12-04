// Playground: write a 2DFA/2NFA, run it on a word, convert it with any method.

import { PRESETS, parse2NFA, explore, tokenize, wordText, isDeterministic, words } from "./twoway.js";
import { construct, compute, encode1, encode1p, encode2, encode3, encodingText, fomaScript, METHOD_NAMES } from "./methods.js";
import { machineSVG, gridSVG, reachData, esc } from "./draw.js";
import { renderEncoding, stagesHTML, resultSVG, tester, linkGrid } from "./widgets.js";
import * as F from "./fsa.js";

const $ = (sel, root) => root.querySelector(sel);
const VERIFY_LEN = 8, VERIFY_CAP = 6000;

export function mountPlayground(root) {
  root.innerHTML = `
  <div class="pg">
    <section class="panel">
      <h2>Two-way automaton <span class="muted">one move per line: <code>source target symbol direction</code>; a line with one state marks it final; <code>initial q …</code> sets the initial states (default 0)</span></h2>
      <div class="row" style="margin-bottom:.5rem"><select class="pg-preset" aria-label="example"></select></div>
      <textarea class="pg-text" spellcheck="false" rows="10" aria-label="automaton"></textarea>
      <p class="error pg-err"></p>
      <p class="note pg-note"></p>
      <div class="fig machine pg-machine svgwrap"></div>
    </section>
    <section class="panel">
      <h2>Run it on a word <span class="muted">all configurations reachable from the start; green: a shortest accepting computation</span></h2>
      <div class="minictl"><input type="text" class="pg-word" spellcheck="false" aria-label="word"> <span class="pg-verdict"></span></div>
      <div class="fig grid-fig pg-grid svgwrap" style="margin-top:.6rem"></div>
    </section>
    <section class="panel full">
      <div class="mtabs">
        <button type="button" class="tab" data-m="1">Method 1</button>
        <button type="button" class="tab" data-m="4" title="Not in the paper: added after publication">Method 1′</button>
        <button type="button" class="tab" data-m="2">Method 2</button>
        <button type="button" class="tab" data-m="3">Method 3</button>
        <span class="note pg-time" style="margin-left:auto"></span>
      </div>
      <div class="pg-warn"></div>
      <div class="cols2">
        <div>
          <h2>Pipeline <span class="muted">states of each minimal DFA, counting a sink</span></h2>
          <div class="pg-stages"></div>
          <h2 style="margin-top:1rem">Check against the two-way automaton</h2>
          <div class="pg-verify"></div>
          <div class="pg-test" style="margin-top:.5rem"></div>
        </div>
        <div>
          <h2>The one-way DFA <span class="muted">sink not drawn</span></h2>
          <div class="fig pg-dfa svgwrap"></div>
        </div>
      </div>
      <h2 style="margin-top:1rem">Encoding of the word <span class="muted pg-enc-note"></span></h2>
      <div class="pg-enc"></div>
      <details class="pg-parts-box"><summary>The regular expressions</summary><div class="parts pg-parts" style="margin-top:.5rem"></div></details>
      <details><summary>foma script</summary><p class="note">The same construction as a foma/xfst script (in the style of the reference implementation's <code>2nfa2foma.py</code>). Run with <code>foma -f script.foma</code>. <button type="button" class="small pg-copy">Copy</button></p><pre class="fbox foma pg-foma"></pre></details>
    </section>
  </div>`;

  const sel = $(".pg-preset", root), text = $(".pg-text", root), wordIn = $(".pg-word", root);
  sel.innerHTML = Object.entries(PRESETS).map(([k, p]) => `<option value="${k}">${esc(p.title)}</option>`).join("") + `<option value="">(custom)</option>`;
  let m = null, presetKey = null, method = 1, timer = null, compiledFor = null, result = null;

  const loadPreset = (k) => {
    const p = PRESETS[k];
    presetKey = k;
    sel.value = k;
    text.value = p.text.replace(/ /g, "\t");
    wordIn.value = p.word;
    method = isDeterministic(parse2NFA(p.text).m) ? 1 : 3;
    onMachine();
  };

  const onMachine = () => {
    const { m: mm, errors } = parse2NFA(text.value);
    $(".pg-err", root).textContent = errors.join("\n");
    if (errors.length) { m = null; return; }
    m = mm;
    const det = isDeterministic(m);
    const p = presetKey ? PRESETS[presetKey] : null;
    $(".pg-note", root).innerHTML = `${det ? "Deterministic (2DFA)" : "Nondeterministic (2NFA)"} · ${m.states.length} states · Σ = {${m.sigma.map(esc).join(", ")}} · initial ${m.init.map(esc).join(", ")} · final ${[...m.finals].map(esc).join(", ") || "none"}${p ? `<br>${p.note}` : ""}`;
    $(".pg-machine", root).innerHTML = machineSVG(m, { pos: p?.pos, wide: p?.wide });
    onWord();
    scheduleCompile();
  };

  const onWord = () => {
    if (!m) return;
    const tk = tokenize(wordIn.value, m.sigma);
    if (tk.bad) { $(".pg-verdict", root).innerHTML = `<span class="error">“${esc(tk.bad)}” is not in Σ</span>`; return; }
    const ex = explore(m, tk.word);
    $(".pg-verdict", root).innerHTML = `<span class="verdict ${ex.accepted ? "yes" : "no"}">${ex.accepted ? "accepts" : "rejects"} ${esc(wordText(tk.word))}</span>`;
    const grid = $(".pg-grid", root);
    grid.innerHTML = gridSVG(m, tk.word, reachData(m, tk.word, ex));
    renderWordEncoding(tk.word);
  };

  const renderWordEncoding = (w) => {
    const encEl = $(".pg-enc", root), note = $(".pg-enc-note", root);
    if (!m) return;
    let tokens = null, msg = "";
    if (method === 1) {
      if (isDeterministic(m)) {
        tokens = encode1(m, w);
        msg = tokens ? "the computation of the 2DFA, as in Figure 2" : "M rejects the word, so it has no encoding";
      }
      if (!tokens && result) {
        tokens = F.shortestWithProjection(result.res.L, result.con.alpha, result.con.gamma, w);
        if (tokens) msg = "shortest string of L_base ∩ L_license for this word" + (explore(m, w).accepted ? "" : ", although M rejects it");
      }
    } else if (method === 4) {
      tokens = encode1p(m, w);
      msg = tokens ? "a shortest accepting computation, one move per configuration" : "M rejects the word, so it has no encoding";
    } else if (method === 2) {
      const e = encode2(m, w);
      tokens = e.tokens;
      msg = e.ok ? "rejection certificate: all reachable configurations with all their moves" : "the closure of the start reaches a final state at the right edge, so no certificate exists";
    } else {
      tokens = encode3(m, w);
      msg = tokens ? "a shortest accepting computation" : "M rejects the word, so no minimal string ends in a halting pair";
    }
    note.textContent = msg;
    if (!tokens) { encEl.innerHTML = ""; return; }
    let setGrid = () => {};
    const ctl = renderEncoding(encEl, { m, method, tokens, onHover: (mid) => setGrid(mid) });
    setGrid = linkGrid($(".pg-grid", root), ctl);
  };

  let first = true;
  const scheduleCompile = () => {
    clearTimeout(timer);
    if (first) { first = false; runCompile(true); return; }
    timer = setTimeout(runCompile, 150);
  };

  const runCompile = (sync = false) => {
    root.querySelectorAll(".mtabs .tab").forEach((b) => b.classList.toggle("active", Number(b.dataset.m) === method));
    result = null;
    if (!m) return;
    const det = isDeterministic(m);
    $(".pg-warn", root).innerHTML = method === 1 && !det
      ? `<div class="warnbox">Method 1 is only correct for deterministic automata. With nondeterminism, moves can license each other in cycles, so the result may accept too much; the check below shows where it goes wrong.</div>`
      : "";
    const con = construct(m, method);
    $(".pg-parts", root).innerHTML = con.parts.map((p) => `<div class="part"><span class="pl">${p.label}</span><span class="formula">${F.toPaper(p.ast)}</span><span class="note">${p.note}</span></div>`).join("") +
      `<div class="part"><span class="pl">result</span><span class="formula">${method === 1 ? "<i>h</i>(<i>L</i><sub>base</sub> ∩ licenses)" : method === 4 ? "<i>h</i>(<i>L</i><sub>base</sub> ∩ licenses ∩ one move per configuration)" : method === 2 ? "Σ<sup>*</sup> − <i>h</i>(<i>L</i><sub>base</sub> ∩ requirements)" : "<i>h</i>((<i>L</i> − Insert(<i>L</i>)) ∩ Δ<sup>*</sup>𝒬𝒬)"}</span></div>`;
    $(".pg-foma", root).textContent = fomaScript(con);
    $(".pg-stages", root).innerHTML = stagesHTML([], { pending: con.steps.map((s) => s.label) });
    $(".pg-time", root).textContent = "compiling…";
    const key = `${text.value}|${method}`;
    compiledFor = key;
    const later = sync === true ? (f) => f() : (f) => setTimeout(f, 20);
    later(() => {
      if (compiledFor !== key) return;
      let res;
      try {
        res = compute(con);
      } catch (e) {
        $(".pg-time", root).textContent = "";
        $(".pg-stages", root).innerHTML = `<div class="badbox">Stopped: an intermediate automaton has ${esc(e.message)}. Try a smaller machine.</div>`;
        return;
      }
      result = { con, res };
      $(".pg-time", root).textContent = `${METHOD_NAMES[method]} · ${res.ms} ms`;
      $(".pg-stages", root).innerHTML = stagesHTML(res.stages);
      const size = F.trimmedSize(res.result);
      $(".pg-dfa", root).innerHTML = size <= 45 ? resultSVG(res.result, con.sigmaAlpha) : `<p class="note">${size} states: too many to draw.</p>`;
      verify(res.result, con.sigmaAlpha);
      tester($(".pg-test", root), { m, dfa: res.result, sigmaAlpha: con.sigmaAlpha, word: wordIn.value });
      onWord();
    });
  };

  const verify = (dfa, sa) => {
    let n = 0, bad = null;
    for (const w of words(m.sigma, VERIFY_LEN, VERIFY_CAP)) {
      n++;
      if (explore(m, w).accepted !== F.accepts(dfa, sa, w)) { bad = w; break; }
    }
    const longest = [...words(m.sigma, VERIFY_LEN, n)].pop() || [];
    $(".pg-verify", root).innerHTML = bad
      ? `<div class="badbox">Disagreement on <code>${esc(wordText(bad))}</code>: the 2-way automaton ${explore(m, bad).accepted ? "accepts" : "rejects"} it, the 1DFA ${F.accepts(dfa, sa, bad) ? "accepts" : "rejects"} it.</div>`
      : `<div class="okbox">The 1DFA agrees with direct simulation on all ${n.toLocaleString()} words up to length ${longest.length}.</div>`;
  };

  sel.onchange = () => { if (sel.value) loadPreset(sel.value); };
  text.addEventListener("input", () => { presetKey = null; sel.value = ""; onMachine(); });
  wordIn.addEventListener("input", onWord);
  root.querySelectorAll(".mtabs .tab").forEach((b) => { b.onclick = () => { method = Number(b.dataset.m); scheduleCompile(); onWord(); }; });
  $(".pg-copy", root).onclick = () => navigator.clipboard?.writeText($(".pg-foma", root).textContent);

  const want = /#pg=(\w+)/.exec(location.hash);
  loadPreset(want && PRESETS[want[1]] ? want[1] : "fig1");
}
