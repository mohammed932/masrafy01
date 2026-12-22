# Loan engine verification — 2026-12-22

**Question asked:** does the loan engine work, and do income-proof (payslip) and surrogate
(no-payslip) programs get correct offers from it?

**Answer:** yes. Every active program quotes, every offer's money adds up, and the figures
checked by hand match. Two programs hold figures that differ from the bank sheets — a data
question for the operator, not an engine fault (see [§4](#4-figures-that-differ-from-the-bank-sheets)).

Nothing was changed: this was a read-only check. Branch `review-surrogate` at `c14daaa`,
working tree clean, database `masrafy_dev` with all 180 migrations applied.

---

## 1. Summary

| Area | Result |
|---|---|
| Loan engine end to end (`check:engine`) | **2,672 checks passed · 0 failed** |
| Live programs quoted | **61 / 61** (38 income-proof + 23 surrogate) |
| Preview vs apply (same offers, order, money) | **20 / 20** program names identical |
| Programs priced to the exact hand-worked figure | **20** |
| Backend tests | **1,689 / 1,689** passed (99 files) |
| Admin tests | **362 / 362** passed (21 files) |
| Type-check (backend + admin) | clean |
| Structural checks (7) | all clean |
| Figures differing from the bank sheets | **2 programs** — needs a decision |
| Stale quote scripts | 2 (false alarms, see §5) |

---

## 2. What was run

### 2.1 Engine check — `npm run check:engine`

Runs through the live API (the admin simulator — the same quote and ordering a customer gets —
and the customer apply endpoint).

| Part | What it proves | Result |
|---|---|---|
| A | TESTING fixtures with exact expected rate, term, instalment, refusal, order | pass |
| B | Every live program, answered as its own program name asks; each offer's money re-derived independently (annuity/flat instalment, cash + fees = loan, fee lines, total payable, cost of credit, DBR under cap, within limits) | 20 names · 181 offers · 61/61 programs |
| C | Live programs priced from their own settings, figures worked out by hand | 20 exact (41 table-priced left to Part B) |
| D | Car / mortgage / business / no-payslip fixtures; changed settings → result follows | pass |
| E | A test customer applies; frozen offers = what preview showed | 20 names |
| F | Auto loans: plans by deposit, both Car Buyers methods, Loan Engine rules | pass |
| G | Car pricing card: bands, 0%, brand + fuel > brand > category + fuel > fuel > category, interest-free, oldest car | pass |
| H | Loan Engine on every loan type and income basis | pass |
| I | New or used on every car loan: the question, the hiding, one name for both | pass |
| J | Oldest car a no-payslip used-car program finances | pass |

Programs by loan type and income basis (Part H): car/income-proof 18 · car/surrogate 10 ·
personal/income-proof 20 · personal/surrogate 17 · mortgage/income-proof 12 ·
business/income-proof 2 (includes the temporary TESTING fixtures, removed after the run —
0 left in the database).

### 2.2 Structural checks

| Check | Result |
|---|---|
| `check:codes` | 246 error codes in sync (backend, ar-EG, en-US) |
| `check:income-proof` | 23 surrogate programs across 11 names obey the rule |
| `check:parent-keys` | 1,726 values across 5 nested lists resolve |
| `check:conditions` | all 10 condition cases land as stated |
| `check:question-scope` | every fact a live program reads is asked of the applicants it quotes (1 note, §6) |
| `check:questionnaire` | every invariant holds (1 warning, §6) |
| `check:money` | all four money figures asked and required on all 19 customer flows |

### 2.3 Seeds (dry run, nothing written)

| Seed | Result |
|---|---|
| `seed:blueprints --dry` | 0 created · 0 resumed · 11 unchanged · 0 refused |
| `seed:sheet-figures --dry` | 27 unchanged · **2 would update** · 0 refused |

The 2 updates are the programs in §4.

---

## 3. Live spot checks

### 3.1 I-Score (newest change, `c14daaa` — "No I-Score" class)

`check:engine` has no case for the new "No I-Score" row, so it was probed live: the same
applicant (income 10,000 EGP, 60 months, 2,000,000 requested so the income limit binds) with
only the I-Score answer changed.

| I-Score answer | Expected share of income (shared table) | Observed (e.g. ABK private sector) |
|---|---|---|
| Above 625 | 100% | 118,063 EGP max (base) |
| 521–625 | 90% | 106,257 (= 90.0%) |
| Below 521 | 60% | 70,838 (= 60.0%) |
| No I-Score | 85% | 100,354 (= 85.0%) |
| Not answered | 85% (same as No I-Score) | 100,354 (= 85.0%) |

Same ratios on all 10 payslip personal programs. No bank program states its own I-Score
table, so all of them use the shared table — no program can be missing the "No I-Score" row.

### 3.2 Car loans — against the documented reference

Reference applicant from the v37.0.0 changelog: Toyota, Japanese, petrol, price 1,000,000,
down payment 300,000 (30%), 60 months.

| Program | Documented | Observed |
|---|---|---|
| CAE new car | 19% | **19%** |
| ADIB used car | 14.96% | **14.96%** |
| CAE used car | refused under its 40% band | **hidden — no rate for the answer** |
| CAE EV (petrol car) | hidden | **hidden** |
| New-car programs on a used car, and the reverse | hidden | **hidden** |

---

## 4. Figures that differ from the bank sheets

Both were changed through the dashboard (ops account), not by code. They may be deliberate
test edits; the decision belongs to the operator.

| Program | Figure | Database | Bank sheet (seed) | Customer impact |
|---|---|---|---|---|
| ABK — Doctors, In Practice (`ABK-PER-DOCTORS_PRACTICE`, surrogate) | Admin fee | **0%** | **2.5%** | Every offer from this program shows no admin fee |
| NXT — Car Buyers, new cars (`BANK-CAR-EA65`, surrogate) | Rate: BMW electric, 30–50% down | **8.5%** | **9%** | Only that car and deposit band |

Notes:

- **ABK fee** — set to 0 on 2026-12-19 00:07 UTC, 25 minutes after commit `6edce8a` (wizard
  fields removed). The wizard code was checked: the admin fee is still on the form, and it is
  loaded and saved symmetrically; nothing in code sets it to 0. So the 0 was typed.
- **NXT rate** — the audit log shows 9 → 8.5 → 9, the last write (a seed run, 2026-12-14
  14:48 UTC) leaving 9%. The row holds 8.5% anyway, and no later audited write, migration or
  toggle explains it. Source unknown — possibly a database restore or an out-of-band write.

**Fix if not intended:** `npm run build && npm run seed:sheet-figures` puts both back to the
sheet figures (the dry run shows it touches only these two programs).

---

## 5. False alarms — stale quote scripts

| Script | Result | Why it is not an engine fault |
|---|---|---|
| `quote:car-plans` | 1/13 cases as stated | Last edited 2026-09-24. Still answers `car_origin` and expects the old Suez Canal down-payment tiers, both retired by v37.0.0 (2026-11-28) |
| `quote:cae-auto` | 2/30 cases as stated | Same: answers `car_origin` and `car_dealer`, retired in v37.0.0; the CAE car programs were re-keyed onto the car pricing card |
| `quote:car-insurance` | exits with usage message | Needs arguments: `<carPrice> <downPayment> [tenorMonths]` |

`check:engine` Parts F, G, I and J now cover what these scripts used to check. The `verify-change`
skill still lists `quote:car-plans`, which sends future checks to a script that always fails.
Recommendation: retire or rewrite the two scripts.

The other quote scripts ran clean: `quote:surrogate`, `quote:rates`, `quote:iscore`.

---

## 6. Minor notes

1. **Seed check vs wizard saves.** The bank-program wizard always saves an empty
   `valueSources` (the "estimated" marks, which the screen can no longer set), while
   `seed:sheet-figures` writes them. Any program with estimated figures that is saved in the
   wizard therefore shows as "would update" in the seed check, even when no money moved. This
   weakens the "seeds report 0 written" proof the testing policy relies on. No effect on offers.
2. **Car model, no program picked** (`check:question-scope` note). With no program name
   picked, "What model is the car?" is optional and a blank answer refuses 4 Car Buyers
   programs. Under every program name the question is required where a program reads it, and
   the app always picks a program first — so no customer is affected. Only the admin
   simulator without a program can show it.
3. **`car_condition`** (`check:questionnaire` warning). The engine reads it and it is not a
   fixed question; it is asked on every car program through the programs that read it
   (Part I passes). Informational.

---

## 7. Not covered

- No browser run of the admin screens and no mobile app walk — nothing in the UI changed.
- No lint run — no code changed.

## 8. Decisions for the operator

1. ABK Doctors — In Practice: keep a 0% admin fee, or restore 2.5%?
2. NXT Car Buyers (new): keep 8.5% for BMW electric at 30–50% down, or restore 9%?
3. Retire or rewrite `quote:car-plans` and `quote:cae-auto`?
