// Page controller: tabs, deck stepping, keyboard and URL hash.

import { Deck } from "./deck.js";
import { INTRO_SLIDES, INTRO_SECTIONS } from "./slides_intro.js";
import { M1_SLIDES, M1_SECTIONS } from "./slides_m1.js";
import { M1P_SLIDES, M1P_SECTIONS } from "./slides_m1p.js";
import { M2_SLIDES, M2_SECTIONS } from "./slides_m2.js";
import { M3_SLIDES, M3_SECTIONS } from "./slides_m3.js";
import { mountPlayground } from "./playground.js";

const $ = (id) => document.getElementById(id);
const MODES = ["intro", "m1", "m1p", "m2", "m3", "pg"];
const actions = { m1: () => setMode("m1"), m1p: () => setMode("m1p"), m2: () => setMode("m2"), m3: () => setMode("m3"), pg: () => setMode("pg"), intro: () => setMode("intro") };
const decks = {
  intro: new Deck($("deck-intro"), INTRO_SLIDES, INTRO_SECTIONS, actions),
  m1: new Deck($("deck-m1"), M1_SLIDES, M1_SECTIONS, actions),
  m1p: new Deck($("deck-m1p"), M1P_SLIDES, M1P_SECTIONS, actions),
  m2: new Deck($("deck-m2"), M2_SLIDES, M2_SECTIONS, actions),
  m3: new Deck($("deck-m3"), M3_SLIDES, M3_SECTIONS, actions),
};
const at = { intro: 0, m1: 0, m1p: 0, m2: 0, m3: 0 };
let mode = "intro";
let animate = false;
let timer = null;
let pgMounted = false;

function render() {
  const d = decks[mode];
  if (!d) return;
  const step = at[mode];
  const loc = d.locate(step);
  $("scrub").max = d.length - 1;
  $("scrub").value = step;
  $("counter").textContent = `slide ${loc.slide + 1}/${loc.slides} · step ${loc.build + 1}/${loc.builds}`;
  $("phase").innerHTML = d.sections().map((name, i) => `<span class="${i === loc.section ? "now" : ""}" data-sec="${i}">${name}</span>`).join("");
  for (const chip of $("phase").querySelectorAll("span")) chip.onclick = () => { stop(); go(d.sectionStart(Number(chip.dataset.sec)), false); };
  d.render(step, animate);
  animate = false;
}

function go(i, anim = true) {
  const d = decks[mode];
  if (!d) return;
  const next = Math.max(0, Math.min(d.length - 1, i));
  animate = anim && next === at[mode] + 1;
  at[mode] = next;
  history.replaceState(null, "", `#${mode}=${next + 1}`);
  render();
}

// Stepping past the end of a deck continues with the next deck (Introduction →
// Method 1 → Method 1′ → Method 2 → Method 3), and stepping back before the start returns
// to the previous one. The Playground is only reached through its tab.
const ORDER = ["intro", "m1", "m1p", "m2", "m3"];
function crossTo(delta) {
  const k = ORDER.indexOf(mode) + delta;
  if (k < 0 || k >= ORDER.length) return false;
  const m = ORDER[k];
  at[m] = delta > 0 ? 0 : decks[m].length - 1;
  setMode(m);
  return true;
}
function stepBy(delta) {
  const d = decks[mode];
  const next = at[mode] + delta;
  if (next >= d.length) crossTo(1);
  else if (next < 0) crossTo(-1);
  else go(next, delta > 0);
}
function slideBy(delta) {
  const d = decks[mode];
  const target = d.slideStart(at[mode], delta);
  const last = d.slideStart(d.length - 1);
  if (delta > 0 && at[mode] >= last) crossTo(1);
  else if (delta < 0 && at[mode] === 0) crossTo(-1);
  else go(target, false);
}

function stop() {
  if (timer) clearInterval(timer);
  timer = null;
  $("b-play").textContent = "▶ Play";
}

function play() {
  if (timer) return stop();
  const d = decks[mode];
  if (!d) return;
  const end = d.slideStart(at[mode], 1) - 1;
  const last = end < at[mode] ? d.length - 1 : end;
  if (at[mode] >= last) return;
  $("b-play").textContent = "⏸ Pause";
  timer = setInterval(() => {
    go(at[mode] + 1);
    if (at[mode] >= last) stop();
  }, 1100);
}

function setMode(m, { keepHash = false } = {}) {
  stop();
  mode = m;
  for (const k of MODES) $(`mode-${k}`).classList.toggle("active", k === m);
  for (const k of ORDER) $(`deck-${k}`).hidden = k !== m;
  $("playground").hidden = m !== "pg";
  for (const e of document.querySelectorAll(".deck-only")) e.hidden = m === "pg";
  if (m === "pg") {
    if (!pgMounted) { mountPlayground($("playground")); pgMounted = true; }
    if (!keepHash) history.replaceState(null, "", "#pg");
  } else {
    decks[m].mounted = -1;
    go(at[m], false);
  }
  window.scrollTo(0, 0);
}

for (const k of MODES) $(`mode-${k}`).onclick = () => setMode(k);
$("b-first").onclick = () => { stop(); go(0, false); };
$("b-prev").onclick = () => { stop(); stepBy(-1); };
$("b-next").onclick = () => { stop(); stepBy(1); };
$("b-last").onclick = () => { stop(); go(decks[mode].length - 1, false); };
$("b-play").onclick = play;
$("scrub").oninput = (e) => { stop(); go(Number(e.target.value), false); };

document.addEventListener("keydown", (e) => {
  if (!decks[mode]) return;
  const tag = (e.target.tagName || "").toLowerCase();
  if (tag === "input" || tag === "textarea" || tag === "select") return;
  const d = decks[mode];
  if (e.shiftKey && e.key === "ArrowRight") { stop(); slideBy(1); }
  else if (e.shiftKey && e.key === "ArrowLeft") { stop(); slideBy(-1); }
  else if (e.key === "ArrowRight" || e.key === "PageDown") { stop(); stepBy(1); }
  else if (e.key === "ArrowLeft" || e.key === "PageUp") { stop(); stepBy(-1); }
  else if (e.key === "Home") { stop(); go(0, false); }
  else if (e.key === "End") { stop(); go(d.length - 1, false); }
  else if (e.key === " ") { e.preventDefault(); play(); }
  else return;
  e.preventDefault();
});

// #intro=3, #m1=5, #m1p=2, #pg (or #pg=preset) open a view.
const link = /^#(intro|m1p|m1|m2|m3|pg)(?:=(\w+))?/.exec(location.hash);
if (link && link[1] !== "pg") {
  const d = decks[link[1]];
  at[link[1]] = Math.max(0, Math.min(d.length - 1, Number(link[2] || 1) - 1));
  setMode(link[1]);
} else if (link) {
  setMode("pg", { keepHash: true });
} else {
  setMode("intro");
}
