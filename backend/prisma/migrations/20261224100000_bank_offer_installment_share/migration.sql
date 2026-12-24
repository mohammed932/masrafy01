-- v37.10.0 — three figures an offer freezes, so a mortgage result can say what limited it.
--
-- `ltvCeilingPercent`     the share of the asset's price the program financed against (80% of
--                         a unit's value on a mortgage, the share of the car's price otherwise),
--                         when a financed share applied.
-- `installmentPercent`    this loan's instalment as a percentage of the income the quote ran
--                         on — the "this instalment" half of the pair `dbrPercent` is the
--                         "all instalments" half of.
-- `installmentCapPercent` the program's cap on that percentage (`eligibility.installmentCapPercent`).
--
-- Nullable and never backfilled: an offer is immutable once written (Principle I / A6), and an
-- offer written before these columns recorded none of the three — inventing them now would put
-- figures on the record that nobody showed the customer. No figure any program quotes moves.

ALTER TABLE "bank_offer" ADD COLUMN IF NOT EXISTS "ltvCeilingPercent" DECIMAL(7,4);
ALTER TABLE "bank_offer" ADD COLUMN IF NOT EXISTS "installmentPercent" DECIMAL(6,2);
ALTER TABLE "bank_offer" ADD COLUMN IF NOT EXISTS "installmentCapPercent" DECIMAL(7,4);
