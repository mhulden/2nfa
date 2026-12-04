// Drawing: two-way automata, configuration grids (the paper's Figure 2b), and
// one-way DFAs. All functions return SVG markup as strings.

export const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
let uid = 0;

// ---------------------------------------------------------------------------
// Two-way automata
// ---------------------------------------------------------------------------

function autoPos(m) {
  const n = m.states.length;
  const pos = {};
  if (n <= 4) m.states.forEach((s, i) => { pos[s] = [12 + (76 * i) / Math.max(1, n - 1), 36 + (i % 2 ? 10 : 0) * (n > 3)]; });
  else m.states.forEach((s, i) => { const a = Math.PI + (2 * Math.PI * i) / n; pos[s] = [50 + 38 * Math.cos(a), 32 + 22 * Math.sin(a)]; });
  return pos;
}

// opts: { pos, wide, cur (state), curMove ({p,q,a,d}) }
export function machineSVG(m, opts = {}) {
  const id = `mm${uid++}`;
  const pos = opts.pos && m.states.every((s) => opts.pos[s]) ? opts.pos : autoPos(m);
  const sx = opts.wide ? 12 : 6.4, sy = 5.4;
  const P = (s) => [pos[s][0] * sx, pos[s][1] * sy];
  const W = 100 * sx, H = 62 * sy, R = 20;
  const groups = new Map();
  for (const t of m.trans) {
    const k = `${t.p}>${t.q}`;
    if (!groups.has(k)) groups.set(k, { p: t.p, q: t.q, ts: [] });
    groups.get(k).ts.push(t);
  }
  const isCur = (t) => opts.curMove && t.p === opts.curMove.p && t.q === opts.curMove.q && t.a === opts.curMove.a && t.d === opts.curMove.d;
  const xs = m.states.map((q) => P(q)[0]), ys = m.states.map((q) => P(q)[1]);
  const midY = (Math.min(...ys) + Math.max(...ys)) / 2;
  const loopBelow = (y) => ys.length > 1 && Math.max(...ys) - Math.min(...ys) > 40 && y > midY + 10;
  const bx0 = Math.min(...xs) - 70, bx1 = Math.max(...xs) + 50, by0 = Math.min(...ys) - 95, by1 = Math.max(...ys) + 95;
  let s = `<svg viewBox="${bx0} ${by0} ${bx1 - bx0} ${by1 - by0}" class="mfig" role="img" aria-label="two-way automaton" style="max-width:${Math.round((bx1 - bx0) * 1.25)}px"><defs>`;
  for (const k of ["", "cur"]) s += `<marker id="${id}${k}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" class="m-ah ${k}"/></marker>`;
  s += "</defs>";
  const labelText = (ts, x, y, anchor = "middle") => {
    const lines = ts.map((t) => ({ txt: opts.oneway ? t.a : `${t.a},${t.d}`, cur: isCur(t) }));
    const h = 15;
    const y0 = y - ((lines.length - 1) * h) / 2;
    return lines.map((l, i) => `<text x="${x}" y="${y0 + i * h}" class="m-label ${l.cur ? "cur" : ""}" text-anchor="${anchor}" dominant-baseline="central">${esc(l.txt)}</text>`).join("");
  };
  for (const g of groups.values()) {
    const [x1, y1] = P(g.p), [x2, y2] = P(g.q);
    const cur = g.ts.some(isCur) ? "cur" : "";
    if (g.p === g.q) {
      const below = loopBelow(y1);
      const sg = below ? 1 : -1;
      const d = `M ${x1 - 9} ${y1 + sg * (R - 3)} C ${x1 - 30} ${y1 + sg * (R + 40)}, ${x1 + 30} ${y1 + sg * (R + 40)}, ${x1 + 9} ${y1 + sg * (R - 3)}`;
      s += `<path d="${d}" class="m-edge ${cur}" marker-end="url(#${id}${cur})"/>`;
      const ly = y1 + sg * (R + 40 + 8 * g.ts.length);
      s += labelText(g.ts, x1, ly);
      continue;
    }
    const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy);
    const nx = -dy / len, ny = dx / len;
    // Bend if the reverse edge exists or another state lies on the segment.
    let bend = groups.has(`${g.q}>${g.p}`) ? 22 : 0;
    for (const o of m.states) {
      if (o === g.p || o === g.q) continue;
      const [ox, oy] = P(o);
      const t = ((ox - x1) * dx + (oy - y1) * dy) / (len * len);
      if (t > 0 && t < 1 && Math.abs((ox - x1) * nx + (oy - y1) * ny) < R + 8) bend = Math.max(bend, 70);
    }
    // A detour around another state goes below, away from the self-loops.
    if (bend === 70 && ny < 0) bend = -70;
    const cx = (x1 + x2) / 2 + nx * bend, cy = (y1 + y2) / 2 + ny * bend;
    const a1 = Math.atan2(cy - y1, cx - x1), a2 = Math.atan2(cy - y2, cx - x2);
    const p0 = [x1 + R * Math.cos(a1), y1 + R * Math.sin(a1)], p2 = [x2 + R * Math.cos(a2), y2 + R * Math.sin(a2)];
    s += `<path d="M ${p0[0]} ${p0[1]} Q ${cx} ${cy} ${p2[0]} ${p2[1]}" class="m-edge ${cur}" marker-end="url(#${id}${cur})"/>`;
    const mx = 0.25 * p0[0] + 0.5 * cx + 0.25 * p2[0], my = 0.25 * p0[1] + 0.5 * cy + 0.25 * p2[1];
    const off = 10 + 7.5 * g.ts.length;
    s += labelText(g.ts, mx + nx * off * (bend >= 0 ? 1 : -1), my + ny * off * (bend >= 0 ? 1 : -1));
  }
  for (const q of m.states) {
    const [x, y] = P(q);
    if (m.init.includes(q)) s += `<path d="M ${x - R - 30} ${y} L ${x - R - 2} ${y}" class="m-edge" marker-end="url(#${id})"/>`;
    const c = opts.cur === q ? "cur" : "";
    s += `<g class="m-node ${c}"><circle cx="${x}" cy="${y}" r="${R}" class="body"/>`;
    if (m.finals.has(q)) s += `<circle cx="${x}" cy="${y}" r="${R - 4}" class="inner"/>`;
    s += `<text x="${x}" y="${y}" text-anchor="middle" dominant-baseline="central">${esc(q)}</text></g>`;
  }
  return s + "</svg>";
}

