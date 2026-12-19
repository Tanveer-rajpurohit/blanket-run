"use client";
import { useRef, useState } from "react";
import { errorMessage } from "./demo/store";

/** Runs one action at a time, so a double tap never sends it twice, and reports a refusal in words. */
export function useAction(onError: (message: string) => void) {
  const running = useRef(false);
  const [busy, setBusy] = useState(false);
  const run = async (action: () => Promise<unknown>) => {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    try {
      await action();
    } catch (error) {
      onError(errorMessage(error));
    } finally {
      running.current = false;
      setBusy(false);
    }
  };
  return { busy, run };
}
