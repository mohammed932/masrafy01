-- v37.10.1 — three more figures an offer freezes, so a mortgage offer can show the client's
-- calculator result: what share of the unit it finances, and the income left each month.
--
-- `assetPriceEGP`          the price of what the program finances, as the applicant stated it
--                          (the unit's value on a mortgage, the car's price otherwise).
-- `recognisedIncomeEGP`    the monthly income `dbrPercent` and `installmentPercent` were
--                          measured on.
-- `existingObligationsEGP` the monthly instalments the applicant already pays that
--                          `dbrPercent` counted.
--
-- Nullable and never backfilled: an offer is immutable once written (Principle I / A6), and an
-- offer written before these columns recorded none of the three. No figure any program quotes
-- moves: the engine already computed all three; they were thrown away at the door.

ALTER TABLE "bank_offer" ADD COLUMN IF NOT EXISTS "assetPriceEGP" DECIMAL(13,2);
ALTER TABLE "bank_offer" ADD COLUMN IF NOT EXISTS "recognisedIncomeEGP" DECIMAL(13,2);
ALTER TABLE "bank_offer" ADD COLUMN IF NOT EXISTS "existingObligationsEGP" DECIMAL(13,2);
