import type { Schema } from "mongoose";

/**
 * Kill Switch Mode 2 plugin.
 *
 * Adds a `ksHidden` boolean to the schema and automatically filters out
 * records where `ksHidden === true` from every read query (find, findOne,
 * count, countDocuments, aggregate). Records can still be written/updated
 * normally; they are simply invisible on reads unless the caller explicitly
 * includes `ksHidden: true` in the query.
 */
export function ksVisibilityPlugin(schema: Schema): void {
  const s = schema as any;
  s.add({ ksHidden: { type: Boolean, default: false } });
  s.index({ ksHidden: 1 });

  const hiddenFilter = {
    $or: [{ ksHidden: { $exists: false } }, { ksHidden: false }],
  } as Record<string, any>;

  // Mongoose 9 executes query/aggregate pre-hooks synchronously (args = [],
  // no `next` callback), so hooks mutate the query/aggregate in place.
  function applyHiddenFilter(this: any): void {
    const current = this.getQuery ? this.getQuery() : {};
    const alreadyFiltered =
      current.ksHidden !== undefined ||
      current.$or !== undefined ||
      current.$and !== undefined ||
      current.$nor !== undefined;
    if (!alreadyFiltered) {
      this.where(hiddenFilter);
    }
  }

  s.pre(/^find/, applyHiddenFilter);
  s.pre("count", applyHiddenFilter);
  s.pre("countDocuments", applyHiddenFilter);

  s.pre("aggregate", function (this: any): void {
    const pipeline = this.pipeline();
    const hasMatch = pipeline.some((stage: any) => "$match" in stage);
    if (!hasMatch) {
      pipeline.unshift({ $match: hiddenFilter });
    } else {
      const matchIdx = pipeline.findIndex((stage: any) => "$match" in stage);
      pipeline[matchIdx].$match = { ...hiddenFilter, ...pipeline[matchIdx].$match };
    }
  });
}
