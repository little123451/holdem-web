import { ActionType, PlayerStatus, Street } from "@pokertools/types";
import type { Action, GameState } from "@pokertools/types";
import type { PokerEngine } from "@pokertools/engine/browser";
import { decideBot, type BotObservation, type BotIntent } from "./bot.ts";
import { BOT_NAMES, BOT_PROFILES, pickReplacementStyle, pickStylePool, type BotStyleId } from "./botStyles.ts";
import {
  activeOpponentCount,
  browserEngineFactory,
  currentBet,
  deriveSmallBlindSeat,
  formatAction,
  getLegalView,
  intentToAction,
  lastActionSummary,
  safeValidate,
  totalPot,
  type EngineFactory,
} from "./engineGateway.ts";
import { handLabelFromCards, translateHandRank } from "./handLabels.ts";
import { HandRecorder } from "./handRecorder.ts";
import type {
  HandReview,
  HumanIntent,
  LegalView,
  Phase,
  SeatMeta,
  SeatView,
  SessionSnapshot,
  WinnerView,
} from "./types.ts";

export interface GameSessionOptions {
  rng?: () => number;
  engineFactory?: EngineFactory;
  botDelayMs?: number;
}

type ActionResult = { ok: true } | { ok: false; error: string };

type TimerHandle = ReturnType<typeof setTimeout>;

export class GameSession {
  private phase: Phase = "setup";
  private opponentCount = 3;
  private engine: PokerEngine | null = null;
  private meta = new Map<number, SeatMeta>();
  private recorder = new HandRecorder();
  private lastReview: HandReview | null = null;
  private snapshot: SessionSnapshot = this.emptySnapshot();
  private listeners = new Set<() => void>();
  private epoch = 0;
  private botTimer: TimerHandle | null = null;
  private botSerial = 0;
  private nameSerial = 0;
  private smallBlindSeat: number | null = null;
  private readonly rng: () => number;
  private readonly engineFactory: EngineFactory;
  private readonly botDelayMs: number;

  constructor(options: GameSessionOptions = {}) {
    this.rng = options.rng ?? Math.random;
    this.engineFactory = options.engineFactory ?? browserEngineFactory;
    this.botDelayMs = options.botDelayMs ?? 680;
  }

  getSnapshot = (): SessionSnapshot => this.snapshot;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getLastReview(): HandReview | null {
    return this.lastReview;
  }

  startGame(opponentCount: number): void {
    const count = Math.max(1, Math.min(5, Math.trunc(opponentCount)));
    this.clearBotTimer();
    this.epoch++;
    this.opponentCount = count;
    this.phase = "playing";
    this.lastReview = null;
    this.meta = new Map();
    this.botSerial = 0;
    this.nameSerial = 0;
    this.smallBlindSeat = null;
    this.recorder = new HandRecorder();

    const engine = this.engineFactory({ smallBlind: 10, bigBlind: 20, maxPlayers: count + 1 });
    this.engine = engine;

    const hero: SeatMeta = { seat: 0, id: "hero", name: "你", kind: "human", styleId: null, styleLabel: null };
    this.meta.set(0, hero);
    engine.sit(0, hero.id, hero.name, 1000);

    const styles = pickStylePool(count, this.rng);
    for (let i = 1; i <= count; i++) {
      const meta = this.makeBotMeta(i, styles[i - 1]);
      this.meta.set(i, meta);
      engine.sit(i, meta.id, meta.name, 1000);
    }

    engine.deal();
    this.beginDealtHand();
  }

  /** Only valid from handComplete. Deals the next hand after replacing busted bots. */
  startNextHand(): void {
    if (this.phase !== "handComplete" || !this.engine) return;
    const engine = this.engine;
    this.clearBotTimer();
    this.epoch++;

    for (let seat = 1; seat < engine.state.players.length; seat++) {
      const player = engine.state.players[seat];
      if (player && player.stack === 0) {
        engine.stand(player.id);
        const styleId = pickReplacementStyle(this.rng);
        const meta = this.makeBotMeta(seat, styleId);
        this.meta.set(seat, meta);
        engine.sit(seat, meta.id, meta.name, 1000);
      }
    }

    this.lastReview = null;
    engine.deal();
    this.beginDealtHand();
  }

  /** "重新开始" on game over: fresh table with the same opponent count. */
  restart(): void {
    this.startGame(this.opponentCount);
  }

  backToSetup(): void {
    this.clearBotTimer();
    this.epoch++;
    this.engine = null;
    this.meta = new Map();
    this.lastReview = null;
    this.phase = "setup";
    this.publish();
  }

  submitHumanAction(intent: HumanIntent): ActionResult {
    const engine = this.engine;
    if (!engine || this.phase !== "playing") return { ok: false, error: "现在不能行动" };
    const state = engine.state;
    if (state.winners !== null || state.actionTo !== 0) return { ok: false, error: "还没轮到你" };
    const action = intentToAction(state, 0, intent);
    if (!action) return { ok: false, error: "无效的操作" };
    const check = safeValidate(engine, action);
    if (!check.valid) return { ok: false, error: check.error ?? "这个行动现在不合法" };
    return this.applyAction(0, action, true);
  }

