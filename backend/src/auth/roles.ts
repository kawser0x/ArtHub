import { z } from "zod";

export const role = z.enum(["buyer", "artist", "admin"]);
export const signupRole = role.exclude(["admin"]);
export type Role = z.infer<typeof role>;
