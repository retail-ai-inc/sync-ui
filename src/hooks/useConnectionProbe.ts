import { useCallback, useEffect, useRef, useState } from 'react';
import { testConnection } from '@/services/ant-design-pro/sync';

export type ProbeParams = Parameters<typeof testConnection>[0];

export interface ProbeState {
  status: 'idle' | 'testing' | 'ok' | 'failed';
  tables: string[];
  /** The parameters that last connected. The object is stable until they change. */
  params?: ProbeParams;
}

const idle: ProbeState = { status: 'idle', tables: [] };

// A connection that has already been verified is not tested again until one of
// its values changes, so moving between steps costs no extra round trips.
export function useConnectionProbe() {
  const request = useRef<AbortController>();
  const verified = useRef<{ key: string; tables: string[] }>();
  const [state, setState] = useState<ProbeState>(idle);

  useEffect(() => () => request.current?.abort(), []);

  const reset = useCallback(() => {
    request.current?.abort();
    verified.current = undefined;
    setState(idle);
  }, []);

  /** Resolves to the tables of the database, or to undefined if it did not connect. */
  const test = useCallback(async (params: ProbeParams, force = false) => {
    const key = JSON.stringify(params);
    if (!force && verified.current?.key === key) return verified.current.tables;
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    verified.current = undefined;
    setState({ status: 'testing', tables: [] });
    try {
      const result = await testConnection(params, controller.signal);
      if (controller.signal.aborted) return undefined;
      if (!result.success) throw new Error();
      const tables = result.data.tables ?? [];
      verified.current = { key, tables };
      setState({ status: 'ok', tables, params });
      return tables;
    } catch {
      if (!controller.signal.aborted) setState({ status: 'failed', tables: [] });
      return undefined;
    }
  }, []);

  return { ...state, test, reset };
}
