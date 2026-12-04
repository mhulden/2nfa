# Interactive demo: from two-way to one-way finite automata

A browser companion to Hulden (2015), *From Two-Way to One-Way Finite Automata — Three Regular Expression-Based Methods* (CIAA 2015, LNCS 9223). It explains how computations of a two-way automaton are written as strings, checked with regular expressions, and turned into a one-way DFA. The three methods each get their own section. Everything is computed in the browser by a small regular-expression compiler; nothing is precomputed.

## Running it

The page uses ES modules, so it must be served over HTTP:

```bash
cd jsdemo
python3 -m http.server
```

Then open <http://localhost:8000/>. There is no build step, nothing to install, and no external resources.

## What it shows

All decks step with the same controls: → / ← or PageDown / PageUp step through builds, Shift+→ / Shift+← jump a slide (past the end of a deck, both continue into the next deck: Introduction → Method 1 → Method 1′ → Method 2 → Method 3), space plays the current slide, and the section chips jump to a section. `#intro=N`, `#m1=N`, `#m1p=N`, `#m2=N`, `#m3=N` open step N of a deck; `#pg` or `#pg=PRESET` opens the playground.

- **Introduction** (9 slides). Two-way automata and the paper's acceptance convention (no endmarkers; accept by leaving the right edge in a final state). A step-by-step run of Figure 1's 2DFA. The one-way case first: a one-way NFA's runs written with states between the symbols, checked by three local conditions (a strictly locally testable language, as in Medvedev's theorem: Yu. T. Medvedev, On the class of events representable in a finite automaton, in E. F. Moore (ed.), *Sequential Machines*, pp. 215–227, Addison-Wesley, 1964), with a word box listing all runs and their images under *h*. Then the encoding of Figure 2: triplets *source target direction* between the input symbols, linked to the configuration grid of Figure 2(b) by hovering. Positions, local checkability, the homomorphism *h*, and a table of the three methods.
- **Method 1** (9 slides). Condition (1), *L*<sub>base</sub>. Condition (2), licensing, with arcs from each licensing move to the pair it licenses. An editor that checks any string against both conditions, and finds the shortest encoding of any word in the compiled language. The ¬(¬S T ¬U) idiom and the *L*<sub>license<sub>q</sub></sub> formula. The compilation pipeline for Figure 1 and the resulting 1DFA. Theorem 1, informally: the backward trace of licenses from the halting pair, stepped through link by link on Figure 2's string. Where the proof uses determinism, with a 2NFA for `a* b a*` (outside Method 1's scope) whose Method 1 language also contains `aa`: the string starts with the genuine initial move, but two other moves license each other in a loop that leads to the halting pair. Practical concerns: Table 1, recomputed live for the 2DFA of Figure 5.
- **Method 1′** (7 slides; not in the paper, added after publication). Method 1 plus condition (3): each state is the source of at most one move in each position. This converts 2NFAs directly, with one determinization and no complement or Insert. The deck shows how (3) cuts the loop's exit in the `a* b a*` example, has an encoding editor for repository example 2, steps through Theorem 1′'s backward trace on `aa`, explains why the trace cannot cycle, first as a proof idea (moves as streams that merge but never split, so a loop is a closed pond) and then formally (a repeated configuration would force the halting pair to have a move), gives the regular expression *L*<sub>one<sub>q</sub></sub> = ¬(Δ<sup>*</sup> q𝒬{L,S,R} Γ<sup>*</sup> q𝒬{L,S,R} Δ<sup>*</sup>) with the pipeline, and closes with what it buys (one determinization, nothing to minimize, Method 1 for 2DFAs). For a 2DFA it coincides with Method 1. Its size comparison is at the end of the Method 3 deck.
- **Method 2** (6 slides). Rejection certificates: the closure of all configurations reachable from the start, each with all of its moves, crash triplets `ppC`, and only nonfinal states at the right edge. A word box shows the certificate, or why none exists for an accepted word. A certificate editor, the regular expressions, the pipeline with the final complement, and the relation to Vardi (1989): what his note set out to do, why Lemma 3.1 needs no minimality for rejection, his remark that acceptance would need it, and how Method 3 takes that variant up.
- **Method 3** (8 slides). Forward requirements with a single next move. The minimality problem of Figure 3, on a concrete string with a loop from the start and a spurious path to a halting pair. Insert and the transducer Ins of Figure 4, with a tester that says whether a string is in *L*, in Insert(*L*), and which smaller string of *L* it contains. The regular expressions, the pipeline, a check that the result equals Method 2's, and a side-by-side comparison of the two methods' intermediate automata (repository example 2 and Figure 5), then a table of the largest intermediate automaton of Methods 1, 1′, 2 and 3 in the slides' order and smallest product first, with the random-machine results, and a summary table including Method 1′.
- **Playground**. Edit a two-way automaton in the reference implementation's format (`source target symbol direction`, single states are final, plus an optional `initial q …` line), or pick an example. Run it on a word: all reachable configurations, with a shortest accepting computation in green. Convert it with any method (Method 3 with the corrected Insert, and Method 1′). The page shows the size after each pipeline stage, the 1DFA, a check against direct simulation on all words up to length 8, the encoding of the word, the regular expressions in the paper's notation, and an equivalent foma script.

