import { useEffect } from "react";
import type { ActualEquityRequest } from "../core/equityClient.ts";
import { STREET_ZH } from "../core/engineGateway.ts";
import type { HandReview, HeroDecision, ReviewAction } from "../core/types.ts";
import { formatChips, formatPercent } from "./format.ts";
import { PlayingCard } from "./PlayingCard.tsx";
import { useActualEquity } from "./useEquity.ts";

interface ReviewSheetProps {
  review: HandReview | null;
  onClose: () => void;
}

function DecisionNumbers({ decision, review }: { decision: HeroDecision; review: HandReview }) {
  const opponents = decision.activeOpponentHands ?? [];
  let request: ActualEquityRequest | null = null;
  if (
    decision.hole.length === 2 &&
    opponents.length > 0 &&
    opponents.every((hand) => hand.length === 2)
  ) {
    const contestants = new Set([...decision.hole, ...opponents.flat()]);
    // Every other dealt hole card is a dead card for the exact runout deck.
    const deadCards = review.seats
      .flatMap((seat) => seat.hole)
      .filter((card) => !contestants.has(card));
    request = {
      hole: decision.hole,
      board: decision.board,
      opponents,
      deadCards,
    };
  }
  const eq = useActualEquity(request);
  const equityText = eq.result ? formatPercent(eq.result.equity) : request && eq.loading ? "…" : "—";
  return (
    <div className="decision-note">
      <span className="decision-tag">你的决策</span>
      <span>
        当时胜率 <b>{equityText}</b>
      </span>
      <span>
        底池赔率 <b>{formatPercent(decision.potOdds)}</b>
      </span>
    </div>
  );
}

function StreetBoard({ board }: { board: string[] }) {
  if (board.length === 0) return null;
  return (
    <div className="review-street-board" aria-label="该街公共牌">
      {board.map((card) => (
        <PlayingCard key={card} card={card} size="sm" />
      ))}
    </div>
  );
}

export function ReviewSheet({ review, onClose }: ReviewSheetProps) {
  useEffect(() => {
    if (!review) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [review, onClose]);

  if (!review) return null;
  const decisionBySeq = new Map(review.heroDecisions.map((d) => [d.seq, d]));
  const actionHasDecision = (action: ReviewAction): HeroDecision | undefined =>
    action.decisionSeq !== undefined ? decisionBySeq.get(action.decisionSeq) : undefined;
  const hasBoard = review.board.length > 0;

  return (
    <div className="review-backdrop" role="presentation" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <section className="review-sheet pixel-panel" role="dialog" aria-modal="true" aria-labelledby="review-title">
        <header className="review-header">
          <div>
            <p className="eyebrow">第 {review.handNumber} 手</p>
            <h2 id="review-title">本手复盘</h2>
          </div>
          <button type="button" className="review-close" onClick={onClose} aria-label="关闭复盘">
            ✕
          </button>
        </header>

        <div className="review-scroll">
          <section className="review-summary" aria-label="结果">
            {hasBoard ? (
              <div className="review-board" aria-label="最终公共牌">
                {review.board.map((card) => (
                  <PlayingCard key={card} card={card} size="md" />
                ))}
              </div>
            ) : (
              <p className="review-no-board">翻牌前就结束了这一手，没有公共牌。</p>
            )}
            <div className="review-winners">
              {review.winners.map((w) => (
                <div key={w.seat} className="review-winner-line">
                  <strong>{w.name}</strong>
                  <span>赢得 {formatChips(w.amount)}</span>
                  {w.handLabel && <span className="review-winner-hand">{w.handLabel}</span>}
                </div>
              ))}
            </div>
            <div className="review-total">底池 {formatChips(review.totalPot)}</div>
          </section>

          <section className="review-section" aria-label="亮牌">
            <h3 className="review-section-title">亮牌</h3>
            <div className="review-seats">
              {review.seats.map((seat) => (
                <div
                  key={seat.seat}
                  className={[
                    "review-seat",
                    seat.isWinner ? "is-winner-row" : "",
                    seat.folded ? "is-folded-row" : "",
                  ]
                    .filter(Boolean)
                    .join(" ")}
                >
                  <div className="review-seat-cards">
                    {[0, 1].map((i) => (
                      <PlayingCard key={i} card={seat.hole[i]} size="sm" hidden={!seat.hole[i]} />
                    ))}
                  </div>
                  <div className="review-seat-main">
                    <div className="review-seat-name">
                      {seat.name}
                      {seat.styleLabel && <span className="seat-style">{seat.styleLabel}</span>}
                      {seat.folded && <span className="folded-tag">已弃牌</span>}
                    </div>
                    <div className="review-seat-hand">{seat.handLabel ?? (seat.folded ? "未摊牌" : "—")}</div>
                  </div>
                  <div className="review-seat-stack">
                    <span>
                      {formatChips(seat.startingStack)} → {formatChips(seat.endingStack)}
                    </span>
                    {seat.wonAmount > 0 && <b>+{formatChips(seat.wonAmount)}</b>}
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="review-section" aria-label="行动过程">
            <h3 className="review-section-title">行动过程</h3>
            {review.streets.map((block) => (
              <div key={block.street} className="review-street">
                <div className="review-street-head">
                  <h4>{STREET_ZH[block.street]}</h4>
                  <StreetBoard board={block.board} />
                </div>
                {block.actions.length === 0 ? (
                  <p className="review-auto-note">自动发牌，无下注。</p>
                ) : (
                  <div className="review-actions">
                    {block.actions.map((action) => {
                      const decision = actionHasDecision(action);
                      const isHero = action.actorSeat === review.heroSeat;
                      return (
                        <div key={action.seq} className={`review-action-wrap ${isHero ? "is-hero-action" : ""}`}>
                          <div className="review-action">
                            <span className="review-actor">{action.actorName}</span>
                            <span className="review-act-text">{action.text}</span>
                            <span className="review-pot-after">底池 {formatChips(action.potAfter)}</span>
                          </div>
                          {decision && <DecisionNumbers decision={decision} review={review} />}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            ))}
          </section>
        </div>
        <footer className="review-footer">
          <button type="button" className="btn btn-primary btn-review-close" onClick={onClose}>
            看完了
          </button>
        </footer>
      </section>
    </div>
  );
}
