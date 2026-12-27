/**
 * The three mortgage questions (v37.10.0) — the applicant's situation, the unit's value and its
 * type — from the client's mortgage calculator ("Masrafy mortgage check").
 *
 * They follow the car questions' model exactly (`car-questions.ts`): ordinary questions, not
 * fixed, asked on a mortgage program because it TICKED them (`program_name_question_addition`).
 * Every name offered under mortgage gets the ticks once — migration
 * `20261224110000_mortgage_questions` on an existing database, `seed-questionnaire.ts` /
 * `seed-program-catalog.ts` on a fresh one, and the admin's own write when a name is newly
 * offered under mortgage. From then on the ticks, the wording and the order are the admin's.
 *
 * What each one is FOR:
 *
 *   - `mortgage_situation` — "I have a unit" / "I need a unit". Recorded only (operator,
 *     2026-12-24): the calculation is the same for both, no program is hidden by it; the
 *     admin's applications list counts and filters mortgage leads by it.
 *   - `mortgage_unit_value` — the unit's price, or today's value of the unit the applicant
 *     owns. A NUMBER bound to the `mortgage_unit_value` fact: the engine reads it as the
 *     property value, so a program's financed share (`loanLimits.ltvCeilingPercent`) caps the
 *     loan at that share of it (`ltv-ceiling.ts`).
 *   - `mortgage_unit_type` — residential / commercial / North Coast. Collected for the record;
 *     no program reads it.
 *
 * One list for both seeds and the admin's tick-on-offer write. A fourth mortgage question is
 * the admin's to add to mortgage programs on the Program catalog, not a code change.
 */
export const MORTGAGE_SITUATION_QUESTION_CODE = 'mortgage_situation';
export const MORTGAGE_UNIT_VALUE_QUESTION_CODE = 'mortgage_unit_value';
export const MORTGAGE_UNIT_TYPE_QUESTION_CODE = 'mortgage_unit_type';

/** The two answers of `mortgage_situation`, as stored option codes. */
export const MORTGAGE_SITUATIONS = ['have', 'need'] as const;
export type MortgageSituation = (typeof MORTGAGE_SITUATIONS)[number];

export const MORTGAGE_QUESTION_CODES: readonly string[] = [
  MORTGAGE_SITUATION_QUESTION_CODE,
  MORTGAGE_UNIT_VALUE_QUESTION_CODE,
  MORTGAGE_UNIT_TYPE_QUESTION_CODE,
];