// ---------------------------------------------------------------------------
// Configuration grid: columns are positions 0..n (column i scans w[i], the
// last column is past the end), rows are states.
//
// data: { configs: Set("i:q") shown filled, starts: ["i:q"], moves: [{i, p, q, d,
//   mid, cls}], accept: [q], endBad: [q], stuck: [{i,q}], falls: [{i,p,q,mid}],
//   head: {i, q} }
// ---------------------------------------------------------------------------

export function gridSVG(m, w, data = {}) {
  const id = `gg${uid++}`;
  const n = w.length;
  const rows = m.states;
  const cw = 74, rh = 34, left = 62, top = 44;
  const X = (i) => left + i * cw + cw / 2;
  const Y = (q) => top + 18 + rows.indexOf(q) * rh;
  const W = left + (n + 1) * cw + 30, H = top + 18 + rows.length * rh + 6;
  let s = `<svg viewBox="0 0 ${W} ${H}" class="gfig" role="img" aria-label="configurations" style="max-width:${Math.round(W * 1.15)}px"><defs>`;
  for (const k of ["", "hl", "path"]) s += `<marker id="${id}${k}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" class="g-ah ${k}"/></marker>`;
  s += "</defs>";
  for (let i = 0; i <= n; i++) {
    s += `<rect x="${left + i * cw + 6}" y="${top}" width="${cw - 12}" height="${rows.length * rh + 4}" rx="6" class="g-col ${i === n ? "end" : ""}"/>`;
    s += `<text x="${X(i)}" y="${top - 18}" class="g-sym">${i < n ? esc(w[i]) : ""}</text>`;
    s += `<text x="${X(i)}" y="${top - 4}" class="g-pos">${i < n ? `pos ${i}` : "end"}</text>`;
  }
  rows.forEach((q) => { s += `<text x="${left - 34}" y="${Y(q)}" class="g-row">${esc(q)}</text>`; });
  const on = data.configs || new Set();
  for (let i = 0; i <= n; i++) {
    for (const q of rows) {
      const k = `${i}:${q}`;
      const cls = ["g-dot", on.has(k) ? "on" : "", (data.starts || []).includes(k) ? "start" : ""].join(" ");
      s += `<circle cx="${X(i)}" cy="${Y(q)}" r="${on.has(k) ? 6 : 4}" class="${cls}"><title>state ${esc(q)} at ${i < n ? `position ${i} (scanning ${esc(w[i])})` : "the right edge"}</title></circle>`;
    }
  }
  for (const q of data.accept || []) s += `<circle cx="${X(n)}" cy="${Y(q)}" r="11" class="g-ring"><title>${esc(q)} is final: accept</title></circle>`;
  for (const q of data.endBad || []) s += `<circle cx="${X(n)}" cy="${Y(q)}" r="11" class="g-ring badend"><title>${esc(q)} is not final: crash</title></circle>`;
  for (const c of data.stuck || []) {
    const x = X(c.i) + 12, y = Y(c.q) - 10;
    s += `<text x="${x}" y="${y}" class="g-crash">✕</text>`;
  }
  const moveArrow = (mv) => {
    const x1 = X(mv.i), y1 = Y(mv.p);
    const j = mv.i + (mv.d === "R" ? 1 : mv.d === "L" ? -1 : 0);
    const cls = mv.cls || "";
    const mk = cls.includes("hl") ? "hl" : cls.includes("path") ? "path" : "";
    if (j < 0) {
      const x2 = left - 14, y2 = Y(mv.q);
      return `<path d="M ${x1 - 7} ${y1} Q ${(x1 + x2) / 2} ${(y1 + y2) / 2 + 12} ${x2} ${y2}" class="g-move ${cls}" data-mid="${mv.mid || ""}" marker-end="url(#${id}${mk})"/>` +
        `<path d="M ${x2 - 6} ${y2 - 6} L ${x2 + 6} ${y2 + 6} M ${x2 - 6} ${y2 + 6} L ${x2 + 6} ${y2 - 6}" class="g-cross"/>`;
    }
    const x2 = X(j), y2 = Y(mv.q);
    if (j === mv.i) {
      if (mv.p === mv.q) {
        return `<path d="M ${x1 + 5} ${y1 - 5} C ${x1 + 34} ${y1 - 26}, ${x1 + 34} ${y1 + 26}, ${x1 + 6} ${y1 + 5}" class="g-move ${cls}" data-mid="${mv.mid || ""}" marker-end="url(#${id}${mk})"/>`;
      }
      const bx = x1 + 22 + 6 * Math.abs(rows.indexOf(mv.q) - rows.indexOf(mv.p));
      const sgn = y2 > y1 ? 1 : -1;
      return `<path d="M ${x1 + 6} ${y1 + sgn * 2} Q ${bx} ${(y1 + y2) / 2} ${x2 + 6} ${y2 - sgn * 3}" class="g-move ${cls}" data-mid="${mv.mid || ""}" marker-end="url(#${id}${mk})"/>`;
    }
    // Right moves curve up a little, left moves down, so both can coexist.
    const dir = j > mv.i ? 1 : -1;
    const len = Math.hypot(x2 - x1, y2 - y1);
    const ux = (x2 - x1) / len, uy = (y2 - y1) / len;
    const sx = x1 + ux * 7, sy = y1 + uy * 7, ex = x2 - ux * 8, ey = y2 - uy * 8;
    const bend = dir > 0 ? -10 : 10;
    const cx = (sx + ex) / 2 - uy * bend * dir, cy = (sy + ey) / 2 + ux * bend * dir;
    return `<path d="M ${sx} ${sy} Q ${cx} ${cy} ${ex} ${ey}" class="g-move ${cls}" data-mid="${mv.mid || ""}" marker-end="url(#${id}${mk})"/>`;
  };
  for (const mv of data.moves || []) s += moveArrow(mv);
  if (data.head) {
    const { i, q } = data.head;
    s += `<circle cx="${X(i)}" cy="${Y(q)}" r="9" class="g-head" opacity=".9"/><text x="${X(i)}" y="${Y(q)}" text-anchor="middle" dominant-baseline="central" font-size="11" fill="#fff" style="fill:#fff">${esc(q)}</text>`;
  }
  return s + "</svg>";
}

