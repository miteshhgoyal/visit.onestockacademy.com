import "server-only";
import { getActiveSourceOptions } from "./source-options";
import {
  normalizeSourceValue,
  parseSourceFromParams,
  type SourceOption,
} from "./source-types";

/**
 * Normalizes any raw source input to canonical text: "Online" | "Offline" | string | null.
 * Uses active options loaded from disk on the server when activeOptions is not provided.
 */
export function normalizeSource(
  input: unknown,
  activeOptions?: SourceOption[]
): "Online" | "Offline" | string | null {
  return normalizeSourceValue(input, activeOptions ?? getActiveSourceOptions());
}

/**
 * Parses the lead source from query parameters on the server.
 */
export function parseSource(
  searchParamsInput: URLSearchParams | string | Record<string, string | string[] | undefined> | null | undefined,
  activeOptions?: SourceOption[]
): string | null {
  return parseSourceFromParams(searchParamsInput, activeOptions ?? getActiveSourceOptions());
}

export const parseSourceQuery = parseSource;
