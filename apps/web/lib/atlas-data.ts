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
