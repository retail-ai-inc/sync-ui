import { useEffect, useRef, useState } from 'react';
import { getTableSchema } from '@/services/ant-design-pro/sync';
import type { SchemaField } from '@/services/ant-design-pro/syncTypes';

type SchemaRequest = Omit<Parameters<typeof getTableSchema>[0], 'tableName'>;
type Results = Map<string, SchemaField[] | null>;

// Both editors keep a cache for the current connection step. Callers provide
// stable request and table objects so unrelated form edits do not restart work.
export function useTableFields(request: SchemaRequest, tables: string[], delay = 0) {
  const cache = useRef(new Map<string, SchemaField[]>());
  const [fields, setFields] = useState<Results>(new Map());
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    cache.current.clear();
    setFields(new Map());
  }, [request]);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const queue = tables.filter((table) => !cache.current.has(table));
    let next = 0;
    async function worker() {
      while (!signal.aborted && next < queue.length) {
        const tableName = queue[next++];
        try {
          const response = await getTableSchema({ ...request, tableName }, signal);
          if (signal.aborted) return;
          if (!response.success) throw new Error();
          const list = response.data.fields ?? [];
          cache.current.set(tableName, list);
          setFields((current) => new Map(current).set(tableName, list));
        } catch {
          if (!signal.aborted) setFields((current) => new Map(current).set(tableName, null));
        }
      }
    }
    const start = () => {
      for (let i = 0; i < Math.min(3, queue.length); i++) worker();
    };
    // Rapid regular-expression edits can select hundreds of tables for a single keystroke.
    const timer = delay && queue.length ? setTimeout(start, delay) : undefined;
    if (!timer) start();
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [request, tables, attempt, delay]);

  return {
    fields,
    retry: () => {
      setFields(new Map(cache.current));
      setAttempt((n) => n + 1);
    },
  };
}
