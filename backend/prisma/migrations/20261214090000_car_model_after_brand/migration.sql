-- v37.2.3 — the car's model is asked right after its brand, on the car step.
--
-- `20261213090000_car_models_back` switched "What model is the car?" back on and numbered it
-- just before the model year, but left it in the step it sat in before v37.0.0 retired it
-- ("About you and the money"). So every car program asked the model on its FIRST step, two
-- steps before the brand whose models it lists (the app filters the models by the brand).
-- The brand itself was numbered 39, after the savings questions, so the Car Buyers program
-- asked it after "How much have you saved?".
--
-- Both now stand where a fresh install puts them (`seed-questionnaire.ts`: new or used,
-- category, brand, model, model year, …): the brand right after the category, the model right
-- after the brand, on the car step. The car step's later questions move down two places to
-- make room, in the order they already had.
--
-- Step and order only: no wording, answer, rule, fact or tick changes, so no quote moves.
-- On an empty database (migrations run before the seed) there is nothing to move.
-- A migration does not publish: run `npx tsx scripts/publish-questionnaire.ts` after it.

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM "question" WHERE "code" IN ('what_brand_is_the_car', 'what_model_is_the_car')) THEN
    IF NOT EXISTS (SELECT 1 FROM "question_group" WHERE "code" = 'vehicle_financing') THEN
      RAISE EXCEPTION 'car_model_after_brand: the car step (vehicle_financing) is missing';
    END IF;
    IF NOT EXISTS (
      SELECT 1 FROM "question" q JOIN "question_group" g ON g."id" = q."groupId"
      WHERE q."code" = 'car_category' AND g."code" = 'vehicle_financing'
    ) THEN
      RAISE EXCEPTION 'car_model_after_brand: car_category is not on the car step';
    END IF;
  END IF;
END $$;

-- Room for two, right after the category (the brand and the model leave their old numbers).
UPDATE "question" q
SET "displayOrder" = q."displayOrder" + 2, "updatedAt" = now()
FROM "question_group" g, "question" c
WHERE g."code" = 'vehicle_financing'
  AND q."groupId" = g."id"
  AND c."code" = 'car_category'
  AND q."displayOrder" > c."displayOrder"
  AND q."code" NOT IN ('what_brand_is_the_car', 'what_model_is_the_car');

UPDATE "question" q
SET "groupId" = g."id", "displayOrder" = c."displayOrder" + 1, "updatedAt" = now()
FROM "question_group" g, "question" c
WHERE g."code" = 'vehicle_financing' AND c."code" = 'car_category' AND q."code" = 'what_brand_is_the_car';

UPDATE "question" q
SET "groupId" = g."id", "displayOrder" = c."displayOrder" + 2, "updatedAt" = now()
FROM "question_group" g, "question" c
WHERE g."code" = 'vehicle_financing' AND c."code" = 'car_category' AND q."code" = 'what_model_is_the_car';