  private makeBotMeta(seat: number, styleId: BotStyleId): SeatMeta {
    const name = BOT_NAMES[this.nameSerial++ % BOT_NAMES.length];
    return {
      seat,
      id: `bot-${++this.botSerial}`,
      name,
      kind: "bot",
      styleId,
      styleLabel: BOT_PROFILES[styleId].label,
    };
  }

  private beginDealtHand(): void {
    const engine = this.engine;
    if (!engine) return;
    this.phase = "playing";
    this.lastReview = null;
    this.smallBlindSeat = deriveSmallBlindSeat(engine.state);
    this.recorder.startHand(engine.state, this.meta, this.smallBlindSeat, engine.state.bigBlindSeat);
    this.publish();
    this.scheduleIfNeeded();
  }

  private scheduleIfNeeded(): void {
    this.clearBotTimer();
    const engine = this.engine;
    if (!engine || this.phase !== "playing") return;
    const state = engine.state;
    if (state.winners !== null || state.actionTo === null || state.actionTo === 0) return;
    const seat = state.actionTo;
    const epoch = this.epoch;
    const delay = this.botDelayMs + Math.floor(this.rng() * 120);
    this.botTimer = setTimeout(() => {
      this.botTimer = null;
      this.runBotTurn(seat, epoch);
    }, delay);
  }

  private runBotTurn(seat: number, epoch: number): void {
    if (epoch !== this.epoch) return;
    const engine = this.engine;
    if (!engine || this.phase !== "playing") return;
    const state = engine.state;
    if (state.winners !== null || state.actionTo !== seat) return;
    const meta = this.meta.get(seat);
    if (!meta?.styleId) return;
    let intent: BotIntent;
    try {
      intent = decideBot(this.buildBotObservation(seat), BOT_PROFILES[meta.styleId], this.rng);
    } catch (err) {
      console.error("bot decision failed", err);
      intent = { type: "check" };
    }
    if (!this.applyIntent(seat, intent, false)) {
      // Safety fallback: check -> call -> fold priority.
      const fallbacks: HumanIntent[] = [{ type: "check" }, { type: "call" }, { type: "fold" }];
      for (const fallback of fallbacks) {
        if (this.applyIntent(seat, fallback, false)) return;
      }
    }
  }

  private buildBotObservation(seat: number): BotObservation {
    const engine = this.engine!;
    const meta = this.meta.get(seat)!;
    // Masked public view: opponents' hole cards are null and the deck is empty.
    const view = engine.view(meta.id);
    const player = view.players[seat]!;
    const hole = (player.hand ?? []).filter((c): c is string => typeof c === "string");
    const bet = currentBet(view);
    const toCall = Math.max(0, bet - player.betThisStreet);
    const maxRaiseTo = player.betThisStreet + player.stack;
    const raiseType = bet === 0 ? ActionType.BET : ActionType.RAISE;
    const canRaise =
      maxRaiseTo > bet &&
      safeValidate(engine, { type: raiseType, playerId: player.id, amount: maxRaiseTo }).valid;
    return {
      hole,
      board: [...view.board],
      street: view.street,
      activeOpponents: activeOpponentCount(view, seat),
      pot: totalPot(view),
      toCall,
      currentBet: bet,
      bigBlind: view.bigBlind,
      legal: {
        canCheck: toCall === 0,
        canRaise,
        minRaiseTo: canRaise ? Math.min(view.minRaise, maxRaiseTo) : null,
        maxRaiseTo: canRaise ? maxRaiseTo : null,
      },
    };
  }

  private applyIntent(seat: number, intent: BotIntent | HumanIntent, isHuman: boolean): boolean {
    const engine = this.engine;
    if (!engine) return false;
    const action = intentToAction(engine.state, seat, intent);
    if (!action) return false;
    if (!safeValidate(engine, action).valid) return false;
    return this.applyAction(seat, action, isHuman).ok;
  }

