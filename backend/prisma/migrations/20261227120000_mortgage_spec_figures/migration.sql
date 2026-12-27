-- v37.14.0 — every mortgage bank program takes the client calculator's figures
-- (`masrafy-mortgage-spec.md` §2, from the app and business owners; operator's call 2026-12-27:
-- "Everything = spec defaults"):
--
--   rate 24.5% a year, decreasing balance       pricing (variable → currentEffectiveRatePercent,
--                                               fixed → baseRatePercent; no flat basis)
--   longest term 30 years                       tenor 12 – 360 months ("years: 1 to maxYears")
--   finance at most 80% of the unit's value     loanLimits.ltvCeilingPercent (already, v37.10.0)
--   this installment at most 40% of income      eligibility.installmentCapPercent (already)
--   all installments at most 50% of income      eligibility.dbrCapPercent, ONE figure: the income
--                                               bands and the per-applicant caps are removed
--
-- One config per bank, as the spec allows: the admin can still change any of them per program.
-- `version` is bumped (a form open on the old figures gets CONFLICT_STALE_DATA) and one
-- BANK_PROGRAM_UPDATED audit row is written per program. THIS MOVES MONEY on mortgage programs
-- only (before / after in docs/CHANGELOG.md v37.14.0).
--
-- And the term question goes up to 360 months, so a customer can ask for the 30 years.
--
-- On an empty database (migrations run before the seed) nothing matches; the seed creates the
-- same figures (`program-baselines.ts`). Re-runnable: only programs not already on these figures
-- are touched. A migration does not publish: run `npx tsx scripts/publish-questionnaire.ts`.

DO $$
DECLARE
  actor text;
BEGIN
  -- The figures are the program's OWN scalars. A grid, a product's plans or a flat basis would
  -- price over them, and the spec's numbers would not be what the customer is quoted.
  IF EXISTS (
    SELECT 1 FROM "bank_program" p
    WHERE p."productCategory" = 'mortgage'
      AND (p."plansSource" = 'product'
        OR EXISTS (SELECT 1 FROM jsonb_object_keys(COALESCE(p."pricing", '{}'::jsonb)) k
                   WHERE k NOT IN ('isVariableRate', 'currentEffectiveRatePercent', 'baseRatePercent', 'rateBasis'))
        OR EXISTS (SELECT 1 FROM jsonb_object_keys(COALESCE(p."tenor", '{}'::jsonb)) k
                   WHERE k NOT IN ('minMonths', 'maxMonths')))
  ) THEN
    RAISE EXCEPTION 'mortgage_spec_figures: a mortgage program prices from a grid or a product''s plans — set its figures by hand';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM "bank_program"
    WHERE "productCategory" = 'mortgage'
      AND NOT (
        COALESCE("pricing" ->> CASE WHEN ("pricing" ->> 'isVariableRate')::boolean IS TRUE
                                    THEN 'currentEffectiveRatePercent' ELSE 'baseRatePercent' END, '') = '24.5000'
        AND NOT ("pricing" ? 'rateBasis')
        AND ("tenor" ->> 'minMonths') = '12' AND ("tenor" ->> 'maxMonths') = '360'
        AND ("loanLimits" ->> 'ltvCeilingPercent') = '80.0000'
        AND ("eligibility" ->> 'installmentCapPercent') = '40.0000'
        AND ("eligibility" ->> 'dbrCapPercent') = '50.0000'
        AND NOT ("eligibility" ? 'dbrBands')
        AND NOT ("eligibility" ? 'dbrCapPercentByEmploymentType'))
  ) THEN
    RETURN;
  END IF;

  -- `audit_event.actorId` must be a real staff account: the system actor, else the first super admin.
  SELECT "id" INTO actor FROM "staff_account" WHERE "email" = 'system@masrafy.local' LIMIT 1;
  IF actor IS NULL THEN
    SELECT "id" INTO actor FROM "staff_account" WHERE "role" = 'super_admin' ORDER BY "createdAt" LIMIT 1;
  END IF;
  IF actor IS NULL THEN
    RAISE EXCEPTION 'mortgage_spec_figures: no staff account to attribute the mortgage figures to';
  END IF;

  CREATE TEMP TABLE mortgage_spec_target ON COMMIT DROP AS
  SELECT p."id", p."programCode", p."pricing", p."tenor", p."loanLimits", p."eligibility",
         CASE WHEN (p."pricing" ->> 'isVariableRate')::boolean IS TRUE
              THEN 'currentEffectiveRatePercent' ELSE 'baseRatePercent' END AS rate_key
  FROM "bank_program" p
  WHERE p."productCategory" = 'mortgage';

  INSERT INTO "audit_event" ("id", "occurredAt", "actorId", "targetId", "bankProgramId", "eventType", "payload")
  SELECT 'mtgspec' || substr(md5('mortgage_spec_figures:' || t."programCode"), 1, 18), now(), actor, NULL, t."id",
         'BANK_PROGRAM_UPDATED',
         jsonb_build_object(
           'programCode', t."programCode",
           'reason', 'v37.14.0 the client''s mortgage calculator: 24.5% a year, up to 30 years, 80% of the unit''s value, this installment up to 40% and all installments up to 50% of income',
           'changes', jsonb_build_object(
             'pricing', jsonb_build_object('before', t."pricing",
                                           'after', (t."pricing" - 'rateBasis') || jsonb_build_object(t.rate_key, '24.5000')),
             'tenor', jsonb_build_object('before', t."tenor", 'after', '{"minMonths": 12, "maxMonths": 360}'::jsonb),
             'eligibility', jsonb_build_object(
               'before', jsonb_build_object(
                 'dbrCapPercent', t."eligibility" -> 'dbrCapPercent',
                 'dbrBands', t."eligibility" -> 'dbrBands',
                 'dbrCapPercentByEmploymentType', t."eligibility" -> 'dbrCapPercentByEmploymentType',
                 'installmentCapPercent', t."eligibility" -> 'installmentCapPercent'),
               'after', '{"dbrCapPercent": "50.0000", "installmentCapPercent": "40.0000"}'::jsonb),
             'loanLimits', jsonb_build_object(
               'before', jsonb_build_object('ltvCeilingPercent', t."loanLimits" -> 'ltvCeilingPercent'),
               'after', '{"ltvCeilingPercent": "80.0000"}'::jsonb)))
  FROM mortgage_spec_target t
  ON CONFLICT ("id") DO NOTHING;

  UPDATE "bank_program" p
  SET "pricing" = (t."pricing" - 'rateBasis') || jsonb_build_object(t.rate_key, '24.5000'),
      "tenor" = COALESCE(t."tenor", '{}'::jsonb) || '{"minMonths": 12, "maxMonths": 360}'::jsonb,
      "loanLimits" = COALESCE(t."loanLimits", '{}'::jsonb) || '{"ltvCeilingPercent": "80.0000"}'::jsonb,
      "eligibility" = (COALESCE(t."eligibility", '{}'::jsonb) - 'dbrBands' - 'dbrCapPercentByEmploymentType')
                      || '{"dbrCapPercent": "50.0000", "installmentCapPercent": "40.0000"}'::jsonb,
      "dbrSource" = NULL,
      "version" = p."version" + 1,
      "updatedAt" = now()
  FROM mortgage_spec_target t
  WHERE p."id" = t."id";
END $$;

-- The term question reaches the 30 years (it stopped at 300 months).
UPDATE "question"
SET "numericMaxValue" = 360, "updatedAt" = now()
WHERE "code" = 'repayment_period_months'
  AND ("numericMaxValue" IS NULL OR "numericMaxValue" < 360);
