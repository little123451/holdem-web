import { useEffect, useState, useSyncExternalStore } from "react";
import { ActionSfx } from "./audio/actionSfx.ts";
import { GameSession } from "./core/gameSession.ts";
import type { HandReview, HumanIntent } from "./core/types.ts";
import { ActionDock } from "./ui/ActionDock.tsx";
import { HintPanel } from "./ui/HintPanel.tsx";
import { HistorySheet } from "./ui/HistorySheet.tsx";
import { PokerTable } from "./ui/PokerTable.tsx";
import { ReviewSheet } from "./ui/ReviewSheet.tsx";
import { SettingsSheet } from "./ui/SettingsSheet.tsx";
import { SetupScreen } from "./ui/SetupScreen.tsx";

export function App() {
  const [session] = useState(() => new GameSession());
  const [audio] = useState(() => new ActionSfx());
  const snapshot = useSyncExternalStore(session.subscribe, session.getSnapshot);
  const [hintOn, setHintOn] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [recordsOpen, setRecordsOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [soundOn, setSoundOn] = useState(false);
  const [historyReview, setHistoryReview] = useState<HandReview | null>(null);

  useEffect(() => session.subscribeActions((event) => audio.play(event.kind)), [session, audio]);

  useEffect(() => {
    if (!snapshot.canReview && reviewOpen) setReviewOpen(false);
  }, [snapshot.canReview, reviewOpen]);

  const handleStart = (opponentCount: number) => {
    setHintOn(false);
    setReviewOpen(false);
    setRecordsOpen(false);
    setSettingsOpen(false);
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
    setSettingsOpen(false);
    setHistoryReview(null);
    session.backToSetup();
  };

  const openRecords = () => setRecordsOpen(true);
  const openRecordsFromSettings = () => {
    setSettingsOpen(false);
    setRecordsOpen(true);
  };
  const toggleSound = () => {
    const next = !soundOn;
    setSoundOn(next);
    void audio.setEnabled(next);
  };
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
          <button
            type="button"
            className="topbar-btn topbar-gear"
            aria-label="设置"
            aria-haspopup="dialog"
            aria-expanded={settingsOpen}
            onClick={() => setSettingsOpen(true)}
          >
            <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false">
              <path
                fill="currentColor"
                d="M19.14 12.94c.04-.3.06-.61.06-.94s-.02-.64-.07-.94l2.03-1.58a.49.49 0 0 0 .12-.61l-1.92-3.32a.49.49 0 0 0-.59-.22l-2.39.96a7.03 7.03 0 0 0-1.62-.94l-.36-2.54a.48.48 0 0 0-.48-.41h-3.84a.48.48 0 0 0-.48.41l-.36 2.54c-.59.24-1.13.57-1.62.94l-2.39-.96a.48.48 0 0 0-.59.22L2.74 8.87a.47.47 0 0 0 .12.61l2.03 1.58c-.05.3-.07.62-.07.94s.02.64.07.94l-2.03 1.58a.49.49 0 0 0-.12.61l1.92 3.32c.12.22.37.3.59.22l2.39-.96c.5.38 1.03.7 1.62.94l.36 2.54c.05.24.25.41.48.41h3.84c.24 0 .44-.17.48-.41l.36-2.54c.59-.24 1.13-.56 1.62-.94l2.39.96c.22.08.47 0 .59-.22l1.92-3.32a.48.48 0 0 0-.12-.61l-2.03-1.58zM12 15.6A3.6 3.6 0 1 1 12 8.4a3.6 3.6 0 0 1 0 7.2z"
              />
            </svg>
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
      {settingsOpen && (
        <SettingsSheet
          soundOn={soundOn}
          onToggleSound={toggleSound}
          onOpenRecords={openRecordsFromSettings}
          onClose={() => setSettingsOpen(false)}
        />
      )}
      <ReviewSheet review={activeReview} onClose={closeReview} />
    </div>
  );
}
