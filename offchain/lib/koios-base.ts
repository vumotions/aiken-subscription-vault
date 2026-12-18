/** Koios base URL: the same-origin proxy in the browser (Koios blocks direct
 *  browser calls via CORS — see app/koios/[...path]/route.ts), direct
 *  elsewhere. A base URL starting with "http" is KoiosProvider's custom-host
 *  form. Kept apart from provider.ts so callers that only poll Koios don't
 *  load Mesh. */
export function koiosBase(): string {
  return typeof window === "undefined"
    ? "https://preprod.koios.rest/api/v1"
    : `${window.location.origin}/koios`;
}
