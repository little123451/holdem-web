// Pre-implementation spike: Monte Carlo equity on top of an evaluator.
// Lower score wins (as returned by @pokertools/evaluator).
import { evaluate } from "@pokertools/evaluator";

const ALL_CARDS = Array.from({ length: 52 }, (_, i) => i);

/**
 * @param {number[]} hole two card codes
 * @param {number[]} board 0..5 card codes
 * @param {number} opponentCount 1..5
 * @param {object} opts { iterations, rng }
 */
export function estimateEquity(hole, board, opponentCount, { iterations = 1000, rng = Math.random } = {}) {
  const known = new Set([...hole, ...board]);
  if (known.size !== hole.length + board.length) throw new Error("duplicate known cards");
  if (board.length > 5 || board.length === 1 || board.length === 2) {
    throw new Error("board length must be 0, 3, 4 or 5");
  }
  if ((board.length === 0 && hole.length !== 2) || opponentCount < 1) throw new Error("invalid input");
  const unknown = ALL_CARDS.filter((c) => !known.has(c));
  const boardCardsNeeded = 5 - board.length;
  const need = opponentCount * 2 + boardCardsNeeded;
  if (need > unknown.length) throw new Error("not enough unknown cards");
  const arr = unknown.slice();
  const boardBuf = new Array(5);
  for (let i = 0; i < board.length; i++) boardBuf[i] = board[i];
  const heroCards = new Array(7);
  heroCards[0] = hole[0];
  heroCards[1] = hole[1];
  const oppCards = Array.from({ length: opponentCount }, () => new Array(7));

  let equity = 0;
  let wins = 0;
  let ties = 0;
  for (let it = 0; it < iterations; it++) {
    // Partial Fisher-Yates: uniformly sample an ordered set of `need` cards.
    for (let i = 0; i < need; i++) {
      const j = i + Math.floor(rng() * (unknown.length - i));
      const t = arr[i];
      arr[i] = arr[j];
      arr[j] = t;
    }
    const runoutStart = opponentCount * 2;
    for (let j = 0; j < boardCardsNeeded; j++) boardBuf[board.length + j] = arr[runoutStart + j];
    for (let j = 0; j < boardCardsNeeded; j++) heroCards[2 + board.length + j] = boardBuf[board.length + j];
    for (let i = 0; i < board.length; i++) heroCards[2 + i] = boardBuf[i];
    const heroScore = evaluate(heroCards);
    let beaten = false;
    let tied = 0;
    for (let o = 0; o < opponentCount; o++) {
      const oc = oppCards[o];
      oc[0] = arr[2 * o];
      oc[1] = arr[2 * o + 1];
      for (let i = 0; i < 5; i++) oc[2 + i] = boardBuf[i];
      const os = evaluate(oc);
      if (os < heroScore) {
        beaten = true;
        break;
      }
      if (os === heroScore) tied++;
    }
    if (!beaten) {
      if (tied === 0) wins++;
      else ties++;
      equity += 1 / (tied + 1);
    }
  }
  return {
    equity: equity / iterations,
    win: wins / iterations,
    tie: ties / iterations,
    iterations,
  };
}
