import test from "node:test";
import assert from "node:assert/strict";
import {
  ActionType,
  Street,
  createScriptedTable,
  createTable,
  mulberry32,
  act,
  summarizeState,
} from "../lib/engine-kit.mjs";

const AA = ["As", "Ah"];
const KK = ["Ks", "Kh"];
const QQ = ["Qs", "Qh"];
const LOW_BOARD = ["2c", "7d", "9h", "Jc", "3s"];

test("three-way all-in: main pot to shortest stack, side pot to second best", () => {
  const engine = createScriptedTable({
    players: [
      { id: "p0", stack: 100 },
      { id: "p1", stack: 300 },
      { id: "p2", stack: 500 },
    ],
    holesBySeat: { 0: AA, 1: KK, 2: QQ },
    board: LOW_BOARD,
  });

  let s = engine.state;
  assert.equal(s.buttonSeat, 0);
  assert.equal(s.players[1].betThisStreet, 10); // SB
  assert.equal(s.players[2].betThisStreet, 20); // BB
  assert.equal(s.actionTo, 0);

  act(engine, 0, ActionType.RAISE, 100);
  assert.equal(engine.state.actionTo, 1);
  act(engine, 1, ActionType.RAISE, 300);
  assert.equal(engine.state.actionTo, 2);
  act(engine, 2, ActionType.CALL);

  s = engine.state;
  assert.equal(s.street, Street.SHOWDOWN);
  assert.deepEqual(s.board, LOW_BOARD);
  assert.equal(s.actionTo, null);
  assert.equal(s.players[0].stack, 300, "short stack wins main pot 300");
  assert.equal(s.players[1].stack, 400, "second best wins side pot 400");
  assert.equal(s.players[2].stack, 200);
  assert.equal(
    s.winners.reduce((sum, w) => sum + w.amount, 0),
    700,
  );
  const winsBySeat = Object.fromEntries(s.winners.map((w) => [w.seat, w.amount]));
  assert.deepEqual(winsBySeat, { 0: 300, 1: 400 });
  assert.equal(
    s.players.reduce((sum, p) => sum + p.stack, 0),
    900,
    "chips conserved",
  );
});

test("folded player's chips stay in pot; side pot excludes the short all-in", () => {
  const engine = createScriptedTable({
    players: [
      { id: "p0", stack: 100 },
      { id: "p1", stack: 300 },
      { id: "p2", stack: 500 },
      { id: "p3", stack: 1000 },
    ],
    holesBySeat: { 0: AA, 1: KK, 2: QQ, 3: ["7c", "2d"] },
    board: LOW_BOARD,
  });

  let s = engine.state;
  assert.equal(s.buttonSeat, 0);
  assert.equal(s.actionTo, 3, "UTG acts first 4-handed");

  act(engine, 3, ActionType.CALL); // limps, then folds later
  act(engine, 0, ActionType.RAISE, 100);
  act(engine, 1, ActionType.RAISE, 300);
  act(engine, 2, ActionType.CALL);
  s = engine.state;
  assert.equal(s.actionTo, 3, "action returns to the limper facing 280 more");
  assert.equal(s.players[3].totalInvestedThisHand, 20);
  assert.equal(s.players[3].stack, 980);

  act(engine, 3, ActionType.FOLD);
  s = engine.state;
  assert.equal(s.street, Street.SHOWDOWN);
  assert.deepEqual(s.board, LOW_BOARD);

  // Contributions: p3 20 (folded), p0 100, p1 300, p2 300 = 720.
  // Main pot 320 (p3's 20 included; p0, p1, p2 eligible) -> p0 with AA.
  // Side pot 400 (p1, p2 only) -> p1 with KK.
  const winsBySeat = Object.fromEntries(s.winners.map((w) => [w.seat, w.amount]));
  assert.deepEqual(winsBySeat, { 0: 320, 1: 400 });
  assert.equal(s.players[0].stack, 320);
  assert.equal(s.players[1].stack, 400);
  assert.equal(s.players[2].stack, 200);
  assert.equal(s.players[3].stack, 980);
  assert.equal(
    s.players.reduce((sum, p) => sum + p.stack, 0),
    1900,
    "chips conserved incl. folded contribution",
  );
});

