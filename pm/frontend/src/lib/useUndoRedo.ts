"use client";

import { useState, useCallback, useRef } from "react";

type HistoryState<T> = {
  past: T[];
  present: T;
  future: T[];
};

export function useUndoRedo<T>(initialState: T, maxHistory: number = 20) {
  const [history, setHistory] = useState<HistoryState<T>>({
    past: [],
    present: initialState,
    future: [],
  });
  const historyRef = useRef<HistoryState<T>>(history);

  const commit = useCallback((next: HistoryState<T>) => {
    historyRef.current = next;
    setHistory(next);
  }, []);

  const canUndo = history.past.length > 0;
  const canRedo = history.future.length > 0;

  const set = useCallback(
    (newState: T | ((prev: T) => T)) => {
      const current = historyRef.current;
      const computedState =
        typeof newState === "function"
          ? (newState as (prev: T) => T)(current.present)
          : newState;

      if (computedState === current.present) return;

      const nextPast = [...current.past, current.present];
      if (nextPast.length > maxHistory) {
        nextPast.splice(0, nextPast.length - maxHistory);
      }

      commit({
        past: nextPast,
        present: computedState,
        future: [],
      });
    },
    [maxHistory, commit]
  );

  const reset = useCallback(
    (newInitialState: T) => {
      commit({
        past: [],
        present: newInitialState,
        future: [],
      });
    },
    [commit]
  );

  const undo = useCallback((): T | null => {
    const current = historyRef.current;
    if (current.past.length === 0) return null;
    const previous = current.past[current.past.length - 1];
    const newPast = current.past.slice(0, current.past.length - 1);
    commit({
      past: newPast,
      present: previous,
      future: [current.present, ...current.future],
    });
    return previous;
  }, [commit]);

  const redo = useCallback((): T | null => {
    const current = historyRef.current;
    if (current.future.length === 0) return null;
    const next = current.future[0];
    const newFuture = current.future.slice(1);
    commit({
      past: [...current.past, current.present],
      present: next,
      future: newFuture,
    });
    return next;
  }, [commit]);

  return {
    state: history.present,
    set,
    reset,
    undo,
    redo,
    canUndo,
    canRedo,
    historyLength: history.past.length,
  };
}
