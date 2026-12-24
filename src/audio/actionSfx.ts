import type { ActionFeedbackKind } from "../core/actionEvents.ts";
import checkUrl from "../assets/audio/interface/click_001.ogg?url";
import callUrl from "../assets/audio/casino/chip-lay-1.ogg?url";
import betUrl from "../assets/audio/casino/chip-lay-2.ogg?url";
import raiseUrl from "../assets/audio/casino/chips-stack-3.ogg?url";
import allinUrl from "../assets/audio/casino/chips-handle-5.ogg?url";
import foldUrl from "../assets/audio/casino/card-slide-4.ogg?url";

interface SfxClip {
  url: string;
  gain: number;
}

/** Approved Kenney CC0 clips and mix levels from the local audio sample. */
const SFX_CLIPS: Record<ActionFeedbackKind, SfxClip> = {
  check: { url: checkUrl, gain: 0.65 },
  call: { url: callUrl, gain: 0.58 },
  bet: { url: betUrl, gain: 0.58 },
  raise: { url: raiseUrl, gain: 0.58 },
  allin: { url: allinUrl, gain: 0.7 },
  fold: { url: foldUrl, gain: 0.28 },
};

function createAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const AudioCtor =
    window.AudioContext ??
    (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtor) return null;
  try {
    return new AudioCtor();
  } catch {
    return null;
  }
}

/**
 * Browser audio output for the six action events.
 *
 * Audio is fetched and decoded up front, then played from memory with Web Audio.
 * The default is off and the enabled flag is intentionally never persisted.
 */
export class ActionSfx {
  private readonly context: AudioContext | null;
  private readonly master: GainNode | null;
  private readonly buffers = new Map<ActionFeedbackKind, AudioBuffer>();
  private readonly activeSources = new Set<AudioBufferSourceNode>();
  private readonly ready: Promise<void>;
  private enabled = false;
  private disposed = false;

  constructor() {
    const context = createAudioContext();
    this.context = context;
    let master: GainNode | null = null;
    if (context) {
      master = context.createGain();
      master.gain.value = 1;
      master.connect(context.destination);
    }
    this.master = master;
    this.ready = this.loadClips();
  }

  async setEnabled(enabled: boolean): Promise<void> {
    this.enabled = enabled;
    if (!enabled) {
      this.stopAll();
      return;
    }
    await this.ready;
    if (!this.enabled || this.disposed || !this.context) return;
    try {
      if (this.context.state === "suspended") await this.context.resume();
    } catch (error) {
      console.warn("audio context could not resume", error);
    }
    if (this.buffers.size === 0) await this.loadClips();
  }

  play(kind: ActionFeedbackKind): void {
    if (!this.enabled || this.disposed || !this.context || !this.master) return;
    const clip = SFX_CLIPS[kind];
    const buffer = this.buffers.get(kind);
    if (!clip || !buffer) return;

    if (this.context.state === "suspended") {
      void this.context.resume().catch(() => {});
    }
    const source = this.context.createBufferSource();
    source.buffer = buffer;
    const gain = this.context.createGain();
    gain.gain.value = clip.gain;
    source.connect(gain);
    gain.connect(this.master);
    source.onended = () => {
      this.activeSources.delete(source);
    };
    this.activeSources.add(source);
    source.start();
  }

  dispose(): void {
    this.disposed = true;
    this.enabled = false;
    this.stopAll();
    if (this.context && this.context.state !== "closed") {
      void this.context.close().catch(() => {});
    }
  }

  private async loadClips(): Promise<void> {
    const context = this.context;
    if (!context) return;
    await Promise.all(
      Object.entries(SFX_CLIPS).map(async ([kind, clip]) => {
        try {
          const response = await fetch(clip.url);
          if (!response.ok) return;
          const bytes = await response.arrayBuffer();
          const buffer = await context.decodeAudioData(bytes);
          if (!this.disposed) this.buffers.set(kind as ActionFeedbackKind, buffer);
        } catch (error) {
          console.warn("failed to load action sound", kind, error);
        }
      }),
    );
  }

  private stopAll(): void {
    for (const source of this.activeSources) {
      try {
        source.stop();
      } catch {
        // The source has already ended.
      }
    }
    this.activeSources.clear();
  }
}
