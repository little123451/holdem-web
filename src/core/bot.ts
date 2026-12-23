import type { Street } from "@pokertools/types";
import type { BotProfile } from "./botStyles.ts";
import { estimateEquity } from "./equity.ts";

export interface BotObservation {
  hole: string[];
  board: string[];
  street: Street;
  activeOpponents: number;
  pot: number;
  toCall: number;
  currentBet: number;
  bigBlind: number;
  legal: {
    canCheck: boolean;
    canRaise: boolean;
    minRaiseTo: number | null;
    maxRaiseTo: number | null;
  };
}

export type BotIntent =
  | { type: "fold" }
  | { type: "check" }
  | { type: "call" }
  | { type: "bet"; amount: number }
  | { type: "raise"; amount: number };

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

function buildAggressiveIntent(obs: BotObservation, fraction: number): BotIntent {
  const minTo = obs.legal.minRaiseTo;
  const maxTo = obs.legal.maxRaiseTo;
  if (!obs.legal.canRaise || minTo === null || maxTo === null) return { type: "call" };
  let desired: number;
  if (obs.currentBet === 0) {
    // Opening bet: pot fraction, at least big blind.
    desired = Math.max(obs.bigBlind, Math.round(obs.pot * fraction));
  } else {
    // Raise-to: current bet + at least a full raise increment, fitting our preferred size.
    const increment = Math.max(minTo - obs.currentBet, Math.round((obs.pot + obs.toCall) * fraction));
    desired = obs.currentBet + increment;
  }
  const amount = clamp(desired, minTo, maxTo);
  if (amount <= obs.currentBet) return { type: obs.toCall > 0 ? "call" : "check" };
  return obs.currentBet === 0 ? { type: "bet", amount } : { type: "raise", amount };
}

/**
 * Pure rule-based bot. Receives only a public observation plus its own hole cards
 * and legal-action info; never sees opponents' hole cards or the deck.
 */
export function decideBot(
  obs: BotObservation,
  profile: BotProfile,
  rng: () => number = Math.random,
  iterations = 700,
): BotIntent {
  const equity = estimateEquity(obs.hole, obs.board, obs.activeOpponents, iterations, rng);
  const noisyEquity = clamp(equity + (rng() - 0.5) * 0.024, 0, 1);
  const { tightness, aggression, bluff, sizing } = profile;

  if (obs.toCall > 0) {
    const potOdds = obs.toCall / (obs.pot + obs.toCall);
    // Tighter players want a bigger edge over the break-even equity; calling stations call slightly wider.
    const callMargin = 0.03 + (tightness - 0.5) * 0.18;
    const required = potOdds + callMargin + (obs.street === "RIVER" ? 0.01 : 0);
    if (noisyEquity < required) return { type: "fold" };
    const raiseEdge = Math.max(0.04, 0.23 - aggression * 0.15 + (tightness - 0.5) * 0.1);
    if (
      obs.legal.canRaise &&
      noisyEquity >= required + raiseEdge &&
      rng() < 0.55 + aggression * 0.4
    ) {
      return buildAggressiveIntent(obs, sizing);
    }
    return { type: "call" };
  }

  const baseline = 1 / (obs.activeOpponents + 1);
  const valueMargin = 0.19 - aggression * 0.12 + (tightness - 0.5) * 0.08;
  if (
    obs.legal.canRaise &&
    noisyEquity > baseline + valueMargin &&
    rng() < 0.58 + aggression * 0.38
  ) {
    return buildAggressiveIntent(obs, sizing);
  }
  if (
    obs.street !== "PREFLOP" &&
    obs.legal.canRaise &&
    obs.activeOpponents <= 2 &&
    rng() < bluff * (obs.activeOpponents === 1 ? 1 : 0.5)
  ) {
    const intent = buildAggressiveIntent(obs, 0.45);
    return intent;
  }
  return { type: "check" };
}