// Grid data for all configurations reachable on w (an explore() result).
export function reachData(m, w, ex, { pathCls = true } = {}) {
  const configs = new Set([...ex.reach.keys()]);
  const onPath = new Set((ex.path || []).filter((c) => c.t).map((c) => `${c.i}:${c.t.p}:${c.t.q}:${c.t.d}`));
  const moves = ex.edges.map((e) => {
    const mid = `${e.from.i}:${e.t.p}:${e.t.q}:${e.t.d}`;
    return { i: e.from.i, p: e.t.p, q: e.t.q, d: e.t.d, mid, cls: pathCls && onPath.has(mid) ? "path" : "" };
  });
  const n = w.length;
  return {
    configs,
    starts: m.init.map((q) => `0:${q}`),
    moves,
    accept: m.states.filter((q) => m.finals.has(q) && configs.has(`${n}:${q}`)),
    endBad: m.states.filter((q) => !m.finals.has(q) && configs.has(`${n}:${q}`)),
    stuck: ex.stuck.map((c) => ({ i: c.i, q: c.q })),
  };
}

// ---------------------------------------------------------------------------
// One-way DFAs: layered by BFS depth from the start (as in the bimachine demo).
// dfa: { states, edges: [[s, a, t]], start, finals }
// ---------------------------------------------------------------------------

