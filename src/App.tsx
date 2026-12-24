import { useEffect, useState, useSyncExternalStore } from "react";
import { GameSession } from "./core/gameSession.ts";
import type { HandReview, HumanIntent } from "./core/types.ts";
import { ActionDock } from "./ui/ActionDock.tsx";
import { HintPanel } from "./ui/HintPanel.tsx";
import { HistorySheet } from "./ui/HistorySheet.tsx";
import { PokerTable } from "./ui/PokerTable.tsx";
import { ReviewSheet } from "./ui/ReviewSheet.tsx";
import { SetupScreen } from "./ui/SetupScreen.tsx";

export function App() {
  const [session] = useState(() => new GameSession());
  const snapshot = useSyncExternalStore(session.subscribe, session.getSnapshot);
  const [hintOn, setHintOn] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [recordsOpen, setRecordsOpen] = useState(false);
  const [historyReview, setHistoryReview] = useState<HandReview | null>(null);

  useEffect(() => {
    if (!snapshot.canReview && reviewOpen) setReviewOpen(false);
  }, [snapshot.canReview, reviewOpen]);

  const handleStart = (opponentCount: number) => {
    setHintOn(false);
    setReviewOpen(false);
    setRecordsOpen(false);
    setHistoryReview(null);
    session.startGame(opponentCount);
  };

  const handleAction = (intent: HumanIntent): string | null => {
    const result = session.submitHumanAction(intent);
    return result.ok ? null : result.error;
  };

  const handleNext = () => {
    setReviewOpen(false);
    session.startNextHand();
  };

  const handleRestart = () => {
    setReviewOpen(false);
    setHistoryReview(null);
    session.restart();
  };

  const handleBackToSetup = () => {
    if (snapshot.phase === "playing" && !window.confirm("收桌并回到开局页？当前这局会结束。")) return;
    setHintOn(false);
    setReviewOpen(false);
    setRecordsOpen(false);
    setHistoryReview(null);
    session.backToSetup();
  };

  const openRecords = () => setRecordsOpen(true);
  const closeRecords = () => {
    setRecordsOpen(false);
    setHistoryReview(null);
  };
  const closeReview = () => {
    if (historyReview) setHistoryReview(null);
    else setReviewOpen(false);
  };
  const activeReview = historyReview ?? (reviewOpen ? session.getLastReview() : null);

  if (snapshot.phase === "setup") {
    return (
      <>
        <SetupScreen onStart={handleStart} onOpenRecords={openRecords} />
        {recordsOpen && <HistorySheet onClose={closeRecords} onOpenReview={setHistoryReview} />}
        <ReviewSheet review={activeReview} onClose={closeReview} />
      </>
    );
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">
            ♠
          </span>
          <div className="brand-text">
            <span className="brand-name">河牌夜话</span>
            <span className="brand-sub">单机像素德州</span>
          </div>
        </div>
        <div className="topbar-actions">
          <button type="button" className="topbar-btn topbar-record" onClick={openRecords}>
            记录
          </button>
          <button
            type="button"
            role="switch"
            aria-checked={hintOn}
            className={`hint-toggle ${hintOn ? "is-on" : ""}`}
            onClick={() => setHintOn((v) => !v)}
          >
            <span className="toggle-light" aria-hidden="true" />
            提示
            <span className="toggle-state">{hintOn ? "开" : "关"}</span>
          </button>
          <button type="button" className="topbar-btn" onClick={handleBackToSetup}>
            收桌
          </button>
        </div>
      </header>

      <main className="game-main">
        <PokerTable snapshot={snapshot} showOpponentStyle={hintOn} />
        {hintOn && snapshot.phase === "playing" && <HintPanel snapshot={snapshot} />}
        <ActionDock
          snapshot={snapshot}
          onAction={handleAction}
          onNext={handleNext}
          onRestart={handleRestart}
          onReview={() => setReviewOpen(true)}
        />
      </main>

      {recordsOpen && <HistorySheet onClose={closeRecords} onOpenReview={setHistoryReview} />}
      <ReviewSheet review={activeReview} onClose={closeReview} />
    </div>
  );
}
