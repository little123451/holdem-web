import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { performance } from "node:perf_hooks";
import * as evaluator from "@pokertools/evaluator";
import pokersolver from "pokersolver";
import { estimateEquity } from "../lib/equity.mjs";
import { mulberry32 } from "../lib/engine-kit.mjs";

const { Hand } = pokersolver;
const { evaluateStrings, rank, getCardCode } = evaluator;
const summary = {};

// ---------- 1) Exhaustive 5-card category frequencies (2,598,960 hands) ----------
{
  const counts = new Array(9).fill(0);
  const cards = [0, 0, 0, 0, 0];
  const t0 = performance.now();
  for (let a = 0; a < 48; a++) {
    cards[0] = a;
    for (let b = a + 1; b < 49; b++) {
      cards[1] = b;
      for (let c = b + 1; c < 50; c++) {
        cards[2] = c;
        for (let d = c + 1; d < 51; d++) {
          cards[3] = d;
          for (let e = d + 1; e < 52; e++) {
            cards[4] = e;
            counts[rank(cards)]++;
          }
        }
      }
    }
  }
  const ms = performance.now() - t0;
  const expected = [40, 624, 3744, 5108, 10200, 54912, 123552, 1098240, 1302540];
  assert.deepEqual(counts, expected, "5-card frequencies mismatch");
  summary.fiveCard = {
    hands: counts.reduce((s, x) => s + x, 0),
    countsByRank: counts,
    expected,
    allMatch: true,
    ms: +ms.toFixed(1),
  };
}

// ---------- 2) Cross-check ordering against pokersolver on random 7-card pairs ----------
{
  const rng = mulberry32(1234567);
  const deck = Array.from({ length: 52 }, (_, i) => i);
  const codeStr = (c) => {
    const ranks = "23456789TJQKA";
    const suits = "shdc";
    return ranks[Math.floor(c / 4)] + suits[c % 4];
  };
  const aCards = new Array(7);
  const bCards = new Array(7);
  let checked = 0;
  let disagreements = 0;
  let ties = 0;
  const t0 = performance.now();
  const N = 3000;
  for (let n = 0; n < N; n++) {
    const arr = deck.slice();
    for (let i = 0; i < 9; i++) {
      const j = i + Math.floor(rng() * (52 - i));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    // Shared board: 5 cards. Separate holes: 2 cards each.
    const boardStr = arr.slice(0, 5).map(codeStr);
    const aStr = arr.slice(5, 7).map(codeStr);
    const bStr = arr.slice(7, 9).map(codeStr);
    const aEval = evaluateStrings([...aStr, ...boardStr]);
    const bEval = evaluateStrings([...bStr, ...boardStr]);
    const ha = Hand.solve([...aStr, ...boardStr]);
    const hb = Hand.solve([...bStr, ...boardStr]);
    const psWinners = Hand.winners([ha, hb]);
    // pokersolver returns BOTH hands on a tie; compare three-way outcomes,
    // not "is A a winner" booleans.
    const evResult = aEval === bEval ? "tie" : aEval < bEval ? "A" : "B";
    const psResult = psWinners.length === 2 ? "tie" : psWinners.includes(ha) ? "A" : "B";
    if (psResult !== evResult) disagreements++;
    if (evResult === "tie") ties++;
    checked++;
  }
  const ms = performance.now() - t0;
  assert.equal(disagreements, 0, "evaluator and pokersolver disagree on winners");
  summary.crossCheck = { handsChecked: checked, ties, disagreements, ms: +ms.toFixed(1) };
}

// ---------- 3) Raw 7-card throughput ----------
{
  const rng = mulberry32(99);
  const samples = [];
  for (let n = 0; n < 2000; n++) {
    const arr = Array.from({ length: 52 }, (_, i) => i);
    for (let i = 0; i < 7; i++) {
      const j = i + Math.floor(rng() * (52 - i));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    samples.push(arr.slice(0, 7));
  }
  const loops = 500; // 1,000,000 evaluations
  const t0 = performance.now();
  let sink = 0;
  for (let l = 0; l < loops; l++) {
    for (let i = 0; i < samples.length; i++) sink += evaluator.evaluate(samples[i]);
  }
  const ms = performance.now() - t0;
  assert.ok(sink > 0);
  summary.sevenCardThroughput = {
    evaluations: loops * samples.length,
    ms: +ms.toFixed(1),
    evalsPerSecond: Math.round((loops * samples.length) / (ms / 1000)),
  };
}

// ---------- 4) Monte Carlo equity accuracy + latency (prototype, not tuned) ----------
{
  const c = (s) => getCardCode(s);
  const AA = [c("As"), c("Ah")];
  const cases = [
    { name: "AA vs 1 random", hole: AA, board: [], opp: 1, expected: 0.852, tol: 0.012 },
    { name: "AA vs 3 random", hole: AA, board: [], opp: 3, expected: 0.639, tol: 0.015 },
    { name: "AA vs 5 random", hole: AA, board: [], opp: 5, expected: 0.492, tol: 0.015 },
  ];
  summary.equityAccuracy = [];
  for (const cse of cases) {
    const rng = mulberry32(20261223);
    const r = estimateEquity(cse.hole, cse.board, cse.opp, { iterations: 15000, rng });
    const diff = Math.abs(r.equity - cse.expected);
    assert.ok(diff < cse.tol, `${cse.name}: ${r.equity} vs expected ${cse.expected}`);
    summary.equityAccuracy.push({
      name: cse.name,
      equity: +r.equity.toFixed(4),
      expectedApprox: cse.expected,
      diff: +diff.toFixed(4),
      iterations: r.iterations,
    });
  }
  // River nuts: royal flush is always 100% vs any opponents.
  const nuts = estimateEquity([c("As"), c("Ks")], [c("Qs"), c("Js"), c("Ts"), c("2c"), c("3d")], 5, {
    iterations: 200,
    rng: mulberry32(5),
  });
  assert.equal(nuts.equity, 1);
  summary.nutsRiverEquity = nuts.equity;

  summary.equityLatency1000 = [];
  for (const opp of [1, 3, 5]) {
    for (const boardLen of [0, 3, 4, 5]) {
      const board = [c("2c"), c("7d"), c("9h"), c("Jc"), c("3s")].slice(0, boardLen);
      const rng = mulberry32(77);
      // warm up
      estimateEquity(AA, board, opp, { iterations: 100, rng });
      const t0 = performance.now();
      const REPS = 5;
      for (let i = 0; i < REPS; i++) estimateEquity(AA, board, opp, { iterations: 1000, rng });
      const ms = (performance.now() - t0) / REPS;
      summary.equityLatency1000.push({ opponents: opp, boardCards: boardLen, msPerCall: +ms.toFixed(2) });
    }
  }
}

fs.mkdirSync(path.resolve("results"), { recursive: true });
fs.writeFileSync(path.resolve("results/evaluator-summary.json"), JSON.stringify(summary, null, 2));
console.log(JSON.stringify(summary, null, 2));
