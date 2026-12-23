import { useState } from "react";
import type { HumanIntent, LegalView, SessionSnapshot } from "../core/types.ts";
import { formatChips } from "./format.ts";

interface ActionDockProps {
  snapshot: SessionSnapshot;
  onAction: (intent: HumanIntent) => string | null;
  onNext: () => void;
  onRestart: () => void;
  onReview: () => void;
}

interface HumanActionsProps {
  snapshot: SessionSnapshot;
  legal: LegalView;
  onAction: (intent: HumanIntent) => string | null;
}

function clampInt(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, Math.round(value)));
}

function HumanActions({ snapshot, legal, onAction }: HumanActionsProps) {
  const [raiseOpen, setRaiseOpen] = useState(false);
  const [raiseTo, setRaiseTo] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const hero = snapshot.seats.find((s) => s.seat === 0);
  const stack = hero?.stack ?? 0;
  const pot = snapshot.pot;
  const bet = legal.currentBet;
  const minTo = legal.minRaiseTo ?? 0;
  const maxTo = legal.maxRaiseTo ?? 0;
  const canRaise = legal.canRaise && legal.minRaiseTo !== null && legal.maxRaiseTo !== null;
  const potAfterCall = pot + Math.min(legal.toCall, stack);

  const submit = (intent: HumanIntent) => {
    const err = onAction(intent);
    if (err) setError(err);
    else setError(null);
  };

  const openRaise = () => {
    if (!canRaise) return;
    setRaiseTo(minTo);
    setRaiseOpen(true);
    setError(null);
  };

  const setRaise = (value: number) => setRaiseTo(clampInt(value, minTo, maxTo));

  const potPreset = (fraction: number): number => {
    if (bet === 0) return clampInt(pot * fraction, minTo, maxTo);
    return clampInt(bet + potAfterCall * fraction, minTo, maxTo);
  };

  const quickOptions = [
    { label: "最小", value: minTo },
    { label: "½池", value: potPreset(0.5) },
    { label: "⅔池", value: potPreset(2 / 3) },
    { label: "满池", value: potPreset(1) },
    { label: "全下", value: maxTo },
  ];

  const callLabel = legal.canCheck
    ? "过牌"
    : `跟注 ${formatChips(legal.callAmount)}${legal.callAmount >= stack && stack > 0 ? "·全下" : ""}`;
  const raiseLabel = bet === 0 ? "下注" : "加注";

  return (
    <div className="action-dock">
      {snapshot.lastActionText && (
        <div className="dock-ticker">
          <span className="ticker-dot" aria-hidden="true" />
          {snapshot.lastActionText}
        </div>
      )}
      {raiseOpen && canRaise ? (
        <div className="raise-panel">
          <div className="raise-head">
            <span className="pixel-label">加注到</span>
            <output className="raise-amount" htmlFor="raise-slider">
              {formatChips(raiseTo)}
            </output>
            <div className="raise-step-buttons">
              <button type="button" aria-label="减少 10" onClick={() => setRaise(raiseTo - 10)}>
                −10
              </button>
              <button type="button" aria-label="增加 10" onClick={() => setRaise(raiseTo + 10)}>
                +10
              </button>
            </div>
          </div>
          <input
            id="raise-slider"
            className="raise-slider"
            type="range"
            min={minTo}
            max={maxTo}
            step={1}
            value={raiseTo}
            onChange={(e) => setRaise(Number(e.target.value))}
            aria-label="加注金额"
          />
          <div className="raise-quick-row">
            {quickOptions.map((q) => (
              <button
                key={q.label}
                type="button"
                className={`raise-quick ${raiseTo === q.value ? "is-active" : ""}`}
                onClick={() => setRaise(q.value)}
              >
                {q.label}
              </button>
            ))}
          </div>
          <div className="raise-actions">
            <button type="button" className="btn btn-ghost" onClick={() => setRaiseOpen(false)}>
              返回
            </button>
            <button
              type="button"
              className="btn btn-gold"
              onClick={() =>
                submit(
                  bet === 0
                    ? { type: "bet", amount: raiseTo }
                    : { type: "raise", amount: raiseTo },
                )
              }
            >
              {bet === 0 ? "下注" : "加注到"} {formatChips(raiseTo)}
            </button>
          </div>
        </div>
      ) : (
        <div className="action-grid">
          <button type="button" className="btn btn-fold" onClick={() => submit({ type: "fold" })}>
            弃牌
          </button>
          <button
            type="button"
            className="btn btn-call"
            onClick={() => submit(legal.canCheck ? { type: "check" } : { type: "call" })}
          >
            {callLabel}
          </button>
          <button type="button" className="btn btn-gold" disabled={!canRaise} onClick={openRaise}>
            {raiseLabel}
          </button>
          <button
            type="button"
            className="btn btn-allin"
            disabled={!legal.canAllIn}
            onClick={() => submit({ type: "allin" })}
          >
            全下
            <span className="btn-mini">{formatChips(stack)}</span>
          </button>
        </div>
      )}
      {error && (
        <p className="action-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

function WaitingBar({ snapshot }: { snapshot: SessionSnapshot }) {
  const actor = snapshot.seats.find((s) => s.seat === snapshot.actingSeat);
  return (
    <div className="action-dock action-dock-waiting">
      <div className="waiting-line" role="status">
        <span className="waiting-dots" aria-hidden="true">
          <i />
          <i />
          <i />
        </span>
        <span>{actor ? `${actor.name} 正在想…` : "等待行动…"}</span>
      </div>
    </div>
  );
}

function ResultBar({
  snapshot,
  onNext,
  onRestart,
  onReview,
}: {
  snapshot: SessionSnapshot;
  onNext: () => void;
  onRestart: () => void;
  onReview: () => void;
}) {
  const gameOver = snapshot.phase === "gameOver";
  const winnerLine = snapshot.winners
    .map((w) => {
      const rank = w.handRank && w.handRank !== "无人跟注" ? ` · ${w.handRank}` : "";
      return `${w.name} +${formatChips(w.amount)}${rank}`;
    })
    .join("   ");
  return (
    <div className={`action-dock result-dock ${gameOver ? "result-gameover" : ""}`}>
      <div className="result-top">
        <span className="result-kicker">{gameOver ? "本局结束" : "本手结束"}</span>
        <span className="result-winners">{winnerLine || "本手结束"}</span>
      </div>
      <div className="result-actions">
        <button type="button" className="btn btn-ghost" onClick={onReview}>
          复盘本手
        </button>
        {gameOver ? (
          <button type="button" className="btn btn-primary" onClick={onRestart}>
            重新开始
          </button>
        ) : (
          <button type="button" className="btn btn-primary" onClick={onNext}>
            下一手 <span aria-hidden="true">▸</span>
          </button>
        )}
      </div>
      {gameOver && <p className="gameover-note">筹码见底了。最后一手仍可复盘，或重新开一桌再来。</p>}
    </div>
  );
}

export function ActionDock({ snapshot, onAction, onNext, onRestart, onReview }: ActionDockProps) {
  if (snapshot.phase === "setup") return null;
  if (snapshot.phase === "handComplete" || snapshot.phase === "gameOver") {
    return <ResultBar snapshot={snapshot} onNext={onNext} onRestart={onRestart} onReview={onReview} />;
  }
  if (snapshot.phase === "playing" && snapshot.actingSeat === 0 && snapshot.legal) {
    const key = [
      snapshot.handNumber,
      snapshot.street,
      snapshot.board.join(""),
      snapshot.legal.currentBet,
      snapshot.legal.minRaiseTo,
      snapshot.legal.maxRaiseTo,
      snapshot.pot,
    ].join(":");
    return <HumanActions key={key} snapshot={snapshot} legal={snapshot.legal} onAction={onAction} />;
  }
  return <WaitingBar snapshot={snapshot} />;
}