test("short all-in raise does not reopen betting for a player who already acted", () => {
  const engine = createScriptedTable({
    players: [
      { id: "p0", stack: 1000 },
      { id: "p1", stack: 1000 },
      { id: "p2", stack: 190 },
    ],
    holesBySeat: { 0: ["As", "Kd"], 1: ["Qh", "Jd"], 2: ["Td", "9c"] },
    board: LOW_BOARD,
  });

  // Preflop: button calls, SB completes, BB checks (BB has 170 behind).
  act(engine, 0, ActionType.CALL);
  act(engine, 1, ActionType.CALL);
  act(engine, 2, ActionType.CHECK);
  let s = engine.state;
  assert.equal(s.street, Street.FLOP);
  assert.equal(s.actionTo, 1, "SB/left of button acts first postflop");
  assert.equal(s.players[2].stack, 170);

  act(engine, 1, ActionType.BET, 100);
  s = engine.state;
  assert.equal(s.actionTo, 2);
  assert.equal(s.minRaise, 200, "min raise-to after a 100 opening bet");

  // Short all-in raise to 170: 70 more than the 100 bet, less than a full raise.
  act(engine, 2, ActionType.RAISE, 170);
  s = engine.state;
  assert.equal(s.actionTo, 0);
  assert.equal(s.players[2].status, "ALL_IN");

  // p0 has not acted on this street: still allowed to raise (to 270 minimum).
  const p0 = s.players[0].id;
  assert.equal(engine.validate({ type: ActionType.RAISE, playerId: p0, amount: 270 }).valid, true);
  assert.equal(engine.validate({ type: ActionType.RAISE, playerId: p0, amount: 200 }).valid, false);

  act(engine, 0, ActionType.CALL); // calls 170 total
  s = engine.state;
  assert.equal(s.actionTo, 1);

  const p1 = s.players[1].id;
  const reraise = engine.validate({ type: ActionType.RAISE, playerId: p1, amount: 270 });
  assert.equal(reraise.valid, false, "p1 already acted; short all-in did not reopen");
  assert.equal(reraise.code, "CANNOT_RERAISE");
  assert.equal(engine.validate({ type: ActionType.CHECK, playerId: p1 }).valid, false);
  assert.equal(engine.validate({ type: ActionType.CALL, playerId: p1 }).valid, true);

  act(engine, 1, ActionType.CALL); // 70 more, matches 170
  s = engine.state;
  assert.equal(s.street, Street.TURN);
  assert.equal(s.actionTo, 1, "seat 2 is all-in and skipped");
  act(engine, 1, ActionType.CHECK);
  act(engine, 0, ActionType.CHECK);
  assert.equal(engine.state.street, Street.RIVER);
  act(engine, 1, ActionType.CHECK);
  act(engine, 0, ActionType.CHECK);
  s = engine.state;
  assert.equal(s.street, Street.SHOWDOWN);
  assert.equal(s.winners.reduce((sum, w) => sum + w.amount, 0), 570);
  assert.equal(
    s.players.reduce((sum, p) => sum + p.stack, 0),
    2190,
    "chips conserved",
  );
});

