import { Street, PlayerStatus, ActionType } from "@pokertools/types";
import type { Action, GameState } from "@pokertools/types";
import {
  activeOpponentCount,
  currentBet,
  formatAction,
  totalPot,
} from "./engineGateway.ts";
import { handLabelFromCards } from "./handLabels.ts";
import type {
  HandReview,
  HandRecorderSnapshot,
  HeroDecision,
  ReviewAction,
  ReviewActionKind,
  ReviewSeat,
  SeatMeta,
  StreetBlock,
} from "./types.ts";

function reviewKindOf(action: Action): { kind: ReviewActionKind; amount?: number } {
  const amount = "amount" in action && typeof action.amount === "number" ? action.amount : undefined;
  switch (action.type) {
    case ActionType.FOLD:
      return { kind: "fold" };
    case ActionType.CHECK:
      return { kind: "check" };
    case ActionType.CALL:
      return { kind: "call", amount };
    case ActionType.BET:
      return { kind: "bet", amount };
    case ActionType.RAISE:
      return { kind: "raise", amount };
    default:
      return { kind: "check" };
  }
}

/**
 * Records one hand for the optional after-hand review. It is the only place that
 * freezes complete hole cards; GameSession calls finalize only after winners exist.
 */
export class HandRecorder {
  private meta = new Map<number, SeatMeta>();
  private seatOrder: number[] = [];
  private startingStacks = new Map<number, number>();
  private actionsByStreet = new Map<Street, ReviewAction[]>();
  private heroDecisions: HeroDecision[] = [];
  private nextSeq = 1;
  private handId = "";
  private handNumber = 0;
  private buttonSeat: number | null = null;
  private smallBlindSeat: number | null = null;
  private bigBlindSeat: number | null = null;
  private smallBlind = 10;
  private bigBlind = 20;
  private heroSeat = 0;

  startHand(state: GameState, meta: ReadonlyMap<number, SeatMeta>, sbSeat: number | null, bbSeat: number | null): void {
    this.meta = new Map(meta);
    this.actionsByStreet = new Map();
    this.heroDecisions = [];
    this.startingStacks = new Map();
    this.nextSeq = 1;
    this.handId = state.handId;
    this.handNumber = state.handNumber;
    this.buttonSeat = state.buttonSeat;
    this.smallBlindSeat = sbSeat;
    this.bigBlindSeat = bbSeat ?? state.bigBlindSeat;
    this.smallBlind = state.smallBlind;
    this.bigBlind = state.bigBlind;
    this.heroSeat = [...meta.values()].find((m) => m.kind === "human")?.seat ?? 0;

    this.seatOrder = state.players.filter((p) => p !== null).map((p) => p!.seat).sort((a, b) => a - b);
    for (const seat of this.seatOrder) {
      const p = state.players[seat]!;
      // At deal, stack + posted blind = stack at the start of the hand.
      this.startingStacks.set(seat, p.stack + p.betThisStreet);
    }

    const sbAmount = sbSeat !== null ? (state.currentBets.get(sbSeat) ?? 0) : 0;
    const bbAmount = bbSeat !== null ? (state.currentBets.get(bbSeat) ?? 0) : 0;
    if (sbSeat !== null && sbAmount > 0) {
      this.pushAction(Street.PREFLOP, sbSeat, "小盲 " + sbAmount, sbAmount, "blind", sbAmount);
    }
    if (bbSeat !== null && bbAmount > 0) {
      this.pushAction(Street.PREFLOP, bbSeat, "大盲 " + bbAmount, totalPot(state), "blind", bbAmount);
    }
  }

