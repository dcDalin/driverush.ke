/**
 * A sign's address piece, from its name: "Bend to the left" → "bend-to-the-left".
 * No imports, so the prerender list (`prerender-paths.ts`, read by
 * `react-router.config.ts` outside the app's build) can use it too.
 */
export function signSlug(name: string): string {
  return name
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

/** Addresses under `/road-signs/` that belong to pages other than a sign. */
const NOT_SIGN_SLUGS = new Set([
  "warning-signs",
  "mandatory-signs",
  "prohibitory-signs",
  "information-signs",
  "pelican",
  "3d",
]);

/**
 * Signs whose name alone makes a poor address, by chart code: "In" and
 * "Out" were `/road-signs/in` and `/road-signs/out` (audit, 2026-12-13).
 * The old addresses redirect here (`RENAMED_SIGN_SLUGS`).
 */
const SLUG_BY_CODE: Readonly<Record<string, string>> = {
  "1.36": "way-in-sign",
  "1.37": "way-out-sign",
};

/** A renamed sign's old address and the one it has now. */
export const RENAMED_SIGN_SLUGS: Readonly<Record<string, string>> = {
  in: "way-in-sign",
  out: "way-out-sign",
};

/**
 * Every sign's address, in chart order. Several signs share a name (the
 * chart has seven "Route confirmatory sign"s), so a sign whose address is
 * already taken, by an earlier sign or another page, gets its code on the
 * end: "route-confirmatory-sign-1-15". The earlier sign keeps the plain one.
 */
export function signSlugs(
  signs: readonly { name?: string; code?: string }[],
): string[] {
  const taken = new Set(NOT_SIGN_SLUGS);
  return signs.map((sign) => {
    const plain =
      (sign.code ? SLUG_BY_CODE[sign.code] : undefined) ??
      signSlug(sign.name ?? "");
    const slug = taken.has(plain)
      ? `${plain}-${signSlug(sign.code ?? "")}`
      : plain;
    taken.add(slug);
    return slug;
  });
}
