import { ActionType, PlayerStatus } from "@pokertools/types";
import type { Action, GameState, Street } from "@pokertools/types";

export type ActionFeedbackKind = "check" | "call" | "bet" | "raise" | "allin" | "fold";

/** A successfully applied player action, emitted once for audio/motion consumers. */
export interface ActionFeedbackEvent {
  kind: ActionFeedbackKind;
  actorSeat: number;
  isHuman: boolean;
  /** Chips the actor actually put into the pot with this action. */
  amount: number;
  street: Street;
  handNumber: number;
  handId: string;
  seq: number;
}

/**
 * Turn one successful engine action into a feedback event. All-in is decided by
 * the actor's status transition, so an all-in call is still reported as "allin".
 */
export function makeActionFeedbackEvent(
  pre: GameState,
  post: GameState,
  action: Action,
  actorSeat: number,
  isHuman: boolean,
  seq: number,
): ActionFeedbackEvent | null {
  let kind: ActionFeedbackKind;
  switch (action.type) {
    case ActionType.FOLD:
      kind = "fold";
      break;
    case ActionType.CHECK:
      kind = "check";
      break;
    case ActionType.CALL:
      kind = "call";
      break;
    case ActionType.BET:
      kind = "bet";
      break;
    case ActionType.RAISE:
      kind = "raise";
      break;
    default:
      return null;
  }

  const before = pre.players[actorSeat];
  const after = post.players[actorSeat];
  if (!after) return null;

  const becameAllIn =
    after.status === PlayerStatus.ALL_IN && before?.status !== PlayerStatus.ALL_IN;
  if (becameAllIn && (kind === "call" || kind === "bet" || kind === "raise")) {
    kind = "allin";
  }

  const investedBefore = before?.totalInvestedThisHand ?? 0;
  const investedAfter = after.totalInvestedThisHand ?? investedBefore;
  return {
    kind,
    actorSeat,
    isHuman,
    amount: Math.max(0, investedAfter - investedBefore),
    street: pre.street,
    handNumber: pre.handNumber,
    handId: pre.handId,
    seq,
  };
}
