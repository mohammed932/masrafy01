/**
 * The campaign an application came from (v37.14.0): `facebook`, `google-ads`… as the link that
 * opened the app named it, or `app` when no campaign link did. Shown as the app sent it, except
 * `app`, which reads as words.
 */
export function leadSourceLabel(source: string): string {
  return source === 'app' ? $localize`:@@apps.source.app:App (no campaign)` : source;
}
