-- v37.14.0 — the client mortgage spec's lead record (`masrafy-mortgage-spec.md` §6): where the
-- customer came from (`source`, the campaign of the link that opened the app, else `app`) and
-- when they agreed to be contacted (`contactConsentAt`). Both nullable and never backfilled:
-- an application sent before them recorded neither, and inventing a consent nobody gave is the
-- one thing this column must never hold.

ALTER TABLE "application" ADD COLUMN IF NOT EXISTS "source" VARCHAR(40);
ALTER TABLE "application" ADD COLUMN IF NOT EXISTS "contactConsentAt" TIMESTAMPTZ(6);

CREATE INDEX IF NOT EXISTS "idx_application_source" ON "application"("source");
