/*
 * Page replacement algorithms: FIFO, LRU and Optimal.
 *
 * Pure functions with no DOM access, so the same file runs in the browser
 * (as window.PageReplacement) and in Node (require("./algorithms.js")).
 *
 * simulate(reference, frameCount, algorithm) returns every step, so the UI
 * can play forward, step back and draw the textbook table from one result.
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.PageReplacement = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const ALGORITHMS = ["FIFO", "LRU", "OPTIMAL"];
  const NAMES = { FIFO: "FIFO", LRU: "LRU", OPTIMAL: "Optimal" };
  const MAX_FRAMES = 10;
  const MAX_LENGTH = 60;
  const MAX_PAGE = 999;

  /**
   * Turns text like "7, 0 1;2" into [7, 0, 1, 2].
   * Returns { ok: true, value } or { ok: false, error }.
   */
  function parseReference(text) {
    const tokens = String(text ?? "").split(/[\s,;]+/).filter(Boolean);
    if (tokens.length === 0) {
      return { ok: false, error: "Enter at least one page number, for example 7 0 1 2 0 3." };
    }
    if (tokens.length > MAX_LENGTH) {
      return { ok: false, error: `Use at most ${MAX_LENGTH} page numbers (you entered ${tokens.length}).` };
    }
    const value = [];
    for (const t of tokens) {
      if (!/^\d+$/.test(t)) {
        return { ok: false, error: `"${t.slice(0, 12)}" is not a page number. Use whole numbers from 0 to ${MAX_PAGE}.` };
      }
      const n = Number(t);
      if (n > MAX_PAGE) {
        return { ok: false, error: `Page ${n} is too large. Use whole numbers from 0 to ${MAX_PAGE}.` };
      }
      value.push(n);
    }
    return { ok: true, value };
  }

  function validateFrames(frameCount) {
    const n = Number(frameCount);
    if (!Number.isInteger(n) || n < 1 || n > MAX_FRAMES) {
      return { ok: false, error: `Frames must be a whole number from 1 to ${MAX_FRAMES}.` };
    }
    return { ok: true, value: n };
  }

  function nextUse(reference, page, from) {
    for (let i = from; i < reference.length; i++) if (reference[i] === page) return i;
    return Infinity;
  }

  /**
   * Picks the frame slot to replace. Every slot is full when this runs.
   * Ties are broken by load order (the page loaded earliest goes first),
   * then by slot number, so results never depend on chance.
   */
  function chooseVictim(algorithm, slots, loadedAt, lastUsed, reference, index) {
    let best = 0;
    let bestKey = null;
    for (let s = 0; s < slots.length; s++) {
      let key;
      if (algorithm === "FIFO") key = [loadedAt[s]];
      else if (algorithm === "LRU") key = [lastUsed.get(slots[s])];
      else key = [-nextUse(reference, slots[s], index + 1), loadedAt[s]];
      if (bestKey === null || compareKeys(key, bestKey) < 0) {
        best = s;
        bestKey = key;
      }
    }
    return best;
  }

  function compareKeys(a, b) {
    for (let i = 0; i < a.length; i++) {
      if (a[i] < b[i]) return -1;
      if (a[i] > b[i]) return 1;
    }
    return 0;
  }

  /**
   * Runs one algorithm over the whole reference string.
   * Each step holds the frame slots after the request (null = empty),
   * whether it was a hit, which slot changed, the evicted page and a reason.
   */
  function simulate(reference, frameCount, algorithm) {
    if (!ALGORITHMS.includes(algorithm)) throw new Error(`Unknown algorithm: ${algorithm}`);
    const frames = validateFrames(frameCount);
    if (!frames.ok) throw new Error(frames.error);
    if (!Array.isArray(reference)) throw new Error("Reference string must be an array of page numbers.");
    // Empty frames are stored as null, so a null (or any non-page) entry would
    // otherwise be counted as a hit on an empty frame.
    const bad = reference.findIndex((p) => !Number.isInteger(p) || p < 0);
    if (bad !== -1) {
      throw new Error(`Invalid page number at position ${bad + 1}: ${String(reference[bad])}. Use whole numbers 0 or greater.`);
    }

    const cap = frames.value;
    const slots = new Array(cap).fill(null);
    const loadedAt = new Array(cap).fill(-1);
    const lastUsed = new Map();
    const steps = [];
    let hits = 0;
    let faults = 0;

    reference.forEach((page, i) => {
      const hitSlot = slots.indexOf(page);
      let step;
      if (hitSlot !== -1) {
        hits++;
        step = { hit: true, slot: hitSlot, victim: null, reason: `Page ${page} is already in frame ${hitSlot + 1}.` };
      } else {
        faults++;
        const empty = slots.indexOf(null);
        if (empty !== -1) {
          slots[empty] = page;
          loadedAt[empty] = i;
          step = { hit: false, slot: empty, victim: null, reason: `Page ${page} loaded into empty frame ${empty + 1}.` };
        } else {
          const s = chooseVictim(algorithm, slots, loadedAt, lastUsed, reference, i);
          const victim = slots[s];
          let why;
          if (algorithm === "FIFO") why = `page ${victim} has been in memory the longest (loaded at step ${loadedAt[s] + 1})`;
          else if (algorithm === "LRU") why = `page ${victim} was used least recently (last at step ${lastUsed.get(victim) + 1})`;
          else {
            const nu = nextUse(reference, victim, i + 1);
            why = nu === Infinity
              ? `page ${victim} is never needed again`
              : `page ${victim} is needed furthest in the future (step ${nu + 1})`;
          }
          slots[s] = page;
          loadedAt[s] = i;
          step = { hit: false, slot: s, victim, reason: `Page ${page} replaced page ${victim} in frame ${s + 1}, because ${why}.` };
        }
      }
      lastUsed.set(page, i);
      steps.push({ index: i, page, frames: slots.slice(), hits, faults, ...step });
    });

    return { algorithm, frameCount: cap, reference: reference.slice(), steps, hits, faults };
  }

  function compareAll(reference, frameCount) {
    return ALGORITHMS.map((a) => simulate(reference, frameCount, a));
  }

  function randomReference(length, maxPage) {
    const out = [];
    for (let i = 0; i < length; i++) out.push(Math.floor(Math.random() * (maxPage + 1)));
    return out;
  }

  return { ALGORITHMS, NAMES, MAX_FRAMES, MAX_LENGTH, MAX_PAGE, parseReference, validateFrames, simulate, compareAll, randomReference };
});
