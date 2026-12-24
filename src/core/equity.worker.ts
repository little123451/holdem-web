import { calculateActualEquity, estimateEquitySeeded } from "./equity.ts";

interface EstimateWorkerRequest {
  mode?: "estimate";
  id: number;
  hole: string[];
  board: string[];
  opponents: number;
  iterations: number;
  seedKey: string;
}

interface ActualWorkerRequest {
  mode: "actual";
  id: number;
  hole: string[];
  board: string[];
  opponents: string[][];
  deadCards: string[];
}

type EquityWorkerRequest = EstimateWorkerRequest | ActualWorkerRequest;

const ctx = self as unknown as {
  onmessage: ((ev: MessageEvent<EquityWorkerRequest>) => void) | null;
  postMessage: (message: unknown) => void;
};

ctx.onmessage = (ev) => {
  const req = ev.data;
  try {
    if (req.mode === "actual") {
      const result = calculateActualEquity({
        hole: req.hole,
        board: req.board,
        opponents: req.opponents,
        deadCards: req.deadCards,
      });
      ctx.postMessage({ id: req.id, result });
    } else {
      const equity = estimateEquitySeeded(req.hole, req.board, req.opponents, req.iterations, req.seedKey);
      ctx.postMessage({ id: req.id, result: { equity, iterations: req.iterations } });
    }
  } catch (err) {
    ctx.postMessage({ id: req.id, error: err instanceof Error ? err.message : String(err) });
  }
};
