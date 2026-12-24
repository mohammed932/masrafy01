-- v37.10.0 — the mortgage questions and the two mortgage limits (the client's "Masrafy mortgage
-- check"): the applicant's situation, the unit's value and its type, asked on every mortgage
-- program; and every mortgage bank program finances at most 80% of the unit's value, with this
-- loan's instalment at most 40% of income (operator decision 2026-12-24: "Fill 80% / 40% now").
--
-- 1. Three questions, first on the first page ("About you and the money"), in this order:
--      mortgage_situation   I have a unit / I need a unit      recorded only — no program reads it
--      mortgage_unit_value  the unit's value, EGP              the financed share's base (ltv-ceiling.ts)
--      mortgage_unit_type   residential / commercial / coast   recorded only — no program reads it
--    The unit's value arrives as the `mortgage_unit_value` fact (a platform fact, reserved like
--    `car_price`). Ordinary questions, not fixed: a mortgage program asks them because it TICKS
--    them (step 3), exactly like the car questions on a car program.
-- 2. Every question moves down three places so the three lead the pool (relative order kept).
-- 3. Every name offered under mortgage ticks the three.
-- 4. Every mortgage bank program that states no financed share / instalment cap gets 80 / 40,
--    `version` bumped (a form open on the old figures gets CONFLICT_STALE_DATA) and one
--    BANK_PROGRAM_UPDATED audit row each. THIS MOVES MONEY: an ask above 80% of the unit's
--    value, or an instalment above 40% of income, is now cut to fit (before/after recorded in
--    docs/CHANGELOG.md v37.10.0).
--
-- On an empty database (migrations run before the seed) there is no pool and no program:
-- every statement below finds nothing, and the seeds create the same state
-- (`seed-questionnaire.ts`, `program-baselines.ts`). Re-runnable: inserts are guarded, the
-- updates rewrite the same values, and step 4 only touches programs still without the figures.
--
-- A migration does not publish: run `npx tsx scripts/publish-questionnaire.ts` after it.

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM "question" WHERE "code" = 'amount_requested')
     AND NOT EXISTS (SELECT 1 FROM "question_group" WHERE "code" = 'financing_info') THEN
    RAISE EXCEPTION 'mortgage_questions: the first page (financing_info) is missing';
  END IF;
END $$;

-- ── 1. The questions ─────────────────────────────────────────────────────────

INSERT INTO "question" ("id", "groupId", "code", "type", "questionAr", "questionEn", "helperTextAr", "helperTextEn",
                        "isRequired", "displayOrder", "isActive", "updatedAt",
                        "numericMinValue", "numericMaxValue", "numericUnitAr", "numericUnitEn")
SELECT 'c' || substr(md5('question:' || v.code), 1, 24), g."id", v.code, v.type::"QuestionType",
       v.ar, v.en, v.helper_ar, v.helper_en, true, v.ord, true, now(),
       v.min_value, v.max_value, v.unit_ar, v.unit_en
FROM "question_group" g
CROSS JOIN (VALUES
  ('mortgage_situation', 'SINGLE_SELECT', 'ما الذي يصف وضعك؟', 'What best describes your situation?',
   'أمتلك وحدة: تملك وحدة وتريد تمويلًا بضمانها. أحتاج إلى وحدة: تريد تمويلًا لشراء وحدة.',
   'I have a unit: you own one and want finance against it. I need a unit: you want finance to buy one.',
   1, NULL::numeric, NULL::numeric, NULL, NULL),
  ('mortgage_unit_value', 'NUMERIC', 'ما قيمة الوحدة؟', 'What is the unit''s value?',
   'سعر الوحدة التي تريد شراءها، أو القيمة الحالية للوحدة التي تمتلكها، بالجنيه.',
   'The price of the unit you want to buy, or today''s value of the unit you own, in pounds.',
   2, 100000::numeric, 200000000::numeric, 'جنيه', 'EGP'),
  ('mortgage_unit_type', 'SINGLE_SELECT', 'ما نوع الوحدة؟', 'What type of unit is it?',
   NULL, NULL,
   3, NULL::numeric, NULL::numeric, NULL, NULL)
) AS v(code, type, ar, en, helper_ar, helper_en, ord, min_value, max_value, unit_ar, unit_en)
WHERE g."code" = 'financing_info'
  AND EXISTS (SELECT 1 FROM "question" WHERE "code" = 'amount_requested')
  AND NOT EXISTS (SELECT 1 FROM "question" WHERE "code" = v.code);

-- A row under one of these codes that predates this migration (a development database where an
-- unreleased attempt created them) is brought to exactly the content above, on the first page.
UPDATE "question" q
SET "groupId" = g."id", "type" = v.type::"QuestionType", "questionAr" = v.ar, "questionEn" = v.en,
    "helperTextAr" = v.helper_ar, "helperTextEn" = v.helper_en, "isRequired" = true, "isActive" = true,
    "enabledWhen" = NULL, "fixedServedOn" = NULL, "numberEffects" = NULL,
    "numericMinValue" = v.min_value, "numericMaxValue" = v.max_value, "numericStep" = NULL,
    "numericUnitAr" = v.unit_ar, "numericUnitEn" = v.unit_en, "textMaxLength" = NULL, "updatedAt" = now()