test("split pot odd chip goes to the first winner left of the button", () => {
  const engine = createScriptedTable({
    players: [
      { id: "p0", stack: 1000 },
      { id: "p1", stack: 1000 },
      { id: "p2", stack: 21 },
    ],
    holesBySeat: { 0: ["As", "4c"], 1: ["Ad", "4d"], 2: ["Ks", "Qs"] },
    board: ["Ah", "Kd", "9c", "7s", "2d"],
  });

  // All three see the flop for 20 each.
  act(engine, 0, ActionType.CALL);
  act(engine, 1, ActionType.CALL);
  act(engine, 2, ActionType.CHECK);
  let s = engine.state;
  assert.equal(s.street, Street.FLOP);
  assert.deepEqual(s.board, ["Ah", "Kd", "9c"]);
  assert.equal(s.actionTo, 1);
  assert.equal(s.players[2].stack, 1);

  // Short stack puts last chip in; the other two call. Board plays for a tie
  // between p0 and p1; p2 loses with a pair of kings.
  act(engine, 1, ActionType.CHECK);
  act(engine, 2, ActionType.BET, 1);
  act(engine, 0, ActionType.CALL);
  act(engine, 1, ActionType.CALL);
  s = engine.state;
  assert.equal(s.street, Street.TURN);
  assert.equal(s.actionTo, 1);
  act(engine, 1, ActionType.CHECK);
  act(engine, 0, ActionType.CHECK);
  assert.equal(engine.state.street, Street.RIVER);
  act(engine, 1, ActionType.CHECK);
  act(engine, 0, ActionType.CHECK);
  s = engine.state;

  assert.equal(s.street, Street.SHOWDOWN);
  const winsBySeat = Object.fromEntries(s.winners.map((w) => [w.seat, w.amount]));
  // Pot = 63. Button is seat 0; first seat left of button is seat 1.
  assert.deepEqual(winsBySeat, { 1: 32, 0: 31 });
  assert.equal(s.players[0].stack, 1010);
  assert.equal(s.players[1].stack, 1011);
  assert.equal(s.players[2].stack, 0);
  assert.equal(
    s.players.reduce((sum, p) => sum + p.stack, 0),
    2021,
    "chips conserved",
  );
});

test("uncalled part of a raise is returned before settlement", () => {
  const engine = createScriptedTable({
    players: [
      { id: "p0", stack: 1000 },
      { id: "p1", stack: 1000 },
      { id: "p2", stack: 100 },
    ],
    holesBySeat: { 0: AA, 1: ["7c", "2d"], 2: KK },
    board: LOW_BOARD,
  });

  act(engine, 0, ActionType.RAISE, 500);
  act(engine, 1, ActionType.FOLD);
  act(engine, 2, ActionType.CALL); // only 80 more; all-in for 100 total
  const s = engine.state;

  assert.equal(s.street, Street.SHOWDOWN);
  assert.equal(s.players[0].stack, 1110);
  assert.equal(s.players[1].stack, 990);
  assert.equal(s.players[2].stack, 0);
  assert.equal(s.winners.length, 1);
  assert.equal(s.winners[0].seat, 0);
  assert.equal(s.winners[0].amount, 210, "pot = 100 + 100 + folded SB 10");
  const returned = s.actionHistory.filter((r) => r.action.type === ActionType.UNCALLED_BET_RETURNED);
  assert.equal(returned.length, 1);
  assert.equal(returned[0].action.amount, 400);
  assert.equal(s.players.reduce((sum, p) => sum + p.stack, 0), 2100);
});

test("heads-up: button is SB and acts first preflop, BB acts first postflop; button alternates", () => {
  const engine = createTable({
    players: [
      { id: "hero", stack: 1000 },
      { id: "villain", stack: 1000 },
    ],
    rng: mulberry32(7),
  });

  engine.deal();
  let s = engine.state;
  assert.equal(s.buttonSeat, 0);
  assert.equal(s.players[0].betThisStreet, 10, "button posts SB heads-up");
  assert.equal(s.players[1].betThisStreet, 20);
  assert.equal(s.actionTo, 0, "button acts first preflop heads-up");

  act(engine, 0, ActionType.CALL);
  assert.equal(engine.state.actionTo, 1, "BB gets the option");
  act(engine, 1, ActionType.CHECK);
  s = engine.state;
  assert.equal(s.street, Street.FLOP);
  assert.equal(s.actionTo, 1, "BB acts first postflop heads-up");
  act(engine, 1, ActionType.FOLD);
  s = engine.state;
  assert.equal(s.street, Street.SHOWDOWN);
  assert.equal(s.winners[0].seat, 0);

  engine.deal();
  s = engine.state;
  assert.equal(s.buttonSeat, 1, "previous BB becomes button/SB");
  assert.equal(s.players[1].betThisStreet, 10);
  assert.equal(s.players[0].betThisStreet, 20);
  assert.equal(s.actionTo, 1, "new button acts first preflop");
  act(engine, 1, ActionType.CALL);
  act(engine, 0, ActionType.CHECK);
  s = engine.state;
  assert.equal(s.street, Street.FLOP);
  assert.equal(s.actionTo, 0, "BB acts first postflop");
  act(engine, 0, ActionType.FOLD);

  engine.deal();
  assert.equal(engine.state.buttonSeat, 0, "button alternates back");
});

