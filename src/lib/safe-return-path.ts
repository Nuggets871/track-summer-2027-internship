/** Read a return path from an untrusted query parameter without allowing a
 * redirect off this site. The signed-out frame uses this when a sign-in link
 * includes `suite`; a missing or invalid value returns to the home page. */
export function nextPath(suite: string | string[] | undefined | null): string {
  const value = Array.isArray(suite) ? suite[0] : suite;
  if (!value || !value.startsWith("/") || value.startsWith("//")) return "/";
  return value;
}
