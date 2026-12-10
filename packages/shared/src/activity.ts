import * as z from "zod";

const activityLimitSchema = z
  .string()
  .regex(/^[1-9]\d*$/, { error: "Must be a whole number from 1 to 50" })
  .transform(Number)
  .pipe(z.int().min(1).max(50));

export const activityFeedQuerySchema = z
  .strictObject({
    since: z.iso.datetime().optional(),
    limit: activityLimitSchema.optional(),
  })
  .transform(({ since, limit }) => ({
    since,
    limit: limit ?? 20,
  }));

export type ActivityFeedQuery = z.output<typeof activityFeedQuerySchema>;
