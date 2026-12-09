// MusicBox — chord/lyric import core, shared by the PDF import and the
// smart paste. Handles the layouts found in chord books and sites like
// Tab4U: chords on their own row above the lyric row (anchored by visual
// column), chords inline at the start of a lyric row, single/two/three
// column pages, wrapped lyric lines, and intro/outro chord blocks.
// Pure layout logic — no song content ever ships in the repo; imported
// songs live in the user's localStorage only.
//
// Output model (matches the songs editor): { title, artist, lines:
// [{ lyric, chords: [{ pos, chord }] }], unanchored: [chord...], stats }.

const BIDI = /[‎‏‪-‮⁦-⁩]/g;
const HEB = /[\u0590-\u05FF]/;
const CHORD = /^[A-G][#b]?(maj|min|m|dim|aug|sus|add|°|ø|no|\+)?\d{0,2}([/+]\d{1,2})*(\([#\d,b]+\))?(\/[A-G][#b]?)?$/;
const LABEL = /^(פתיחה|סיום|מעבר|בית|פזמון|גשר)\s*:?/;

export const normChord = (t) => t.replace(/^\d+x\(/i, "").replace(/[()]/g, "");
export const isChordTok = (t) => CHORD.test(normChord(t));
const strip = (s) => s.replace(BIDI, "");

// ---------- PDF track ----------

function itemsToLines(items) {
  const its = items
    .filter((i) => i.str.trim())
    .map((i) => ({ s: strip(i.str), x: i.transform[4], y: i.transform[5], w: i.width, h: i.height }));
  its.sort((a, b) => b.y - a.y);
  const lines = [];
  for (const it of its) {
    const L = lines.find((l) => Math.abs(l.y - it.y) < 3);
    if (L) L.items.push(it);
    else lines.push({ y: it.y, items: [it] });
  }
  lines.sort((a, b) => b.y - a.y);
  for (const l of lines) l.items.sort((a, b) => b.x - a.x);
  return lines;
}

// Item-level multi-column segmentation: valleys in the x-center histogram,
// widest first, each cut needs real content on both sides (margins fail).
function splitColumns(lines, pageW = 595) {
  const items = lines.flatMap((l) => l.items);
  if (lines.length < 8) return { cols: [lines] };
  const BW = 5;
  const bins = new Array(Math.ceil(pageW / BW)).fill(0);
  for (const it of items) bins[Math.min(bins.length - 1, Math.floor((it.x + it.w / 2) / BW))]++;
  const maxB = Math.max(...bins);
  const allRuns = (lo, hi) => {
    const runs = [];
    let run = null;
    for (let i = lo; i <= hi; i++) {
      if (bins[i] <= maxB * 0.15) run = run ? [...run, i] : [i];
      else if (run) { runs.push(run); run = null; }
    }
    if (run) runs.push(run);
    return runs.filter((r) => r.length * BW >= 15).sort((a, b) => b.length - a.length);
  };
  const bal = (cut, pool) => {
    const r = pool.filter((i) => i.x + i.w / 2 > cut).length;
    const l = pool.filter((i) => i.x + i.w / 2 <= cut).length;
    return r >= pool.length * 0.12 && l >= pool.length * 0.12;
  };
  const cuts = [];
  outer: for (const b1 of allRuns(Math.floor(pageW * 0.15 / BW), Math.floor(pageW * 0.85 / BW))) {
    const cut1 = ((b1[0] + b1[b1.length - 1] + 1) / 2) * BW;
    if (!bal(cut1, items)) continue;
    cuts.push(cut1);
    for (const [lo, hi, pool] of [
      [Math.floor(pageW * 0.05 / BW), b1[0] - 1, items.filter((i) => i.x + i.w / 2 <= cut1)],
      [b1[b1.length - 1] + 1, Math.floor(pageW * 0.95 / BW), items.filter((i) => i.x + i.w / 2 > cut1)],
    ]) {
      for (const b2 of allRuns(lo, hi)) {
        if (b2.length * BW < 30) continue; // real column gaps are wide
        const cut2 = ((b2[0] + b2[b2.length - 1] + 1) / 2) * BW;
        const r = pool.filter((i) => i.x + i.w / 2 > cut2).length;
        const l = pool.filter((i) => i.x + i.w / 2 <= cut2).length;
        if (r >= pool.length * 0.25 && l >= pool.length * 0.25 && !cuts.includes(cut2)) {
          cuts.push(cut2);
          break;
        }
      }
    }
    break outer;
  }
  cuts.sort((a, b) => a - b);
  if (!cuts.length) return { cols: [lines] };
  const colIdx = (it) => {
    let c = 0;
    for (const cut of cuts) if (it.x + it.w / 2 > cut) c++;
    return c;
  };
  const colLines = Array.from({ length: cuts.length + 1 }, () => []);
  for (const l of lines) {
    const byCol = new Map();
    for (const it of l.items) {
      const c = colIdx(it);
      if (!byCol.has(c)) byCol.set(c, []);
      byCol.get(c).push(it);
    }
    for (const [c, its] of byCol) colLines[c].push({ y: l.y, items: its });
  }
  colLines.reverse(); // RTL reading order: rightmost column first
  return { cols: colLines };
}

// Tokens of a line in visual order (RTL: rightmost first), each with x-range.
// Adjacent items with <1px gap are font-split fragments of one word.
function tokStream(l) {
  const toks = [];
  let prevLeft = null;
  for (const it of l.items) {
    const parts = it.s.split(/\s+/).filter(Boolean);
    if (!parts.length) continue;
    const pw = it.w / (it.s.replace(/\s+/g, "").length || 1);
    let cursor = it.x + it.w;
    const gap = prevLeft === null ? 99 : prevLeft - (it.x + it.w);
    let first = true;
    for (const p of parts) {
      const w = pw * p.length;
      if (first && gap < 1 && toks.length) {
        const prev = toks[toks.length - 1];
        prev.t += p;
        prev.x0 = cursor - w;
        prev.xc = (prev.x0 + prev.x1) / 2;
      } else {
        toks.push({ t: p, x0: cursor - w, x1: cursor, xc: cursor - w / 2 });
      }
      first = false;
      cursor -= w;
    }
    prevLeft = it.x;
  }
  return toks;
}

function classifyLine(l) {
  const toks = tokStream(l);
  const t = toks.map((k) => k.t).join(" ");
  if (!t) return "empty";
  if (/^עמוד\s*\d*$/.test(t) || toks.every((k) => /^[0-9]+$/.test(k.t) || k.t === "עמוד")) return "noise";
  if (/^(מילים|לחן|עיבוד|קליפ|ביצוע)/.test(t) && /:/.test(t) && t.length < 60) return "credits";
  if (LABEL.test(t)) return "label";
  const chordN = toks.filter((k) => isChordTok(k.t)).length;
  const hasHeb = HEB.test(t);
  const hasLatinWord = toks.some((k) => /[A-Za-z]{2,}/.test(k.t) && !isChordTok(k.t));
  if (!hasHeb && !hasLatinWord && chordN >= 1 && chordN / toks.length >= 0.55) return "chords";
  if (hasHeb || hasLatinWord) return chordN > 0 ? "mixed" : "lyric";
  return "noise";
}

// One column -> { lyricLines: [{y, words:[{t,x0,x1,chords:[]}], xmin, xmax}], chords, sections }
function parseColumn(lines) {
  const seq = lines.map((l) => ({ l, kind: classifyLine(l) })).filter((e) => e.kind !== "empty" && e.kind !== "noise");
  const words = [];
  const chords = [];
  const lyricLines = [];
  let lastLabel = null;
  seq.forEach((e, li) => {
    const toks = tokStream(e.l);
    if (e.kind === "credits") return;
    if (e.kind === "label") {
      const m = toks.map((k) => k.t).join(" ").match(/^((?:פתיחה|סיום|מעבר|בית|פזמון|גשר))\s*:?\s*(.*)$/);
      lastLabel = { label: m[1], y: e.l.y };
      for (const k of toks) if (isChordTok(k.t)) chords.push({ t: normChord(k.t), xc: k.xc, xr: k.x1, y: e.l.y });
      return;
    }
    if (e.kind === "chords") {
      for (const k of toks) if (isChordTok(k.t)) chords.push({ t: normChord(k.t), xc: k.xc, xr: k.x1, y: e.l.y });
      return;
    }
    const wstart = words.length;
    for (const k of toks) {
      if (isChordTok(k.t)) {
        chords.push({ t: normChord(k.t), xc: k.xc, xr: k.x1, y: e.l.y }); // inline chord
        continue;
      }
      words.push({ t: k.t, x0: k.x0, x1: k.x1, xc: k.xc, y: e.l.y, li });
    }
    const xs = toks.filter((k) => !isChordTok(k.t));
    const xmin = xs.length ? Math.min(...xs.map((k) => k.x0)) : 0;
    const xmax = xs.length ? Math.max(...xs.map((k) => k.x1)) : 0;
    lyricLines.push({ li, y: e.l.y, wstart, wend: words.length, xmin, xmax });
  });

  // orphan chord runs (no lyric below within the window) -> named sections
  const lyricYs = lyricLines.map((l) => l.y);
  const orphan = [];
  const anchoredChords = [];
  for (const c of chords) {
    const hasBelow = lyricYs.some((y) => c.y - y >= -4 && c.y - y <= 30);
    (hasBelow ? anchoredChords : orphan).push(c);
  }
  const sections = [];
  if (orphan.length) {
    orphan.sort((a, b) => b.y - a.y);
    const minLy = lyricYs.length ? Math.min(...lyricYs) : -1e9;
    const maxLy = lyricYs.length ? Math.max(...lyricYs) : 1e9;
    let run = [];
    const flush = () => {
      if (!run.length) return;
      let name;
      if (lastLabel && Math.abs(lastLabel.y - run[0].y) < 25) name = lastLabel.label;
      else if (run[0].y > maxLy) name = "פתיחה";
      else if (run[run.length - 1].y < minLy) name = "סיום";
      else name = "מעבר";
      sections.push({ label: name, chords: run.map((c) => c.t), y: run[0].y });
      run = [];
    };
    for (const c of orphan) {
      if (run.length && run[run.length - 1].y - c.y > 30) flush();
      run.push(c);
    }
    flush();
  }

  // anchor: pick the lyric line (x-containment first), then nearest word by
  // right edge (RTL convention: a chord starts where its word starts)
  const unanchored = [];
  const linePairs = lyricLines.map(() => []);
  for (const c of anchoredChords) {
    let bestLine = null;
    let bls = 1e9;
    for (let i = 0; i < lyricLines.length; i++) {
      const ll = lyricLines[i];
      const dy = c.y - ll.y;
      if (dy < -6 || dy > 30) continue;
      const inRange = c.xr >= ll.xmin - 10 && c.xr <= ll.xmax + 10;
      const rangeDist = inRange ? 0 : 40 + Math.min(Math.abs(c.xr - ll.xmin), Math.abs(c.xr - ll.xmax));
      const s = rangeDist + Math.max(0, dy) * 0.5 + (dy < 0 ? 50 : 0);
      if (s < bls) { bls = s; bestLine = i; }
    }
    let best = null;
    let bd = 1e9;
    if (bestLine !== null) {
      const ll = lyricLines[bestLine];
      for (let wi = ll.wstart; wi < ll.wend; wi++) {
        const w = words[wi];
        const d = Math.abs(c.xr - w.x1) + Math.abs(c.xc - w.xc) * 0.15;
        if (d < bd) { bd = d; best = wi; }
      }
    }
    if (best !== null && bd < 70) linePairs[bestLine].push({ wi: best, chord: c.t });
    else unanchored.push(c.t);
  }

  // editor lines: lyric words in visual order, chords at word char index
  const outLines = lyricLines.map((ll, i) => {
    const ws = words.slice(ll.wstart, ll.wend);
    const lyric = ws.map((w) => w.t).join(" ");
    const posOf = ws.reduce((acc, w, wi) => {
      acc[ll.wstart + wi] = wi === 0 ? 0 : acc[ll.wstart + wi - 1] + ws[wi - 1].t.length + 1;
      return acc;
    }, {});
    const seen = new Set();
    const chordsOut = [];
    for (const p of linePairs[i]) {
      let pos = posOf[p.wi];
      if (seen.has(pos)) {
        // second chord on the same word: pin it at the word's end
        const alt = pos + ws[p.wi - ll.wstart].t.length - 1;
        if (!seen.has(alt)) pos = alt;
        else {
          unanchored.push(p.chord);
          continue;
        }
      }
      seen.add(pos);
      chordsOut.push({ pos, chord: p.chord });
    }
    return { y: ll.y, lyric, chords: chordsOut };
  });
  const lyricText = words.map((w) => w.t).join(" ");
  return { outLines, sections, unanchored, lyricText };
}

function dedupeCols(results) {
  if (results.length < 2) return results;
  const norm = (s) => (s || "").replace(/\s+/g, "");
  const a = norm(results[0].lyricText);
  const b = norm(results[1].lyricText);
  if (!a || !b) return results;
  const [sh, lg] = a.length <= b.length ? [a, b] : [b, a];
  if (sh.length / lg.length < 0.85) return results;
  let i = 0;
  while (i < sh.length && sh[i] === lg[i]) i++;
  if (i / sh.length > 0.8) {
    const keep = results[0].unanchored.length <= results[1].unanchored.length ? 0 : 1;
    return [results[keep]];
  }
  return results;
}

/** Extract the catalog title ("שיר - מבצע") from a page's raw text items. */
export function pageHeader(items) {
  const its = items.filter((i) => i.str.trim());
  if (!its.length) return null;
  const maxY = Math.max(...its.map((i) => i.transform[5]));
  const top = its
    .filter((i) => maxY - i.transform[5] < 4)
    .sort((a, b) => b.transform[4] - a.transform[4])
    .map((i) => strip(i.str).trim())
    .filter(Boolean);
  const t = top.join(" ").replace(/\s+/g, " ").trim();
  // table-of-contents pages have the same "title - artist" shape but carry
  // dot leaders and a page number — never let them into the catalog
  if (/\.{4,}/.test(t)) return null;
  return t.includes(" - ") ? t : null;
}

/**
 * Parse one song page's raw pdf.js text items into the editor model.
 * Returns { title, artist, lines, unanchored, stats }.
 */
export function parsePdfPage(items) {
  let lines = itemsToLines(items);
  // page-level header: title + credits live above the columns
  let title = null;
  let headerBudget = 4;
  const body = [];
  for (const l of lines) {
    const t = l.items.map((i) => i.s.trim()).filter(Boolean).join(" ");
    if (headerBudget > 0) {
      headerBudget--;
      if (!title && / - /.test(t)) { title = t; continue; }
      if (/^(מילים|לחן|עיבוד|קליפ|ביצוע)/.test(t) && /:/.test(t) && t.length < 80) continue;
      if (/^עמוד\s*\d*$/.test(t)) continue;
    }
    body.push(l);
  }
  const { cols } = splitColumns(body);
  let results = cols.map((c) => parseColumn(c));
  results = dedupeCols(results);

  const outLines = [];
  const sections = [];
  const unanchored = [];
  for (const r of results) {
    outLines.push(...r.outLines);
    sections.push(...r.sections);
    unanchored.push(...r.unanchored);
  }
  // full-width sections (intro/outro) split by the column cut: merge
  // same-label sections at the same vertical position
  const mergedSections = [];
  for (const s of sections) {
    const prev = mergedSections[mergedSections.length - 1];
    if (prev && prev.label === s.label && Math.abs(prev.y - s.y) < 12) prev.chords.push(...s.chords);
    else mergedSections.push({ ...s });
  }

  // interleave section label lines by vertical position
  const blocks = outLines.map((l) => ({ ...l }));
  for (const s of mergedSections) {
    blocks.push({ y: s.y, lyric: `${s.label}: ${s.chords.join(" ")}`, chords: [] });
  }
  blocks.sort((a, b) => b.y - a.y);

  let artist = "";
  let songTitle = title ?? "";
  if (songTitle.includes(" - ")) {
    const idx = songTitle.indexOf(" - ");
    artist = songTitle.slice(idx + 3).trim();
    songTitle = songTitle.slice(0, idx).trim();
  }
  const cleanLines = blocks
    .map(({ lyric, chords }) => ({ lyric: lyric.replace(/\s+/g, " ").trim(), chords }))
    .filter((l) => l.lyric || l.chords.length);
  const anchored = cleanLines.reduce((n, l) => n + l.chords.length, 0);
  return {
    title: songTitle,
    artist,
    lines: cleanLines,
    unanchored,
    stats: { anchored, unanchored: unanchored.length },
  };
}

// ---------- smart-paste track ----------

const PASTE_NOISE = /^(מילים|לחן|עיבוד|קליפ|ביצוע)\s*:|\[tab|tab4u|ultimate-guitar|https?:|www\.|^\d+$|^(verse|chorus|bridge|intro|outro)\s*\]?\s*\d*\s*:?$/i;

/**
 * Parse pasted song text (Tab4U-style monospace rows, UG bracket format,
 * or a PDF-viewer copy) into the editor model.
 * Returns { title, artist, lines, unanchored, stats, degenerate }.
 */
export function parsePasteText(text) {
  // inline bracket format: [Am]word / [ch]Am[/ch]word, mid-word included
  const inline = [];
  text = text
    .replace(/\[ch\]([A-G][^\[]*?)\[\/ch\]/g, "[$1]")
    .replace(/(\S*)\[([A-G][#b]?[A-Za-z0-9/+()#]*)\](\S*)/g, (m, pre, c, post) => {
      if (!isChordTok(c) || !(pre + post)) return m;
      inline.push({ chord: normChord(c), word: pre + post });
      return pre + post;
    });

  const raw = text
    .replace(BIDI, "")
    .replace(/\r/g, "")
    .split("\n")
    .map((l) => l.replace(/\t/g, "  ").replace(/\s+$/, ""))
    .filter((l) => l.trim() && !PASTE_NOISE.test(l.trim()));

  let title = "";
  let artist = "";
  const lines = raw.map((l) => {
    const toks = l.trim().split(/\s+/).filter(Boolean);
    const chordN = toks.filter(isChordTok).length;
    const hasHeb = HEB.test(l);
    const hasLatinWord = toks.some((t) => /[A-Za-z]{2,}/.test(t) && !isChordTok(t));
    let kind = "lyric";
    if (!hasHeb && !hasLatinWord && chordN >= 1 && chordN / toks.length >= 0.55) kind = "chords";
    return { text: l, kind };
  });

  // title: first line containing " - "
  const titleIdx = lines.findIndex((l) => / - /.test(l.text));
  if (titleIdx >= 0 && titleIdx < 3) {
    const t = lines[titleIdx].text.trim();
    const idx = t.indexOf(" - ");
    title = t.slice(0, idx).trim();
    artist = t.slice(idx + 3).trim();
    lines.splice(titleIdx, 1);
  }

  const unanchored = [];
  // first pass: every lyric line becomes an editor line (inline brackets anchor here)
  const lineByIdx = new Map();
  const outLines = [];
  lines.forEach((cur, i) => {
    if (cur.kind !== "lyric") return;
    const lyric = cur.text.trim();
    const line = { lyric, chords: [] };
    for (const p of inline.filter((p) => lyric.includes(p.word))) {
      const pos = lyric.indexOf(p.word);
      if (pos >= 0 && !line.chords.some((c) => c.pos === pos)) line.chords.push({ pos, chord: p.chord });
    }
    lineByIdx.set(i, line);
    outLines.push(line);
  });
  // second pass: chord rows anchor onto the next lyric line by char column
  for (let i = 0; i < lines.length; i++) {
    const cur = lines[i];
    if (cur.kind !== "chords") continue;
    const lyrIdx = lines.findIndex((l, j) => j > i && l.kind === "lyric");
    const rowChords = [];
    const re = /\S+/g;
    let m;
    while ((m = re.exec(cur.text))) {
      if (isChordTok(m[0])) rowChords.push({ t: normChord(m[0]), c1: m.index + m[0].length - 1 });
    }
    if (lyrIdx < 0) {
      unanchored.push(...rowChords.map((c) => c.t));
      continue;
    }
    const lyric = lines[lyrIdx].text;
    const leadWs = lyric.length - lyric.trimStart().length; // editor lines are trimmed
    const L = lyric.length;
    const words = [];
    const wre = /\S+/g;
    while ((m = wre.exec(lyric))) words.push({ t: m[0], i0: m.index - leadWs, i1: m.index + m[0].length - 1 - leadWs });
    const off = Math.min(0, L - cur.text.length);
    const line = lineByIdx.get(lyrIdx);
    for (const c of rowChords) {
      const logIdx = L - 1 - (c.c1 + off) - leadWs; // RTL: chord right edge over word right edge
      let best = null;
      let bd = 1e9;
      for (const w of words) {
        const inside = logIdx >= w.i0 && logIdx <= w.i1;
        const d = inside ? 0 : Math.abs(w.i0 - logIdx);
        if (d < bd) { bd = d; best = w; }
      }
      if (best && bd <= Math.max(6, best.t.length + 3)) {
        let pos = best.i0;
        if (line.chords.some((x) => x.pos === pos)) {
          const alt = pos + best.t.length - 1; // second chord on the same word: word's end
          if (!line.chords.some((x) => x.pos === alt)) pos = alt;
          else {
            unanchored.push(c.t);
            continue;
          }
        }
        line.chords.push({ pos, chord: c.t });
      } else unanchored.push(c.t);
    }
  }

  // stable line order: chord rows insert their chords into the following lyric line
  const singleChord = lines.filter((l) => l.kind === "chords" && l.text.trim().split(/\s+/).length === 1).length;
  const chordLines = lines.filter((l) => l.kind === "chords").length;
  const degenerate = chordLines >= 4 && singleChord / chordLines > 0.6;

  const anchored = outLines.reduce((n, l) => n + l.chords.length, 0);
  return {
    title,
    artist,
    lines: outLines.filter((l) => l.lyric || l.chords.length),
    unanchored,
    stats: { anchored, unanchored: unanchored.length },
    degenerate,
  };
}

/** Serialize {lyric, chords} back to "[Am]word [G]word" marker form. */
export function serializeLine({ lyric, chords }) {
  let out = lyric;
  for (const { pos, chord } of [...chords].sort((a, b) => b.pos - a.pos)) {
    out = out.slice(0, pos) + `[${chord}]` + out.slice(pos);
  }
  return out;
}
