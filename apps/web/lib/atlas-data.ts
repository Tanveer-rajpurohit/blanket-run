import { demoCities, demoOrgs, demoToAtlas, type Atlas, type AtlasOrg } from "@repo/domain";

export type { AtlasNeed, AtlasOrg } from "@repo/domain";

export interface AtlasData extends Atlas {
  /** True when the data is the built-in demo set, shown as a label in the UI. */
  isDemo: boolean;
}

/** The same demo set the backend seeds, so mock mode and Docker mode match. */
export const demoAtlas = (): AtlasData => ({
  cities: demoCities,
  orgs: demoOrgs.map((o): AtlasOrg => demoToAtlas(o)),
  isDemo: true,
});

/** Yamuna course through Delhi NCR (approximate, for the map plate only). */
export const yamuna: [number, number][] = [
  [28.88, 77.2], [28.8, 77.22], [28.72, 77.235], [28.68, 77.245], [28.64, 77.255],
  [28.6, 77.265], [28.57, 77.28], [28.54, 77.3], [28.5, 77.32], [28.44, 77.34], [28.38, 77.35],
];
