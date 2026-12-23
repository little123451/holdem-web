// Monte Carlo equity over an evaluator. Lower score = better hand (evaluator convention).
import { evaluate, getCardCode } from "@pokertools/evaluator";

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashString(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

const ALL_CARD_CODES = Array.from({ length: 52 }, (_, i) => i);

/**
 * Returns hero's pot share (win = 1, tied win = 1/number of tied players).
 * Uses random opponent hands and random remaining community cards.
 */
export function estimateEquity(
  hole: readonly string[],
  board: readonly string[],
  opponents: number,
  iterations = 4000,
  rng: () => number = Math.random,
): number {
  if (hole.length !== 2 || opponents < 1 || opponents > 5) throw new Error("invalid equity request");
  if (![0, 3, 4, 5].includes(board.length)) throw new Error("invalid board length");
  const knownCodes = [...hole, ...board].map((c) => getCardCode(c));
  if (new Set(knownCodes).size !== knownCodes.length) throw new Error("duplicate known cards");
  const known = new Set(knownCodes);
  const unknown = ALL_CARD_CODES.filter((c) => !known.has(c));
  const boardNeeded = 5 - board.length;
  const need = opponents * 2 + boardNeeded;
  if (need > unknown.length) throw new Error("not enough unknown cards");

  const arr = unknown.slice();
  const fullBoard = new Array<number>(5);
  for (let i = 0; i < board.length; i++) fullBoard[i] = knownCodes[2 + i];
  const heroCards = new Array<number>(7);
  heroCards[0] = knownCodes[0];
  heroCards[1] = knownCodes[1];
  const oppCards = Array.from({ length: opponents }, () => new Array<number>(7));
  let equity = 0;

  for (let it = 0; it < iterations; it++) {
    for (let i = 0; i < need; i++) {
      const j = i + Math.floor(rng() * (unknown.length - i));
      const t = arr[i];
      arr[i] = arr[j];
      arr[j] = t;
    }
    for (let j = 0; j < boardNeeded; j++) fullBoard[board.length + j] = arr[opponents * 2 + j];
    for (let i = 0; i < 5; i++) heroCards[2 + i] = fullBoard[i];
    const heroScore = evaluate(heroCards);
    let beaten = false;
    let tied = 0;
    for (let o = 0; o < opponents; o++) {
      const oc = oppCards[o];
      oc[0] = arr[o * 2];
      oc[1] = arr[o * 2 + 1];
      for (let i = 0; i < 5; i++) oc[2 + i] = fullBoard[i];
      const score = evaluate(oc);
      if (score < heroScore) {
        beaten = true;
        break;
      }
      if (score === heroScore) tied++;
    }
    if (!beaten) equity += 1 / (tied + 1);
  }
  return equity / iterations;
}

/** Deterministic for a given seedKey; used by hints/review/worker. */
export function estimateEquitySeeded(
  hole: readonly string[],
  board: readonly string[],
  opponents: number,
  iterations: number,
  seedKey: string,
): number {
  return estimateEquity(hole, board, opponents, iterations, mulberry32(hashString(seedKey)));
}
