// Run with: node tests/algorithms.test.js   (no install needed)
const assert = require("node:assert/strict");
const path = require("node:path");
const PR = require(path.join(__dirname, "..", "algorithms.js"));

let passed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log("  ok   " + name); }
  catch (e) { console.error("  FAIL " + name + "\n       " + e.message); process.exitCode = 1; }
}
const faults = (ref, n, a) => PR.simulate(ref, n, a).faults;

const classic = [7, 0, 1, 2, 0, 3, 0, 4, 2, 3, 0, 3, 2, 1, 2, 0, 1, 7, 0, 1];
test("classic string, 3 frames: FIFO 15, LRU 12, Optimal 9", () => {
  assert.equal(faults(classic, 3, "FIFO"), 15);
  assert.equal(faults(classic, 3, "LRU"), 12);
  assert.equal(faults(classic, 3, "OPTIMAL"), 9);
});
test("classic string, 4 frames: FIFO 10, LRU 8, Optimal 8", () => {
  assert.equal(faults(classic, 4, "FIFO"), 10);
  assert.equal(faults(classic, 4, "LRU"), 8);
  assert.equal(faults(classic, 4, "OPTIMAL"), 8);
});

const belady = [1, 2, 3, 4, 1, 2, 5, 1, 2, 3, 4, 5];
test("Belady's anomaly: FIFO gets 9 faults with 3 frames and 10 with 4", () => {
  assert.equal(faults(belady, 3, "FIFO"), 9);
  assert.equal(faults(belady, 4, "FIFO"), 10);
});
test("Belady string: LRU 10/8 and Optimal 7/6 for 3/4 frames", () => {
  assert.equal(faults(belady, 3, "LRU"), 10);
  assert.equal(faults(belady, 4, "LRU"), 8);
  assert.equal(faults(belady, 3, "OPTIMAL"), 7);
  assert.equal(faults(belady, 4, "OPTIMAL"), 6);
});

test("classic FIFO frame contents match the textbook at step 4 and 6", () => {
  const r = PR.simulate(classic, 3, "FIFO");
  assert.deepEqual(r.steps[3].frames, [2, 0, 1]);   // 2 replaces 7
  assert.deepEqual(r.steps[5].frames, [2, 3, 1]);   // 3 replaces 0
  assert.equal(r.steps[3].victim, 7);
});
test("classic LRU evicts 1 when 3 arrives at step 6", () => {
  const r = PR.simulate(classic, 3, "LRU");
  assert.equal(r.steps[5].victim, 1);
  assert.deepEqual(r.steps[5].frames, [2, 0, 3]);
});
test("classic Optimal evicts 7 for page 2 (7 is needed latest)", () => {
  const r = PR.simulate(classic, 3, "OPTIMAL");
  assert.equal(r.steps[3].victim, 7);
});

test("Optimal tie: two pages never needed again, the one loaded first goes", () => {
  // 1 2 3 then 4: 1, 2 and 3 are never used again, so 1 (loaded first) is evicted
  const r = PR.simulate([1, 2, 3, 4], 3, "OPTIMAL");
  assert.equal(r.steps[3].victim, 1);
});

test("hits + faults always equal the string length", () => {
  for (let k = 0; k < 200; k++) {
    const ref = PR.randomReference(1 + Math.floor(Math.random() * 40), Math.floor(Math.random() * 9));
    const n = 1 + Math.floor(Math.random() * 10);
    for (const a of PR.ALGORITHMS) {
      const r = PR.simulate(ref, n, a);
      assert.equal(r.hits + r.faults, ref.length);
      assert.ok(r.faults >= PR.simulate(ref, n, "OPTIMAL").faults, `${a} beat Optimal on ${ref} with ${n}`);
      const distinct = new Set(ref).size;
      assert.ok(r.faults >= Math.min(distinct, ref.length));
    }
  }
});

test("more frames than pages: only first-time loads fault", () => {
  const ref = [1, 2, 1, 3, 2];
  for (const a of PR.ALGORITHMS) {
    const r = PR.simulate(ref, 8, a);
    assert.equal(r.faults, 3);
    assert.deepEqual(r.steps.at(-1).frames, [1, 2, 3, null, null, null, null, null]);
  }
});
test("one frame: every change of page is a fault", () => {
  for (const a of PR.ALGORITHMS) assert.equal(faults([1, 1, 2, 2, 1], 1, a), 3);
});
test("empty string gives no steps", () => {
  assert.equal(PR.simulate([], 3, "LRU").steps.length, 0);
});

test("simulate rejects null and other non-page entries instead of counting a hit", () => {
  // null used to match an empty frame, so [null] reported 1 hit and 0 faults
  for (const bad of [[null], [1, null, 2], [undefined], [-1], [1.5], ["1"], [NaN]]) {
    for (const a of PR.ALGORITHMS) assert.throws(() => PR.simulate(bad, 3, a), /Invalid page number/, JSON.stringify(bad));
  }
});

test("parseReference accepts spaces, commas and semicolons", () => {
  assert.deepEqual(PR.parseReference(" 7, 0 1;2 ").value, [7, 0, 1, 2]);
});
test("parseReference rejects empty, negative, decimal and text input", () => {
  for (const bad of ["", "   ", "1 -2", "1 2.5", "a b", "1 1000"]) assert.equal(PR.parseReference(bad).ok, false, bad);
  assert.equal(PR.parseReference(Array(61).fill(1).join(" ")).ok, false);
});
test("frame count must be 1 to 10", () => {
  for (const bad of [0, 11, 2.5, "x", -1]) assert.throws(() => PR.simulate([1], bad, "FIFO"));
  assert.throws(() => PR.simulate([1], 3, "CLOCK"));
});

console.log(`\n${passed} tests passed${process.exitCode ? ", some failed" : ""}.`);