test("player view hides opponents' hole cards and the deck; full state retains them", () => {
  const engine = createTable({
    players: [
      { id: "human", stack: 1000 },
      { id: "bot-1", stack: 1000 },
      { id: "bot-2", stack: 1000 },
    ],
    rng: mulberry32(42),
  });
  engine.deal();
  const view = engine.view("human");
  const full = engine.state;
  assert.deepEqual(view.players[0].hand, full.players[0].hand);
  assert.equal(view.players[1].hand, null);
  assert.equal(view.players[2].hand, null);
  assert.deepEqual(view.deck, []);
  assert.equal(view.previousStates.length, 0);
  assert.equal(view.viewingPlayerId, "human");

  const spectator = engine.view();
  assert.equal(spectator.players[0].hand, null);
  assert.equal(spectator.players[1].hand, null);
  assert.equal(spectator.players[2].hand, null);

  // Full (local, unmasked) state is what a post-hand review can use.
  assert.equal(full.players[1].hand.length, 2);
  assert.equal(full.players[2].hand.length, 2);
});

test("busted bot can be stood and replaced in the same seat at the next hand", () => {
  const engine = createScriptedTable({
    players: [
      { id: "human", stack: 1000 },
      { id: "bot-a", stack: 30 },
      { id: "bot-b", stack: 1000 },
    ],
    holesBySeat: { 0: AA, 1: KK, 2: QQ },
    board: LOW_BOARD,
  });

  // Preflop: human calls 20; short SB shoves 30 total; others call; no more bets.
  act(engine, 0, ActionType.CALL);
  act(engine, 1, ActionType.RAISE, 30);
  act(engine, 2, ActionType.CALL);
  act(engine, 0, ActionType.CALL);
  let s = engine.state;
  assert.equal(s.street, Street.FLOP, "all-in runout starts after matched bets");
  assert.equal(s.players[1].status, "ALL_IN");
  assert.equal(s.players[1].stack, 0);
  while (engine.state.street !== Street.SHOWDOWN) {
    const seat = engine.state.actionTo;
    assert.notEqual(seat, null);
    act(engine, seat, ActionType.CHECK);
  }
  s = engine.state;
  assert.equal(s.players[1].stack, 0, "bot-a busted");
  assert.equal(s.players[0].stack, 1060);
  assert.equal(s.players[2].stack, 970);
  assert.equal(s.winners.length, 1);
  assert.equal(s.winners[0].seat, 0);
  assert.equal(s.winners[0].amount, 90);

  engine.stand("bot-a");
  assert.equal(engine.state.players[1], null);
  engine.sit(1, "bot-c", "bot-c", 1000);

  // The scripted RNG has no more planned draws; it returns 0.5, which is fine
  // for this smoke-level assertion that the next hand can be dealt.
  engine.deal();
  s = engine.state;
  assert.equal(s.handNumber, 2);
  assert.equal(s.players[1].id, "bot-c");
  assert.equal(s.players[1].stack, 1000);
  assert.equal(s.players[1].hand.length, 2);
  for (const seat of [0, 1, 2]) {
    assert.equal(s.players[seat].hand.length, 2);
    assert.equal(s.players[seat].status, "ACTIVE");
  }
  assert.equal(s.players.filter(Boolean).length, 3);
  assert.equal(s.actionTo !== null, true);
  console.log("busted-bot-replaced ->", JSON.stringify(summarizeState(s).players));
});