  /** Call after engine.act(); pre/post are the states immediately around the action. */
  recordAction(pre: GameState, post: GameState, actorSeat: number, isHuman: boolean, action: Action): void {
    // Engine may append extra settlement records after the action (e.g. an uncalled-bet
    // return on a fold that ends the hand). Pick the action record that actually
    // corresponds to this act, not necessarily the last record in the history.
    const freshRecords = post.actionHistory.slice(pre.actionHistory.length);
    const record =
      freshRecords.find((r) => r.seat === actorSeat && r.action.type === action.type) ??
      freshRecords[0];
    if (!record) return;
    const normalizedAction = record.action;
    const text = formatAction(normalizedAction, pre, post, actorSeat);
    const seq = this.nextSeq++;
    const meta = this.meta.get(actorSeat);
    const actorName = meta?.name ?? "玩家";
    const investedBefore = pre.players[actorSeat]?.totalInvestedThisHand ?? 0;
    const investedAfter = post.players[actorSeat]?.totalInvestedThisHand ?? investedBefore;
    const potAfter = Math.max(0, totalPot(pre) + (investedAfter - investedBefore));
    const normalized = reviewKindOf(normalizedAction);
    const reviewAction: ReviewAction = {
      seq,
      street: pre.street,
      actorSeat,
      actorName,
      text,
      potAfter,
      decisionSeq: isHuman ? seq : undefined,
      kind: normalized.kind,
      amount: normalized.amount,
    };
    this.pushActionObject(pre.street, reviewAction);

    if (isHuman) {
      const holePlayer = pre.players[actorSeat];
      const hole = (holePlayer?.hand ?? []).filter((c): c is string => typeof c === "string");
      const potBefore = totalPot(pre);
      const bet = currentBet(pre);
      const toCall = Math.max(0, bet - (holePlayer?.betThisStreet ?? 0));
      const potOdds = toCall > 0 ? toCall / (potBefore + toCall) : null;
      const activeOpponentSeats: number[] = [];
      const activeOpponentHands: string[][] = [];
      for (const p of pre.players) {
        if (!p || p.seat === actorSeat) continue;
        if (p.status === PlayerStatus.ACTIVE || p.status === PlayerStatus.ALL_IN) {
          activeOpponentSeats.push(p.seat);
          activeOpponentHands.push((p.hand ?? []).filter((c): c is string => typeof c === "string"));
        }
      }
      this.heroDecisions.push({
        seq,
        street: pre.street,
        board: [...pre.board],
        hole,
        potBefore,
        toCall,
        activeOpponents: activeOpponentCount(pre, actorSeat),
        activeOpponentSeats,
        activeOpponentHands,
        potOdds,
        actionText: text,
      });
    }
  }

  finalize(finalState: GameState, meta: ReadonlyMap<number, SeatMeta>): HandReview {
    const winnerAmounts = new Map<number, number>();
    for (const w of finalState.winners ?? []) {
      winnerAmounts.set(w.seat, (winnerAmounts.get(w.seat) ?? 0) + w.amount);
    }
    const totalWon = [...winnerAmounts.values()].reduce((sum, n) => sum + n, 0);
    const seats: ReviewSeat[] = [];
    for (const seat of this.seatOrder) {
      const p = finalState.players[seat];
      if (!p) continue;
      const m = meta.get(seat) ?? this.meta.get(seat);
      const hole = (p.hand ?? []).filter((c): c is string => typeof c === "string");
      seats.push({
        seat,
        name: m?.name ?? p.name,
        kind: m?.kind ?? "bot",
        styleLabel: m?.styleLabel ?? null,
        hole,
        startingStack: this.startingStacks.get(seat) ?? p.stack,
        endingStack: p.stack,
        folded: p.status === PlayerStatus.FOLDED,
        isWinner: winnerAmounts.has(seat),
        wonAmount: winnerAmounts.get(seat) ?? 0,
        handLabel:
          finalState.board.length === 5 && hole.length === 2
            ? handLabelFromCards([...hole, ...finalState.board])
            : null,
      });
    }

    const board = [...finalState.board];
    const boardFor = (street: Street): string[] => {
      switch (street) {
        case Street.FLOP:
          return board.slice(0, 3);
        case Street.TURN:
          return board.slice(0, 4);
        case Street.RIVER:
          return board.slice(0, 5);
        default:
          return [];
      }
    };
    const reached: Street[] = [Street.PREFLOP];
    if (board.length >= 3) reached.push(Street.FLOP);
    if (board.length >= 4) reached.push(Street.TURN);
    if (board.length >= 5) reached.push(Street.RIVER);
    const streets: StreetBlock[] = reached.map((street) => ({
      street,
      board: boardFor(street),
      actions: this.actionsByStreet.get(street) ?? [],
    }));

    const winners = [...winnerAmounts.entries()]
      .map(([seat, amount]) => {
        const s = seats.find((x) => x.seat === seat);
        return { seat, name: s?.name ?? "玩家", amount, handLabel: s?.handLabel ?? null };
      })
      .sort((a, b) => b.amount - a.amount);

    return {
      handId: this.handId,
      handNumber: this.handNumber,
      buttonSeat: this.buttonSeat,
      smallBlindSeat: this.smallBlindSeat,
      bigBlindSeat: this.bigBlindSeat,
      smallBlind: this.smallBlind,
      bigBlind: this.bigBlind,
      board,
      totalPot: totalWon,
      seats,
      streets,
      heroSeat: this.heroSeat,
      heroDecisions: this.heroDecisions,
      winners,
    };
  }