FROM "question_group" g,
  (VALUES
    ('mortgage_situation', 'SINGLE_SELECT', 'ما الذي يصف وضعك؟', 'What best describes your situation?',
     'أمتلك وحدة: تملك وحدة وتريد تمويلًا بضمانها. أحتاج إلى وحدة: تريد تمويلًا لشراء وحدة.',
     'I have a unit: you own one and want finance against it. I need a unit: you want finance to buy one.',
     NULL::numeric, NULL::numeric, NULL, NULL),
    ('mortgage_unit_value', 'NUMERIC', 'ما قيمة الوحدة؟', 'What is the unit''s value?',
     'سعر الوحدة التي تريد شراءها، أو القيمة الحالية للوحدة التي تمتلكها، بالجنيه.',
     'The price of the unit you want to buy, or today''s value of the unit you own, in pounds.',
     100000::numeric, 200000000::numeric, 'جنيه', 'EGP'),
    ('mortgage_unit_type', 'SINGLE_SELECT', 'ما نوع الوحدة؟', 'What type of unit is it?',
     NULL, NULL, NULL::numeric, NULL::numeric, NULL, NULL)
  ) AS v(code, type, ar, en, helper_ar, helper_en, min_value, max_value, unit_ar, unit_en)
WHERE g."code" = 'financing_info' AND q."code" = v.code;

INSERT INTO "question_option" ("id", "questionId", "code", "labelAr", "labelEn", "displayOrder", "isActive", "updatedAt")
SELECT 'c' || substr(md5('option:' || q."code" || ':' || v.code), 1, 24), q."id", v.code, v.ar, v.en, v.ord, true, now()
FROM "question" q
JOIN (VALUES
  ('mortgage_situation', 'have',        'أمتلك وحدة',            'I have a unit',           1),
  ('mortgage_situation', 'need',        'أحتاج إلى وحدة',        'I need a unit',           2),
  ('mortgage_unit_type', 'residential', 'سكنية',                 'Residential',             1),
  ('mortgage_unit_type', 'commercial',  'تجارية',                'Commercial',              2),
  ('mortgage_unit_type', 'north_coast', 'ساحل شمالي / سياحية',   'North Coast / touristic', 3)
) AS v(question_code, code, ar, en, ord) ON v.question_code = q."code"
ON CONFLICT ("questionId", "code") DO UPDATE
SET "labelAr" = EXCLUDED."labelAr", "labelEn" = EXCLUDED."labelEn",
    "displayOrder" = EXCLUDED."displayOrder", "isActive" = true, "updatedAt" = now();

-- Only these answers: anything else under the two codes is switched off, never deleted.
UPDATE "question_option" o SET "isActive" = false, "updatedAt" = now()
FROM "question" q
WHERE o."questionId" = q."id"
  AND ((q."code" = 'mortgage_situation' AND o."code" NOT IN ('have', 'need'))
    OR (q."code" = 'mortgage_unit_type' AND o."code" NOT IN ('residential', 'commercial', 'north_coast')));

-- The unit's value arrives as a fact (the platform's, like `car_price`).
INSERT INTO "platform_enumeration" ("id", "type", "key", "labelAr", "labelEn", "active", "systemOnly", "sortOrder",
                                    "updatedAt", "boundQuestionId", "valueSources", "capOnly")
SELECT 'c' || substr(md5('fact:mortgage_unit_value'), 1, 24), 'surrogate_fact', 'mortgage_unit_value',
       'قيمة الوحدة', 'Unit value', true, false, 125, now(), q."id", '{}'::jsonb, false
FROM "question" q
WHERE q."code" = 'mortgage_unit_value'
  AND NOT EXISTS (SELECT 1 FROM "platform_enumeration" WHERE "type" = 'surrogate_fact' AND "key" = 'mortgage_unit_value');

UPDATE "platform_enumeration" e SET "boundQuestionId" = q."id", "active" = true, "deprecatedAt" = NULL, "updatedAt" = now()
FROM "question" q
WHERE e."type" = 'surrogate_fact' AND e."key" = 'mortgage_unit_value' AND q."code" = 'mortgage_unit_value'
  AND (e."boundQuestionId" IS DISTINCT FROM q."id" OR NOT e."active" OR e."deprecatedAt" IS NOT NULL);

