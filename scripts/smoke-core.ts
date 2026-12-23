// Lightweight end-to-end smoke of the core session (no browser). Played a few hands,
// checking that the hand can settle, review exists, and chips are conserved.
import { GameSession } from "../src/core/gameSession.ts";
import { mulberry32 } from "../src/core/equity.ts";
import type { HumanIntent } from "../src/core/types.ts";

const session = new GameSession({ rng: mulberry32(20261223), botDelayMs: 1 });
session.startGame(3);

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
const run = async () => {
  let hands = 0;
  while (hands < 6) {
    // Auto-play the human until the hand settles. Use a simple call/check strategy.
    for (let guard = 0; guard < 500; guard++) {
      const s = session.getSnapshot();
      if (s.phase === "handComplete" || s.phase === "gameOver") break;
      if (s.phase === "playing" && s.actingSeat === 0 && s.legal) {
        const intent: HumanIntent = s.legal.canCheck ? { type: "check" } : { type: "call" };
        const r = session.submitHumanAction(intent);
        if (!r.ok) throw new Error("human auto action failed: " + r.error);
      }
      await sleep(2);
    }
    const s = session.getSnapshot();
    if (s.phase !== "handComplete" && s.phase !== "gameOver") throw new Error("hand did not settle");
    const review = session.getLastReview();
    if (!review) throw new Error("review missing after settle");
    const startSum = review.seats.reduce((n, x) => n + x.startingStack, 0);
    const endSum = review.seats.reduce((n, x) => n + x.endingStack, 0);
    if (startSum !== endSum) throw new Error(`chips not conserved: ${startSum} -> ${endSum}`);
    if (review.totalPot !== review.winners.reduce((n, w) => n + w.amount, 0)) throw new Error("pot/winners mismatch");
    if (review.seats.some((x) => x.hole.length !== 2)) throw new Error("review missing hole cards");
    if (review.heroDecisions.length < 1) throw new Error("hero decisions missing");
    for (const d of review.heroDecisions) {
      if (!Number.isFinite(d.potBefore) || d.toCall < 0 || d.activeOpponents < 1) throw new Error("bad decision snapshot");
      if (/UNCALLED|SHOW|MUCK/.test(d.actionText)) throw new Error("settlement record leaked into hero decision: " + d.actionText);
    }
    if (review.streets.some((st) => st.actions.some((a) => /UNCALLED|SHOW|MUCK/.test(a.text)))) {
      throw new Error("settlement record leaked into review timeline");
    }
    hands++;
    console.log(
      `hand ${hands}: ${s.phase} winners=${review.winners.map((w) => `${w.name}:${w.amount}`).join(",") || "none"} heroDecisions=${review.heroDecisions.length} streets=${review.streets.length}`,
    );
    if (s.phase === "gameOver") break;
    if (hands < 6) session.startNextHand();
  }
  console.log("SMOKE_OK", JSON.stringify({ hands, hintLabel: session.getSnapshot().currentHandLabel }));
};

await run();
