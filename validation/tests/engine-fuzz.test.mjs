import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  ActionType,
  Street,
  PlayerStatus,
  mulberry32,
  createTable,
  chipsInPlay,
  currentBetOf,
  summarizeState,
} from "../lib/engine-kit.mjs";

function legalCandidates(engine) {
  const s = engine.state;
  const seat = s.actionTo;
  if (seat === null) return [];
  const p = s.players[seat];
  const pid = p.id;
  const currentBet = currentBetOf(s);
  const playerBet = s.currentBets.get(seat) ?? 0;
  const maxTotal = playerBet + p.stack;
  const pot = s.pots.reduce((sum, x) => sum + x.amount, 0) +
    [...s.currentBets.values()].reduce((sum, x) => sum + x, 0);
  const out = [];
  const seen = new Set();
  const add = (type, amount, weight) => {
    const action = { type, playerId: pid };
    if (amount !== undefined) action.amount = amount;
    const key = type + ":" + (amount ?? "");
    if (seen.has(key)) return;
    const v = engine.validate(action);
    if (!v.valid) return;
    seen.add(key);
    out.push({ action, weight, label: key });
  };

  add(ActionType.FOLD, undefined, engine.validate({ type: ActionType.CHECK, playerId: pid }).valid ? 2 : 12);
  add(ActionType.CHECK, undefined, 30);
  add(ActionType.CALL, undefined, 38);
  if (currentBet === 0) {
    add(ActionType.BET, Math.min(maxTotal, s.bigBlind), 7);
    const potBet = Math.min(maxTotal, Math.max(s.bigBlind, Math.round(pot * 0.6)));
    add(ActionType.BET, potBet, 8);
    add(ActionType.BET, maxTotal, 7);
  } else if (maxTotal > currentBet) {
    if (s.minRaise <= maxTotal) add(ActionType.RAISE, s.minRaise, 8);
    const potRaise = Math.min(maxTotal, currentBet + Math.max(s.lastRaiseAmount, Math.round(pot * 0.5)));
    add(ActionType.RAISE, potRaise, 6);
    add(ActionType.RAISE, maxTotal, 7);
  }
  return out;
}

function pickWeighted(list, rng) {
  const total = list.reduce((sum, x) => sum + x.weight, 0);
  let r = rng() * total;
  for (const item of list) {
    r -= item.weight;
    if (r < 0) return item;
  }
  return list[list.length - 1];
}

