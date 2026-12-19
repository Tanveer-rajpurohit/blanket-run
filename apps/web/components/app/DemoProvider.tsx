"use client";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { demoCities } from "@repo/domain";
import { isMockMode } from "@/lib/api";
import { useDemo } from "@/lib/demo/store";
import { useWhere } from "@/lib/where";

const Hydrated = createContext(false);

const RELOAD_MS = 20_000;

/** In live mode, keeps the store and the places list in step with the API. */
function useLiveData(isOn: boolean) {
  const client = useQueryClient();
  const session = useDemo((s) => s.session);
  const orgs = useDemo((s) => s.orgs);
  const loaded = useDemo((s) => s.loaded);
  useQuery({
    queryKey: ["live", session?.role, session?.id, session?.orgId],
    queryFn: async () => {
      await useDemo.getState().refresh();
      return Date.now();
    },
    enabled: isOn,
    refetchInterval: RELOAD_MS,
  });
  useEffect(() => {
    if (isOn && loaded && orgs.length) client.setQueryData(["atlas"], { cities: demoCities, orgs, isDemo: false });
  }, [isOn, loaded, orgs, client]);
  return loaded;
}

/** Loads the saved state after the first render, so server and client HTML match. */
export default function DemoProvider({ children }: { children: ReactNode }) {
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => {
    Promise.all([useDemo.persist.rehydrate(), useWhere.persist.rehydrate()]).finally(() => setHydrated(true));
  }, []);
  const loaded = useLiveData(hydrated && !isMockMode());
  return <Hydrated.Provider value={hydrated && loaded}>{children}</Hydrated.Provider>;
}

export const useHydrated = () => useContext(Hydrated);
