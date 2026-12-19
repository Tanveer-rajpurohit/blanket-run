/* eslint-disable @typescript-eslint/no-unused-vars -- red-phase stubs, replaced by the implementation */
import type { Atlas } from "@repo/domain";
import type { Actor } from "../auth/identity.ts";

const todo = (): never => {
  throw new Error("not implemented");
};
export const atlas = async (): Promise<Atlas> => todo();
export const addListing = async (actor: Actor, input: unknown) => todo();
export const claimListing = async (actor: Actor, orgId: string, details: unknown) => todo();
export const signup = async (actor: Actor, input: unknown) => todo();
export const queue = async (actor: Actor) => todo();
export const approve = async (actor: Actor, orgId: string) => todo();
export const reject = async (actor: Actor, orgId: string, note: string) => todo();
export const resubmit = async (actor: Actor, orgId: string) => todo();