-- ── 2. The three lead the pool ──────────────────────────────────────────────
-- Everything else moves down three, in the order it already had; the three take 1, 2, 3 —
-- where a fresh install puts them. Only when they are not already there (re-runnable).
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM "question" WHERE "code" = 'mortgage_situation')
     AND NOT (
       (SELECT "displayOrder" FROM "question" WHERE "code" = 'mortgage_situation') = 1
       AND (SELECT "displayOrder" FROM "question" WHERE "code" = 'mortgage_unit_value') = 2
       AND (SELECT "displayOrder" FROM "question" WHERE "code" = 'mortgage_unit_type') = 3
       AND (SELECT min("displayOrder") FROM "question"
            WHERE "code" NOT IN ('mortgage_situation', 'mortgage_unit_value', 'mortgage_unit_type')) > 3
     ) THEN
    UPDATE "question" SET "displayOrder" = "displayOrder" + 3, "updatedAt" = now()
    WHERE "code" NOT IN ('mortgage_situation', 'mortgage_unit_value', 'mortgage_unit_type');
    UPDATE "question" SET "displayOrder" = CASE "code"
        WHEN 'mortgage_situation' THEN 1 WHEN 'mortgage_unit_value' THEN 2 ELSE 3 END,
      "updatedAt" = now()
    WHERE "code" IN ('mortgage_situation', 'mortgage_unit_value', 'mortgage_unit_type');
  END IF;
END $$;

-- ── 3. Every mortgage name asks them ────────────────────────────────────────
INSERT INTO "program_name_question_addition" ("enumerationId", "category", "questionId")
SELECT c."enumerationId", 'mortgage', q."id"
FROM "platform_enumeration_loan_category" c
JOIN "platform_enumeration" e ON e."id" = c."enumerationId" AND e."type" = 'program_name'
JOIN "question" q ON q."code" IN ('mortgage_situation', 'mortgage_unit_value', 'mortgage_unit_type')
WHERE c."category" = 'mortgage'
ON CONFLICT DO NOTHING;

-- ── 4. The two limits on every mortgage bank program ───────────────────────
DO $$
DECLARE
  actor text;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM "bank_program"
    WHERE "productCategory" = 'mortgage'
      AND (NOT ("loanLimits" ? 'ltvCeilingPercent') OR NOT ("eligibility" ? 'installmentCapPercent'))
  ) THEN
    RETURN;
  END IF;

  -- `audit_event.actorId` must be a real staff account: the system actor, else the first super admin.
  SELECT "id" INTO actor FROM "staff_account" WHERE "email" = 'system@masrafy.local' LIMIT 1;
  IF actor IS NULL THEN
    SELECT "id" INTO actor FROM "staff_account" WHERE "role" = 'super_admin' ORDER BY "createdAt" LIMIT 1;
  END IF;
  IF actor IS NULL THEN
    RAISE EXCEPTION 'mortgage_questions: no staff account to attribute the mortgage limits to';
  END IF;

  INSERT INTO "audit_event" ("id", "occurredAt", "actorId", "targetId", "bankProgramId", "eventType", "payload")
  SELECT 'mtg' || substr(md5('mortgage_limits:' || p."programCode"), 1, 22), now(), actor, NULL, p."id",
         'BANK_PROGRAM_UPDATED',
         jsonb_build_object(
           'programCode', p."programCode",
           'reason', 'v37.10.0 mortgage limits: finance at most 80% of the unit''s value, this instalment at most 40% of income',
           'changes', jsonb_build_object(
             'loanLimits', jsonb_build_object(
               'before', jsonb_build_object('ltvCeilingPercent', p."loanLimits" -> 'ltvCeilingPercent'),
               'after',  jsonb_build_object('ltvCeilingPercent', COALESCE(p."loanLimits" -> 'ltvCeilingPercent', '"80.0000"'::jsonb))),
             'eligibility', jsonb_build_object(
               'before', jsonb_build_object('installmentCapPercent', p."eligibility" -> 'installmentCapPercent'),
               'after',  jsonb_build_object('installmentCapPercent', COALESCE(p."eligibility" -> 'installmentCapPercent', '"40.0000"'::jsonb)))))
  FROM "bank_program" p
  WHERE p."productCategory" = 'mortgage'
    AND (NOT (p."loanLimits" ? 'ltvCeilingPercent') OR NOT (p."eligibility" ? 'installmentCapPercent'))
  ON CONFLICT ("id") DO NOTHING;

  UPDATE "bank_program"
  SET "loanLimits" = CASE WHEN "loanLimits" ? 'ltvCeilingPercent' THEN "loanLimits"
                          ELSE "loanLimits" || '{"ltvCeilingPercent": "80.0000"}'::jsonb END,
      "eligibility" = CASE WHEN "eligibility" ? 'installmentCapPercent' THEN "eligibility"
                           ELSE "eligibility" || '{"installmentCapPercent": "40.0000"}'::jsonb END,
      "version" = "version" + 1,
      "updatedAt" = now()
  WHERE "productCategory" = 'mortgage'
    AND (NOT ("loanLimits" ? 'ltvCeilingPercent') OR NOT ("eligibility" ? 'installmentCapPercent'));
END $$;
