// Fixture checks for the VPIP/PFR/aggression/showdown metric definitions.
import assert from "node:assert/strict";
import { Street } from "@pokertools/types";
import { computeStats } from "../src/core/analytics.ts";
import type { HandRecord, HandReview, ReviewActionKind, ReviewSeat, StreetBlock } from "../src/core/types.ts";

function action(street: Street, kind: ReviewActionKind, seq: number) {
  return { seq, street, actorSeat: 0, actorName: "你", text: kind, potAfter: 0, kind };
}

function record(opts: {
  id: number;
  net: number;
  winner: boolean;
  showdown: boolean;
  actions: ReturnType<typeof action>[];
  folded?: boolean;
}): HandRecord {
  const groups = new Map<Street, ReturnType<typeof action>[]>();
  for (const a of opts.actions) {
    const list = groups.get(a.street) ?? [];
    list.push(a);
    groups.set(a.street, list);
  }
  const streets: StreetBlock[] = [...groups.entries()].map(([street, actions]) => ({ street, board: [], actions }));
  const hero: ReviewSeat = {
    seat: 0, name: "你", kind: "human", styleLabel: null, hole: ["As", "Kh"],
    startingStack: 1000, endingStack: 1000 + opts.net, folded: opts.folded ?? false,
    isWinner: opts.winner, wonAmount: opts.winner ? Math.max(0, opts.net) : 0,
    handLabel: null,
  };
  const review: HandReview = {
    handId: "h" + opts.id, handNumber: opts.id, buttonSeat: 0, smallBlindSeat: 1, bigBlindSeat: 2,
    smallBlind: 10, bigBlind: 20, board: [], totalPot: 0, seats: [hero], streets,
    heroSeat: 0, heroDecisions: [], winners: [],
  };
  return {
    schemaVersion: 1, id: "s:h" + opts.id, sessionId: "s", timestamp: opts.id, heroSeat: 0, review,
    heroNet: opts.net, heroIsWinner: opts.winner, reachedShowdown: opts.showdown,
    heroWentToShowdown: opts.showdown && !(opts.folded ?? false),
  };
}

const records: HandRecord[] = [
  // flat call preflop (VPIP, not PFR)
  record({ id: 1, net: -20, winner: false, showdown: false, folded: true, actions: [action(Street.PREFLOP, "call", 1)] }),
  // raise preflop, bet flop, call turn, win at showdown
  record({
    id: 2, net: 120, winner: true, showdown: true,
    actions: [action(Street.PREFLOP, "raise", 1), action(Street.FLOP, "bet", 2), action(Street.TURN, "call", 3)],
  }),
  // check BB, call flop, lose at showdown
  record({
    id: 3, net: -40, winner: false, showdown: true,
    actions: [action(Street.PREFLOP, "check", 1), action(Street.FLOP, "call", 2)],
  }),
  // blinds only, win uncontested
  record({ id: 4, net: 20, winner: true, showdown: false, actions: [action(Street.PREFLOP, "blind", 1)] }),
];

const stats = computeStats(records);
assert.equal(stats.totalHands, 4);
assert.equal(stats.netChips, 80);
assert.equal(stats.bbPer100, 100);
assert.equal(stats.vpipHands, 2);
assert.equal(stats.vpip, 0.5);
assert.equal(stats.pfrHands, 1);
assert.equal(stats.pfr, 0.25);
assert.equal(stats.postflopAggroActions, 1);
assert.equal(stats.postflopCallActions, 2);
assert.equal(stats.postflopAggression, 1 / 3);
assert.equal(stats.wentToShowdown, 2);
assert.equal(stats.wtsd, 0.5);
assert.equal(stats.wonAtShowdown, 1);
assert.equal(stats.wsd, 0.5);
assert.equal(stats.biggestWin, 120);
assert.equal(stats.biggestLoss, -40);
assert.deepEqual(computeStats([]), {
  totalHands: 0, netChips: 0, bbPer100: null, vpip: null, vpipHands: 0, pfr: null, pfrHands: 0,
  postflopAggression: null, postflopAggroActions: 0, postflopCallActions: 0,
  wtsd: null, wentToShowdown: 0, wsd: null, wonAtShowdown: 0, biggestWin: null, biggestLoss: null,
});
console.log("ANALYTICS_SMOKE_OK", JSON.stringify(stats));
