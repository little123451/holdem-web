// One-off extra smoke: shove all-in on the first human decision, verify the hand settles
// and the review still exists (including the game-over path if the shove loses).
import { GameSession } from "../src/core/gameSession.ts";
import { mulberry32 } from "../src/core/equity.ts";

const session = new GameSession({ rng: mulberry32(99), botDelayMs: 1 });
session.startGame(2);
let shoved = false;
let settled = false;
for (let i = 0; i < 3000; i++) {
  const s = session.getSnapshot();
  if (s.phase === "handComplete" || s.phase === "gameOver") {
    settled = true;
    break;
  }
  if (s.phase === "playing" && s.actingSeat === 0 && s.legal) {
    const intent = !shoved && s.legal.canAllIn ? { type: "allin" as const } : s.legal.canCheck ? { type: "check" as const } : { type: "call" as const };
    if (intent.type === "allin") shoved = true;
    const r = session.submitHumanAction(intent);
    if (!r.ok) throw new Error("action failed: " + r.error);
  }
  await new Promise((r) => setTimeout(r, 1));
}
if (!settled) throw new Error("all-in hand did not settle");
const s = session.getSnapshot();
const review = session.getLastReview();
if (!review) throw new Error("no review");
if (!shoved) throw new Error("never had all-in opportunity");
if (Math.max(...review.seats.map((x) => x.startingStack)) <= 0) throw new Error("bad review");
console.log("ALLIN_SMOKE_OK", JSON.stringify({ phase: s.phase, winners: s.winners, totalPot: review.totalPot, heroEnd: review.seats[0]?.endingStack }));
