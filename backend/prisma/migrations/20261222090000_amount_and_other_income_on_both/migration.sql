-- 2026-12-22 — a fixed question's "Asked on" mark is the ONLY rule for where it is served
-- (operator: "the questions of income proof mustn't appear in surrogate programs and vice
-- versa ... this is the only rule"). Two questions marked "Income proof" were served on
-- no-payslip programs anyway, and move to "Both" (`every_name`), operator's choice:
--
--   - "How much do you need?" (`amount_requested`): every quote needs the principal. It reached
--     every no-payslip name through a rule of its own (`narrowingScopeFor`, deleted with this
--     change) unless the name worked it out from the car price and down payment. On "Both" it is
--     asked on no-payslip car names too; the app still works it out only when it is left blank.
--   - "Do you have other income?" (`additional_income`): the doctors' product reads four incomes
--     that open on its Yes (CD returns, rental, fixed and variable allowances), so it was served
--     there as their show-when source. Its own payslip follow-up, the other-income amount, stays
--     "Income proof" and is not asked on a no-payslip program.
--
-- Fixed marks only: no wording, answer, rule, fact or tick changes. On an empty database
-- (migrations run before the seed) there is nothing to move; the seed's first-run marks say the
-- same. A mark the admin has already changed to something else is theirs, and is left alone.
-- A migration does not publish: run `npx tsx scripts/publish-questionnaire.ts` after it.

UPDATE "question"
SET "fixedServedOn" = 'every_name', "updatedAt" = now()
WHERE "code" IN ('amount_requested', 'additional_income')
  AND "fixedServedOn" = 'income_proof';
