import mongoose from "mongoose";

/**
 * Secondary cached connection to the "other" database that holds the Meta Ads
 * leads collection (`meta_leads`).
 *
 * URI resolution:
 *   1. META_LEADS_DB_URI (dedicated Meta Ads leads DB - preferred)
 *   2. MONGODB_URI (fallback so the feature works with a single database;
 *      meta_leads then lives alongside `leads` in the same DB)
 *
 * A separate connection is used so the `MetaLead` model is scoped to the Meta
 * DB and never collides with the `leads` collection/models.
 */
const g = globalThis as unknown as {
  _metaConn?: { conn: mongoose.Connection | null; p: Promise<mongoose.Connection> | null };
};
const cache = (g._metaConn ??= { conn: null, p: null });

export async function dbConnectMeta(): Promise<mongoose.Connection> {
  if (cache.conn) return cache.conn;

  const uri = process.env.META_LEADS_DB_URI || process.env.MONGODB_URI;
  if (!uri) throw new Error("META_LEADS_DB_URI (or MONGODB_URI fallback) is not set");

  cache.p ??= (async () => {
    const conn = mongoose.createConnection(uri, { bufferCommands: false });
    await new Promise<void>((resolve, reject) => {
      conn.once("connected", resolve);
      conn.once("error", reject);
    });
    return conn;
  })();

  try {
    cache.conn = await cache.p;
  } catch (e) {
    cache.p = null; // allow a retry on the next request
    throw e;
  }
  return cache.conn;
}

export function isMetaDbConfigured(): boolean {
  return Boolean(process.env.META_LEADS_DB_URI);
}
