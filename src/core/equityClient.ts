import { calculateActualEquity, estimateEquitySeeded } from "./equity.ts";

export interface EquityRequest {
  hole: string[];
  board: string[];
  opponents: number;
  iterations?: number;
}

export interface EquityResult {
  equity: number;
  iterations?: number;
  totalRunouts?: number;
}

export interface ActualEquityRequest {
  hole: string[];
  board: string[];
  opponents: string[][];
  deadCards: string[];
}

export const DEFAULT_EQUITY_ITERATIONS = 4000;

export function equityKey(req: EquityRequest): string {
  const iterations = req.iterations ?? DEFAULT_EQUITY_ITERATIONS;
  const hole = [...req.hole].sort().join("-");
  const board = [...req.board].sort().join("-");
  return `${hole}|${board}|${req.opponents}|${iterations}`;
}

export function actualEquityKey(req: ActualEquityRequest): string {
  const hole = [...req.hole].sort().join("-");
  const board = [...req.board].sort().join("-");
  const opponents = req.opponents
    .map((hand) => [...hand].sort().join("-"))
    .sort()
    .join("|");
  const deadCards = [...req.deadCards].sort().join("-");
  return `actual|${hole}|${board}|${opponents}|${deadCards}`;
}

interface WorkerReply {
  id: number;
  result?: EquityResult;
  error?: string;
}

/**
 * Lazy persistent Web Worker with an in-memory cache. If Worker is unavailable,
 * computes synchronously on the main thread instead.
 */
export class EquityClient {
  private worker: Worker | null = null;
  private workerFailed = false;
  private nextId = 1;
  private pending = new Map<number, { resolve: (r: EquityResult) => void; reject: (e: Error) => void }>();
  private cache = new Map<string, EquityResult>();

  peek(req: EquityRequest): EquityResult | undefined {
    return this.cache.get(equityKey(req));
  }

  peekActual(req: ActualEquityRequest): EquityResult | undefined {
    return this.cache.get(actualEquityKey(req));
  }

  request(req: EquityRequest): Promise<EquityResult> {
    const key = equityKey(req);
    const cached = this.cache.get(key);
    if (cached) return Promise.resolve(cached);
    const iterations = req.iterations ?? DEFAULT_EQUITY_ITERATIONS;
    const worker = this.getWorker();
    if (!worker) {
      const result = {
        equity: estimateEquitySeeded(req.hole, req.board, req.opponents, iterations, key),
        iterations,
      };
      this.cache.set(key, result);
      return Promise.resolve(result);
    }
    const id = this.nextId++;
    return new Promise<EquityResult>((resolve, reject) => {
      this.pending.set(id, {
        resolve: (result) => {
          this.cache.set(key, result);
          resolve(result);
        },
        reject,
      });
      worker.postMessage({ id, hole: req.hole, board: req.board, opponents: req.opponents, iterations, seedKey: key });
    });
  }

  /** Exact post-hand equity against known opponent hands (uses the same worker/cache). */
  requestActual(req: ActualEquityRequest): Promise<EquityResult> {
    const key = actualEquityKey(req);
    const cached = this.cache.get(key);
    if (cached) return Promise.resolve(cached);
    const worker = this.getWorker();
    if (!worker) {
      const result = calculateActualEquity({
        hole: req.hole,
        board: req.board,
        opponents: req.opponents,
        deadCards: req.deadCards,
      });
      this.cache.set(key, result);
      return Promise.resolve(result);
    }
    const id = this.nextId++;
    return new Promise<EquityResult>((resolve, reject) => {
      this.pending.set(id, {
        resolve: (result) => {
          this.cache.set(key, result);
          resolve(result);
        },
        reject,
      });
      worker.postMessage({
        mode: "actual",
        id,
        hole: req.hole,
        board: req.board,
        opponents: req.opponents,
        deadCards: req.deadCards,
      });
    });
  }

  private getWorker(): Worker | null {
    if (this.worker || this.workerFailed) return this.worker;
    if (typeof Worker === "undefined") {
      this.workerFailed = true;
      return null;
    }
    try {
      const worker = new Worker(new URL("./equity.worker.ts", import.meta.url), { type: "module" });
      worker.onmessage = (ev: MessageEvent<WorkerReply>) => {
        const msg = ev.data;
        const entry = this.pending.get(msg.id);
        if (!entry) return;
        this.pending.delete(msg.id);
        if (msg.result) entry.resolve(msg.result);
        else entry.reject(new Error(msg.error ?? "equity worker failed"));
      };
      worker.onerror = () => {
        for (const entry of this.pending.values()) entry.reject(new Error("equity worker crashed"));
        this.pending.clear();
        this.worker = null;
        this.workerFailed = true;
      };
      this.worker = worker;
      return worker;
    } catch {
      this.workerFailed = true;
      return null;
    }
  }
}

export const equityClient = new EquityClient();
