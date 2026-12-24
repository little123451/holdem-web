import type { PlayerStatus, Street } from "@pokertools/types";
import type { BotStyleId } from "./botStyles.ts";

export type Phase = "setup" | "playing" | "handComplete" | "gameOver";

export type HumanIntent =
  | { type: "fold" | "check" | "call" | "allin" }
  | { type: "bet" | "raise"; amount: number };

export interface LegalView {
  canCheck: boolean;
  toCall: number;
  callAmount: number;
  canRaise: boolean;
  minRaiseTo: number | null;
  maxRaiseTo: number | null;
  currentBet: number;
  lastRaiseAmount: number;
  canAllIn: boolean;
}

export interface SeatMeta {
  seat: number;
  id: string;
  name: string;
  kind: "human" | "bot";
  styleId: BotStyleId | null;
  styleLabel: string | null;
}

export interface SeatView {
  seat: number;
  id: string;
  name: string;
  kind: "human" | "bot";
  styleId: BotStyleId | null;
  styleLabel: string | null;
  stack: number;
  betThisStreet: number;
  status: PlayerStatus;
  hole: ReadonlyArray<string | null> | null;
  isDealer: boolean;
  isSmallBlind: boolean;
  isBigBlind: boolean;
  isActing: boolean;
  lastAction: string | null;
  isWinner: boolean;
  wonAmount: number;
  handLabel: string | null;
}

export interface WinnerView {
  seat: number;
  name: string;
  amount: number;
  handRank: string | null;
}

export interface SessionSnapshot {
  phase: Phase;
  opponentCount: number;
  handNumber: number;
  street: Street;
  board: string[];
  pot: number;
  seats: SeatView[];
  actingSeat: number | null;
  humanSeat: number;
  dealerSeat: number | null;
  smallBlindSeat: number | null;
  bigBlindSeat: number | null;
  smallBlind: number;
  bigBlind: number;
  winners: WinnerView[];
  totalWon: number;
  lastActionText: string | null;
  toCall: number;
  callAmount: number;
  legal: LegalView | null;
  activeOpponentCount: number;
  currentHandLabel: string | null;
  potOdds: number | null;
  canReview: boolean;
}

// ---------- Review (post-hand, includes every player's hole cards) ----------

export interface ReviewSeat {
  seat: number;
  name: string;
  kind: "human" | "bot";
  styleLabel: string | null;
  hole: string[];
  startingStack: number;
  endingStack: number;
  folded: boolean;
  isWinner: boolean;
  wonAmount: number;
  handLabel: string | null;
}

export type ReviewActionKind = "blind" | "fold" | "check" | "call" | "bet" | "raise";

export interface ReviewAction {
  seq: number;
  street: Street;
  actorSeat: number;
  actorName: string;
  text: string;
  potAfter: number;
  decisionSeq?: number;
  kind: ReviewActionKind;
  amount?: number;
}

export interface StreetBlock {
  street: Street;
  board: string[];
  actions: ReviewAction[];
}

export interface HeroDecision {
  seq: number;
  street: Street;
  board: string[];
  hole: string[];
  potBefore: number;
  toCall: number;
  activeOpponents: number;
  /** Seats of opponents who had not folded when this decision was made. */
  activeOpponentSeats: number[];
  /** Their actual two-card hands, for exact post-hand review equity only. */
  activeOpponentHands: string[][];
  potOdds: number | null;
  actionText: string;
}

export interface ReviewWinner {
  seat: number;
  name: string;
  amount: number;
  handLabel: string | null;
}

export interface HandReview {
  handId: string;
  handNumber: number;
  buttonSeat: number | null;
  smallBlindSeat: number | null;
  bigBlindSeat: number | null;
  smallBlind: number;
  bigBlind: number;
  board: string[];
  totalPot: number;
  seats: ReviewSeat[];
  streets: StreetBlock[];
  heroSeat: number;
  heroDecisions: HeroDecision[];
  winners: ReviewWinner[];
}

export interface HandRecorderSnapshot {
  meta: SeatMeta[];
  seatOrder: number[];
  startingStacks: Array<[number, number]>;
  actionsByStreet: Array<[Street, ReviewAction[]]>;
  heroDecisions: HeroDecision[];
  nextSeq: number;
  handId: string;
  handNumber: number;
  buttonSeat: number | null;
  smallBlindSeat: number | null;
  bigBlindSeat: number | null;
  smallBlind: number;
  bigBlind: number;
  heroSeat: number;
}

/** One completed hand, appended to local history after finalize. */
export interface HandRecord {
  schemaVersion: 1;
  id: string;
  sessionId: string;
  timestamp: number;
  heroSeat: number;
  review: HandReview;
  heroNet: number;
  heroIsWinner: boolean;
  reachedShowdown: boolean;
  heroWentToShowdown: boolean;
}

/** Snapshot of the active game, stored in localStorage for reload resume. */
export interface SavedSession {
  version: 1;
  savedAt: number;
  opponentCount: number;
  phase: Exclude<Phase, "setup">;
  engineSnapshot: unknown;
  meta: SeatMeta[];
  smallBlindSeat: number | null;
  botSerial: number;
  nameSerial: number;
  sessionId: string;
  recorder: HandRecorderSnapshot;
  lastReview: HandReview | null;
  hintOn?: boolean;
}
