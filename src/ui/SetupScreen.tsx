import { useState } from "react";
import { STYLE_LIST } from "../core/botStyles.ts";
import { PlayingCard } from "./PlayingCard.tsx";

interface SetupScreenProps {
  onStart: (opponentCount: number) => void;
  onOpenRecords?: () => void;
}

export function SetupScreen({ onStart, onOpenRecords }: SetupScreenProps) {
  const [count, setCount] = useState(3);
  return (
    <div className="setup-screen">
      <div className="setup-hero">
        <div className="setup-cards" aria-hidden="true">
          <PlayingCard card="As" size="lg" className="setup-card setup-card-left" />
          <PlayingCard card="Kh" size="lg" className="setup-card setup-card-right" />
        </div>
        <p className="eyebrow">单机 · 像素 · 德州扑克</p>
        <h1 className="game-title">
          河牌<span>夜话</span>
        </h1>
        <p className="setup-tagline">
          一副牌，五个脾气各异的对手。
          <br />
          坐下来，慢慢读牌。
        </p>
      </div>

      <section className="setup-panel pixel-panel" aria-label="开局设置">
        <div className="setup-label-row">
          <span className="pixel-label">这桌坐几个对手？</span>
          <span className="muted">1–5 人可选</span>
        </div>
        <div className="opponent-picker" role="group" aria-label="选择对手数量">
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              type="button"
              className={`opponent-choice ${count === n ? "is-selected" : ""}`}
              aria-pressed={count === n}
              onClick={() => setCount(n)}
            >
              <span className="opponent-number">{n}</span>
              <span className="opponent-word">对手</span>
            </button>
          ))}
        </div>
        <p className="setup-selected-line">
          共 <b>{count + 1}</b> 人入座 · 随机落座 {count} 种风格
        </p>

        <div className="style-strip" aria-label="五种机器人风格">
          {STYLE_LIST.map((style) => (
            <span key={style.id} className="style-chip" title={style.blurb}>
              {style.label}
            </span>
          ))}
        </div>

        <div className="setup-facts">
          <span>起始筹码 <b>1,000</b></span>
          <span>盲注 <b>10 / 20</b></span>
          <span>不涨盲</span>
        </div>

        <button type="button" className="btn btn-primary btn-start" onClick={() => onStart(count)}>
          <span>入座开局</span>
          <span className="btn-spade" aria-hidden="true">♠</span>
        </button>
        <p className="setup-footnote">点「下一手」才会发下一手，每手结束都可以复盘。</p>
      </section>

      {onOpenRecords && (
        <button type="button" className="btn btn-ghost setup-records-btn" onClick={onOpenRecords}>
          查看记录与统计
        </button>
      )}

      <footer className="setup-footer">
        1000 筹码 · 10/20 盲注 · 1–5 个风格各异的机器人
      </footer>
    </div>
  );
}
