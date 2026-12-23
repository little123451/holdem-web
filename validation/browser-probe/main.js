import { createBrowserEngine } from "@pokertools/engine/browser";
import { ActionType, Street } from "@pokertools/types";
import { estimateEquity } from "../lib/equity.mjs";
import { getCardCode } from "@pokertools/evaluator";

try {
  const engine = createBrowserEngine({ smallBlind: 10, bigBlind: 20, maxPlayers: 3 });
  engine.sit(0, "human", "human", 1000);
  engine.sit(1, "bot-1", "bot-1", 1000);
  engine.sit(2, "bot-2", "bot-2", 1000);
  engine.deal();
  engine.act({ type: ActionType.CALL, playerId: "human" });
  engine.act({ type: ActionType.CALL, playerId: "bot-1" });
  engine.act({ type: ActionType.CHECK, playerId: "bot-2" });
  if (engine.state.street !== Street.FLOP) throw new Error("street did not advance");
  const equity = estimateEquity([getCardCode("As"), getCardCode("Ah")], [], 3, {
    iterations: 5000,
    rng: Math.random,
  });
  document.getElementById("out").textContent =
    "PROBE_OK street=" + engine.state.street + " equity=" + equity.equity.toFixed(3) + " board=" + engine.state.board.join(" ");
  window.__PROBE__ = { ok: true, street: engine.state.street, equity: equity.equity };
} catch (error) {
  document.getElementById("out").textContent = "PROBE_FAIL " + String(error && error.stack || error);
  window.__PROBE__ = { ok: false, error: String(error && error.stack || error) };
}
