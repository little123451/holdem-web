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
  const src = cardImage(faceUp ? card : null);
  const label = hidden ? "暗牌" : info ? `${info.suitName} ${info.rank}` : "空位";
  return (
    <span className={`playing-card playing-card-${size} ${className}`.trim()} role="img" aria-label={label}>
      <img className="playing-card-face" src={src} alt="" draggable={false} />
      {info && (
        <span className={`card-rank-badge ${info.suitClass}`} aria-hidden="true">
          <b>{info.rank}</b>
          <i>{info.symbol}</i>
        </span>
      )}
    </span>
  );
}
