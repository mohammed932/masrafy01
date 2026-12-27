-- The National ID is asked for as its two sides only: `NATIONAL_ID_FRONT` + `NATIONAL_ID_BACK`.
--
-- ── WHY ─────────────────────────────────────────────────────────────────────
-- The `required_document` list held THREE National ID rows: the old single `national_id` and
-- the two sides `20260602120100_seed_national_id_doc_types` added for profile completion. The
-- customer only ever uploads the two sides (they are the only ID document types the upload
-- endpoint accepts), and the app folds all three keys into one "National ID" row. The single
-- key named a paper nobody can upload, and an operator picking documents for a bank program
-- was offered the same card twice. Operator's call: keep front and back, drop the single one.
--
-- ── WHAT IT DOES ────────────────────────────────────────────────────────────
-- 1. Every bank program listing `national_id` lists `NATIONAL_ID_FRONT`, `NATIONAL_ID_BACK` IN
--    ITS PLACE — same position, so the list the seeds write (`sheet-programs.ts`,
--    `adib-programs.ts`, `program-baselines.ts`, changed in the same commit) is identical and
--    `seed:sheet-figures` / `seed:blueprints` report 0 written. A key already present is not
--    repeated.
-- 2. The `national_id` registry row is deleted, so the bank-program wizard and Manage values
--    stop offering it, and `validateAgainstRegistry` refuses it on any later save.
--
-- ── WHAT IT DOES NOT TOUCH ──────────────────────────────────────────────────
-- `bank_offer.requiredDocuments` keeps `national_id` on the offers already made: an offer is
-- immutable (Principle I / A6). The admin shows those through `humanize` on the raw key and the
-- app still folds `national_id` into its "on file" ID row, so nothing there loses its meaning.
-- `audit_event.payload` is append-only and is left as written.
--
-- ── NO FIGURE MOVES ─────────────────────────────────────────────────────────
-- Documents price nothing. The one reader of the COUNT is the `fastest_approval` sort (fewest
-- documents): every program that named `national_id` gains one entry, uniformly, and the
-- programs that already named both sides stop carrying one more than the rest.
--
-- ── IDEMPOTENT ──────────────────────────────────────────────────────────────
-- Re-running finds no program naming `national_id` and no row to delete.

DO $$
DECLARE sides int;
BEGIN
  SELECT count(*) INTO sides
  FROM "platform_enumeration"
  WHERE "type" = 'required_document'
    AND "key" IN ('NATIONAL_ID_FRONT', 'NATIONAL_ID_BACK')
    AND "active"
    AND "deprecatedAt" IS NULL;
  IF sides <> 2 THEN
    RAISE EXCEPTION 'national id sides: expected NATIONAL_ID_FRONT and NATIONAL_ID_BACK active, found % of 2', sides;
  END IF;
END $$;

-- An uploaded document filed under the single key would lose its label with the row.
DO $$
DECLARE filed int;
BEGIN
  SELECT count(*) INTO filed FROM "document" WHERE "documentType" = 'national_id';
  IF filed <> 0 THEN
    RAISE EXCEPTION 'national id: % uploaded document(s) are filed under national_id; refile them first', filed;
  END IF;
END $$;

UPDATE "bank_program" bp
SET "requiredDocuments" = (
      SELECT array_agg(d.k ORDER BY d.first_pos)
      FROM (
        SELECT s.k, min(s.pos) AS first_pos
        FROM (
          SELECT CASE WHEN e.k = 'national_id' THEN side.k ELSE e.k END AS k,
                 e.ord * 10 + COALESCE(side.sub, 0) AS pos
          FROM unnest(bp."requiredDocuments") WITH ORDINALITY AS e(k, ord)
          LEFT JOIN LATERAL (
            VALUES ('NATIONAL_ID_FRONT', 1), ('NATIONAL_ID_BACK', 2)
          ) AS side(k, sub) ON e.k = 'national_id'
        ) s
        GROUP BY s.k
      ) d
    ),
    "updatedAt" = now()
WHERE 'national_id' = ANY (bp."requiredDocuments");

DELETE FROM "platform_enumeration"
WHERE "type" = 'required_document' AND "key" = 'national_id';

DO $$
DECLARE left_programs int;
DECLARE left_rows int;
DECLARE one_side int;
BEGIN
  SELECT count(*) INTO left_programs FROM "bank_program" WHERE 'national_id' = ANY ("requiredDocuments");
  SELECT count(*) INTO left_rows
  FROM "platform_enumeration" WHERE "type" = 'required_document' AND "key" = 'national_id';
  -- A program asking for one side and not the other would ask for half a card.
  SELECT count(*) INTO one_side
  FROM "bank_program"
  WHERE ('NATIONAL_ID_FRONT' = ANY ("requiredDocuments")) <> ('NATIONAL_ID_BACK' = ANY ("requiredDocuments"));
  IF left_programs <> 0 OR left_rows <> 0 OR one_side <> 0 THEN
    RAISE EXCEPTION 'national id: % program(s) still name national_id, % registry row(s) left, % program(s) name one side only',
      left_programs, left_rows, one_side;
  END IF;
END $$;
