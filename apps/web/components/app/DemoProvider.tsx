"use client";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { useDemo } from "@/lib/demo/store";

const Hydrated = createContext(false);

/** Loads the saved demo state after the first render, so server and client HTML match. */
export default function DemoProvider({ children }: { children: ReactNode }) {
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => {
    Promise.resolve(useDemo.persist.rehydrate()).finally(() => setHydrated(true));
  }, []);
  return <Hydrated.Provider value={hydrated}>{children}</Hydrated.Provider>;
}

export const useHydrated = () => useContext(Hydrated);
