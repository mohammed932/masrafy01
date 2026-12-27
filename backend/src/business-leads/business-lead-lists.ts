/**
 * v37.11.0 — the business-loan form (`masrafy-business-loan-spec.md`): its three lists and the
 * pure rules around the contact number. No I/O here.
 *
 * The lists are the operator's, on Manage values; the code reads them by these keys:
 *   · `business_activity` — what the company does (Industrial / Services / Commercial).
 *   · `business_revenue`  — the yearly-revenue bands the customer picks from.
 *   · `business_size`     — the company size the team works in. Each revenue band is FILED
 *     UNDER one (its `parentKey`), and that is how a lead's size is worked out: on the server,
 *     at submit, never asked of the customer and never sent to the app.
 */
export const BUSINESS_ACTIVITY_TYPE = 'business_activity' as const;
export const BUSINESS_REVENUE_TYPE = 'business_revenue' as const;
export const BUSINESS_SIZE_TYPE = 'business_size' as const;

/** The two languages the form is filled in; stored on the lead for the team's call. */
export const BUSINESS_LEAD_LANGUAGES = ['ar', 'en'] as const;
export type BusinessLeadLanguage = (typeof BUSINESS_LEAD_LANGUAGES)[number];

/** A campaign name (`facebook`, `ramadan-2027`) — or `app` when the lead came from the app. */
export const BUSINESS_LEAD_SOURCE_PATTERN = /^[a-z0-9-]{1,40}$/i;
export const BUSINESS_LEAD_DEFAULT_SOURCE = 'app';

/** "Your name or company" is optional and at most this long. */
export const BUSINESS_LEAD_NAME_MAX = 120;

/**
 * The number as the team dials it: digits only, with the country code.
 *
 * Arabic-Indic digits (٠–٩, and the Persian ۰–۹ some keyboards send) read as their Latin
 * values; spaces, dashes, brackets and a leading `+` go; a `00` international prefix goes; an
 * Egyptian mobile typed locally (`010…`, eleven digits) gains its `20`. Anything that is not
 * then 8–15 digits (E.164's longest) is not a number anyone can call: `null`.
 */
export function normaliseLeadPhone(raw: string): string | null {
  const latin = raw
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
  let digits = latin.replace(/\D/g, '');
  if (digits.startsWith('00')) digits = digits.slice(2);
  if (/^01\d{9}$/.test(digits)) digits = `2${digits}`;
  return digits.length >= 8 && digits.length <= 15 ? digits : null;
}

/**
 * The account's mobile as a starting value for the form's number field: an Egyptian mobile the
 * way it is typed at home (`010…`), anything else with its `+`. `null` when there is none.
 */
export function localLeadPhone(stored: string | null): string | null {
  if (!stored) return null;
  const digits = normaliseLeadPhone(stored);
  if (!digits) return null;
  return /^201\d{9}$/.test(digits) ? `0${digits.slice(2)}` : `+${digits}`;
}
