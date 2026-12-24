// Smoke: record history through GameSession + restore at human turn, handComplete and bot turn.
// Uses an in-memory StorageLike + MemoryHistoryStore (no browser APIs required here).
import assert from "node:assert/strict";
import { PokerEngine } from "@pokertools/engine/browser";
import { computeStats } from "../src/core/analytics.ts";
import { GameSession, SAVE_KEY, type StorageLike } from "../src/core/gameSession.ts";
import { MemoryHistoryStore } from "../src/core/handHistory.ts";
import { mulberry32 } from "../src/core/equity.ts";
import type { SessionSnapshot } from "../src/core/types.ts";

class MemoryStorage implements StorageLike {
  map = new Map<string, string>();
  getItem(key: string) { return this.map.get(key) ?? null; }
  setItem(key: string, value: string) { this.map.set(key, value); }
  removeItem(key: string) { this.map.delete(key); }
  clone(): MemoryStorage {
    const copy = new MemoryStorage();
    for (const [k, v] of this.map) copy.map.set(k, v);
    return copy;
  }
}

let engineSeed = 12345;
const engineFactory = (config: { smallBlind: number; bigBlind: number; maxPlayers: number }) =>
  new PokerEngine({ ...config, randomProvider: mulberry32(engineSeed++) });

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

async function waitFor(session: GameSession, pred: (s: SessionSnapshot) => boolean, timeoutMs = 15000): Promise<void> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (pred(session.getSnapshot())) return;
    await sleep(3);
  }
  throw new Error("waitFor timeout");
}

async function playToEnd(session: GameSession, humanFold = true): Promise<void> {
  const start = Date.now();
  while (Date.now() - start < 15000) {
    const s = session.getSnapshot();
    if (s.phase === "handComplete" || s.phase === "gameOver") return;
    if (s.phase === "playing" && s.actingSeat === 0 && s.legal) {
      const intent = humanFold ? { type: "fold" as const } : s.legal.canCheck ? { type: "check" as const } : { type: "call" as const };
      const res = session.submitHumanAction(intent);
      if (!res.ok) throw new Error("human action failed: " + res.error);
    }
    await sleep(3);
  }
  throw new Error("playToEnd timeout");
}

function comparable(s: SessionSnapshot) {
  return {
    phase: s.phase,
    handNumber: s.handNumber,
    street: s.street,
    board: s.board,
    pot: s.pot,
    actingSeat: s.actingSeat,
    dealerSeat: s.dealerSeat,
    smallBlindSeat: s.smallBlindSeat,
    bigBlindSeat: s.bigBlindSeat,
    seats: s.seats.map((x) => ({
      seat: x.seat,
      id: x.id,
      name: x.name,
      styleId: x.styleId,
      stack: x.stack,
      bet: x.betThisStreet,
      status: x.status,
      hole: x.hole,
      isWinner: x.isWinner,
      wonAmount: x.wonAmount,
    })),
    winners: s.winners,
    legal: s.legal,
  };
}

async function main() {
  const storage = new MemoryStorage();
  const history = new MemoryHistoryStore();
  const a = new GameSession({ storage, historyStore: history, engineFactory, rng: mulberry32(7), botDelayMs: 1 });
  a.startGame(3);
  await playToEnd(a);
  await sleep(10);
  let records = await history.list();
  assert.equal(records.length, 1, "first completed hand should be in history");
  assert.equal(records[0].heroNet, records[0].review.seats[0].endingStack - 1000);
  assert.ok(records[0].id.startsWith(records[0].sessionId + ":"));
  const stats = computeStats(records);
  assert.equal(stats.totalHands, 1);
  assert.equal(stats.netChips, records[0].heroNet);
  assert.ok(a.getSnapshot().phase === "handComplete");

  // Start hand 2, wait for a human decision, then "close the page" and restore a fresh instance.
  a.startNextHand();
  await waitFor(a, (s) => s.phase === "playing" && s.actingSeat === 0 && s.legal !== null);
  const savedAtHumanTurn = comparable(a.getSnapshot());
  const handNumberBefore = a.getSnapshot().handNumber;
  const storage2 = storage.clone();
  assert.ok(storage2.getItem(SAVE_KEY)?.includes("engineSnapshot"));
  a.backToSetup();
  assert.equal(storage.getItem(SAVE_KEY), null, "收桌 clears current-save storage");
  assert.equal((await history.list()).length, 1, "收桌 must not clear history");

  const b = new GameSession({ storage: storage2, historyStore: history, engineFactory, rng: mulberry32(8), botDelayMs: 1 });
  assert.equal(b.getSnapshot().phase, "playing");
  assert.deepEqual(comparable(b.getSnapshot()), savedAtHumanTurn, "restored snapshot must match saved state");
  assert.equal(b.getSnapshot().handNumber, handNumberBefore);
  await playToEnd(b);
  await sleep(10);
  records = await history.list();
  assert.equal(records.length, 2, "restored hand finishes and records once");
  assert.equal(new Set(records.map((r) => r.id)).size, 2);

  // Restore at handComplete: result + review must remain accessible, then next hand must still deal.
  assert.ok(b.getSnapshot().phase === "handComplete");
  const storage3 = storage2.clone();
  const beforeReview = JSON.stringify(b.getLastReview());
  const c = new GameSession({ storage: storage3, historyStore: history, engineFactory, rng: mulberry32(9), botDelayMs: 1 });
  assert.equal(c.getSnapshot().phase, "handComplete");
  assert.ok(c.getSnapshot().canReview);
  assert.equal(JSON.stringify(c.getLastReview()), beforeReview, "review survives reload");
  c.startNextHand();
  const afterDeal = c.getSnapshot();
  assert.equal(afterDeal.phase, "playing");
  assert.equal(afterDeal.handNumber, handNumberBefore + 1);
  assert.ok(afterDeal.seats.every((s) => s.stack >= 0));
  await sleep(20); // let a bot timer prove the restored engine can still act/deal
  c.backToSetup();

  // Restore while a bot is to act: copy the save, abandon the old session, let a new one continue.
  const storage4 = new MemoryStorage();
  const d = new GameSession({ storage: storage4, historyStore: history, engineFactory, rng: mulberry32(10), botDelayMs: 60000 });
  d.startGame(2);
  // 3-handed: button is seat 0 and acts first preflop; hero folds -> next actor is a bot with a long timer pending
  const fold = d.submitHumanAction({ type: "fold" });
  assert.ok(fold.ok);
  const botTurn = d.getSnapshot();
  assert.equal(botTurn.phase, "playing");
  assert.notEqual(botTurn.actingSeat, 0);
  const storage5 = storage4.clone();
  d.backToSetup();
  const countBeforeBotRestore = (await history.list()).length;
  const e = new GameSession({ storage: storage5, historyStore: history, engineFactory, rng: mulberry32(11), botDelayMs: 1 });
  assert.equal(e.getSnapshot().phase, "playing");
  assert.notEqual(e.getSnapshot().actingSeat, 0);
  await playToEnd(e);
  await sleep(10);
  assert.equal((await history.list()).length, countBeforeBotRestore + 1, "bot-turn restored hand records once");

  console.log("HISTORY_RESUME_SMOKE_OK", JSON.stringify({
    records: (await history.list()).length,
    latestStats: computeStats(await history.list()),
  }));
}

await main();
