// Normalize common Amharic (Ge'ez) homophone characters for inclusive search (FR-DIS-008)
const AMHARIC_EQUIVALENTS: Array<[RegExp, string]> = [
  [/[ሀሐኀ]/g, "ሀ"],
  [/[ሁሑኁ]/g, "ሁ"],
  [/[ሂሒኂ]/g, "ሂ"],
  [/[ሃሓኃ]/g, "ሃ"],
  [/[ሄሔኄ]/g, "ሄ"],
  [/[ህሕኅ]/g, "ህ"],
  [/[ሆሖኆ]/g, "ሆ"],
  [/[ሰሠ]/g, "ሰ"],
  [/[ሱሡ]/g, "ሱ"],
  [/[ሲሢ]/g, "ሲ"],
  [/[ሳሣ]/g, "ሳ"],
  [/[ሴሤ]/g, "ሴ"],
  [/[ስሥ]/g, "ስ"],
  [/[ሶሦ]/g, "ሶ"],
  [/[አዐ]/g, "አ"],
  [/[ኡዑ]/g, "ኡ"],
  [/[ኢዒ]/g, "ኢ"],
  [/[ኣዓ]/g, "ኣ"],
  [/[ኤዔ]/g, "ኤ"],
  [/[እዕ]/g, "እ"],
  [/[ኦዖ]/g, "ኦ"],
  [/[ጸፀ]/g, "ጸ"],
  [/[ጹፁ]/g, "ጹ"],
  [/[ጺፂ]/g, "ጺ"],
  [/[ጻፃ]/g, "ጻ"],
  [/[ጼፄ]/g, "ጼ"],
  [/[ጽፅ]/g, "ጽ"],
  [/[ጾፆ]/g, "ጾ"],
];

export function normalizeAmharic(input: string): string {
  let out = input.trim().toLowerCase();
  for (const [pattern, replacement] of AMHARIC_EQUIVALENTS) {
    out = out.replace(pattern, replacement);
  }
  return out;
}

export function matchesNormalizedQuery(haystack: string | null | undefined, query: string): boolean {
  if (!haystack) return false;
  const normHaystack = normalizeAmharic(haystack);
  const normQuery = normalizeAmharic(query);
  if (!normQuery) return false;
  return normHaystack.includes(normQuery);
}
