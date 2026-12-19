/* Page replacement simulator: user interface.
 * The algorithms live in algorithms.js (window.PageReplacement).
 * Every run is computed in full first; playback just moves a cursor,
 * so stepping back is exact and the table can never disagree with the counts.
 */
(function () {
  "use strict";
  const PR = window.PageReplacement;
  const $ = (id) => document.getElementById(id);

  const EXAMPLES = {
    classic: { ref: [7, 0, 1, 2, 0, 3, 0, 4, 2, 3, 0, 3, 2, 1, 2, 0, 1, 7, 0, 1], frames: 3 },
    belady: { ref: [1, 2, 3, 4, 1, 2, 5, 1, 2, 3, 4, 5], frames: 3 },
    loop: { ref: [1, 2, 3, 4, 1, 2, 3, 4, 1, 2, 3, 4], frames: 3 },
  };
  const SPEEDS = [1400, 950, 650, 380, 180];
  const SPEED_NAMES = ["Slowest", "Slow", "Normal", "Fast", "Fastest"];
  const SERIES = { FIFO: "#ffb454", LRU: "#5ec8ff", OPTIMAL: "#b9a6ff" };
  const BLURB = { FIFO: "first in, first out", LRU: "least recently used", OPTIMAL: "needed furthest ahead" };

  const state = {
    reference: EXAMPLES.classic.ref.slice(),
    frames: EXAMPLES.classic.frames,
    view: "FIFO",
    results: {},
    cursor: 0,      // number of steps already applied
    timer: null,
  };

  // ---------- Elements ----------
  const el = {
    form: $("setup"), refInput: $("refInput"), refError: $("refError"),
    framesInput: $("framesInput"), framesDown: $("framesDown"), framesUp: $("framesUp"),
    randomBtn: $("randomBtn"), exampleSelect: $("exampleSelect"),
    tabs: Array.from(document.querySelectorAll('[role="tab"]')),
    simPanel: $("panel-sim"), comparePanel: $("panel-compare"),
    firstBtn: $("firstBtn"), backBtn: $("backBtn"), playBtn: $("playBtn"), stepBtn: $("stepBtn"), lastBtn: $("lastBtn"),
    speedInput: $("speedInput"), progressText: $("progressText"),
    nowPage: $("nowPage"), nowBadge: $("nowBadge"), sockets: $("sockets"), nowReason: $("nowReason"),
    statFaults: $("statFaults"), statHits: $("statHits"), statFaultRate: $("statFaultRate"), statHitRate: $("statHitRate"),
    timeline: $("timeline"), log: $("log"),
    compareSub: $("compareSub"), compareRows: $("compareRows"), chart: $("chart"), beladyNote: $("beladyNote"),
  };

  // ---------- Helpers ----------
  function make(tag, props, children) {
    const node = document.createElement(tag);
    if (props) for (const [k, v] of Object.entries(props)) {
      if (k === "class") node.className = v;
      else if (k === "text") node.textContent = v;
      else if (k === "dataset") Object.assign(node.dataset, v);
      else node.setAttribute(k, v);
    }
    (children || []).forEach((c) => node.append(c));
    return node;
  }
  const pct = (part, total) => (total ? Math.round((part / total) * 100) : 0) + "%";
  const current = () => state.results[state.view];

  // ---------- Setup ----------
  function readSetup() {
    const parsed = PR.parseReference(el.refInput.value);
    const frames = PR.validateFrames(el.framesInput.value);
    const error = !parsed.ok ? parsed.error : !frames.ok ? frames.error : "";
    el.refInput.setAttribute("aria-invalid", String(!parsed.ok));
    el.framesInput.setAttribute("aria-invalid", String(parsed.ok && !frames.ok));
    el.refError.textContent = error;
    el.refError.hidden = !error;
    if (error) return null;
    return { reference: parsed.value, frames: frames.value };
  }

  function clearErrors() {
    el.refError.textContent = "";
    el.refError.hidden = true;
    el.refInput.removeAttribute("aria-invalid");
    el.framesInput.removeAttribute("aria-invalid");
  }

  function run(reference, frames, keepCursorAtEnd) {
    stop();
    state.reference = reference;
    state.frames = frames;
    // Both inputs are overwritten with valid values below, so any earlier
    // error (for example an out-of-range frame count) no longer applies.
    clearErrors();
    el.refInput.value = reference.join(" ");
    el.framesInput.value = frames;
    state.results = {};
    PR.compareAll(reference, frames).forEach((r) => (state.results[r.algorithm] = r));
    state.cursor = keepCursorAtEnd ? reference.length : 0;
    saveToUrl();
    renderView();
  }

  function saveToUrl() {
    const hash = `#ref=${state.reference.join(",")}&frames=${state.frames}&view=${state.view}`;
    try { history.replaceState(null, "", hash); } catch (_) { /* file:// in some browsers */ }
  }

  function loadFromUrl() {
    const params = new URLSearchParams(location.hash.slice(1));
    const ref = PR.parseReference(params.get("ref") || "");
    const frames = PR.validateFrames(params.get("frames"));
    const view = params.get("view");
    if (view && (PR.ALGORITHMS.includes(view) || view === "COMPARE")) state.view = view;
    if (ref.ok) state.reference = ref.value;
    if (frames.ok) state.frames = frames.value;
  }

  // ---------- Views ----------
  function setView(view) {
    stop();
    state.view = view;
    saveToUrl();
    renderView();
  }

  function renderView() {
    el.tabs.forEach((t) => {
      const on = t.dataset.view === state.view;
      t.setAttribute("aria-selected", String(on));
      t.tabIndex = on ? 0 : -1;
    });
    const compare = state.view === "COMPARE";
    el.simPanel.hidden = compare;
    el.comparePanel.hidden = !compare;
    if (compare) renderCompare();
    else { buildTable(); renderStep(); }
  }

  // ---------- Single algorithm ----------
  function renderStep() {
    const res = current();
    const n = res.steps.length;
    const step = state.cursor > 0 ? res.steps[state.cursor - 1] : null;

    el.progressText.textContent = `Step ${state.cursor} of ${n}`;
    el.firstBtn.disabled = el.backBtn.disabled = state.cursor === 0;
    el.stepBtn.disabled = el.lastBtn.disabled = state.cursor >= n;
    el.playBtn.textContent = state.timer ? "Pause" : state.cursor >= n && n > 0 ? "Replay" : "Play";

    // Requested page and frames
    el.nowPage.textContent = step ? step.page : "–";
    el.nowBadge.hidden = !step;
    if (step) {
      el.nowBadge.className = "badge " + (step.hit ? "hit" : "fault");
      el.nowBadge.textContent = step.hit ? "Hit" : "Page fault";
    }
    const slots = step ? step.frames : new Array(res.frameCount).fill(null);
    el.sockets.replaceChildren(...slots.map((v, i) => {
      let cls = "chip" + (v === null ? " empty" : "");
      if (step && step.slot === i) cls += step.hit ? " hit" : " loaded pop";
      return make("div", { class: "socket" }, [
        make("div", { class: cls, text: v === null ? "empty" : String(v), "aria-label": `Frame ${i + 1}: ${v === null ? "empty" : "page " + v}` }),
        make("div", { class: "slot-name", text: `Frame ${i + 1}` }),
        make("div", { class: "out", text: step && step.slot === i && step.victim !== null ? `${step.victim} out` : "" }),
      ]);
    }));
    el.sockets.querySelectorAll(".chip.empty").forEach((c) => (c.textContent = "—"));

    if (!n) el.nowReason.textContent = "The reference string is empty.";
    else if (!step) el.nowReason.textContent = `Press Play or Step to start ${PR.NAMES[res.algorithm]} with ${res.frameCount} frame${res.frameCount > 1 ? "s" : ""}.`;
    else if (state.cursor === n) el.nowReason.textContent = `${step.reason} Finished: ${res.faults} page faults and ${res.hits} hits out of ${n} requests.`;
    else el.nowReason.textContent = step.reason;

    // Stats so far
    const faults = step ? step.faults : 0;
    const hits = step ? step.hits : 0;
    el.statFaults.textContent = faults;
    el.statHits.textContent = hits;
    el.statFaultRate.textContent = pct(faults, state.cursor);
    el.statHitRate.textContent = pct(hits, state.cursor);

    paintTable();
    renderLog();
  }

  // The table is built once per run and repainted per step.
  let cells = null;
  function buildTable() {
    const res = current();
    const head = make("tr", null, [make("th", { scope: "row", text: "Page" })]);
    res.reference.forEach((p, c) => head.append(make("th", { scope: "col", dataset: { col: c }, "aria-label": `Step ${c + 1}, page ${p}` }, [String(p), make("span", { class: "n", text: c + 1 })])));

    const frameRows = [];
    for (let r = 0; r < res.frameCount; r++) {
      const tr = make("tr", null, [make("th", { scope: "row", text: `Frame ${r + 1}` })]);
      res.steps.forEach((_, c) => tr.append(make("td", { dataset: { col: c } })));
      frameRows.push(tr);
    }
    const resultRow = make("tr", { class: "sep" }, [make("th", { scope: "row", text: "Result" })]);
    const outRow = make("tr", null, [make("th", { scope: "row", text: "Replaced" })]);
    res.steps.forEach((_, c) => { resultRow.append(make("td", { dataset: { col: c } })); outRow.append(make("td", { dataset: { col: c } })); });

    el.timeline.replaceChildren(make("thead", null, [head]), make("tbody", null, [...frameRows, resultRow, outRow]));
    cells = { head: Array.from(head.children).slice(1), frames: frameRows.map((tr) => Array.from(tr.children).slice(1)), result: Array.from(resultRow.children).slice(1), out: Array.from(outRow.children).slice(1) };
  }

  function paintTable() {
    if (!cells) return;
    const res = current();
    const now = state.cursor - 1;
    res.steps.forEach((s, c) => {
      const done = c < state.cursor;
      const nowCls = c === now ? " cur" : "";
      cells.head[c].className = nowCls.trim();
      cells.frames.forEach((row, r) => {
        const v = s.frames[r];
        row[c].textContent = done && v !== null ? v : "";
        let cls = done ? "" : "future";
        if (done && s.slot === r) cls = s.hit ? "hitcell" : "loaded";
        row[c].className = (cls + nowCls).trim();
      });
      cells.result[c].textContent = done ? (s.hit ? "H" : "F") : "";
      cells.result[c].className = ((done ? (s.hit ? "mark-h" : "mark-f") : "") + nowCls).trim();
      cells.result[c].title = done ? (s.hit ? "Hit" : "Page fault") : "";
      cells.out[c].textContent = done && s.victim !== null ? s.victim : "";
      cells.out[c].className = ((done && s.victim !== null ? "evicted" : "") + nowCls).trim();
    });
    // Keep the current column in view while playing
    if (now >= 0 && cells.head[now]) {
      const scroller = el.timeline.parentElement;
      const th = cells.head[now];
      const left = th.offsetLeft - scroller.clientWidth / 2;
      if (th.offsetLeft < scroller.scrollLeft + 120 || th.offsetLeft > scroller.scrollLeft + scroller.clientWidth - 60) {
        scroller.scrollTo({ left: Math.max(0, left), behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
      }
    }
  }

  function renderLog() {
    const res = current();
    const items = res.steps.slice(0, state.cursor).map((s, i) =>
      make("li", { class: (s.hit ? "h" : "f") + (i === state.cursor - 1 ? " current" : "") }, [
        make("span", { class: "tag " + (s.hit ? "h" : "f"), text: s.hit ? "Hit. " : "Fault. " }), s.reason,
      ]));
    el.log.replaceChildren(...items);
    if (items.length) el.log.scrollTop = el.log.scrollHeight;
  }

  // ---------- Playback ----------
  function goTo(cursor) {
    const n = current().steps.length;
    state.cursor = Math.max(0, Math.min(n, cursor));
    renderStep();
  }
  function stepForward() {
    if (state.cursor >= current().steps.length) { stop(); return; }
    goTo(state.cursor + 1);
    if (state.cursor >= current().steps.length) stop();
  }
  function play() {
    if (state.view === "COMPARE" || !current().steps.length) return;
    if (state.cursor >= current().steps.length) state.cursor = 0; // Replay
    stop(false);
    const tick = () => {
      stepForward();
      if (state.timer) state.timer = setTimeout(tick, SPEEDS[el.speedInput.value - 1]);
    };
    state.timer = setTimeout(tick, 0);
    renderStep();
  }
  function stop(render = true) {
    if (state.timer) clearTimeout(state.timer);
    state.timer = null;
    if (render && state.view !== "COMPARE" && state.results[state.view]) renderStep();
  }
  const togglePlay = () => (state.timer ? stop() : play());

  // ---------- Compare ----------
  function renderCompare() {
    const results = PR.ALGORITHMS.map((a) => state.results[a]);
    const n = state.reference.length;
    const best = Math.min(...results.map((r) => r.faults));
    el.compareSub.textContent = `${n} requests, ${state.frames} frame${state.frames > 1 ? "s" : ""}. Shorter bar means fewer page faults.`;

    el.compareRows.replaceChildren(...results.map((r) => {
      const bar = make("div", { class: "cmp-bar" + (r.faults === best ? " best" : ""), role: "img", "aria-label": `${PR.NAMES[r.algorithm]}: ${r.faults} faults, ${r.hits} hits` }, [
        make("span", { style: `width:${n ? (r.faults / n) * 100 : 0}%` }),
        make("b", { text: `${r.faults} faults, ${r.hits} hits (${pct(r.faults, n)} fault rate)` }),
      ]);
      const strip = make("div", { class: "strip", "aria-hidden": "true" }, r.steps.map((s) => make("i", { class: s.hit ? "h" : "f", title: `Step ${s.index + 1}, page ${s.page}: ${s.hit ? "hit" : "fault"}` })));
      const open = make("button", { type: "button", class: "cmp-open", text: `Step through ${PR.NAMES[r.algorithm]}` });
      open.addEventListener("click", () => setView(r.algorithm));
      return make("div", { class: "cmp" }, [
        make("div", { class: "cmp-name" }, [PR.NAMES[r.algorithm], make("small", { text: BLURB[r.algorithm] })]),
        bar, strip, open,
      ]);
    }));

    renderChart();
  }

  function renderChart() {
    const ref = state.reference;
    const xs = Array.from({ length: PR.MAX_FRAMES }, (_, i) => i + 1);
    const data = {};
    PR.ALGORITHMS.forEach((a) => (data[a] = xs.map((f) => PR.simulate(ref, f, a).faults)));
    // Whole-number tick step so grid lines are evenly spaced (rounding
    // maxY / 5 gave labels like 0, 2, 5, 7, 10, 12); the axis top is rounded up to a tick.
    const maxFaults = Math.max(1, ...Object.values(data).flat());
    const tickStep = Math.ceil(maxFaults / 5);
    const maxY = tickStep * Math.ceil(maxFaults / tickStep);

    const W = 760, H = 320, L = 48, R = 120, T = 16, B = 44;
    const x = (f) => L + ((f - 1) / (PR.MAX_FRAMES - 1)) * (W - L - R);
    const y = (v) => T + (1 - v / maxY) * (H - T - B);
    const ns = "http://www.w3.org/2000/svg";
    const svg = (tag, attrs, text) => {
      const n = document.createElementNS(ns, tag);
      for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
      if (text !== undefined) n.textContent = text;
      return n;
    };

    const root = svg("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": "Page faults for 1 to 10 frames: " + PR.ALGORITHMS.map((a) => `${PR.NAMES[a]} ${data[a].join(", ")}`).join("; ") });
    for (let v = 0; v <= maxY; v += tickStep) {
      root.append(svg("line", { class: "grid", x1: L, x2: W - R, y1: y(v), y2: y(v) }));
      root.append(svg("text", { class: "axis-label", x: L - 10, y: y(v) + 4, "text-anchor": "end" }, v));
    }
    xs.forEach((f) => root.append(svg("text", { class: "axis-label", x: x(f), y: H - B + 20, "text-anchor": "middle" }, f)));
    root.append(svg("text", { class: "axis-label", x: (L + W - R) / 2, y: H - 6, "text-anchor": "middle" }, "Number of frames"));
    root.append(svg("text", { class: "axis-label", x: 14, y: T + (H - T - B) / 2, transform: `rotate(-90 14 ${T + (H - T - B) / 2})`, "text-anchor": "middle" }, "Page faults"));
    root.append(svg("line", { class: "current-x", x1: x(state.frames), x2: x(state.frames), y1: T, y2: H - B }));

    // Optimal drawn last so it sits on top where lines overlap
    PR.ALGORITHMS.forEach((a, k) => {
      const pts = xs.map((f, i) => `${x(f)},${y(data[a][i])}`).join(" ");
      root.append(svg("polyline", { class: "series", points: pts, stroke: SERIES[a] }));
      xs.forEach((f, i) => root.append(svg("circle", { cx: x(f), cy: y(data[a][i]), r: 3.5, fill: SERIES[a] })));
      const ly = T + 14 + k * 24;
      root.append(svg("rect", { x: W - R + 18, y: ly - 9, width: 14, height: 4, rx: 2, fill: SERIES[a] }));
      root.append(svg("text", { class: "legend-text", x: W - R + 38, y: ly - 2 }, PR.NAMES[a]));
    });
    el.chart.replaceChildren(root);

    // Belady's anomaly: more frames but more FIFO faults
    const f = data.FIFO;
    const k = f.findIndex((v, i) => i > 0 && v > f[i - 1]);
    el.beladyNote.hidden = k === -1;
    if (k !== -1) el.beladyNote.textContent = `With FIFO, going from ${k} to ${k + 1} frames raises the faults from ${f[k - 1]} to ${f[k]}. More memory made it worse here. This is Belady's anomaly, and it cannot happen with LRU or Optimal.`;
  }

  // ---------- Events ----------
  // "Run simulation" loads the string and starts the animation right away, and
  // brings the results into view when they are below the fold (small screens).
  // Before, it only reset to step 0 and waited for Play, so the click looked like
  // it did nothing.
  el.form.addEventListener("submit", (e) => {
    e.preventDefault();
    const s = readSetup();
    if (!s) return;
    run(s.reference, s.frames);
    play();
    const results = el.tabs[0].closest("[role='tablist']") || el.simPanel;
    if (results.getBoundingClientRect().top > window.innerHeight * 0.6) {
      const smooth = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      results.scrollIntoView({ behavior: smooth ? "smooth" : "auto", block: "start" });
    }
  });
  el.framesDown.addEventListener("click", () => nudgeFrames(-1));
  el.framesUp.addEventListener("click", () => nudgeFrames(1));
  function nudgeFrames(d) {
    const typed = parseInt(el.framesInput.value, 10);
    const cur = Number.isNaN(typed) ? state.frames : typed; // "0" is a number, not "empty"
    el.framesInput.value = Math.max(1, Math.min(PR.MAX_FRAMES, cur + d));
    const s = readSetup();
    if (s) run(s.reference, s.frames);
  }
  el.framesInput.addEventListener("change", () => { const s = readSetup(); if (s) run(s.reference, s.frames); });

  el.randomBtn.addEventListener("click", () => {
    const len = 12 + Math.floor(Math.random() * 9);   // 12 to 20 pages
    const maxPage = 5 + Math.floor(Math.random() * 4); // pages 0 to 5..8
    const frames = PR.validateFrames(el.framesInput.value);
    run(PR.randomReference(len, maxPage), frames.ok ? frames.value : 3);
  });
  el.exampleSelect.addEventListener("change", () => {
    const ex = EXAMPLES[el.exampleSelect.value];
    el.exampleSelect.value = "";
    if (!ex) return;
    run(ex.ref.slice(), ex.frames);
  });

  el.tabs.forEach((t, i) => {
    t.addEventListener("click", () => setView(t.dataset.view));
    t.addEventListener("keydown", (e) => {
      const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
      if (!d) return;
      e.preventDefault();
      const next = el.tabs[(i + d + el.tabs.length) % el.tabs.length];
      next.focus();
      setView(next.dataset.view);
    });
  });

  el.firstBtn.addEventListener("click", () => { stop(false); goTo(0); });
  el.backBtn.addEventListener("click", () => { stop(false); goTo(state.cursor - 1); });
  el.stepBtn.addEventListener("click", () => { stop(false); stepForward(); });
  el.lastBtn.addEventListener("click", () => { stop(false); goTo(current().steps.length); });
  el.playBtn.addEventListener("click", togglePlay);
  el.speedInput.addEventListener("input", () => el.speedInput.setAttribute("aria-valuetext", SPEED_NAMES[el.speedInput.value - 1]));

  el.timeline.addEventListener("click", (e) => {
    const cell = e.target.closest("[data-col]");
    if (!cell) return;
    stop(false);
    goTo(Number(cell.dataset.col) + 1);
  });

  document.addEventListener("keydown", (e) => {
    if (state.view === "COMPARE" || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.target.closest("input, select, textarea, [role='tab']")) return;
    const actions = {
      " ": togglePlay,
      ArrowRight: () => { stop(false); stepForward(); },
      ArrowLeft: () => { stop(false); goTo(state.cursor - 1); },
      Home: () => { stop(false); goTo(0); },
      End: () => { stop(false); goTo(current().steps.length); },
    };
    const fn = actions[e.key];
    if (!fn) return;
    if (e.key === " " && e.target.closest("button, summary")) return; // let Space press the focused control
    e.preventDefault();
    fn();
  });

  // A shared link opened in a tab that already shows the page only changes the
  // hash, which does not reload. replaceState in saveToUrl never fires this.
  window.addEventListener("hashchange", () => {
    loadFromUrl();
    run(state.reference, state.frames);
  });

  // ---------- Start ----------
  loadFromUrl();
  run(state.reference, state.frames);
})();
