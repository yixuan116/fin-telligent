/** What api.js and pages.js share: the refusal a caller may read, and the
    shapes both check with. */
import { z } from "zod";

export class Refused extends Error {}
export function check(schema, value) {
  const r = schema.safeParse(value);
  if (r.success) return r.data;
  throw new Refused("Invalid input: " + r.error.issues.map((i) =>
    i.code === "unrecognized_keys" ? `${i.keys.join(", ")}: not a field of this canvas` : `${i.path.join(".") || "item"}: ${i.message}`).join("; "));
}
export const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "must be YYYY-MM-DD")
  .refine((v) => { const d = new Date(v + "T00:00:00Z"); return !isNaN(d) && d.toISOString().slice(0, 10) === v; }, "is not a real date");
export const webLink = z.string().max(2000).refine((v) => { try { return /^https?:$/.test(new URL(v).protocol); } catch { return false; } }, "must be an http or https address");
export const words = (max) => z.string().trim().min(1).max(max);
/* A section's name is one line, as the page keeps it after a rename. */
export const secName = z.string().transform((v) => v.replace(/\s+/g, " ").trim()).pipe(words(40));
