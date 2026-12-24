const SUIT_SYMBOL: Record<string, string> = { s: "♠", h: "♥", d: "♦", c: "♣" };
const SUIT_NAME: Record<string, string> = { s: "黑桃", h: "红桃", d: "方块", c: "梅花" };

export interface CardFaceInfo {
  rank: string;
  symbol: string;
  suitClass: string;
  suitName: string;
  text: string;
}

export function cardFaceInfo(card: string): CardFaceInfo {
  const rankChar = card[0];
  const rank = rankChar === "T" ? "10" : rankChar;
  const suitChar = card[1];
  const symbol = SUIT_SYMBOL[suitChar] ?? "";
  return {
    rank,
    symbol,
    suitClass: `suit-${suitChar}`,
    suitName: SUIT_NAME[suitChar] ?? "",
    text: rank + symbol,
  };
}
