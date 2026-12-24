import type { GameState } from "@pokertools/types";
import type { HandRecord, HandReview } from "./types.ts";

export const HISTORY_DB_NAME = "holdem-web-history";
export const HISTORY_STORE = "hands";
export const HISTORY_LIMIT = 1000;

export interface HistoryStore {
  add(record: HandRecord): Promise<void>;
  list(): Promise<HandRecord[]>;
  clear(): Promise<void>;
}

function didReachShowdown(finalState: GameState): boolean {
  // show-down winners have a real hand/rank; a walk or all-fold win is "Uncontested" / no hand.
  return (finalState.winners ?? []).some(
    (winner) => winner.handRank !== "Uncontested" && (winner.hand?.length ?? 0) > 0,
  );
}

export function makeHandRecord(
  review: HandReview,
  sessionId: string,
  finalState: GameState,
  timestamp: number = Date.now(),
): HandRecord {
  const hero = review.seats.find((seat) => seat.seat === review.heroSeat);
  if (!hero) throw new Error("hero seat missing in review");
  const reachedShowdown = didReachShowdown(finalState);
  return {
    schemaVersion: 1,
    id: `${sessionId}:${review.handId}`,
    sessionId,
    timestamp,
    heroSeat: review.heroSeat,
    review,
    heroNet: hero.endingStack - hero.startingStack,
    heroIsWinner: hero.wonAmount > 0,
    reachedShowdown,
    heroWentToShowdown: reachedShowdown && !hero.folded,
  };
}

/** In-memory store for tests and as a structural reference. */
export class MemoryHistoryStore implements HistoryStore {
  private records: HandRecord[] = [];

  async add(record: HandRecord): Promise<void> {
    const index = this.records.findIndex((r) => r.id === record.id);
    if (index >= 0) this.records[index] = record;
    else this.records.push(record);
    if (this.records.length > HISTORY_LIMIT) {
      this.records.sort((a, b) => a.timestamp - b.timestamp);
      this.records = this.records.slice(-HISTORY_LIMIT);
    }
  }

  async list(): Promise<HandRecord[]> {
    return [...this.records].sort((a, b) => b.timestamp - a.timestamp);
  }

  async clear(): Promise<void> {
    this.records = [];
  }
}

function requestToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("IndexedDB request failed"));
  });
}

function transactionDone(tx: IDBTransaction): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("IndexedDB transaction failed"));
    tx.onabort = () => reject(tx.error ?? new Error("IndexedDB transaction aborted"));
  });
}

/** IndexedDB-backed hand history (local only, per origin). */
export class IndexedDbHistoryStore implements HistoryStore {
  private dbPromise: Promise<IDBDatabase> | null = null;

  private open(): Promise<IDBDatabase> {
    if (this.dbPromise) return this.dbPromise;
    this.dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(HISTORY_DB_NAME, 1);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(HISTORY_STORE)) {
          const store = db.createObjectStore(HISTORY_STORE, { keyPath: "id" });
          store.createIndex("timestamp", "timestamp");
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error ?? new Error("IndexedDB open failed"));
      request.onblocked = () => reject(new Error("IndexedDB open blocked"));
    }).catch((err) => {
      this.dbPromise = null;
      throw err;
    });
    return this.dbPromise;
  }

  async add(record: HandRecord): Promise<void> {
    const db = await this.open();
    const tx = db.transaction(HISTORY_STORE, "readwrite");
    tx.objectStore(HISTORY_STORE).put(record);
    await transactionDone(tx);
    await this.trimToLimit(db);
  }

  private async trimToLimit(db: IDBDatabase): Promise<void> {
    const readTx = db.transaction(HISTORY_STORE, "readonly");
    const all = await requestToPromise(readTx.objectStore(HISTORY_STORE).getAll());
    if (all.length <= HISTORY_LIMIT) return;
    const extra = all.length - HISTORY_LIMIT;
    all.sort((a, b) => a.timestamp - b.timestamp);
    const tx = db.transaction(HISTORY_STORE, "readwrite");
    for (const old of all.slice(0, extra)) tx.objectStore(HISTORY_STORE).delete(old.id);
    await transactionDone(tx);
  }

  async list(): Promise<HandRecord[]> {
    const db = await this.open();
    const tx = db.transaction(HISTORY_STORE, "readonly");
    const records = await requestToPromise(tx.objectStore(HISTORY_STORE).getAll());
    return records.sort((a, b) => b.timestamp - a.timestamp);
  }

  async clear(): Promise<void> {
    const db = await this.open();
    const tx = db.transaction(HISTORY_STORE, "readwrite");
    tx.objectStore(HISTORY_STORE).clear();
    await transactionDone(tx);
  }
}

let browserStore: HistoryStore | null = null;
let browserStoreChecked = false;

export function getBrowserHistoryStore(): HistoryStore | null {
  if (browserStoreChecked) return browserStore;
  browserStoreChecked = true;
  if (typeof indexedDB === "undefined") {
    browserStore = null;
  } else {
    browserStore = new IndexedDbHistoryStore();
  }
  return browserStore;
}
