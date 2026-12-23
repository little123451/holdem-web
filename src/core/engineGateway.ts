import { createBrowserEngine } from "@pokertools/engine/browser";
import type { PokerEngine } from "@pokertools/engine/browser";
import { ActionType, PlayerStatus } from "@pokertools/types";
import type { Action, GameState, Player, PublicState, Street, TableConfig } from "@pokertools/types";
import type { HumanIntent, LegalView, SeatMeta } from "./types.ts";

export type EngineFactory = (config: TableConfig) => PokerEngine;
export type StateLike = GameState | PublicState;

export const browserEngineFactory: EngineFactory = (config) => createBrowserEngine(config);

export function currentBet(state: StateLike): number {
  let max = 0;
  for (const bet of state.currentBets.values()) max = Math.max(max, bet);
  return max;
}

/** Total chips in the middle: collected pots plus this street's live bets. */
export function totalPot(state: StateLike): number {
  let total = 0;
  for (const pot of state.pots) total += pot.amount;
  for (const bet of state.currentBets.values()) total += bet;
  return total;
}

export function activeOpponentCount(state: StateLike, heroSeat: number): number {
  let count = 0;
  for (const player of state.players) {
    if (!player || player.seat === heroSeat) continue;
    if (player.status === PlayerStatus.ACTIVE || player.status === PlayerStatus.ALL_IN) count++;
  }
  return count;
}

export function deriveSmallBlindSeat(state: GameState): number | null {
  const dealt = state.players
    .filter((p): p is Player => p !== null && (p.hand?.length ?? 0) > 0)
    .map((p) => p.seat)
    .sort((a, b) => a - b);
  if (dealt.length < 2) return null;
  if (dealt.length === 2) return state.buttonSeat;
  if (state.bigBlindSeat === null) return null;
  const bbIndex = dealt.indexOf(state.bigBlindSeat);
  if (bbIndex < 0) return null;
  return dealt[(bbIndex - 1 + dealt.length) % dealt.length];
}

export type SafeValidation = { valid: boolean; code?: string; error?: string };

export function safeValidate(engine: PokerEngine, action: Action): SafeValidation {
  try {
    const result = engine.validate(action);
    return result.valid ? { valid: true } : result;
  } catch (err) {
    return { valid: false, error: err instanceof Error ? err.message : String(err) };
  }
}

export function intentToAction(state: StateLike, seat: number, intent: HumanIntent): Action | null {
  const player = state.players[seat];
  if (!player) return null;
  const playerId = player.id;
  switch (intent.type) {
    case "fold":
      return { type: ActionType.FOLD, playerId };
    case "check":
      return { type: ActionType.CHECK, playerId };
    case "call":
      return { type: ActionType.CALL, playerId };
    case "allin": {
      const maxTotal = player.betThisStreet + player.stack;
      const bet = currentBet(state);
      if (maxTotal <= bet) return { type: ActionType.CALL, playerId };
      return {
        type: bet === 0 ? ActionType.BET : ActionType.RAISE,
        playerId,
        amount: maxTotal,
      };
    }
    case "bet":
    case "raise": {
      const amount = Math.trunc(intent.amount);
      if (!Number.isFinite(amount) || amount <= 0) return null;
      return {
        type: currentBet(state) === 0 ? ActionType.BET : ActionType.RAISE,
        playerId,
        amount,
      };
    }
  }
}

export function getLegalView(engine: PokerEngine, state: GameState, seat: number): LegalView | null {
  if (state.winners !== null || state.actionTo !== seat) return null;
  const player = state.players[seat];
  if (!player) return null;
  const bet = currentBet(state);
  const toCall = Math.max(0, bet - player.betThisStreet);
  const maxRaiseTo = player.betThisStreet + player.stack;
  const raiseType = bet === 0 ? ActionType.BET : ActionType.RAISE;
  const canRaise =
    maxRaiseTo > bet &&
    safeValidate(engine, { type: raiseType, playerId: player.id, amount: maxRaiseTo }).valid;
  const minRaiseTo = canRaise ? Math.min(state.minRaise, maxRaiseTo) : null;
  return {
    canCheck: toCall === 0,
    toCall,
    callAmount: Math.min(toCall, player.stack),
    canRaise,
    minRaiseTo,
    maxRaiseTo: canRaise ? maxRaiseTo : null,
    currentBet: bet,
    lastRaiseAmount: state.lastRaiseAmount,
    canAllIn: player.stack > 0,
  };
}

/** Normalized engine action -> Chinese short label, with optional all-in suffix. */
export function formatAction(
  action: Action,
  pre?: StateLike,
  post?: StateLike,
  actorSeat?: number,
): string {
  const amount = "amount" in action && typeof action.amount === "number" ? action.amount : undefined;
  let text: string;
  switch (action.type) {
    case ActionType.FOLD:
      text = "弃牌";
      break;
    case ActionType.CHECK:
      text = "过牌";
      break;
    case ActionType.CALL:
      text = amount !== undefined ? `跟注 ${amount}` : "跟注";
      break;
    case ActionType.BET:
      text = `下注 ${amount ?? ""}`.trim();
      break;
    case ActionType.RAISE:
      text = `加注到 ${amount ?? ""}`.trim();
      break;
    case ActionType.SHOW:
      text = "亮牌";
      break;
    case ActionType.MUCK:
      text = "盖牌";
      break;
    default:
      text = action.type;
  }
  if (post && actorSeat !== undefined) {
    const before = pre?.players[actorSeat];
    const after = post.players[actorSeat];
    const becameAllIn =
      after?.status === PlayerStatus.ALL_IN && before?.status !== PlayerStatus.ALL_IN;
    if (becameAllIn && [ActionType.CALL, ActionType.BET, ActionType.RAISE].includes(action.type)) {
      text += " · 全下";
    }
  }
  return text;
}

/** Short label for the most recent action in the current hand (for the ticker). */
export function lastActionSummary(state: GameState, meta: ReadonlyMap<number, SeatMeta>): string | null {
  const last = state.actionHistory[state.actionHistory.length - 1];
  if (!last) return null;
  const name = last.seat !== null ? meta.get(last.seat)?.name ?? "玩家" : "玩家";
  return `${name} ${formatAction(last.action)}`;
}

export const STREET_ZH: Record<Street, string> = {
  PREFLOP: "翻牌前",
  FLOP: "翻牌",
  TURN: "转牌",
  RIVER: "河牌",
  SHOWDOWN: "摊牌",
};

export const STATUS_ZH: Record<string, string> = {
  ACTIVE: "进行中",
  FOLDED: "已弃牌",
  ALL_IN: "全下",
  WAITING: "等待",
  BUSTED: "出局",
  SITTING_OUT: "旁观",
  RESERVED: "预留",
};
