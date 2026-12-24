import { Street } from "@pokertools/types";
import type { HandRecord } from "./types.ts";

export interface HistoryStats {
  totalHands: number;
  netChips: number;
  bbPer100: number | null;
  vpip: number | null;
  vpipHands: number;
  pfr: number | null;
  pfrHands: number;
  postflopAggression: number | null;
  postflopAggroActions: number;
  postflopCallActions: number;
  wtsd: number | null;
  wentToShowdown: number;
  wsd: number | null;
  wonAtShowdown: number;
  biggestWin: number | null;
  biggestLoss: number | null;
}

const ratio = (num: number, den: number): number | null => (den > 0 ? num / den : null);

/** Pure descriptive statistics. All denominators zero become null (UI shows "—"). */
export function computeStats(records: readonly HandRecord[]): HistoryStats {
  const totalHands = records.length;
  let netChips = 0;
  let vpipHands = 0;
  let pfrHands = 0;
  let aggro = 0;
  let calls = 0;
  let wentToShowdown = 0;
  let wonAtShowdown = 0;
  let biggestWin: number | null = null;
  let biggestLoss: number | null = null;

  for (const record of records) {
    netChips += record.heroNet;
    biggestWin = biggestWin === null ? record.heroNet : Math.max(biggestWin, record.heroNet);
    biggestLoss = biggestLoss === null ? record.heroNet : Math.min(biggestLoss, record.heroNet);

    const heroActions = record.review.streets
      .flatMap((block) => block.actions)
      .filter((action) => action.actorSeat === record.heroSeat);
    const preflop = heroActions.filter((action) => action.street === Street.PREFLOP);
    const vpip = preflop.some(
      (action) => action.kind === "call" || action.kind === "bet" || action.kind === "raise",
    );
    const pfr = preflop.some((action) => action.kind === "bet" || action.kind === "raise");
    if (vpip) vpipHands++;
    if (pfr) pfrHands++;

    for (const action of heroActions) {
      if (action.street === Street.PREFLOP) continue;
      if (action.kind === "bet" || action.kind === "raise") aggro++;
      else if (action.kind === "call") calls++;
    }

    if (record.heroWentToShowdown) {
      wentToShowdown++;
      if (record.heroIsWinner) wonAtShowdown++;
    }
  }

  const bb = records.length > 0 ? records[0].review.bigBlind : 20;
  return {
    totalHands,
    netChips,
    bbPer100: totalHands > 0 && bb > 0 ? (netChips / totalHands) * 100 / bb : null,
    vpip: ratio(vpipHands, totalHands),
    vpipHands,
    pfr: ratio(pfrHands, totalHands),
    pfrHands,
    postflopAggression: ratio(aggro, aggro + calls),
    postflopAggroActions: aggro,
    postflopCallActions: calls,
    wtsd: ratio(wentToShowdown, totalHands),
    wentToShowdown,
    wsd: ratio(wonAtShowdown, wentToShowdown),
    wonAtShowdown,
    biggestWin,
    biggestLoss,
  };
}