export function dfaSVG(dfa, alphabet, opts = {}) {
  const id = `dd${uid++}`;
  const trans = new Map();
  for (const [s, a, t] of dfa.edges) {
    if (!trans.has(s)) trans.set(s, new Map());
    trans.get(s).set(a, t);
  }
  const depth = new Map([[dfa.start, 0]]);
  const order = [dfa.start];
  for (let i = 0; i < order.length; i++) {
    const s = order[i];
    for (const a of alphabet) {
      const t = trans.get(s)?.get(a);
      if (t === undefined || depth.has(t)) continue;
      depth.set(t, depth.get(s) + 1);
      order.push(t);
    }
  }
  const layers = new Map();
  for (const s of order) {
    const d = depth.get(s);
    if (!layers.has(d)) layers.set(d, []);
    layers.get(d).push(s);
  }
  const DX = opts.dx || 78, DY = 50, R = 14, PAD = 36, TOP = 26;
  const nLayers = Math.max(...layers.keys()) + 1;
  const maxRows = Math.max(...[...layers.values()].map((l) => l.length));
  const W = PAD * 2 + (nLayers - 1) * DX + 30;
  const H = PAD * 2 + (maxRows - 1) * DY + 10 + TOP;
  const pos = new Map();
  for (const [d, states] of layers) {
    states.forEach((s, i) => {
      pos.set(s, [PAD + 15 + d * DX, TOP + PAD + (i - (states.length - 1) / 2) * DY + ((maxRows - 1) * DY) / 2]);
    });
  }
  let svg = `<svg viewBox="0 0 ${W} ${H}" class="dfa" role="img" aria-label="one-way DFA" style="max-width:${Math.max(W * 1.2, 260)}px"><defs><marker id="${id}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" class="arrowhead"/></marker></defs>`;
  const groups = new Map();
  for (const [s, a, t] of dfa.edges) {
    if (!pos.has(s) || !pos.has(t)) continue;
    const k = `${s}>${t}`;
    if (!groups.has(k)) groups.set(k, { s, t, labels: [] });
    groups.get(k).labels.push(a);
  }
  for (const { s, t, labels } of groups.values()) {
    const [x1, y1] = pos.get(s), [x2, y2] = pos.get(t);
    const label = labels.join(",");
    let d, lx, ly;
    if (s === t) {
      d = `M ${x1 - 6} ${y1 - R + 2} C ${x1 - 18} ${y1 - R - 24}, ${x1 + 18} ${y1 - R - 24}, ${x1 + 6} ${y1 - R + 2}`;
      lx = x1; ly = y1 - R - 21;
    } else {
      const forward = depth.get(t) === depth.get(s) + 1 && !groups.has(`${t}>${s}`);
      const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy);
      const ux = dx / len, uy = dy / len;
      if (forward) {
        d = `M ${x1 + ux * R} ${y1 + uy * R} L ${x2 - ux * R} ${y2 - uy * R}`;
        lx = (x1 + x2) / 2; ly = (y1 + y2) / 2 - 5;
      } else {
        const bend = groups.has(`${t}>${s}`) ? 18 : 26 + Math.min(40, Math.abs(depth.get(t) - depth.get(s)) * 8);
        const cx = (x1 + x2) / 2 - uy * bend, cy = (y1 + y2) / 2 + ux * bend;
        const a1 = Math.atan2(cy - y1, cx - x1), a2 = Math.atan2(cy - y2, cx - x2);
        d = `M ${x1 + R * Math.cos(a1)} ${y1 + R * Math.sin(a1)} Q ${cx} ${cy} ${x2 + R * Math.cos(a2)} ${y2 + R * Math.sin(a2)}`;
        lx = (x1 + x2) / 4 + cx / 2; ly = (y1 + y2) / 4 + cy / 2;
      }
    }
    svg += `<path d="${d}" class="edge" marker-end="url(#${id})"/><text x="${lx}" y="${ly}" class="elabel" text-anchor="middle">${esc(label)}</text>`;
  }
  const [sx, sy] = pos.get(dfa.start);
  svg += `<line x1="${sx - R - 20}" y1="${sy}" x2="${sx - R - 2}" y2="${sy}" class="startarrow" marker-end="url(#${id})"/>`;
  const fin = new Set(dfa.finals);
  for (const s of order) {
    const [x, y] = pos.get(s);
    svg += `<g class="node ${opts.cur === s ? "cur" : ""}"><circle cx="${x}" cy="${y}" r="${R}" class="body"/>`;
    if (fin.has(s)) svg += `<circle cx="${x}" cy="${y}" r="${R - 3.5}" class="accept"/>`;
    svg += `<text x="${x}" y="${y}">${s}</text></g>`;
  }
  return svg + "</svg>";
}
