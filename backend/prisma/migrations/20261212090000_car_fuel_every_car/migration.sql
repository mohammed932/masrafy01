-- v37.2.0 — every car is asked what it runs on, new or used.
--
-- The operator: "in each category new and used, and in each of them electric and diesel". A used
-- car was never asked the fuel (v37.1.0 opened it on "new" only), so a used electric car could
-- not be priced on its own line of a bank's car pricing card. The fuel question loses its
-- show-when rule; the model year keeps its own (used cars only).
--
-- A database where the questions do not exist yet (a fresh install: migrations run before the
-- seeds) updates nothing here; `seed-questionnaire.ts` writes them in this shape.

-- 1. Asked on every car loan.
UPDATE "question" SET "enabledWhen" = NULL, "updatedAt" = now()
WHERE "code" = 'car_fuel_type' AND "enabledWhen" IS NOT NULL;

-- 2. The answer says what it covers: petrol or diesel (the code stays — bank tables key on it).
UPDATE "question_option" o SET "labelEn" = 'Petrol / diesel', "labelAr" = 'بنزين / ديزل', "updatedAt" = now()
FROM "question" q
WHERE o."questionId" = q."id" AND q."code" = 'car_fuel_type' AND o."code" = 'petrol_diesel';

-- 3. "New or used" no longer decides the fuel question — only the model year.
UPDATE "question" SET "helperTextEn" = 'A used car is also asked its model year.',
                      "helperTextAr" = 'السيارة المستعملة يُسأل أيضًا عن سنة الموديل.',
                      "updatedAt" = now()
WHERE "code" = 'car_condition';
