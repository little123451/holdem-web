import { cardImage } from "./cards.ts";

interface PlayingCardProps {
  card?: string | null;
  hidden?: boolean;
  className?: string;
  size?: "sm" | "md" | "lg";
}

export function PlayingCard({ card, hidden = false, className = "", size = "md" }: PlayingCardProps) {
  const src = cardImage(hidden ? null : card);
  const label = hidden ? "暗牌" : card ? card : "空位";
  return (
    <img
      className={`playing-card playing-card-${size} ${className}`.trim()}
      src={src}
      alt={label}
      draggable={false}
    />
  );
}
