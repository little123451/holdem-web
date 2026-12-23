import { getCardCodes, rank, rankDescription } from "@pokertools/evaluator";

/** HandRank enum order from @pokertools/evaluator (0 best). */
export const HAND_LABELS_ZH = [
  "同花顺",
  "四条",
  "葫芦",
  "同花",
  "顺子",
  "三条",
  "两对",
  "一对",
  "高牌",
] as const;

export function handLabelFromCards(cards: readonly string[]): string | null {
  if (cards.length < 5) return null;
  try {
    const rankIndex = rank(getCardCodes([...cards]));
    return HAND_LABELS_ZH[rankIndex] ?? null;
  } catch {
    return null;
  }
}

const ENGLISH_MAP: Record<string, string> = {
  "high card": "高牌",
  "one pair": "一对",
  pair: "一对",
  "two pair": "两对",
  "three of a kind": "三条",
  trips: "三条",
  straight: "顺子",
  flush: "同花",
  "full house": "葫芦",
  "four of a kind": "四条",
  quads: "四条",
  "straight flush": "同花顺",
  "royal flush": "同花顺",
  uncontested: "无人跟注",
};

/** Engine winner.handRank is English (rankDescription). Translate for UI; null/unknown -> null. */
export function translateHandRank(name: string | null | undefined): string | null {
  if (!name) return null;
  return ENGLISH_MAP[name.toLowerCase()] ?? name;
}

export { rankDescription };
