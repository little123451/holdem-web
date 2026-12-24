export type BgmLoopMode = "single" | "list";

export interface BgmConfig {
  /** Filled with local track URLs once background music is selected. */
  tracks: readonly string[];
  loopMode: BgmLoopMode;
}

/**
 * Placeholder for the future music layer. It is intentionally empty: the
 * settings entry stays unavailable until a track and the playback wiring exist.
 */
export const BGM_CONFIG: BgmConfig = {
  tracks: [],
  loopMode: "single",
};
