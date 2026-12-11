export interface SourceOption {
  label: string;
  value: string;
  active: boolean;
  order: number;
}

export const DEFAULT_SOURCE_OPTIONS: SourceOption[] = [
  { label: "Online", value: "Online", active: true, order: 0 },
  { label: "Offline", value: "Offline", active: true, order: 1 },
];

/**
 * Pure, Node-free source normalizer.
 * - trims and performs case-insensitive match against provided activeOptions
 * - maps legacy "online" / "ONLINE" -> "Online", "offline" -> "Offline"
 * - maps "unknown", "", null, undefined, or no match -> null
 */
export function normalizeSourceValue(
  input: unknown,
  activeOptions: SourceOption[] = DEFAULT_SOURCE_OPTIONS
): "Online" | "Offline" | string | null {
  if (input === null || input === undefined) return null;
  const str = String(input).trim();
  if (!str) return null;

  const lower = str.toLowerCase();
  if (lower === "unknown") return null;

  for (const opt of activeOptions) {
    if (opt.active && opt.value.toLowerCase().trim() === lower) {
      return opt.value;
    }
  }

  if (lower === "online") return "Online";
  if (lower === "offline") return "Offline";

  return null;
}

/**
 * Pure, Node-free query parameter parser for lead source.
 */
export function parseSourceFromParams(
  searchParamsInput: URLSearchParams | string | Record<string, string | string[] | undefined> | null | undefined,
  activeOptions: SourceOption[] = DEFAULT_SOURCE_OPTIONS
): string | null {
  if (!searchParamsInput) return null;

  const params: URLSearchParams =
    typeof searchParamsInput === "string"
      ? new URLSearchParams(searchParamsInput.startsWith("?") ? searchParamsInput.slice(1) : searchParamsInput)
      : searchParamsInput instanceof URLSearchParams
      ? searchParamsInput
      : (() => {
          const sp = new URLSearchParams();
          for (const [key, val] of Object.entries(searchParamsInput)) {
            if (val === undefined) continue;
            if (Array.isArray(val)) {
              for (const v of val) sp.append(key, v);
            } else {
              sp.append(key, val);
            }
          }
          return sp;
        })();

  const explicitSource = params.get("source");
  if (explicitSource) {
    const normalized = normalizeSourceValue(explicitSource, activeOptions);
    if (normalized) return normalized;
  }

  for (const key of params.keys()) {
    const normalized = normalizeSourceValue(key, activeOptions);
    if (normalized) return normalized;
  }

  return null;
}
