import { estimateEquitySeeded } from "./equity.ts";

interface EquityWorkerRequest {
  id: number;
  hole: string[];
  board: string[];
  opponents: number;
  iterations: number;
  seedKey: string;
}

const ctx = self as unknown as {
  onmessage: ((ev: MessageEvent<EquityWorkerRequest>) => void) | null;
  postMessage: (message: unknown) => void;
};

ctx.onmessage = (ev) => {
  const req = ev.data;
  try {
    const equity = estimateEquitySeeded(req.hole, req.board, req.opponents, req.iterations, req.seedKey);
    ctx.postMessage({ id: req.id, result: { equity, iterations: req.iterations } });
  } catch (err) {
    ctx.postMessage({ id: req.id, error: err instanceof Error ? err.message : String(err) });
  }
};
