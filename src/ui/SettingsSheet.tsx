import { useEffect, useRef } from "react";

interface SettingsSheetProps {
  soundOn: boolean;
  onToggleSound: () => void;
  onOpenRecords: () => void;
  onClose: () => void;
}

function SettingsSwitch({
  labelId,
  checked,
  disabled = false,
  onClick,
}: {
  labelId: string;
  checked: boolean;
  disabled?: boolean;
  onClick?: () => void;
}) {
  return (
    <button
      type="button"
      className="settings-switch"
      role="switch"
      aria-checked={checked}
      aria-labelledby={labelId}
      disabled={disabled}
      onClick={onClick}
    >
      <span className="settings-switch-track" aria-hidden="true">
        <span className="settings-switch-knob" />
      </span>
      <span className="settings-switch-state" aria-hidden="true">
        {disabled ? "—" : checked ? "开" : "关"}
      </span>
    </button>
  );
}

export function SettingsSheet({ soundOn, onToggleSound, onOpenRecords, onClose }: SettingsSheetProps) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus({ preventScroll: true });
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onCloseRef.current();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  return (
    <div
      className="settings-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        className="settings-sheet pixel-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-title"
      >
        <header className="settings-header">
          <h2 id="settings-title">设置</h2>
          <button
            ref={closeRef}
            type="button"
            className="review-close"
            aria-label="关闭设置"
            onClick={onClose}
          >
            ✕
          </button>
        </header>

        <div className="settings-body">
          <section className="settings-group">
            <h3 className="settings-group-title">声音</h3>
            <div className="settings-row">
              <span id="settings-sfx-label" className="settings-label">
                音效
              </span>
              <SettingsSwitch
                labelId="settings-sfx-label"
                checked={soundOn}
                onClick={onToggleSound}
              />
            </div>
            <div className="settings-row is-disabled">
              <span id="settings-music-label" className="settings-label">
                音乐
              </span>
              <SettingsSwitch labelId="settings-music-label" checked={false} disabled />
            </div>
          </section>

          <div className="settings-divider" aria-hidden="true" />

          <section className="settings-group">
            <h3 className="settings-group-title">内容</h3>
            <button type="button" className="settings-link" onClick={onOpenRecords}>
              <span>记录与统计</span>
              <span className="settings-link-arrow" aria-hidden="true">
                ›
              </span>
            </button>
          </section>
        </div>
      </section>
    </div>
  );
}