## Departures from the paper

These are deliberate differences from the published paper.

- **Insert adds whole moves** (marked with a dagger (†) in the slides, with a footnote about the oversight in the original paper). The paper defines Insert(*L*) by inserting single symbols of Γ anywhere. Deletion of arbitrary Γ-symbols can then splice the remains of two neighbouring triplets into a different move. Example: deleting `0 1 S 1 R 0` from `01S12R20S` leaves `22S`. With stay moves this can remove a genuine accepting computation from *L* − Insert(*L*). For example, the 2NFA with moves 0 –a,S→ 1, 1 –a,R→ 2, 1 –b,L→ 2, 2 –a,S→ 0, 2 –a,S→ 2 and final state 2 accepts `aa`, but the paper's version yields only `a`; foma gives the same result for the equivalent script. Inserting complete triplets (or a halting pair) avoids this. Random testing found no disagreement with direct simulation in about 15,000 machines, against several for the symbol version, all with stay moves. The slides mark the corrected Insert with a dagger and a footnote; the engine still has the paper's version (`compute(con, { insert: "symbols" })`) for comparison, but the page does not offer it.
- **Method 3 needs only *some* initial state** in the first position (the paper says all of *Q*<sub>0</sub>, which is wrong when there are several initial states and one of them crashes). Method 2 does require all of them.
- **Fixed order within a position** (Methods 2 and 3). As in the reference implementation, the moves in a position are listed in a fixed order (by source state, then target, then direction), each at most once. This only removes duplicate encodings.
- **Several crash triplets at the right edge** (Method 2): `T_end` allows one `qqC` per nonfinal state, since with nondeterminism several states can arrive there. Method 3 allows at most one halting pair.
- **Stay moves** are constrained in Methods 2 and 3, by condition (2iii). The reference implementation's script has no rule for S in these methods.

- **Method 1′** is an addition, not a departure: it is marked "not in the paper" wherever it appears. `../2nfa2foma.py -a 4` produces the same construction for foma.

## Testing

```bash
node test/check.mjs     # every method (including 1′) on every example and 120 random machines vs. direct simulation
node test/checker.mjs   # the explanatory checkers agree with the compiled languages on 48,000 mutated strings
node test/m1prime.mjs [N] [fixed|greedy] [dense]  # Method 1′ vs. simulation, and peak sizes vs. Methods 2 and 3
node test/slides.mjs    # builds every slide's HTML
node test/foma.mjs DIR  # writes foma scripts for the examples, with the expected sizes
```

`check.mjs` compares each compiled 1DFA with a direct simulation of the two-way automaton on all words up to length 7–9. It also checks that the generated encodings pass both the explanatory checkers and the compiled languages, and that every Method 2 certificate exists exactly when the word is rejected. The sizes of all 18 example conversions agree with foma.

## Files

| File | Contents |
|---|---|
| `index.html`, `style.css`, `main.js` | The page, tabs, deck controls, keyboard and URL handling |
| `fsa.js` | Regular expressions as syntax trees, compiled to minimal DFAs; products, complement, determinization, the homomorphism *h*, Insert; printing in paper and foma notation |
| `twoway.js` | Two-way automata: parsing, simulation over configurations, example machines |
| `methods.js` | The three constructions, their pipelines, foma scripts, encoding generators, and checkers that explain conditions (1) and (2) |
| `draw.js` | SVG drawings: two-way automata, configuration grids (Figure 2b), one-way DFAs |
| `widgets.js` | Encoding strips with arcs, the encoding editor, the run widget, pipeline bars, word testers |
| `deck.js` | Slide stepping (shared with the bimachine demo) |
| `slides_intro.js`, `slides_m1.js`, `slides_m1p.js`, `slides_m2.js`, `slides_m3.js`, `common.js` | The five decks |
| `playground.js` | The playground |
| `test/` | The checks above |
