import { cardFaceInfo, cardImage } from "./cards.ts";

interface PlayingCardProps {
  card?: string | null;
  hidden?: boolean;
  className?: string;
  size?: "sm" | "md" | "lg";
}

export function PlayingCard({ card, hidden = false, className = "", size = "md" }: PlayingCardProps) {
  const faceUp = !hidden && typeof card === "string" && card.length >= 2;
  const info = faceUp ? cardFaceInfo(card) : null;
  const label = hidden ? "暗牌" : info ? `${info.suitName} ${info.rank}` : "空位";

  if (!info) {
    return (
      <span
        className={`playing-card playing-card-back playing-card-${size} ${className}`.trim()}
        role="img"
        aria-label={label}
      >
        <img className="playing-card-face" src={cardImage(null)} alt="" draggable={false} />
      </span>
    );
  }

  return (
    <span
      className={`playing-card playing-card-${size} ${info.suitClass} ${className}`.trim()}
      role="img"
      aria-label={label}
    >
      <span className={`playing-card-rank ${info.rank === "10" ? "is-two" : ""}`.trim()}>
        {info.rank}
      </span>
      <span className="playing-card-suit" aria-hidden="true">
        {info.symbol}
      </span>
    </span>
  );
}