  private applyAction(actorSeat: number, action: Action, isHuman: boolean): ActionResult {
    const engine = this.engine;
    if (!engine) return { ok: false, error: "牌桌不存在" };
    const pre = engine.state;
    try {
      engine.act(action);
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
    const post = engine.state;
    this.recorder.recordAction(pre, post, actorSeat, isHuman, action);
    if (post.winners !== null) {
      this.finishHand(post);
    } else {
      this.publish();
      this.scheduleIfNeeded();
    }
    return { ok: true };
  }

  private finishHand(finalState: GameState): void {
    this.clearBotTimer();
    this.epoch++;
    this.lastReview = this.recorder.finalize(finalState, this.meta);
    const human = finalState.players[0];
    this.phase = (human?.stack ?? 0) <= 0 ? "gameOver" : "handComplete";
    this.publish();
  }

  private clearBotTimer(): void {
    if (this.botTimer !== null) {
      clearTimeout(this.botTimer);
      this.botTimer = null;
    }
  }

  private publish(): void {
    this.snapshot = this.buildSnapshot();
    for (const listener of [...this.listeners]) listener();
  }

  private emptySnapshot(): SessionSnapshot {
    return {
      phase: "setup",
      opponentCount: this.opponentCount,
      handNumber: 0,
      street: Street.PREFLOP,
      board: [],
      pot: 0,
      seats: [],
      actingSeat: null,
      humanSeat: 0,
      dealerSeat: null,
      smallBlindSeat: null,
      bigBlindSeat: null,
      smallBlind: 10,
      bigBlind: 20,
      winners: [],
      totalWon: 0,
      lastActionText: null,
      toCall: 0,
      callAmount: 0,
      legal: null,
      activeOpponentCount: 0,
      currentHandLabel: null,
      potOdds: null,
      canReview: false,
    };
  }

  private buildSnapshot(): SessionSnapshot {
    const engine = this.engine;
    if (!engine || this.phase === "setup") {
      return this.emptySnapshot();
    }
    const state = engine.state;
    const view = engine.view("hero");
    const inProgress = state.winners === null && this.phase === "playing";
    const winnerTotals = new Map<number, { amount: number; handRank: string | null }>();
    for (const w of state.winners ?? []) {
      const prev = winnerTotals.get(w.seat);
      winnerTotals.set(w.seat, {
        amount: (prev?.amount ?? 0) + w.amount,
        handRank: prev?.handRank ?? translateHandRank(w.handRank),
      });
    }
    const totalWon = [...winnerTotals.values()].reduce((sum, w) => sum + w.amount, 0);
    const actionBySeat = new Map<number, string>();
    for (const rec of state.actionHistory) {
      if (rec.seat === null) continue;
      actionBySeat.set(rec.seat, formatAction(rec.action));
    }

    const seats: SeatView[] = [];
    for (const p of view.players) {
      if (!p) continue;
      const m = this.meta.get(p.seat);
      const hole = p.hand === null ? null : [...p.hand];
      const visibleCards = hole?.filter((c): c is string => typeof c === "string") ?? [];
      const handLabel =
        view.board.length === 5 && visibleCards.length === 2
          ? handLabelFromCards([...visibleCards, ...view.board])
          : null;
      seats.push({
        seat: p.seat,
        id: p.id,
        name: m?.name ?? p.name,
        kind: m?.kind ?? (p.id === "hero" ? "human" : "bot"),
        styleId: m?.styleId ?? null,
        styleLabel: m?.styleLabel ?? null,
        stack: p.stack,
        betThisStreet: p.betThisStreet,
        status: p.status,
        hole,
        isDealer: view.buttonSeat === p.seat,
        isSmallBlind: this.smallBlindSeat === p.seat,
        isBigBlind: view.bigBlindSeat === p.seat,
        isActing: inProgress && state.actionTo === p.seat,
        lastAction: actionBySeat.get(p.seat) ?? null,
        isWinner: winnerTotals.has(p.seat),
        wonAmount: winnerTotals.get(p.seat)?.amount ?? 0,
        handLabel,
      });
    }

    const hero = state.players[0];
    const bet = currentBet(state);
    const toCall = hero ? Math.max(0, bet - hero.betThisStreet) : 0;
    const callAmount = hero ? Math.min(toCall, hero.stack) : 0;
    const potNow = totalPot(state);
    const potAfter = inProgress ? potNow : totalWon;
    const potOdds = inProgress && toCall > 0 ? toCall / (potNow + toCall) : null;
    const legal: LegalView | null = this.phase === "playing" ? getLegalView(engine, state, 0) : null;
    const heroHole = (view.players[0]?.hand ?? []).filter((c): c is string => typeof c === "string");
    const currentHandLabel =
      view.board.length >= 3 && heroHole.length === 2
        ? handLabelFromCards([...heroHole, ...view.board])
        : null;
    const winners: WinnerView[] = [...winnerTotals.entries()].map(([seat, info]) => ({
      seat,
      name: this.meta.get(seat)?.name ?? seats.find((s) => s.seat === seat)?.name ?? "玩家",
      amount: info.amount,
      handRank: info.handRank,
    }));

    return {
      phase: this.phase,
      opponentCount: this.opponentCount,
      handNumber: state.handNumber,
      street: state.street,
      board: [...state.board],
      pot: potAfter,
      seats,
      actingSeat: inProgress ? state.actionTo : null,
      humanSeat: 0,
      dealerSeat: state.buttonSeat,
      smallBlindSeat: this.smallBlindSeat,
      bigBlindSeat: state.bigBlindSeat,
      smallBlind: state.smallBlind,
      bigBlind: state.bigBlind,
      winners,
      totalWon,
      lastActionText: inProgress ? lastActionSummary(state, this.meta) : null,
      toCall,
      callAmount,
      legal,
      activeOpponentCount: activeOpponentCount(state, 0),
      currentHandLabel,
      potOdds,
      canReview: this.lastReview !== null,
    };
  }
}
