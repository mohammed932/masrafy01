-- A bank program's documents can be REQUIRED or OPTIONAL (v37.6.0).
--
-- ── WHY ─────────────────────────────────────────────────────────────────────
-- `bank_program.requiredDocuments` was the bank's whole list, and the app would not send an
-- application until every one of them was uploaded. Some papers a bank takes but does not
-- insist on. The operator now marks each document Required or Optional; the optional ones
-- live in their own column.
--
-- ── WHAT IT DOES ────────────────────────────────────────────────────────────
-- Adds `optionalDocuments` (empty by default) to `bank_program` and to `bank_offer`, where it
-- is frozen with the offer like `requiredDocuments` (Principle I / A6).
--
-- ── WHAT IT DOES NOT TOUCH ──────────────────────────────────────────────────
-- Every existing document stays REQUIRED: no key moves out of `requiredDocuments`, on a
-- program or on an offer already made. The empty default on old offers is what they meant —
-- every document their bank listed was required.
--
-- ── NO FIGURE MOVES ─────────────────────────────────────────────────────────
-- Documents price nothing, and the `fastest_approval` sort still counts `requiredDocuments`
-- only, which this migration leaves as it is.
--
-- ── IDEMPOTENT ──────────────────────────────────────────────────────────────
-- `IF NOT EXISTS`: a re-run adds nothing.

-- TEXT[], not VARCHAR(80)[] like `requiredDocuments`: Prisma cannot round-trip an empty-array
-- default on a VARCHAR(n) array (it reads back `ARRAY[]::character varying[]` and diffs it for
-- ever). Same shape as `application_answer.selectedOptionCodes`. The keys are registry keys,
-- checked against `platform_enumeration` on every save, so their length is bounded there.
ALTER TABLE "bank_program"
  ADD COLUMN IF NOT EXISTS "optionalDocuments" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

ALTER TABLE "bank_offer"
  ADD COLUMN IF NOT EXISTS "optionalDocuments" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
