import type { CSSProperties } from "react";
import { PlayerStatus } from "@pokertools/types";
import { STREET_ZH } from "../core/engineGateway.ts";
import type { SeatView, SessionSnapshot } from "../core/types.ts";
import { formatChips } from "./format.ts";
import { PlayingCard } from "./PlayingCard.tsx";

interface PokerTableProps {
  snapshot: SessionSnapshot;
  /** Opponent style chips are part of the hint layer; reviews always show them. */
  showOpponentStyle: boolean;
}

function seatPosition(seat: number, total: number): { x: number; y: number } {
  if (seat === 0) return { x: 50, y: 81 };
  // Explicit layouts keep seats on the rail instead of crossing the board on narrow
  // phones (the two-column action grid + hint panel already use much of the viewport).
  const layouts: Record<number, Array<{ x: number; y: number }>> = {
    2: [{ x: 50, y: 12 }],
    3: [
      { x: 18, y: 24 },
      { x: 82, y: 24 },
    ],
    4: [
      { x: 18, y: 24 },
      { x: 50, y: 12 },
      { x: 82, y: 24 },
    ],
    5: [
      { x: 18, y: 24 },
      { x: 82, y: 24 },
      { x: 12, y: 72 },
      { x: 88, y: 72 },
    ],
    6: [
      { x: 50, y: 12 },
      { x: 18, y: 24 },
      { x: 82, y: 24 },
      { x: 12, y: 72 },
      { x: 88, y: 72 },
    ],
  };
  if (layouts[total]) return layouts[total][seat - 1] ?? layouts[total][0];
  const angle = (90 + (360 / total) * seat) * (Math.PI / 180);
  return { x: 50 + 36 * Math.cos(angle), y: 48 + 36 * Math.sin(angle) };
}

function Seat({
  seat,
  total,
  snapshot,
  showOpponentStyle,
}: {
  seat: SeatView;
  total: number;
  snapshot: SessionSnapshot;
  showOpponentStyle: boolean;
}) {
  const pos = seatPosition(seat.seat, total);
  const isFolded = seat.status === PlayerStatus.FOLDED;
  const isAllIn = seat.status === PlayerStatus.ALL_IN;
  const isWinner = seat.isWinner && snapshot.phase !== "playing";
  const showStyle = showOpponentStyle && seat.kind === "bot" && Boolean(seat.styleLabel);
  const cards: Array<string | null> = seat.hole && seat.hole.length > 0 ? [...seat.hole] : [null, null];
  const cls = [
    "seat",
    seat.seat === 0 ? "seat-human" : "seat-bot",
    isFolded ? "is-folded" : "",
    isAllIn ? "is-allin" : "",
    seat.isActing ? "is-acting" : "",
    isWinner ? "is-winner" : "",
  ]
    .filter(Boolean)
    .join(" ");
  const style = { left: `${pos.x}%`, top: `${pos.y}%` } as CSSProperties;
  return (
    <div className={cls} style={style} aria-label={`${seat.name}${showStyle ? " " + seat.styleLabel : ""}`}>
      <div className={`seat-head${showStyle ? " has-style" : ""}`}>
        <span className="seat-name">{seat.name}</span>
        {showStyle && <span className="seat-style">{seat.styleLabel}</span>}
      </div>
      <div className="seat-cards" aria-label={isFolded ? "已弃牌" : "手牌"}>
        <PlayingCard card={cards[0]} hidden={typeof cards[0] !== "string"} size="sm" />
        <PlayingCard card={cards[1]} hidden={typeof cards[1] !== "string"} size="sm" />
      </div>
      <div className="seat-stack">
        <span className="chip-dot" aria-hidden="true" />
        {formatChips(seat.stack)}
      </div>
      <div className="seat-markers">
        {seat.isDealer && <span className="marker marker-dealer" title="按钮位">D</span>}
        {seat.isSmallBlind && <span className="marker marker-blind">小盲</span>}
        {seat.isBigBlind && <span className="marker marker-blind">大盲</span>}
      </div>
      {!isFolded && !isAllIn && !isWinner && seat.betThisStreet > 0 && (
        <div className="seat-bet">{formatChips(seat.betThisStreet)}</div>
      )}
      {isAllIn && !isWinner && <div className="seat-status-tag tag-allin">全下</div>}
      {isFolded && !isWinner && <div className="seat-status-tag tag-folded">弃牌</div>}
      {isWinner && (
        <div className="seat-win">
          +{formatChips(seat.wonAmount)}
          {seat.handLabel && <span>{seat.handLabel}</span>}
        </div>
      )}
    </div>
  );
}

export function PokerTable({ snapshot, showOpponentStyle }: PokerTableProps) {
  const total = snapshot.seats.length;
  const boardSlots = Array.from({ length: 5 }, (_, i) => snapshot.board[i] ?? null);
  return (
    <div className="poker-stage" aria-label={`牌桌，第 ${snapshot.handNumber} 手，${STREET_ZH[snapshot.street]}`}>
      <div className="table-felt" aria-hidden="true">
        <div className="felt-dots" />
      </div>
      {snapshot.seats.map((seat) => (
        <Seat key={seat.id} seat={seat} total={total} snapshot={snapshot} showOpponentStyle={showOpponentStyle} />
      ))}
      <div className="table-center">
        <div className="street-row">
          <span className="street-badge">{STREET_ZH[snapshot.street]}</span>
          <span className="hand-number">第 {snapshot.handNumber} 手</span>
        </div>
        <div className="board-cards" aria-label="公共牌">
          {boardSlots.map((card, i) =>
            card ? (
              <PlayingCard key={i} card={card} size="md" />
            ) : (
              <span key={i} className="board-slot" aria-hidden="true" />
            ),
          )}
        </div>
        <div className="pot-row" aria-label={`底池 ${snapshot.pot}`}>
          <span className="pot-label">底池</span>
          <strong className="pot-amount">{formatChips(snapshot.pot)}</strong>
        </div>
      </div>
    </div>
  );
}