test("random-hand fuzz: no crashes, chips conserved, every hand settles (business rules recorded)", () => {
  const rng = mulberry32(0x5eed2026);
  const stats = {
    sessions: 0,
    hands: 0,
    actions: 0,
    showdownHands: 0,
    foldWins: 0,
    allInHands: 0,
    multiwayAllInHands: 0,
    sidePotHands: 0,
    splitPotHands: 0,
    headsUpHands: 0,
    botReplacements: 0,
    maxActionsInHand: 0,
  };
  const sessionSeeds = [];
  const SESSIONS = 60;
  const HANDS_PER_SESSION_MAX = 12;

  for (let sess = 0; sess < SESSIONS; sess++) {
    stats.sessions++;
    const seed = Math.floor(rng() * 0xffffffff);
    sessionSeeds.push(seed);
    const gameRng = mulberry32(seed);
    const playerCount = 2 + Math.floor(rng() * 5); // 2..6
    const players = [];
    for (let i = 0; i < playerCount; i++) {
      players.push({
        id: `s${sess}-p${i}-v0`,
        name: `p${i}`,
        stack: Math.max(20, Math.floor(gameRng() * 1960) + 40),
      });
    }
    const engine = createTable({ players, rng: gameRng, maxPlayers: playerCount });

    for (let h = 0; h < HANDS_PER_SESSION_MAX; h++) {
      // Replace busted seats (all seats for engine-level fuzz; app ends when human busts).
      let replaced = 0;
      const pre = engine.state;
      for (let seat = 0; seat < playerCount; seat++) {
        const p = pre.players[seat];
        if (p && p.stack === 0) {
          engine.stand(p.id);
          engine.sit(seat, `s${sess}-p${seat}-v${h + 1}`, `p${seat}-v${h + 1}`, 1000);
          replaced++;
          stats.botReplacements++;
        }
      }
      const livePlayers = engine.state.players.filter((p) => p && p.stack > 0).length;
      if (livePlayers < 2) break;

      const startingTotal = engine.state.players.reduce((sum, p) => sum + (p ? p.stack : 0), 0);
      engine.deal();
      stats.hands++;
      if (playerCount === 2) stats.headsUpHands++;
      let s = engine.state;
      let steps = 0;
      let sawAllIn = s.players.some((p) => p?.status === PlayerStatus.ALL_IN);
      const startChips = chipsInPlay(s);
      assert.equal(startChips, startingTotal, `chips after deal (seed ${seed}, hand ${h + 1})`);
      const seenCards = () => {
        const seen = [];
        for (const p of s.players) if (p?.hand) seen.push(...p.hand.filter((c) => c !== null));
        seen.push(...s.board);
        for (const c of s.deck) seen.push(c);
        return seen;
      };

      let guard = 0;
      while (engine.state.winners === null) {
        s = engine.state;
        if (s.actionTo === null) {
          throw new Error(
            `deadlock seed=${seed} hand=${h + 1} stats=${JSON.stringify(stats)} state=${JSON.stringify(summarizeState(s))}`,
          );
        }
        const candidates = legalCandidates(engine);
        assert.ok(candidates.length > 0, `no legal action for seat ${s.actionTo} seed=${seed}`);
        const chosen = pickWeighted(candidates, gameRng);
        engine.act(chosen.action);
        stats.actions++;
        steps++;
        s = engine.state;
        if (guard++ > 500) {
          throw new Error(`hand did not terminate in 500 actions seed=${seed} hand=${h + 1}`);
        }
        if (s.players.some((p) => p?.status === PlayerStatus.ALL_IN)) sawAllIn = true;
        for (const p of s.players) {
          if (!p) continue;
          assert.ok(Number.isInteger(p.stack) && p.stack >= 0, `bad stack seed=${seed}`);
        }
        assert.equal(chipsInPlay(s), startingTotal, `chips conserved after action seed=${seed} hand=${h + 1}`);
        // No duplicate known cards (hole + board + remaining deck).
        const cards = [];
        for (const p of s.players) if (p?.hand) cards.push(...p.hand.filter((c) => typeof c === "string"));
        cards.push(...s.board);
        for (const c of s.deck) cards.push(typeof c === "number" ? `#${c}` : c);
        assert.equal(new Set(cards).size, cards.length, `duplicate card seed=${seed} hand=${h + 1}`);
      }
      s = engine.state;
      stats.maxActionsInHand = Math.max(stats.maxActionsInHand, steps);
      assert.equal(s.street, Street.SHOWDOWN);
      assert.equal(chipsInPlay(s), startingTotal, `chips conserved at settlement seed=${seed}`);
      const sumStacks = s.players.reduce((sum, p) => sum + (p ? p.stack : 0), 0);
      assert.equal(sumStacks, startingTotal, `settlement stacks seed=${seed}`);
      const awarded = s.winners.reduce((sum, w) => sum + w.amount, 0);
      const invested = s.players.reduce((sum, p) => sum + (p ? p.totalInvestedThisHand : 0), 0);
      assert.equal(awarded, invested, `winners equal invested seed=${seed} hand=${h + 1}`);
      assert.ok(s.winners.every((w) => w.amount > 0));
      for (const w of s.winners) {
        const p = s.players[w.seat];
        assert.ok(p && p.status !== PlayerStatus.FOLDED, "winner must be live");
      }
      const foldWin = s.winners.every((w) => w.handRank === "Uncontested" || w.hand === null);
      if (foldWin) stats.foldWins++;
      else stats.showdownHands++;
      if (sawAllIn) stats.allInHands++;
      const allInSeats = s.players.filter((p) => p && p.status === PlayerStatus.ALL_IN).length;
      if (sawAllIn && allInSeats >= 2) stats.multiwayAllInHands++;
      const positiveInvestments = [...new Set(
        s.players
          .filter((p) => p && p.totalInvestedThisHand > 0 && p.status !== PlayerStatus.FOLDED)
          .map((p) => p.totalInvestedThisHand),
      )];
      if (positiveInvestments.length > 1 && !foldWin) stats.sidePotHands++;
      const winnerSeats = new Set(s.winners.map((w) => w.seat));
      if (winnerSeats.size > 1) stats.splitPotHands++;
      stats.totalReplacements = (stats.totalReplacements ?? 0) + replaced;
    }
  }

  const outDir = path.resolve("results");
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, "engine-fuzz-summary.json"), JSON.stringify({ seedSet: "0x5eed2026", stats, sessionSeeds }, null, 2));
  console.log("FUZZ_SUMMARY " + JSON.stringify(stats));

  assert.ok(stats.hands >= 200);
  assert.ok(stats.showdownHands >= 20, "fuzz must exercise real showdowns");
  assert.ok(stats.sidePotHands >= 1, "fuzz must exercise side pots");
  assert.ok(stats.splitPotHands >= 1, "fuzz must exercise split pots");
  assert.ok(stats.allInHands >= 5, "fuzz must exercise all-ins");
  assert.ok(stats.foldWins >= 5, "fuzz must exercise fold wins");
});
