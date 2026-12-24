import { useEffect, useState } from "react";
import {
  DEFAULT_EQUITY_ITERATIONS,
  actualEquityKey,
  equityClient,
  equityKey,
  type ActualEquityRequest,
  type EquityRequest,
  type EquityResult,
} from "../core/equityClient.ts";

interface EquityState {
  key: string | null;
  result: EquityResult | null;
  loading: boolean;
  error: boolean;
}

const EMPTY: EquityState = { key: null, result: null, loading: false, error: false };

export function useEquity(request: EquityRequest | null): EquityState {
  const normalized: EquityRequest | null = request
    ? { ...request, iterations: request.iterations ?? DEFAULT_EQUITY_ITERATIONS }
    : null;
  const key = normalized ? equityKey(normalized) : null;
  const [state, setState] = useState<EquityState>(EMPTY);

  useEffect(() => {
    if (!normalized || key === null) {
      setState(EMPTY);
      return;
    }
    const cached = equityClient.peek(normalized);
    if (cached) {
      setState({ key, result: cached, loading: false, error: false });
      return;
    }
    let alive = true;
    setState({ key, result: null, loading: true, error: false });
    equityClient
      .request(normalized)
      .then((result) => {
        if (alive) setState({ key, result, loading: false, error: false });
      })
      .catch(() => {
        if (alive) setState({ key, result: null, loading: false, error: true });
      });
    return () => {
      alive = false;
    };
    // key captures every request field; normalized is derived from it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  if (!key) return EMPTY;
  if (state.key !== key) return { key, result: null, loading: true, error: false };
  return state;
}

/** Exact equity for the post-hand review; never used by the in-play hint panel. */
export function useActualEquity(request: ActualEquityRequest | null): EquityState {
  const key = request ? actualEquityKey(request) : null;
  const [state, setState] = useState<EquityState>(EMPTY);

  useEffect(() => {
    if (!request || key === null) {
      setState(EMPTY);
      return;
    }
    const cached = equityClient.peekActual(request);
    if (cached) {
      setState({ key, result: cached, loading: false, error: false });
      return;
    }
    let alive = true;
    setState({ key, result: null, loading: true, error: false });
    equityClient
      .requestActual(request)
      .then((result) => {
        if (alive) setState({ key, result, loading: false, error: false });
      })
      .catch(() => {
        if (alive) setState({ key, result: null, loading: false, error: true });
      });
    return () => {
      alive = false;
    };
    // key captures every request field; request is derived from it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  if (!key) return EMPTY;
  if (state.key !== key) return { key, result: null, loading: true, error: false };
  return state;
}
