// Builds the HTML of every slide (no DOM needed) to catch errors early.
globalThis.performance ??= { now: () => Date.now() };
const decks = {
  intro: (await import("../slides_intro.js")).INTRO_SLIDES,
  m1: (await import("../slides_m1.js")).M1_SLIDES,
  m1p: (await import("../slides_m1p.js")).M1P_SLIDES,
  m2: (await import("../slides_m2.js")).M2_SLIDES,
  m3: (await import("../slides_m3.js")).M3_SLIDES,
};
let bad = 0;
for (const [name, slides] of Object.entries(decks)) {
  slides.forEach((s, i) => {
    try {
      const html = s.html();
      const maxB = Math.max(-1, ...[...html.matchAll(/data-b="(\d+)"/g)].map((m) => Number(m[1])));
      if (maxB >= s.builds) { bad++; console.log(`${name} slide ${i + 1}: uses build ${maxB} but has ${s.builds} builds`); }
    } catch (e) { bad++; console.log(`${name} slide ${i + 1}: ${e.stack.split("\n").slice(0, 3).join(" | ")}`); }
  });
  console.log(`${name}: ${slides.length} slides, ${slides.reduce((a, s) => a + s.builds, 0)} steps`);
}
process.exit(bad ? 1 : 0);
