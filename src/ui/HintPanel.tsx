import type { EquityRequest } from "../core/equityClient.ts";
import type { SessionSnapshot } from "../core/types.ts";
import { formatPercent } from "./format.ts";
import { useEquity } from "./useEquity.ts";

interface HintPanelProps {
  snapshot: SessionSnapshot;
}

export function HintPanel({ snapshot }: HintPanelProps) {
  const hero = snapshot.seats.find((s) => s.seat === 0);
  const heroHole = (hero?.hole ?? []).filter((c): c is string => typeof c === "string");
  const humanTurn = snapshot.phase === "playing" && snapshot.actingSeat === 0 && snapshot.legal !== null;
  const request: EquityRequest | null =
    humanTurn && heroHole.length === 2
      ? {
          hole: heroHole,
          board: snapshot.board,
          opponents: snapshot.activeOpponentCount,
        }
      : null;
  const equity = useEquity(request);
  const equityText = equity.result ? formatPercent(equity.result.equity) : equity.loading ? "…" : "—";
  const oddsText = humanTurn ? formatPercent(snapshot.potOdds) : "—";
  return (
    <section className="hint-panel pixel-panel" aria-label="对局提示">
      <div className="hint-heading">
        <span className="pixel-label">牌桌提示</span>
        <span className="hint-led" aria-hidden="true" />
      </div>
      <div className="hint-grid">
        <div className="hint-item">
          <span className="hint-key">当前牌型</span>
          <strong className="hint-value">{snapshot.currentHandLabel ?? "—"}</strong>
        </div>
        <div className="hint-item">
          <span className="hint-key">胜率</span>
          <strong className="hint-value" aria-live="polite">
            {equityText}
          </strong>
        </div>
        <div className="hint-item">
          <span className="hint-key">底池赔率</span>
          <strong className="hint-value">{oddsText}</strong>
        </div>
      </div>
    </section>
  );
}
