const modules = import.meta.glob("../assets/cards/*.png", {
  eager: true,
  query: "?url",
  import: "default",
}) as Record<string, string>;

const URL_BY_FILE = new Map<string, string>();
for (const [path, url] of Object.entries(modules)) {
  URL_BY_FILE.set(path.split("/").pop() ?? path, url);
}

const SUIT_FILE: Record<string, string> = {
  s: "spades",
  h: "hearts",
  d: "diamonds",
  c: "clubs",
};

export function cardImage(card: string | null | undefined): string {
  if (!card) return URL_BY_FILE.get("card_back.png") ?? "";
  const rankChar = card[0];
  const suit = SUIT_FILE[card[1]];
  // The Kenney pack zero-pads 2..9 (e.g. card_clubs_02.png), uses "10" for tens.
  const rank = rankChar === "T" ? "10" : /[2-9]/.test(rankChar) ? `0${rankChar}` : rankChar;
  return URL_BY_FILE.get(`card_${suit}_${rank}.png`) ?? URL_BY_FILE.get("card_back.png") ?? "";
}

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
