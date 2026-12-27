-- A bank program's debt burden MIRRORS the program catalog unless the bank overrides it (v37.7.0).
--
-- ── WHY ─────────────────────────────────────────────────────────────────────
-- The operator: a bank program's DBR "must be mirror of program catalog and admin can override
-- value in bank program, but the original value in program catalog must stay as is". Until now
-- a surrogate product's `dbrDefaults` were copied ONCE into a new program's form and never
-- again, and a payslip name had no debt burden in the catalog at all.
--
-- ── WHAT IT DOES ────────────────────────────────────────────────────────────
-- Adds `bank_program.dbrSource` (`'catalog'` | `'own'`, NULL = own). A program on `'catalog'`
-- holds the catalog's caps in its own `eligibility`, rewritten on every catalog save; one on
-- `'own'` keeps the bank's figures and is never written from the catalog.
--
-- Marks `'catalog'` only a program whose figures ALREADY EQUAL its catalog's, so the mark
-- changes nothing it quotes: the flat cap numerically equal, neither side stating a cap per
-- kind of applicant, and the program holding no income bands. On this database that is the
-- one program under a product that states caps (ABK Doctors — In Practice, 50 = 50).
--
-- ── NO FIGURE MOVES ─────────────────────────────────────────────────────────
-- No `eligibility` is written. Every other program stays NULL (= own) on exactly the figures
-- it quotes today; the catalog's names state no caps yet (`program_name.dbrDefaults` is NULL
-- on every row), so nothing else could follow.
--
-- ── IDEMPOTENT ──────────────────────────────────────────────────────────────
-- `IF NOT EXISTS`, and the UPDATE only touches rows still NULL.

ALTER TABLE "bank_program" ADD COLUMN IF NOT EXISTS "dbrSource" VARCHAR(8);

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM "platform_enumeration"
    WHERE "type" = 'program_name' AND "dbrDefaults" IS NOT NULL
  ) THEN
    RAISE EXCEPTION 'v37.7.0 assumes no program name states debt-burden caps yet';
  END IF;
END $$;

UPDATE "bank_program" bp
SET "dbrSource" = 'catalog'
FROM "platform_enumeration" n
JOIN "platform_enumeration" p
  ON p."type" = 'surrogate_product' AND p."key" = n."surrogateProductKey"
WHERE n."type" = 'program_name'
  AND n."key" = bp."programNameKey"
  AND bp."dbrSource" IS NULL
  AND p."dbrDefaults" ? 'dbrCapPercent'
  AND NOT (p."dbrDefaults" ? 'dbrCapPercentByEmploymentType')
  AND NOT (bp."eligibility" ? 'dbrCapPercentByEmploymentType')
  AND COALESCE(jsonb_array_length(bp."eligibility" -> 'dbrBands'), 0) = 0
  AND (bp."eligibility" ->> 'dbrCapPercent')::numeric = (p."dbrDefaults" ->> 'dbrCapPercent')::numeric;
