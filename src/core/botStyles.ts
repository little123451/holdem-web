export const BOT_STYLE_IDS = ["tightPassive", "looseAggressive", "callingStation", "balanced", "loosePassive"] as const;
export type BotStyleId = (typeof BOT_STYLE_IDS)[number];

export interface BotProfile {
  id: BotStyleId;
  label: string;
  blurb: string;
  /** 0 = loose, 1 = tight */
  tightness: number;
  /** 0 = passive, 1 = aggressive */
  aggression: number;
  /** bluff frequency on checked-to postflop spots */
  bluff: number;
  /** preferred bet/raise size as a fraction of pot */
  sizing: number;
}

export const BOT_PROFILES: Record<BotStyleId, BotProfile> = {
  tightPassive: {
    id: "tightPassive",
    label: "紧弱",
    blurb: "只玩强牌，下注保守",
    tightness: 0.76,
    aggression: 0.22,
    bluff: 0.03,
    sizing: 0.5,
  },
  looseAggressive: {
    id: "looseAggressive",
    label: "松凶",
    blurb: "入局宽，下注和加注都凶",
    tightness: 0.3,
    aggression: 0.86,
    bluff: 0.18,
    sizing: 0.72,
  },
  callingStation: {
    id: "callingStation",
    label: "跟注站",
    blurb: "爱跟注，不爱弃牌也不爱加注",
    tightness: 0.22,
    aggression: 0.1,
    bluff: 0.02,
    sizing: 0.45,
  },
  balanced: {
    id: "balanced",
    label: "平衡",
    blurb: "松紧适中，有强牌才主动",
    tightness: 0.5,
    aggression: 0.55,
    bluff: 0.08,
    sizing: 0.6,
  },
  loosePassive: {
    id: "loosePassive",
    label: "松弱",
    blurb: "什么牌都看，但大多只是跟",
    tightness: 0.24,
    aggression: 0.28,
    bluff: 0.04,
    sizing: 0.5,
  },
};

export const STYLE_LIST: BotProfile[] = BOT_STYLE_IDS.map((id) => BOT_PROFILES[id]);

/** n distinct styles from the five, shuffled. n <= 5. */
export function pickStylePool(n: number, rng: () => number): BotStyleId[] {
  const pool = [...BOT_STYLE_IDS];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, Math.min(n, pool.length));
}

export function pickReplacementStyle(rng: () => number): BotStyleId {
  return BOT_STYLE_IDS[Math.floor(rng() * BOT_STYLE_IDS.length)];
}

export const BOT_NAMES = ["老陈", "阿豪", "小满", "林姐", "大飞", "阿拓", "小周", "铁柱", "阿福", "豆包", "石头", "阿坤"];
