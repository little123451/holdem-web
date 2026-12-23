// Pre-implementation validation helpers. NOT product code.
import { PokerEngine, ActionType, Street, PlayerStatus } from "@pokertools/engine";
import { getCardCode } from "@pokertools/evaluator";

export { PokerEngine, ActionType, Street, PlayerStatus };

/** Deterministic PRNG (mulberry32) used only by spikes/tests. */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Build a scripted RNG that forces the engine's Fisher-Yates shuffle to
 * produce exactly `finalDeck` (array of 0..51 card codes).
 */
export function scriptedRngForDeck(finalDeck) {
  const arr = Array.from({ length: 52 }, (_, i) => i);
  const draws = [];
  for (let i = 51; i > 0; i--) {
    const want = finalDeck[i];
    const p = arr.indexOf(want, 0); // search below i
    const pos = arr.slice(0, i + 1).indexOf(want);
    if (pos < 0) throw new Error("scripted deck is not a permutation");
    draws.push((pos + 0.5) / (i + 1));
    [arr[i], arr[pos]] = [arr[pos], arr[i]];
  }
  if (arr.some((v, i) => v !== finalDeck[i])) throw new Error("failed to solve shuffle");
  let k = 0;
  return () => (k < draws.length ? draws[k++] : 0.5);
}

function assertUnique(cards) {
  if (new Set(cards).size !== cards.length) throw new Error("duplicate cards in forced deck");
}

/**
 * Create a 52-card deck where the first 2N cards map to the given hole cards
 * and the board appears at the engine's burn-and-deal positions.
 *
 * @param {number[]} seatOrder ascending occupied seat numbers
 * @param {Record<number, [string,string]>} holesBySeat
 * @param {string[]} board up to five cards
 */
export function buildForcedDeck(seatOrder, holesBySeat, board = []) {
  const n = seatOrder.length;
  const deck = new Array(52).fill(null);
  const used = [];
  for (let j = 0; j < n; j++) {
    const seat = seatOrder[j];
    const hole = holesBySeat[seat];
    if (!hole) throw new Error(`missing hole cards for seat ${seat}`);
    const c0 = getCardCode(hole[0]);
    const c1 = getCardCode(hole[1]);
    deck[j] = c0;
    deck[n + j] = c1;
    used.push(c0, c1);
  }
  let pos = 2 * n;
  const boardPositions = [];
  for (const count of [3, 1, 1]) {
    pos += 1; // burn
    for (let i = 0; i < count; i++) boardPositions.push(pos++);
  }
  for (let i = 0; i < board.length; i++) {
    const code = getCardCode(board[i]);
    deck[boardPositions[i]] = code;
    used.push(code);
  }
  assertUnique(used);
  const usedSet = new Set(used);
  const rest = [];
  for (let c = 0; c < 52; c++) if (!usedSet.has(c)) rest.push(c);
  let r = 0;
  for (let i = 0; i < 52; i++) if (deck[i] === null) deck[i] = rest[r++];
  assertUnique(deck);
  return deck;
}

export function createTable({ players, smallBlind = 10, bigBlind = 20, maxPlayers, rng }) {
  const engine = new PokerEngine({
    smallBlind,
    bigBlind,
    maxPlayers: maxPlayers ?? players.length,
    randomProvider: rng,
  });
  for (let i = 0; i < players.length; i++) {
    const p = players[i];
    engine.sit(p.seat ?? i, p.id, p.name ?? p.id, p.stack);
  }
  return engine;
}

/** Create a table whose first hand uses a fully scripted deck. */
export function createScriptedTable({ players, holesBySeat, board, smallBlind = 10, bigBlind = 20 }) {
  const seatOrder = players.map((p, i) => p.seat ?? i).sort((a, b) => a - b);
  const finalDeck = buildForcedDeck(seatOrder, holesBySeat, board);
  const engine = createTable({
    players,
    smallBlind,
    bigBlind,
    maxPlayers: players.length,
    rng: scriptedRngForDeck(finalDeck),
  });
  engine.deal();
  return engine;
}

export function playerIdAt(engine, seat) {
  const p = engine.state.players[seat];
  if (!p) throw new Error(`no player at seat ${seat}`);
  return p.id;
}

export function act(engine, seat, type, amount) {
  const action = { type, playerId: playerIdAt(engine, seat) };
  if (amount !== undefined) action.amount = amount;
  return engine.act(action);
}

export function tryValidate(engine, action) {
  try {
    const r = engine.validate(action);
    return r;
  } catch (err) {
    return { valid: false, thrown: `${err.name}: ${err.message}`, code: err.code };
  }
}

/** Total chips in play during/after a hand (stacks + street bets + pots). */
export function chipsInPlay(state) {
  let total = 0;
  for (const p of state.players) if (p) total += p.stack;
  for (const b of state.currentBets.values()) total += b;
  for (const pot of state.pots) total += pot.amount;
  return total;
}

export function currentBetOf(state) {
  let max = 0;
  for (const b of state.currentBets.values()) max = Math.max(max, b);
  return max;
}

export function summarizeState(state) {
  return {
    handNumber: state.handNumber,
    street: state.street,
    board: state.board,
    buttonSeat: state.buttonSeat,
    actionTo: state.actionTo,
    winners: state.winners,
    players: state.players
      .filter(Boolean)
      .map((p) => ({
        seat: p.seat,
        id: p.id,
        stack: p.stack,
        status: p.status,
        hand: p.hand,
        bet: p.betThisStreet,
        invested: p.totalInvestedThisHand,
      })),
    pots: state.pots,
  };
}