  /** JSON-safe snapshot used by the reload-resume save file. */
  toSnapshot(): HandRecorderSnapshot {
    return {
      meta: [...this.meta.values()].map((m) => ({ ...m })),
      seatOrder: [...this.seatOrder],
      startingStacks: [...this.startingStacks.entries()],
      actionsByStreet: [...this.actionsByStreet.entries()].map(
        ([street, actions]) => [street, actions.map((a) => ({ ...a }))] as [Street, ReviewAction[]],
      ),
      heroDecisions: this.heroDecisions.map((d) => ({
        ...d,
        board: [...d.board],
        hole: [...d.hole],
        activeOpponentSeats: [...d.activeOpponentSeats],
        activeOpponentHands: d.activeOpponentHands.map((h) => [...h]),
      })),
      nextSeq: this.nextSeq,
      handId: this.handId,
      handNumber: this.handNumber,
      buttonSeat: this.buttonSeat,
      smallBlindSeat: this.smallBlindSeat,
      bigBlindSeat: this.bigBlindSeat,
      smallBlind: this.smallBlind,
      bigBlind: this.bigBlind,
      heroSeat: this.heroSeat,
    };
  }

  static fromSnapshot(snap: HandRecorderSnapshot): HandRecorder {
    const recorder = new HandRecorder();
    recorder.meta = new Map(snap.meta.map((m) => [m.seat, { ...m }]));
    recorder.seatOrder = [...snap.seatOrder];
    recorder.startingStacks = new Map(snap.startingStacks);
    recorder.actionsByStreet = new Map(
      snap.actionsByStreet.map(([street, actions]) => [street, actions.map((a) => ({ ...a }))]),
    );
    recorder.heroDecisions = snap.heroDecisions.map((d) => ({
      ...d,
      board: [...d.board],
      hole: [...d.hole],
      activeOpponentSeats: [...(d.activeOpponentSeats ?? [])],
      activeOpponentHands: (d.activeOpponentHands ?? []).map((h) => [...h]),
    }));
    recorder.nextSeq = snap.nextSeq;
    recorder.handId = snap.handId;
    recorder.handNumber = snap.handNumber;
    recorder.buttonSeat = snap.buttonSeat;
    recorder.smallBlindSeat = snap.smallBlindSeat;
    recorder.bigBlindSeat = snap.bigBlindSeat;
    recorder.smallBlind = snap.smallBlind;
    recorder.bigBlind = snap.bigBlind;
    recorder.heroSeat = snap.heroSeat;
    return recorder;
  }

  private pushAction(
    street: Street,
    actorSeat: number,
    text: string,
    potAfter: number,
    kind: ReviewActionKind,
    amount?: number,
  ): void {
    const meta = this.meta.get(actorSeat);
    const seq = this.nextSeq++;
    this.pushActionObject(street, {
      seq,
      street,
      actorSeat,
      actorName: meta?.name ?? "玩家",
      text,
      potAfter,
      kind,
      amount,
    });
  }

  private pushActionObject(street: Street, action: ReviewAction): void {
    const list = this.actionsByStreet.get(street) ?? [];
    list.push(action);
    this.actionsByStreet.set(street, list);
  }
}
