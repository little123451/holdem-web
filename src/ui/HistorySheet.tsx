import { useEffect, useMemo, useState } from "react";
import { computeStats, type HistoryStats } from "../core/analytics.ts";
import { HISTORY_LIMIT, getBrowserHistoryStore } from "../core/handHistory.ts";
import type { HandRecord, HandReview } from "../core/types.ts";
import { formatChips } from "./format.ts";
import { cardFaceInfo } from "./cards.ts";

interface HistorySheetProps {
  onClose: () => void;
  onOpenReview: (review: HandReview) => void;
}

function pct(value: number | null): string {
  return value === null ? "—" : `${Math.round(value * 100)}%`;
}

function signedChips(value: number): string {
  if (value > 0) return `+${formatChips(value)}`;
  if (value < 0) return `−${formatChips(Math.abs(value))}`;
  return "0";
}

function timeLabel(timestamp: number): string {
  const d = new Date(timestamp);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function CardText({ card }: { card: string }) {
  const info = cardFaceInfo(card);
  return <span className={`card-text ${info.suitClass}`}>{info.text}</span>;
}

function StatCard({
  label,
  value,
  sub,
  tone,
}: {
  label: string;
  value: string;
  sub?: string;
  tone?: "pos" | "neg" | "";
}) {
  return (
    <div className="stat-card">
      <span className="stat-label">{label}</span>
      <strong className={`stat-number ${tone ?? ""}`.trim()}>{value}</strong>
      {sub && <span className="stat-sub">{sub}</span>}
    </div>
  );
}

function Overview({ stats, total }: { stats: HistoryStats; total: number }) {
  const tone = stats.netChips > 0 ? "pos" : stats.netChips < 0 ? "neg" : "";
  const bb = stats.bbPer100 === null ? "—" : `${stats.bbPer100 >= 0 ? "+" : "−"}${Math.abs(stats.bbPer100).toFixed(1)}`;
  return (
    <>
      {total < 30 && (
        <p className="stats-sample-warning" role="note">
          样本较少，仅供参考
        </p>
      )}
      <div className="stats-grid">
        <StatCard label="总手数" value={formatChips(stats.totalHands)} sub={`基于 ${stats.totalHands} 手`} />
        <StatCard label="累计净筹码" value={signedChips(stats.netChips)} tone={tone} sub="已完成牌局合计" />
        <StatCard label="每百手 BB" value={bb} tone={tone} sub="除以大盲 20" />
        <StatCard label="入池率 VPIP" value={pct(stats.vpip)} sub={`${stats.vpipHands} / ${stats.totalHands} 手`} />
        <StatCard label="翻前加注率 PFR" value={pct(stats.pfr)} sub={`${stats.pfrHands} / ${stats.totalHands} 手`} />
        <StatCard
          label="翻牌后主动率"
          value={pct(stats.postflopAggression)}
          sub={`${stats.postflopAggroActions} 下注/加注 · ${stats.postflopCallActions} 跟注`}
        />
        <StatCard label="摊牌率 WTSD" value={pct(stats.wtsd)} sub={`${stats.wentToShowdown} / ${stats.totalHands} 手`} />
        <StatCard label="摊牌胜率 W$SD" value={pct(stats.wsd)} sub={`${stats.wonAtShowdown} / ${stats.wentToShowdown} 次摊牌`} />
      </div>
      {(stats.biggestWin !== null || stats.biggestLoss !== null) && (
        <p className="stats-extremes">
          最大单手盈利 <b className={stats.biggestWin && stats.biggestWin > 0 ? "pos" : ""}>{signedChips(stats.biggestWin ?? 0)}</b>
          <span>·</span>
          最大单手亏损 <b className={stats.biggestLoss && stats.biggestLoss < 0 ? "neg" : ""}>{signedChips(stats.biggestLoss ?? 0)}</b>
        </p>
      )}
      <details className="stats-help">
        <summary>指标含义</summary>
        <p>
          VPIP：翻牌前主动投钱（不含盲注）。PFR：翻牌前主动加注。摊牌率：看到摊牌的手数 / 总手数。
          摊牌胜率：摊牌分到钱的手数 / 摊牌手数（平局分池也算）。只统计已完成并存下来的牌局。
        </p>
      </details>
    </>
  );
}

export function HistorySheet({ onClose, onOpenReview }: HistorySheetProps) {
  const store = getBrowserHistoryStore();
  const [records, setRecords] = useState<HandRecord[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [scope, setScope] = useState<"all" | "recent100">("all");
  const [clearing, setClearing] = useState(false);

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  useEffect(() => {
    let alive = true;
    if (!store) {
      setRecords([]);
      setError("本地历史记录不可用");
      return;
    }
    store
      .list()
      .then((list) => {
        if (!alive) return;
        setRecords(list);
        setError(null);
      })
      .catch((err) => {
        console.warn("history load failed", err);
        if (!alive) return;
        setRecords([]);
        setError("本地历史记录不可用");
      });
    return () => {
      alive = false;
    };
  }, [store]);

  const scoped = useMemo(() => {
    const list = records ?? [];
    return scope === "recent100" ? list.slice(0, 100) : list;
  }, [records, scope]);
  const stats = useMemo(() => computeStats(scoped), [scoped]);
  const visible = useMemo(() => scoped.slice(0, 50), [scoped]);

  const handleClear = async () => {
    if (!store) return;
    if (!window.confirm("清空全部历史记录？此操作不可恢复。")) return;
    setClearing(true);
    try {
      await store.clear();
      setRecords([]);
      setError(null);
    } catch (err) {
      console.warn("history clear failed", err);
      setError("清空记录失败，请稍后再试");
    } finally {
      setClearing(false);
    }
  };

  return (
    <div className="history-backdrop" role="presentation">
      <section className="history-sheet pixel-panel" role="dialog" aria-modal="true" aria-labelledby="history-title">
        <header className="history-header">
          <div>
            <p className="eyebrow">本地记录 · 最多保留 {HISTORY_LIMIT} 手</p>
            <h2 id="history-title">记录与统计</h2>
          </div>
          <button type="button" className="review-close" onClick={onClose} aria-label="关闭记录">
            ✕
          </button>
        </header>

        <div className="history-scroll">
          {(records?.length ?? 0) > 0 && (
            <div className="history-scope-row">
              <div className="history-scope" role="group" aria-label="统计范围">
                <button
                  type="button"
                  className={scope === "all" ? "is-active" : ""}
                  aria-pressed={scope === "all"}
                  onClick={() => setScope("all")}
                >
                  全部
                </button>
                <button
                  type="button"
                  className={scope === "recent100" ? "is-active" : ""}
                  aria-pressed={scope === "recent100"}
                  onClick={() => setScope("recent100")}
                >
                  最近 100 手
                </button>
              </div>
              <span className="history-scope-note">统计 {scoped.length} 手</span>
            </div>
          )}

          {records === null && <p className="history-empty">正在读取记录…</p>}
          {records !== null && error && <p className="history-error">{error}</p>}
          {records !== null && !error && records.length === 0 && (
            <div className="history-empty">
              <span aria-hidden="true">♠</span>
              <p>还没有记录，先打几手吧。</p>
            </div>
          )}

          {records !== null && records.length > 0 && (
            <>
              <section className="history-overview" aria-label="统计概览">
                <h3 className="review-section-title">统计概览</h3>
                <Overview stats={stats} total={scoped.length} />
              </section>

              <section className="history-list-section" aria-label="历史记录">
                <h3 className="review-section-title">
                  历史记录 <span className="history-count">{scoped.length} 手</span>
                </h3>
                {visible.length < scoped.length && (
                  <p className="history-list-note">列表只显示最近 {visible.length} 手，统计包含所选范围全部 {scoped.length} 手。</p>
                )}
                <div className="history-list">
                  {visible.map((record) => {
                    const hero = record.review.seats.find((s) => s.seat === record.heroSeat);
                    const hole = hero?.hole ?? [];
                    const board = record.review.board;
                    const tag = record.heroWentToShowdown
                      ? "摊牌"
                      : record.heroIsWinner
                        ? "收池"
                        : hero?.folded
                          ? "你弃牌"
                          : "提前结束";
                    const netClass = record.heroNet > 0 ? "pos" : record.heroNet < 0 ? "neg" : "";
                    return (
                      <button
                        key={record.id}
                        type="button"
                        className={`history-row ${record.heroIsWinner ? "is-win" : ""}`}
                        onClick={() => onOpenReview(record.review)}
                      >
                        <span className="history-row-top">
                          <span className="history-time">{timeLabel(record.timestamp)}</span>
                          <span className={`history-net ${netClass}`}>{signedChips(record.heroNet)}</span>
                        </span>
                        <span className="history-cards">
                          <span className="history-hole">
                            {hole.length > 0 ? hole.map((card) => <CardText key={card} card={card} />) : <span className="muted">无底牌</span>}
                          </span>
                          <span className="history-board">
                            {board.length > 0
                              ? board.map((card) => <CardText key={card} card={card} />)
                              : <span className="history-board-empty">翻牌前结束</span>}
                          </span>
                        </span>
                        <span className="history-row-bottom">
                          <span className={`history-tag ${record.heroWentToShowdown ? "tag-showdown" : ""}`}>{tag}</span>
                          <span className="history-open">复盘 ▸</span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>

              <div className="history-footer">
                <button type="button" className="btn btn-ghost history-clear" disabled={clearing} onClick={handleClear}>
                  {clearing ? "正在清空…" : "清空记录"}
                </button>
              </div>
            </>
          )}
        </div>
      </section>
    </div>
  );
}
