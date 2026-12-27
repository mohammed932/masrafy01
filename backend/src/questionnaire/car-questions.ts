/**
 * The six car questions — the car's category and brand, its fuel, price, down payment and model
 * year (v37.0.0; origin and dealer retired).
 *
 * FIXED until v32.0.0, when a question stopped carrying loan types and "fixed" came to mean
 * every program of every loan type. They became TICKS instead (`program_name_question_addition`)
 * on every program name offered under car — migration `20261029100000_program_question_order`
 * on an existing database, `seed-program-catalog.ts` on a fresh one — and the admin owns them
 * like any other question: `seed-questionnaire.ts` inserts each once and never rewrites it.
 *
 * One list for both seeds. The migration states the same six codes in SQL; a seventh car
 * question is the admin's to add to car programs on the Program catalog, not a code change.
 */
export const CAR_QUESTION_CODES: readonly string[] = [
  'car_condition',
  'car_category',
  'what_brand_is_the_car',
  // v37.2.0 — the model, under the brand; optional (a bank pricing one model makes it required).
  'what_model_is_the_car',
  'car_fuel_type',
  'car_price',
  'car_down_payment',
  'car_model_year',
];

/**
 * The car questions every car name ticks (v37.1.0): the same seven everywhere. Every car is asked
 * its fuel (v37.2.0); "Is the car new or used?" opens the model year for a used one through that
 * question's own show-when rule — so no name needs a list of its own.
 */
export function carQuestionCodesFor(_nameKey: string): readonly string[] {
  return CAR_QUESTION_CODES;
}
