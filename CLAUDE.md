# masrafy01 Development Guidelines

Auto-generated from feature plans + constitution. Last updated: 2026-08-13

## Project Identity

**Masrafy** (internally "Credit Match") — Egyptian fintech loan comparison marketplace. Connects users with 20+ bank loan programs (ABK Egypt + partners) via 5-step wizard + matching engine. Four product lines: personal loans, car loans, mortgages, business loans. Free for users; commission revenue from banks. Three platforms governed by a single constitution: NestJS backend (active), Angular admin dashboard (active), Flutter mobile app (deferred until Figma).

Constitution: [.specify/memory/constitution.md](.specify/memory/constitution.md) v36.2.0

**Product scope-lock (v16.0.0 / Principle II):** Platform supports exactly FOUR retail loan categories — `personal`, `car`, `mortgage`, `business`. **The no-payslip product is an income BASIS, not a category.** v15.0.0 shipped it as a fifth category (`fast`, "Fast Loans"); v16.0.0 removed it — the same catalog name is sold against a payslip by one bank and against a grade table by another, so a category duplicates every sellable name and asks the customer to choose between two descriptions of one loan. What the bank reads is `bank_program.programType` (`income_proof` / `income_surrogate`), chosen per program; the applicant is asked the four surrogate facts *as well as* the payslip questions. **No category constrains the program type** — `PROGRAM_TYPE_INVALID_FOR_CATEGORY` is deleted. **No hardcoded capable list either:** `SURROGATE_REQUIRED_CATEGORIES` and `SURROGATE_CAPABLE_CATEGORIES` are both DELETED (not renamed). **(v35.0.0) Any category can sell a no-payslip program:** a question carries no loan type, and a program's applicants are asked its facts because its bank program reads them — selling one on a new loan type takes a bank program, not a questionnaire edit. Removing a category requires a destructive migration that physically wipes registry entry, bank programs, and all applications + cascade (offers / decisions / activities / documents). Ghost / soft-deactivated rows = review block. Adding a FIFTH, or re-introducing no-payslip as a category, requires a constitution amendment (A26).

## Active Technologies
- Node.js 22 LTS + TypeScript 5.6+ (`strict`, `noImplicitAny`, `strictNullChecks`, `noUncheckedIndexedAccess`) on backend; Angular 18 + TypeScript 5.4+ (same strictness profile) on admin. (002-bank-programs)
- PostgreSQL 16 (Prisma migrations only; `db push` forbidden in production); Redis 7 (rate-limit + future audit-event buffer; NOT used as primary store for bank programs). (002-bank-programs)
- Node.js 22 LTS + TypeScript 5.6+ (`strict`, `noImplicitAny`, `strictNullChecks`, `noUncheckedIndexedAccess`) on backend; Angular 18 + TypeScript 5.4+ on admin. (003-matching-engine-post)
- Node.js 22 LTS + TypeScript 5.6 (`strict`, `noUncheckedIndexedAccess`) · Angular 18 + TypeScript 5.4 · Flutter/Dart 3 (mobile) + NestJS 10, Prisma 5, `class-validator`, `@nestjs/swagger`, `decimal.js` (via `@prisma/client/runtime/library`) · ng-zorro-antd (`nz-*`) + `@angular/localize` on admin · flutter_bloc + Freezed + `auto_route` + `MasrafySelectField` on mobile (010-simple-programs-dbr-calculator)
- PostgreSQL 16 (Prisma migrations only) · Redis 7 (rate limit only; not used by this feature) (010-simple-programs-dbr-calculator)
- Node.js 22 LTS + TypeScript 5.6 (`strict`, `noUncheckedIndexedAccess`) · + NestJS 10, Prisma 5, `class-validator`, `@nestjs/swagger`, `decimal.js` (011-surrogate-admin-panel)
- PostgreSQL 16 (Prisma migrations only). Two migrations: `bank_program_value_sources` (011-surrogate-admin-panel)

### Backend (`backend/`) — feature 001-admin-auth-users

- Node.js 22 LTS, TypeScript 5.6+ (`strict`, `noImplicitAny`, `strictNullChecks`, `noUncheckedIndexedAccess`)
- NestJS 10, Prisma 5, PostgreSQL 16
- `@nestjs/jwt`, `@nestjs/passport`, `passport-jwt`, `bcrypt` (cost 12)
- `@nestjs/throttler` (Redis store), `ioredis`
- `class-validator`, `class-transformer`
- `nestjs-pino` + `pino` (structured JSON logs, PII redact)
- `@nestjs/swagger` (OpenAPI at `/api/docs`)
- `zod` (env validation, fail-fast at boot)
- No constitutional testing requirements (Principle XVI placeholder post-v1.2.0).

### Frontend (`admin/`) — feature 001-admin-auth-users

- Angular 18, TypeScript 5.4+ (same strictness profile)
- Standalone components only — no NgModules in new code
- Signals over RxJS for state
- New control flow `@if` / `@for (... ; track ...)` / `@switch` / `@defer`
- `inject()` DI (no constructor DI)
- Reactive Forms with typed controls
- ng-zorro-antd 18 (`nz-*`) — the ONE UI library, repo-wide. Angular Material is NOT installed; a `mat-*` component in a PR is a review block. Modals/drawers via `NzModalService` / `NzDrawerService` (A34)
- ONE step rail: every multi-step admin screen (bank program, program name, questionnaire, surrogate method, no-payslip product — new and existing) uses the shared `app-wizard-steps` (`@shared/ui`, `WizardStepItem`: `todo` / `done` / `invalid`, `disabled`, `optional`). A hand-drawn `<ol class="steps">` rail in a page = review block. A step's mark says what it HOLDS (done / needs attention), not where the operator has been
- ONE fold rule for nested rows (v36.0.1): a row with MANY nested rows (≥ `FOLD_FOLLOW_UPS_AT` = 3, counted at every depth — the Questions library's follow-ups) is an ACCORDION: folded on first draw behind one toggle on the tree's guide (chevron + count + the answers that open them, `aria-expanded`); fewer stay open with no toggle. A deep link / jump / create / move to a nested row opens its folds first; fold state is per visit, never stored; a filtered list is flat. Many nested rows with no way to fold, or a fold left shut over the row the admin was sent to = review block
- `@angular/localize` (Arabic primary, English secondary)
- No constitutional testing requirements (Principle XXVII placeholder post-v1.2.0).

### Infrastructure

- PostgreSQL 16 (Prisma migrations only — `db push` forbidden in prod)
- Redis 7 (rate limit, lockout sliding-window counters, future refresh-token revoke broadcasts)
- S3-compatible object storage (future feature)
- Docker multi-stage builds, non-root user

## Project Structure

```text
masrafy01/
├── backend/                # NestJS service
│   ├── src/
│   │   ├── auth/           # login, JWT, refresh, logout, me, password
│   │   ├── users/          # admin-users CRUD
│   │   ├── audit/          # AuditEvent writer + queries
│   │   ├── common/         # filters, guards, decorators, error codes, pagination, pino config
│   │   ├── infra/          # PrismaService, RedisService, HibpClient, env schema
│   │   ├── health/         # /health/live, /health/ready
│   │   └── main.ts
│   ├── prisma/             # schema.prisma, migrations/, seed.ts (idempotent)
│   └── test/               # unit / integration / e2e
├── admin/                  # Angular dashboard
│   ├── src/
│   │   ├── app/
│   │   │   ├── core/       # AuthService, ErrorCodeService, interceptors, guards
│   │   │   ├── features/   # auth/, users/, shell/
│   │   │   └── app.routes.ts
│   │   ├── i18n/           # messages.{ar-EG,en-US}.xlf, error-codes.{ar-EG,en-US}.json
│   │   └── styles/         # _tokens.scss (#0869C3 base), _material-theme.scss
│   └── tests/              # unit (Vitest) / e2e (Playwright + axe-core)
├── docker/                 # compose.dev.yml, compose.test.yml
├── specs/001-admin-auth-users/   # spec.md, plan.md, research.md, data-model.md, contracts/, quickstart.md
└── .specify/               # constitution, scripts, templates
```

## Testing policy (operator decision, 2026-09-06)

**Do not write NEW unit tests.** The existing suites stay and must keep passing — run them as the
regression net and report their counts — but this repo does not grow new ones unless the operator
asks. Nothing constitutional is being waived: Principles XVI and XXVII are already explicit
placeholders ("no constitutional testing requirements").

What replaces them, and what a change is now expected to show instead:

- **The real database.** Migrations applied for real, with the figures every affected program
  quotes captured BEFORE and compared AFTER — a change that claims to move no money proves it.
- **The seeds.** `seed:blueprints` and `seed:sheet-figures` re-run and report 0 written / 0
  refused, which is what proves a migration wrote exactly what the seed would have.
- **A browser.** The screens driven on the running app, with page overflow measured at 0 and the
  console watched, in light, dark and RTL.
- **The checks.** `check:codes`, `check:income-proof`, `check:parent-keys`, `check:questionnaire`, `tsc`, lint, and both
  locale builds with the untranslated-id count measured against a worktree of HEAD.

If a change makes an existing test wrong, UPDATE that test — do not add a parallel one.

## Commands (development)

```bash
# Bring up infra
docker compose -f docker/compose.dev.yml up -d postgres redis

# Backend
cd backend
nvm use
npm install
npx prisma migrate dev
npx prisma db seed                  # idempotent super_admin
# Empty database? The full, ordered seed run (banks → questionnaire → catalog →
# programs → build → blueprints → sheet-figures) is in docs/fresh-install.md.
npm run start:dev                   # http://localhost:3000

# Admin
cd admin
npm install
npm start                           # http://localhost:5173
```

## Push notifications & Firebase

Guide: [docs/push-notifications.md](docs/push-notifications.md). It covers local and production setup (service-account key), the iOS APNs steps, adding a new push type, testing, troubleshooting, and the Google sign-in clients on the same Firebase project (`masrafy-bcec1`). Read it before touching `backend/src/push/`, `backend/src/infra/fcm/`, `masrafy-app/lib/core/features/push/`, the Firebase config files, or `GOOGLE_OAUTH_CLIENT_IDS`. When a push is added, changed or removed, update its section 1 table in the same change.

**Firebase account:** always use `mohamed.mokhtar14893@gmail.com` for Firebase (project `masrafy-bcec1`). Pass it on every CLI command: `firebase <command> --project masrafy-bcec1 --account mohamed.mokhtar14893@gmail.com`. Other logged-in accounts get `403 PERMISSION_DENIED`.

## Constitution Principles — Daily Rules

Tags map to constitution sections. Cite principle # to block PRs.

### Cross-Platform (NON-NEGOTIABLE)

- **I — Money is Decimal**: `Decimal` types only; floats forbidden. `BankOffer` immutable post-creation.
- **II — Banks Are Data**: no `if (programId === ...)` branches; tier resolution generic.
- **III — Typed Errors**: API returns `{ success: false, code: "CODE", meta? }`; no English to clients. Same-PR rule: backend `error-codes.ts` + Angular `error-codes.{ar-EG,en-US}.json` + Flutter ARB.
- **IV — Arabic-First**: all user text via `@angular/localize`; logical CSS only (`margin-inline-start`, never `margin-left`); test LTR + RTL on UI PRs.
- **V — Matching Engine Is IP** (global pool v10.0.0; category assignment v12.0.0, deleted v35.0.0; **scoring removed v25.0.0**): pure module, zero HTTP deps, `match(profile, programs[]) → MatchResult[]`, always `passedChecks[]` + `failedChecks[]`, match reasons as error codes never English. **There is no approval score** — probability, tiers, `ScoringWeightSet`, the factor breakdown and the `ScoringEngineVersion` registry are all gone (v25.0.0); reintroducing any of them, under any name, needs an amendment (A33). It was a weighted sum of admin-typed figures never once compared against a bank decision — v13.0.0 had already had to reword it from "Guarantee Approval" to "% match", which is the admission. **Order is the applicant's priority, computed once and frozen**: `rankOffers(offers, priority)` sorts by the key their `priority` answer names → `bankIsFeatured` → `programCode` lexical (deterministic last resort); apply persists the result as `bank_offer.rankIndex` (Int, 0-based, dense, written at creation, never updated — A6) and every persisted read is `orderBy rankIndex asc`. Persisted, not recomputed, for the reason `bankIsFeatured`/`rateBasis` are frozen (Principle I) — re-sorting later rewrites what the customer was shown, and all of an application's offers share an identical `createdAt`, so there is no other key. **`fastest_approval` = partner bank, then fewest documents**: it is the `_ =>` DEFAULT of all four mobile priority mappers and the fallback for an unanswered (optional) `priority_factor`, so it is the *common* answer, and its only key used to be the deleted score; enum member retained for historical rows, an arm with no sort key = review block. **Preview uses the same key chain** — `/v1/matching/preview` persists nothing so has no `rankIndex`, but a comparator of its own devising there = review block (the `isQuestionVisible` lesson, applied to order). `bank_offer.engineVersion` survives and reads `MATCHING_ENGINE_VERSION` from code. Questions + answer options are **pure content** (label + order — NO scoring/eligibility fields; **(v32.0.0) one exception: an answer's OFFER EFFECT** — max loan ±%, rate ±points, longest term — set by the admin on the answer, applied by `quoteProgram` to every program quoted when it is picked (`answer-effects.ts`), amount and price only (no refuse), read LIVE at preview and apply through one loader + one selector, never in the snapshot or the app payload, frozen on the offer as `cascadeTrace.answerEffects`; a fixed `income_proof` question's effect reads on income-proof programs only, an `income_surrogate` one's on surrogate programs only; a raise above the bank's figures is warned, not refused; **(v33.0.0) FIXED questions only** — refused on an ordinary question, cleared on un-fix — and a fixed NUMBER question carries them on non-overlapping half-open RANGES, `question.numberEffects`) and **carry NO `category` column and NO loan type — one GLOBAL question pool** with a single versioned snapshot. **(v35.0.0) The PROGRAM decides what is asked:** a program (name × loan type) asks the fixed questions + the money core + what its bank programs IN THAT LOAN TYPE read + the operator's ticks (`program_name_question_addition`) + their gate sources, in its OWN order (`program_name_question_order`, "Change order" on the program page, live, never frozen; an unplaced question sits after the one it follows in pool order); no program picked = fixed + money only. `question_loan_category`, the Loan categories tab, the skip list and the opt-in rows are DELETED; an old snapshot's `categories` only scope its fixed marks until republish (`frozenFixedServedOn`). `GET /v1/questionnaire?category=` still refuses an unknown value (`VALIDATION_FAILED`); an answer to any active question is accepted. **(v29.0.0) A SECOND, narrower axis: the catalog program name the applicant picked.** `?programNameKey=` serves the questions a program behind that name can be quoted from, plus a CORE every quote needs — one program asks 3 questions and another 15, on EITHER income basis (a payslip program reads facts through `loanLimits.maxLoanByFact` exactly as a no-payslip one reads them through its calculation). Still ONE pool and ONE snapshot: a per-request projection, **read LIVE and never frozen** (its inputs are bank-program rows and `surrogate_product_ask`, not questionnaire content, and a frozen copy goes stale in the ceiling-RAISING direction), derived by ONE shared pure `questionnaire/validation/question-scope.ts` that serve, apply and preview all call, from the programme set `matchesRequestedScope` selects for the same request. What a programme reads comes from `effectiveIncomeRule` + its cap table, never the raw column. CORE = the FIXED questions the path serves ∨ a money/obligation code, from existing constants (the reserved-fact clause went in v35.0.0) (**v34.0.0**: "bound to no fact" and "no product asks the fact" deleted — on a program with a bank behind it only the fixed questions are asked, plus what a bank program there reads, an operator addition, or a kept follow-up's source). Gate-closed to a fixpoint both ways with the post-condition asserted. A served question the programme reads is REQUIRED. `programNameKey` narrows what is ASKED and REQUIRED, **never what may be ANSWERED**, so every installed app build keeps applying. **(v29.1.0 → v35.0.0) Per (name, loan type) the operator TICKS questions (`program_name_question_addition`) and ORDERS them (`program_name_question_order`), both live; a tick is never required by being ticked and never a fixed or engine question; the skip list and opt-in rows are gone.** **(v29.2.0 → v30.0.0) The FIXED QUESTION SET is the ADMIN's: `question.fixedServedOn` (`every_name` / `income_proof` / `income_surrogate` (v35.1.0) / null), set by a "Fixed question" switch on create or edit, frozen into the snapshot. **(v31.0.0) The admin's BOTH ways: fixed ↔ ordinary, between `every_name` / `income_proof` / `income_surrogate`, required ↔ optional — product-asked and engine-read questions included (the engine lock no longer holds `required`; a skipped optional engine question is quoted without its answer).** The 17 client income-proof questions are fixed (the 6 car questions — price, down payment, model year, origin, fuel, dealer — are ticked on every car program since v35.0.0, held in Add program until price + down payment are ticked, and read anyway where a bank caps by financed share or prices insurance); **(v33.0.0) a fixed Text question ("Which area do you live in?") is collected for the record and changes no offer** — only answers and number ranges carry effects. While fixed, a question is core on every program (`income_proof` ones only where a payslip programme is sold, `income_surrogate` ones only where a no-payslip one is), not tickable per name (`questionLockReason` = `base`), and its show-when source is fixed (followers are made ordinary first). Otherwise the admin edits it like any question within the engine-input lock. Deleting one takes a super_admin typing its code (`DELETE …?confirmCode=`) — the one write that may switch off an engine-read question; every other switch-off of a fixed one is `QUESTION_FIXED_LOCKED`. Answer MEANINGS stay in code (`base-question-set.ts`: I-Score band → score range, transfer → rate key; `money-field-bindings.ts`); the code no longer lists which questions are fixed. The seed only inserts first-run defaults. Show-when rules gain `in` (`optionCodes`, 2+ answers of one source). Preview and apply share `engine-inputs-from-answers.ts` for job type, months in job and salary transfer.** **(v29.3.0) The fixed set is asked on EVERY name — no-payslip too — except its declared-income part (monthly income, other income + amount, bank statement, salary transfer; amount only where car price − down payment derives it). (`answeredBy` retired v30.0.0.)** **(v29.4.0) Nor is a no-payslip applicant asked the job or its five follow-ups: they picked the program before the questionnaire, and the pick is the answer; the two no-payslip programmes that price the job (ABK card-to-loan term, CAE compound DBR) read the app's `salaried` default — operator's call.** **(v29.5.0) Nor is a payslip applicant: the job question is retired on every name (the program picked before the questionnaire answers it), with the four follow-ups nothing read; the salary transfer stays, ungated, on every payslip name (it moves the rate); payslip programmes that price the job (ABK CE39 DBR, CAE car terms) read `salaried` too — operator's call.** **(v36.0.0) The customer is shown only what they match** — one shared `match-gate.ts` for preview, the simulator and apply: the program's age, minimum income, months in the job and (payslip) salary-transfer rules, each only once answered, plus "the quote produced an offer" (a refusal that is a verdict hides it; "an answer is still to come" keeps it). Job type, amount/term and the "requires …" flags are not enforced. Hidden programs go to the admin (`hidden` on the simulator, `hiddenPrograms` on the application). Limits and DBR shape the AMOUNT of what is shown. **(v36.2.0) Except a MORTGAGE: it is the client's calculator** (`mortgage-calculator.ts`, called only by `quoteProgram`) — the amount asked, no fee financed, no I-Score factor, no clamp, never shrunk; over the unit-value share, this installment's cap or the debt-burden cap → hidden (`MORTGAGE_LIMITS_NOT_MET` + `failedLimits`) with the most the applicant could borrow; none shown → `mostYouCanBorrowEGP` to the customer (`mostYouCanBorrow` in `match-gate.ts`). Figures stay per bank program.
- **VI — PII Protection**: encrypt at rest; logs never carry PII; documents in S3 with presigned URLs; audit log append-only.
- **VII — Observability**: `X-Correlation-Id` everywhere; `/health/live` + `/health/ready`; structured JSON logs (Pino); discrete business events.
- **VIII — Brand**: `#0869C3` azure blue primary. Use tokens, never raw hex.

### Backend

- **IX — Feature Modules**: organize by domain (`auth/`, `users/`, etc.). `common/` MUST NOT import from features.
- **X — Repository Pattern**: services NEVER touch Prisma directly. Use `*.repository.ts`.
- **XI — Prisma Migrate Only**: `db push` forbidden in prod. Named migrations; indexes on FKs + hot WHERE/ORDER BY.
- **XII — DTO vs Entity**: `class-validator` DTOs; Prisma types stay in repositories. Global `ValidationPipe({ whitelist: true, forbidNonWhitelisted: true })`.
- **XIII — Dual Auth (v3.0.0)**: JWT-only across both API surfaces — HMAC removed platform-wide. Admin JWT (15 min access + 7-day refresh httpOnly cookie). **Customer JWT** on `/api/v1/*` — 15 min access + 30-day refresh, response-body strings (not cookies), stored ONLY in `flutter_secure_storage`. Server-side refresh rotation + reuse detection: replaying a rotated refresh token revokes the session family. Separate signing keys `CUSTOMER_JWT_ACCESS_SECRET` / `CUSTOMER_JWT_REFRESH_SECRET`; bcrypt cost ≥ 12 with `select: false`. Two registration paths, both LITE at OTP/provider then completed via the mandatory profile-completion step (Principle XXXVII): PHONE-signup (mobile+OTP → lite row → firstName+lastName+birthday+password) and SOCIAL (provider → lite row, no password → mobile+OTP+firstName+lastName+birthday). **SOCIAL = Google only (v11.0.0)** — Apple sign-in removed platform-wide (no `/auth/social/apple`, no `/auth/apple/login`, no `APPLE_BUNDLE_ID`, no `sign_in_with_apple`; `SocialProvider` = `GOOGLE`). A second provider needs an amendment. Profile photo + National ID are optional, uploadable any time, never gating completeness (v9.0.0); only National ID is required at the select-offer commitment point (v9.1.0 — profile photo dropped from the gate, optional everywhere). NO guest mode; `Application.isGuest`, `mobileClientId`, and the claim endpoint are removed from code and MUST NOT be reintroduced. Login lockout: 10 failures / 15 min → 30 min. Forgot-password PHONE-only.
- **XIV — API Contract**: envelope `{ success, data, pagination? }`; versioned (`/api/v1/`, `/api/admin/`); OpenAPI at `/api/docs`.
- **XV — Rate Limiting**: `@nestjs/throttler` with Redis backing.
- **XVI — Placeholder**: no constitutional testing requirements (v1.2.0).

### Angular

- **XVII — Standalone Only**: no `NgModule` in new code.
- **XVIII — Signals**: `BehaviorSubject` for component state = review block.
- **XIX — New Control Flow**: `@if`/`@for ... track`/`@switch`/`@defer`; old `*ng*` directives = review block.
- **XX — `inject()`**: constructor DI = review block.
- **XXI — No `any`**: use `unknown` + narrowing.
- **XXII — Typed Reactive Forms**: template-driven forms = review block.
- **XXIII — UI UX Skill Pipeline**: invoke `ui-ux-pro-max` (promax) BEFORE designing every new dashboard screen + invoke `impec` AFTER first implementation for polish/audit. Both mandatory.
- **XXIV — Design Tokens**: theme in CSS custom props; raw hex / raw pixel values outside `_tokens.scss` = review block.
- **XXV — Lazy + Functional Guards**: `canActivateFn`/`canMatchFn` only.
- **XXVI — HTTP Discipline**: `HttpClient` only (no `fetch()`); interceptors for auth / error / correlation / toast.
- **XXVII — Placeholder**: no constitutional testing requirements (v1.2.0).

### Flutter (Mobile — v3.0.0)

- **XXVIII — Clean Architecture + Cubit/Freezed (skeleton)**: data/domain/presentation per feature; customer JWT access + refresh tokens only in `flutter_secure_storage` (no HMAC, no shared-secret); Dio bearer interceptor + silent refresh on 401; `auto_route` v9+; design tokens in `MasrafyColorTheme` (`#0869C3` azure).
- **XXX — Three-Layer Feature Architecture**: `masrafy-app/lib/features/<name>/{data,domain,presentation}`. Models stay in data; entities returned by repositories; `Either<Failure, T>` from every repo method.
- **XXXI — Cubit + Freezed State Management**: one cubit per screen by default; multi-field forms use `updateField(FieldEnum, Object)` with exhaustive switch; cubits are orchestration-only (data logic on the Freezed state); cross-feature cubit sharing forbidden.
- **XXXII — Per-Flow Page Library Pattern**: `presentation/pages/<flow>/<flow>.imports.dart` owns flow's imports; screen files are `part of` it; flow-local widgets under `<flow>/widgets/`; feature-shared widgets under `pages/widgets/`; one widget per file.
- **XXXIII — Shared Widget Reuse**: `masrafy-app/lib/core/widgets/<category>/` is the only home for cross-feature widgets; sheet/dialog/picker/app-bar surfaces extend their mandated base; naming `Masrafy[Action][ModalKind][Sheet|Dialog]`. **Value selection (single/multi) uses the shared instant tap-to-select bottom sheet** (`MasrafySelectField<T>` trigger → `showMasrafySingleSelectSheet`/`showMasrafyMultiSelectSheet`, one `MasrafySelectOption<T>`) — NO inline/floating/overlay/accordion or native dropdowns; kebab/filter/period menus exempt (v8.1.0, A36).
- **XXXIV — Shape-Matched Shimmer**: every async screen renders a shimmer skeleton mirroring the layout; centered spinner on first-load of content-bearing screens = review block; shimmer re-fires on every reload, not only first load.
- **XXXV — Cross-Feature Sub-Feature Reuse**: cubit + state + widgets shared across ≥2 features lives at `masrafy-app/lib/core/features/<concern>/`; promote on second use; each consumer gets a fresh `getIt<>()` cubit.
- **XXXVI — One Screen, One File (v3.1.0)**: every navigable screen ships as exactly one public widget in its own `*_page.dart` (or `_dialog.dart` / `_sheet.dart` / `_picker.dart`) file. Private `_`-prefixed leaf helpers used by only that screen MAY co-exist below the page class. Helpers reused by ≥2 screens → promote per XXXIII. Page files are UI-only (no datasource calls, no token signing).

### Cross-Platform (added v4.0.0)

- **XXXVII — Mandatory Profile Completeness (v4.0.0, narrowed v9.0.0, NON-NEGOTIABLE)**: account unusable (questionnaire + matching + apply gated, backend `PROFILE_INCOMPLETE`) until complete: mobile+verified, firstName, lastName, birthday (PHONE also passwordHash). Profile photo (`profilePhotoKey`) and National ID front+back are OPTIONAL for completeness — never required to complete the profile or reach any gated surface; upload any time via the existing endpoints. National ID (front+back) IS required at the **select-offer commitment point** (non-XXXVII gate, v9.1.0) — 409 `NATIONAL_ID_REQUIRED`; profile photo is NOT gated there (v9.1.0, dropped `PROFILE_PHOTO_REQUIRED` throw); `POST /v1/apply` requires no documents; the mobile docs screen pre-checks via `GET /v1/profile/documents/status`. Age DERIVED from `birthday`, never stored. Photos/ID, when uploaded, follow Principle VI.

## Anti-Patterns (Binding — see constitution Appendix)

- **A1** Hardcoded bank logic
- **A2** English errors to clients
- **A3** Float for money
- **A4** PII in logs
- **A5** Direct Prisma in services
- **A6** Mutable BankOffer after match
- **A7** Schema via `db push`
- **A8** Leaking Prisma types through controllers
- **A9** Reserved — was "Skipping HMAC in mobile tests", retired v3.0.0 (HMAC removed)
- **A10** NgModules in new Angular code
- **A11** `BehaviorSubject` for component state
- **A12** Old `*ng*` control flow
- **A13** Missing `track` in `@for`
- **A14** Constructor DI in Angular
- **A15** `any` type
- **A16** Template-driven forms
- **A17** Skipping the UI UX skill pipeline (`ui-ux-pro-max` + `impec`)
- **A18** Raw hex outside theme
- **A19** `margin-left`/`-right` in stylesheets
- **A20** Hardcoded user-visible strings
- **A21** Manual `fetch()` in Angular
- **A22** Per-component error message mapping
- **A23** JWT access/refresh token outside `flutter_secure_storage` (restated v3.0.0)
- **A24** Reserved — was "Approval probability without documented weights", retired v25.0.0 (approval scoring removed platform-wide; no weights left to document)
- **A25** Half-updated dependents (cross-surface drift) — Principle XXIX
- **A26** FIFTH retail loan category without amendment / ghost rows after removal / **re-introducing no-payslip as a category or as a hardcoded capable-category list** (Principle II scope-lock, v1.5.0 → v1.6.0 → v1.7.0 → v15.0.0 added `fast` → v16.0.0 removed it). An amendment must carry: Prisma enum value + migration, every surface's category list (backend `ALL_LOAN_CATEGORIES`, Angular `LOAN_CATEGORIES`, Flutter `LoanCategory`), the questionnaire's question set for it, catalog assignments, a colour token, and labels in every locale — in ONE change (A25)
- **A27** Money / amount input without `MoneyInputDirective` (`appMoneyInput`)
- **A28** Mobile datasource/repository/usecase/cubit method with >2 params NOT promoted to a typed `<Name>Request` DTO (Principle XXX, v1.8.1)
- **A29** Multiple route-level widgets in one page file (Principle XXXVI, v3.1.0)
- **A30** Reserved — was "National ID collected at apply instead of profile completion", retired v9.0.0 (National ID timing no longer gated; Principle XXXVII narrowed)
- **A31** Storing age instead of deriving from `birthday`, **or accepting `age` on any customer request body / assuming a placeholder age** — apply / preview / calculator derive it via `CustomerProfileCompletenessService.getApplicantAge()`; only the ADMIN simulator DTO carries an explicit sample `age` (Principle XXXVII, v4.0.0; extended v11.0.0)
- **A32** Proceeding past an incomplete profile (Principle XXXVII, v4.0.0; narrowed v9.0.0) — profile photo/National ID are no longer completeness fields, must not be added back into this gate
- **A33** Hand-typed questionnaire codes / adding scoring or eligibility fields back onto `Question`/`QuestionOption` (an option's v32.0.0 OFFER EFFECT or a fixed number's v33.0.0 RANGES excepted — on FIXED questions only — but an effect that refuses or unlists a program, one frozen into the snapshot or served to the app, or derived anywhere but `answerEffectSources` + `answerEffectsFromAnswers`, = review block) / deciding what the customer is shown anywhere but `match-gate.ts`, or gating on a rule the customer was not asked (v36.0.0) / **reintroducing an approval score, probability, tier, match percentage or any per-program answer-weighting table under any name without an amendment (v25.0.0)** / **reintroducing a `category` field on `Question`/`QuestionGroup`/`QuestionnaireVersion`, a per-category questionnaire (a second pool / one snapshot per category), or ANY per-loan-type question list or order (a join table, a column, a code map, a frozen `categories` key, an admin tab) — there is ONE pool and ONE snapshot, and the program decides what is asked and in what order (v35.0.0); a category-filtered read must still fail loudly on an unknown category** / **freezing the PROGRAM-NAME axis into the snapshot, deriving it anywhere but the one shared `question-scope.ts`, reading what a programme needs off the raw `incomeAssumption` column instead of `effectiveIncomeRule`, a narrowed set that is not gate-closed over `enabledWhen`, a hand-typed core list instead of the existing money/obligation/reserved constants, a name-filtered read that falls back to the whole set on an unknown name, or REJECTING an answer to an active question because the picked program did not ask it (v29.0.0)** / **a tick made required by being ticked, a fixed or engine question ticked for one name, an order that moves a question to another page or a follow-up above its source, or reintroducing the deleted skip list / opt-in rows (v29.1.0 → v35.0.0)** / **deciding which questions are fixed anywhere but `question.fixedServedOn`, gating a fixed one on a non-fixed question, honouring a per-name tick of it, switching one off by anything but the super_admin's confirmed delete, a seed rewriting or reviving one, or an answer added to an engine-read question without its meaning in code (v30.0.0; un-fix / move / optional are the admin's since v31.0.0)** / preview and apply deriving the same engine input differently (visibility, surrogate facts, or order — one shared function each) / **ordering persisted offers by anything but `bank_offer.rankIndex asc`, re-deriving an offer's position at read time, a `rankOffers` arm with no sort key of its own, or a sparse/duplicated `rankIndex` within one application (v25.0.0)** (Principle V, v6.0.0; global pool v10.0.0; category assignment v12.0.0, deleted v35.0.0; scoring removed v25.0.0)
- **A34** Modal/dialog/sheet backdrop that dims only the content panel, not the full viewport — usually a `position: fixed` scrim trapped inside a containing-block ancestor (`transform`/`filter`/`contain`, e.g. `section.page`'s `app-page-rise`). Use `NzModalService`/`NzDrawerService` or render the scrim as a root-level sibling; shared backdrop tokens (Angular Clean Code Structure, v4.1.1)
- **A35** Gradient hero with a hardcoded `height`/`expandedHeight` literal that clips content (use content-sized `MasrafyGradientHeader.expandedHeightFor(...)` → sliver `expandedHeight` + static `heightInPixels`, ~180px `minHeight` floor), a collapsed toolbar that ellipsis-truncates the title (use `FittedBox(scaleDown)`), a hero hugging content with no breathing space, or a static (non-collapsing) hero on a scrollable screen. Scrollable screens host the hero in `MasrafySliverGradientHeaderDelegate` (`SliverPersistentHeader(pinned)` + `CustomScrollView` w/ `BouncingScrollPhysics`), collapsing to a compact toolbar (`heading4` title centred on the back-button row, subtitle faded); a button-driven `PageView` wizard keeps the static header ONLY for non-scrolling steps — a step whose form scrolls hosts its OWN per-step collapsing sliver hero (each `PageView` child = its own `CustomScrollView` + `SliverPersistentHeader(pinned)`; a single `NestedScrollView` over the PageView is forbidden — shared offset pre-collapses short steps), the `bottom` progress bar fading with the hero on collapse (Principle XXXIII, v5.1.0; clarified v5.1.1, v5.1.2)
- **A36** Dropdown / floating-overlay / accordion / native `DropdownButton`/`DropdownMenu` / value-picking `PopupMenuButton` used for form-field value selection instead of the shared instant tap-to-select bottom sheet (`MasrafySelectField<T>` trigger + `showMasrafySingleSelectSheet`/`showMasrafyMultiSelectSheet`, one `MasrafySelectOption<T>`; row tap applies + closes, long lists `showSearch: true`); caller-owned `openField`/`toggleField` accordion plumbing for selects forbidden; kebab/filter/period menus exempt (Principle XXXIII, v8.1.0)

## Recent Changes

Full notes (rationale, verification evidence, "not done" lists) live in [docs/CHANGELOG.md](docs/CHANGELOG.md) — read the specific entry only when working on that area. One-line index, newest first:

- 2026-12-28 v37.14.1 — "the most you can borrow" is rounded down onto the amount question's steps (1,376,513 → 1,376,000) so the field accepts it (`mostYouCanBorrow` + `QuestionnaireRepository.numericRules`) and says which limit binds (`mostYouCanBorrowLimitedBy`: the unit's value or the income); the results header reads "Let's adjust your request" when no bank made an offer; document uploads ride out dropped storage connections (S3 client timeouts + retries, idempotent `confirm-upload`, app confirm retry) and a failed one shows "Didn't upload — tap to try again"; the app follows the phone's dark mode with a Settings → Appearance switch; no quote moves.

- 2026-12-27 v37.14.0 — a mortgage follows the client's calculator spec: priced on the amount asked at the bank's rate with no fees, no I-Score factor and no shrinking; over a limit (80% of the unit's value, this installment 40% of income, all installments 50%) the bank is hidden, and when none fits the customer is told the most they can borrow (`mostYouCanBorrowEGP`); all 10 mortgage programs set to 24.5% / up to 30 years / 80 · 40 · 50 (migration `20261227120000`, mortgage quotes move, nothing else does); applications record the campaign source and the "may contact me" consent (`20261227130000`), shown and filtered on admin Applications; app: consent tick before sending, campaign source from links, the spec's disclaimer; `check:engine` runs the client's three test cases; constitution v36.2.0.

- 2026-12-27 v37.13.0 — every non-fixed question on a program's step 2 has a Remove; on one the engine or a bank reads (or a follow-up hangs on) it opens a note instead of removing: the bank programs that read it, linked, with where (Loan limits / Rate / Term …), from `readers` on the question-scope locks; dark mode now colours every confirm / info modal title; no quote moves.

- 2026-12-27 v37.12.0 — push notifications (FCM, Firebase project `masrafy-bcec1`): a customer is pushed when an admin moves their application's lead status (in progress / done / cancelled), resolves their support request, marks their business lead contacted / closed, or reactivates their account; "Send test notification" on the customer drawer. `customer_device` (migration `20261227090000`), `PUT /v1/devices`, logout takes `pushToken`; FCM HTTP v1 via `infra/fcm`, key from `FIREBASE_SERVICE_ACCOUNT_PATH` / `_BASE64` (none → skipped). App: `core/features/push/`, Settings switch, foreground toast; package renamed `com.masrafy.app` (Android + iOS); Google sign-in moved to the `masrafy-bcec1` OAuth clients (app IDs, `Info.plist`, `GOOGLE_OAUTH_CLIENT_IDS`). iOS needs the APNs key in Firebase; guide `docs/push-notifications.md`; no quote moves.

- 2026-12-25 v37.11.0 — a business loan is a request for a call, not a quote. Home → Business opens activity → yearly revenues → contact (mobile; name optional). "Request a call" saves a `business_lead`: the server works out the size from the revenue band and never shows it. "Contact our team" opens WhatsApp with the answers written out. The three lists are Manage values (`business_activity` / `business_size` / `business_revenue`, migration `20261225090000`). Admin `/business-leads` has size cards, filters, status, WhatsApp, delete and Copy for Excel. The business questionnaire route is gone; no quote moves.

- 2026-12-24 v37.10.2 — "I have a unit" / "I need a unit" words the mortgage unit value and amount questions for the customer (owner: "What is your unit worth today?" / "How much do you want against it?"; buyer: "What is the unit's price?" / "How much do you want to finance?"), as the client spec's "only the field labels change"; `QuestionnaireView.wordingOf`; mobile only, no quote moves.

- 2026-12-24 v37.10.1 — a mortgage offer shows the client calculator's figures: a "Mortgage limits" card on offer details (three bars against the bank's limits — finance to unit value, this installment to income, all installments — then unit value, highest finance, finance in this offer, income the bank counts, installments today, income left); offers freeze the asset price, the income the ratios ran on and the existing instalments (`20261224120000`); no quote moves.

- 2026-12-24 v37.10.0 — mortgage questions and flow: "What best describes your situation?" (I have / I need a unit, record only), "What is the unit's value?" and the unit type, ticked on every mortgage program and asked first (migration `20261224110000`); a mortgage's financed share reads the unit's value, and a program may cap THIS loan's installment (`eligibility.installmentCapPercent`, binding `installment_cap`); all 10 mortgage programs at 80% / 40% (operator's call — mortgage quotes move); offers freeze the share and this installment's share (`20261224100000`); admin: the instalment limit on the bank form, have / need chips on Applications, both figures on the offer; app: the situation is two cards on its own loan-setup step before the program list, the mortgage mapper sends the typed unit value, offer details shows both limits and "Indicative estimate"; constitution v36.1.0.

- 2026-12-23 v37.9.2 — the splash is the animated "Fresh" design, played from a Lottie (`resources/animations/masrafy_splash.json`, `lottie` package): the mark assembles, the wordmark rises, a bar sweeps; it leaves when the animation has played AND the session is resolved; the tagline is drawn localized over the Lottie's hidden English one; native launch screens are the splash navy; mobile only.

- 2026-12-23 v37.9.1 — the app shows the Masrafy logo (`MasrafyLogo`, the launcher-icon artwork) on home, sign-in, splash and success screens instead of the sparkle placeholder; mobile only.

- 2026-12-23 v37.9.0 — the car pricing card says what a car gets: a rule's empty figure shows the value it falls back to ("If empty: 13 · 10 · 6% (from the table)", grey on its row), "Down payment under 20% → no offer" above the bands, "Bands from the table above" on a rule's chips, and "Try a car" (brand / model / fuel / down payment → each figure and its source, the engine's matching order in `carFigureFor`); the product's "Bank defaults" step is "Starting values for a new bank" and says editing it changes no bank's offers; admin only, no quote moves.

- 2026-12-23 v37.8.0 — a bank program's debt-burden caps mirror the program catalog (`bank_program.dbrSource` 'catalog' | 'own', migration `20261223090000`): a catalog save rewrites every follower; "Override for this bank" keeps the bank's own figures and never writes back; three rows Salaried / Self-employed / Retired; a program name's own caps on its new step 3; existing programs keep their figures, no quote moves.

- 2026-12-23 v37.7.0 — `/car-list` is one workspace (path bar, "Find a car" across every level, inline add, ⋯ menus, keyboard across columns) and the admin deletes any nested list: a level with every level under it, or a value with everything filed under it (`…/with-nested` + `…/delete-impact`); refused, with the reason, on the top level or where a bank program prices on it.

- 2026-12-23 v37.6.1 — the Program catalog's Surrogate panel shows a loan-type chip only where a no-payslip product is sold (`surrogateCategories` on the board, from live rows, not hardcoded); Mortgage / Business Loan chips gone while nothing sells there.

- 2026-12-23 v37.6.0 — a bank program's documents are Required or Optional (`optionalDocuments` on `bank_program` + `bank_offer`, migration `20261222110000`): the wizard has a Required | Optional switch per document; the app tags optional ones and sends once the required ones are in; no quote moves.

- 2026-12-22 v37.5.2 — the app draws Arabic in Cairo (bundled static 400–800, OFL) instead of IBM Plex Sans Arabic, also as the Arabic fallback on English screens.

- 2026-12-22 v37.5.1 — the National ID is asked for as its two sides only: the single `national_id` document is gone from the registry and every bank program lists `NATIONAL_ID_FRONT` + `NATIONAL_ID_BACK` in its place (migration `20261222100000`); offers already made keep theirs; no quote moves.

- 2026-12-22 v37.5.0 — a fixed question's "Asked on" mark is the only rule: an Income-proof one never reaches a no-payslip program (nor Surrogate-only a payslip one), with what hangs under it; "How much do you need?" and "Do you have other income?" are now Both (migration `20261222090000`), so Car Buyers asks the amount and every no-payslip program asks about other income; no quote moves.

- 2026-12-19 v37.4.1 — a bank program's I-Score table is the Manage values classes (new programs follow them); "Override for this bank" copies them and only the percentages change (no add / remove / re-cut), "No I-Score" included (`iScoreTiers.noScorePercent`); 0% allowed on I-Score tables; Manage values untouched.

- 2026-12-18 v37.4.0 — the app wears the "Fresh" design system (Mist page, navy text, Bank-blue actions, Manrope + IBM Plex Sans Arabic, flat headers, glass cards) and moves (staggered entrances, press-scale, count-ups, sweeping bars); constitution Principle VIII still names `#0869C3`.

- 2026-12-19 v37.3.2 — the bank-program wizard shows only what changes an offer: employment types, transfer types (no-payslip), the bank's own names, variable-rate note, late fee, payoffs, life-insurance-mandatory, notes and the retired DBR row are off the form (stored values kept); the 'none'-transfer safety check is payslip-only.

- 2026-12-18 v37.3.1 — the app's dark mode reads well (new `text.accentLabel` token, dark text / primary / error tones lifted, navy sheet backdrop) and Arabic draws in the bundled IBM Plex Sans Arabic instead of iOS's Geeza Pro fallback.

- 2026-12-17 v37.3.0 — the app follows the dashboard end to end: category → income type → program → its questions (nested answers filtered, e.g. brand → model) → the top 3 offers → the bank's documents uploaded per offer (new documents screen, Send only when all are in) → sent; animated transitions; test products / methods / fixed questions removed.

- 2026-12-17 v37.2.6 — a surrogate method's steps show a live preview of the amounts table (rows from the main question, columns from the second), choices are cards with an example, step 3 asks Yes / No first, groups show their counts with "Put them in one group".

- 2026-12-17 v37.2.5 — `/surrogate-methods` is one table (Method + its question · Calculation · Second question · Used by), the row opens the method, Edit / Delete in a ⋯ menu; calmer type and a soft tint per calculation family (tables / ranges / arithmetic).

- 2026-12-17 v37.2.4 — a program's step 2 is one flat list (no page titles; the app still pages by question group, and Change order refuses a move onto another screen); a question with 3+ follow-ups folds there too.

- 2026-12-14 v37.2.3 — the car model is asked right after the brand, on the car step, on every car program (migration `20261214090000_car_model_after_brand`); a no-payslip product's Questions step lists what its program asks ("Program" tab, read-only, live).

- 2026-12-14 v37.2.3 — the Questions library folds a question with 3+ follow-ups (an accordion: "› 9 follow-ups  Car loan · Credit cards · …", folded at first; fewer stay open, no toggle); a deep link, jump, create or move to a follow-up opens its fold; constitution v36.0.1.

- 2026-12-14 v37.2.2 — a car bank program's first question is what it finances (New cars / Used cars / Both, no default, Continue refused until answered); a new-cars-only program is not offered "Oldest car"; the bank page's car cards are tagged New cars / Used cars / New & used.

- 2026-12-13 v37.2.1 — the Car Buyers product's "Bank defaults" are seeded (base rate 13% + one pricing card for new and used: 13 / 10 / 6 / 0% by down payment, general lines, Mercedes-Benz 10% / 4 years, oldest car Chinese 5 / Japanese 7 / European 10 …); the eight bank programs keep their own cards as overrides, a new one starts from a copy; `seed:sheet-figures` writes product plans / rate only while none are stated.

- 2026-12-13 v37.2.0 (cont.) — car models are back (1,478, under brands; "What model is the car?" optional, filtered by brand); a pricing rule may name a model (tables gain a 5th axis only then); the rules show as a tree (Every car / Category ▸ Brand ▸ Model, "+ Rule / + Brand / + Model"); the 4 Car Buyers banks seeded as New + Used programs, complete, with model rules; e2e `car-buyers.spec.ts` walks the Matching simulator as a customer.

- 2026-12-12 v37.2.0 — car pricing lines on a category or brand WITH a fuel ("German + Electric", "Mercedes + Electric"; most exact wins: brand + fuel > brand > category + fuel > fuel > category > row); a 0% rate band (`zeroIsAFigure`, rate grid only); every car asked the fuel ("Petrol / diesel" or Electric), new or used.

- 2026-11-29 v37.1.0 — "Is the car new or used?" on every car loan, payslip and no-payslip (opens fuel or model year); New Car + Used Car merged into Car Loan; `bank_program.carCondition` (Finances: new / used / both) hides programs of the other kind (`match-gate.ts`).

- 2026-11-28 v37.0.0 — car loans priced on one card (`shared/ui/car-pricing`): rates by down payment + exceptions by category / brand / electric, interest-free years, oldest car; car list is category → brand; New Car asks fuel, Used Car the model year; twelve car questions retired; seeded car programs re-keyed (`car-card-grids.ts`).

- 2026-11-25 v36.7.0 — the car list ships in `seed:questionnaire` (21 countries, 150 brands, 1,478 models, `prisma/data/car-list.data.ts`); the Nested car demo in `seed:programs`; `seed:car-list` removed.

- 2026-11-24 v36.6.0 — the car list's levels are dynamic ("Add a level": a `car_*` list filed under the last, its question made at two values) and the page is one panel of equal columns with search.
- 2026-11-24 v36.5.0 — a no-payslip product's own loan type (`productLoanCategory`, a label not a restriction): picked when it is made; decides the Bank defaults step and the catalog group.
- 2026-11-23 v36.4.0 — the car list (`/car-list`, country → brand → model, nested answers served as `optionsDependOn`/`parentCode`) and a bank's **Cases** (`bank_program.cases`: answers together → rate / share / amount / term or refuse, first match wins); `seed:car-list`; `e2e/car-cases.spec.ts`.
- 2026-11-23 v36.3.0 — a car product's "Bank defaults" step (amounts, months, rate, plans by down payment); a new car bank program starts from a copy and edits it; `e2e/product-defaults.spec.ts`.
- 2026-11-22 v36.2.0 — the Loan Engine (`/loan-engine`): any answer changes any bank program's figures on every loan type, per bank; `bank_program.conditions` ("quotes only if…", hidden from the customer via `match-gate.ts`); ADIB used car in the seed with a luxury column; car class / job on ID / km-a-year questions; simulator "By down payment"; `check:engine` Part F + `e2e/auto-loan.spec.ts`.
- 2026-11-07 v36.1.0 — the customer sees only what they match (`match-gate.ts`, hidden programs listed in the simulator); groups per product (`surrogate_product_parent_key`, merged by `groupsFor`); Copy for bank programs, program names and products (a filled template); fixed questions on the product page; deposit-step edge fix; `check:engine` Part E (apply); browser e2e in `admin/e2e`.
- 2026-11-06 v33.7.0 — `npm run check:engine`: TESTING fixtures with exact expectations + every live program quoted and its money re-derived (71/71) + 25 live programs to the exact figure + TESTING car / mortgage / business / no-payslip programs and settings-changed cases (2,100 checks); fix: preview and the simulator now price no-payslip programs (no salary = 0, as apply; a car's amount = price − down payment), payslip programs still wait for the salary.
- 2026-11-01 v33.6.0 — "What matters most to you in a loan?" is back (fixed, optional, four answers = the four sort keys) and preview + the simulator order by it through `rankOffers` (migration `20261101090000`); a car program refused for an unasked fact says so (`SURROGATE_FACT_MISSING`); the simulator groups the programs that need their own questions; `seed:sheet-figures` idempotent again; `BUSINESS_PLAN.md` matches the constitution.
- 2026-11-01 v33.5.0 — one look for the same thing: the Questions library (tags, filters, "+n more" list, row menu, editor tabs, locked parts as text), equal card heights in every grid, one loan-type card, the Program catalog frame and header on product pages, one row height and one tag family in "What applicants are asked", a simpler account menu, dark-mode popovers and menus.
- 2026-10-31 v33.4.2 — the matching simulator keeps its step-by-step wizard and gains a filter row: loan type, **program** (its own questions, order and required set, via `admin/questionnaire/served`) and **age**, both sent with the run; a helper line no longer covers its input, units stay inside their box, headings are visible on dark; the simulator is translated (untranslated 368 → 299). (v33.4.0–33.4.1 tried a one-page layout with live offers; the operator found it worse and it was reverted.)
- 2026-10-31 v33.3.0 — creating a no-payslip product is a full page, not a side sheet: `/program-catalog/products/new` is step 1 "Name and start" of the same six-step rail (Blank / Starter / Copy / Cap), and "Create and continue" lands on step 2 of the product page; the names are step 1 there too (held, saved by the one Save — the Rename sheet is gone); Duplicate opens the wizard with `?copy=`.
- 2026-10-31 v33.2.0 — the product page is one wizard with ONE save: question ticks, "Ask it", the calculation and the figures are held until "Save changes" (a live product confirms first, naming what quotes from it), leaving with unsaved changes asks, and the steps are What it asks · How the income is worked out · Figures and defaults · Try it · Review (status, Go live, Who uses it / Sell it as a program).
- 2026-10-31 v33.1.0 — a product is sold from its own page ("Sell it as a program" creates the no-payslip name linked to it), the calculation builder is step 2 of the product page (old `/calculation` URL redirects to it), "A cap on one answer" creates a cap-only product (`platform_enumeration.capOnly`, migration `20261031090000`), and "Who uses it" is its own component.
- 2026-10-31 v33.0.0 — no-payslip products are the operator's: "New product" (blank / from a starter / a copy), Rename, Duplicate and Delete on the Program catalog; a new product starts OFF and goes live only with a calculation and a question (`SURROGATE_PRODUCT_NOT_READY`); Delete is refused while anything quotes from it (`SURROGATE_PRODUCT_IN_USE`) and a deleted starter is never seeded back; step 4 "Try it" runs sample answers through the product's own calculation; constitution v35.2.0.
- 2026-10-30 v32.2.0 — the Questions library is a tree: a follow-up hangs under the question whose answer opens it (numbered 4.1, "If: Car loan"), a page is 10 top-level questions with their follow-ups, and a drag or arrow moves a question among its siblings only — the first reorder also saves each follow-up right after its source; dark-mode hairlines and the drag preview fixed.
- 2026-10-30 v32.1.1 — the Fixed questions screen is a calmer master–detail: two-line list rows with an offer dot + legend, a "Question n of N" header with Edit as a button, a facts band, framed Answers / number-range tables with effect chips; no data change.
- 2026-10-30 v32.1.0 — the Questions screen is one library (the Income proof / Surrogate tabs and the Fixed filter are gone); a fixed question's "Asked on" is Income proof only / Surrogate only / Both, on create and edit — the new `income_surrogate` is served, locked and priced on no-payslip programs only; constitution v35.1.0.
- 2026-10-29 v32.0.0 — questions carry no loan type: the Loan categories tab is gone; a program asks the fixed questions + what its banks read + what the admin ticks, in its own order ("Change order" on the program page, drag or arrows); the 6 car questions are ticked on every car program instead of fixed; constitution v35.0.0.
- 2026-10-29 v31.8.1 — the Questions page opens on a third tab, "All questions" (fixed + income-proof + surrogate), surrogate ones tagged; Income proof is now `?basis=payslip`; the rail stacks at ≤ 600px.
- 2026-10-28 v31.8.0 — the Questions tab is two tabs, Income proof and Surrogate: every question on one (fixed or not product-asked → Income proof, product-asked → Surrogate), each numbered, filtered and reordered on its own; "+ Question" on Income proof only; a catalog `?q=` link opens its tab.
- 2026-10-28 v31.7.2 — Add program step 3: all fixed questions listed locked, every other income-proof question unticked until the admin ticks it (per program only); mortgage names no longer refused over two deleted questions.
- 2026-10-28 v31.7.1 — Program catalog step 2: All / Fixed / Not fixed filter over the asked list (numbers kept); Add a question moves into a side sheet (search pinned, Done only); the fixed banner becomes a one-line hint.
- 2026-10-28 v31.7.0 — a program's "Add a question" offers only its own income type (payslip → the Questionnaire section's income-proof questions, no-payslip → the surrogate ones); the 39 switched-off income-proof questions are deleted with their test answers (migration); the 25 + 36 surrogate questions stay.
- 2026-10-28 v31.6.0 — Program catalog step 2 is editable again: Add / Remove questions for one program (per-name addition / skip); fixed questions shown as is with a lock, never removable; impec pass.
- 2026-10-28 v31.5.0 — on a program with a bank behind it only the fixed questions are asked, plus what a bank program there reads (a test question and the compound product's gate stopped leaking onto payslip names; down payment is fixed for car); Program catalog step 2 is a read-only list, page by page; constitution v34.0.0.
- 2026-10-28 v31.4.0 — adding a question is three steps (Question → Answer → Settings) on the shared wizard rail, and a choice question is created with its answers in one request; editing stays one column.
- 2026-10-28 v31.3.0 — only fixed questions change the offer; a fixed Number question does it by ranges ("under 12 months → max loan −10%"); a fixed Text question is collected, never priced; the loan calculator applies answer effects like preview and apply (`answers` on the request); constitution v33.0.0.
- 2026-10-27 v31.2.0 — an answer can change the offer: each answer of a choice question gets "Changes the offer" (max loan ±%, rate ±points, longest term), applied to every program quoted when it is picked, in preview and apply; the Fixed questions tab counts it; constitution v32.0.0.
- 2026-10-27 v31.1.0 — the question editor is a side sheet like every other form (one column: Question, Helper text, Answer, Settings, When to ask this); Fixed and Required are switches the admin flips both ways — un-fix, move, optional, engine questions included (warned, not blocked); constitution v31.0.0.
- 2026-10-27 v31.0.0 — fixed questions are the ADMIN's: `question.fixedServedOn`, a "Fixed question" checkbox, 22 marked (17 + the 5 car questions); the Questions tab lists them; a super admin deletes one only by typing its code (restore kept); 12 unread questions switched off; constitution v30.0.0.
- 2026-10-27 v30.18.1 — apply now prices a class-keyed cap table like preview (ABK doctors' clinic was refused on apply).
- 2026-10-26 v30.18.0 — "What kind of work do you do?" is no longer asked on any program (the program picked answers it), nor years as a doctor, commercial register, tax card or payroll statement; "Can you transfer your salary?" is asked of every payslip applicant; everyone is priced as salaried (operator's call); Fixed questions → Income proof lists 17.
- 2026-10-26 v30.17.1 — the third Questionnaire tab is "Fixed questions", and each of its questions is tagged "Changes the offer" (13) or "Doesn't change the offer" (9 — asked and saved on the application, no program reads them).
- 2026-10-26 v30.17.0 — a no-payslip applicant is no longer asked "What kind of work do you do?" or its five follow-ups — they picked the program before the questionnaire; the Surrogate tab lists 12, not 18; ABK card-to-loan and CAE Compound Owner now price every no-payslip applicant as salaried (operator's call).
- 2026-10-26 v30.16.0 — the third Questionnaire tab is "Loan engine", with Income proof (all 22 fixed questions) and Surrogate (the 18 no-payslip programs ask) tabs inside it, `?basis=`; the server says per question whether a no-payslip program asks it (`noPayslip`).
- 2026-10-26 v30.15.0 — "What are your total monthly commitments?" (`current_installments`) is no longer asked: the debts are asked one by one and summed, and the app only ever showed it read-only; checks now require the debts question (`current_loans`) in its place; no quote moves.
- 2026-10-26 v30.14.0 — the fixed questions are asked on every program, no-payslip too, except monthly income, other income and bank statement; where a program asks its own version (doctors' years in practice, compound owners' register-and-tax-card), only that one is asked (`answeredBy`); Compound Owner's unused duplicate ABK programme is deleted.
- 2026-10-24 v30.13.0 — that tab becomes "Income-proof questions": only the owner's 23 fixed questions (`BASE_QUESTIONS`), numbered in the owner's order, one at a time (open → what each answer means → reword), each saying when it is asked (`askedWhen`); they are mandatory, so nothing on it ticks or unticks one; no-payslip programmes' questions stay in the Program catalog.
- 2026-10-20 v30.12.0 — a third Questionnaire tab, Loan engine rules, lists the 69 questions the engine reads, who reads each and what each answer means; only answer wording is edited there; a locked question's wording keeps its numbers on every write path (`ENGINE_WORDING_NUMBERS_CHANGED`, `wording-numbers.ts`) and no locked question gains an answer from the admin any more; Manage-values lists stay open.
- 2026-10-19 v30.11.0 — the client's income-proof questions are a FIXED SET owned in code: asked on every payslip name, unskippable, wording-only; 16 jobs (lawyer split in three) with code-owned buckets, months in job as a number, I-Score as four bands (N/A answerable), salary transfer yes/no, region (governorate + area), other income, bank statement and the job-group follow-ups (new show-when `in`); preview now prices the job like apply does.
- 2026-10-14 v30.10.0 — the client's per-tool question flows: Car Buyers asks the price again (it quoted nothing), the Armed Forces rank is ungated, the bank pickers get "None", Club Membership and Teachers — Standard sell without a payslip under their own names, mortgage asks 17 not 28, ten questions nothing reads leave the pool (payslip names 22 → 16), and four empty names are gone.
- 2026-10-13 v30.9.0 — a question the loan engine reads is LOCKED (type, unit, required, when-to-ask, answers, delete) and any questionnaire write or rollback that would stop the engine getting an answer it gets today is refused before it publishes (`engine-contract.ts`).
- 2026-10-01 v30.8.2 — `THROTTLE_DISABLED=true` switches every request rate limit off on a developer's machine (on in `.env.example`); the backend refuses to boot with it under `NODE_ENV=production`.
- 2026-10-01 v30.8.1 — a pick's band tables are ONE table: the ranges once, an amount column per group (the compound's two, the doctors' three city tiers), on the bank wizard and the product page alike; narrow panels caption each box instead.
- 2026-09-26 v30.8.0 — Add program makes income-proof names only: the Surrogate card and its calculation step are gone, the Edit sheet loses the income-type radios and the product picker, and Add shows on the Income proof tab only.
- 2026-09-26 v30.7.0 — a program name can also ADD a question its loan type does not ask everyone: step ③'s "Other questions" lists all of them (search filters, never gates); a tick asks it of that name only, through an opt-in row; engine inputs stay loan-type-wide.
- 2026-09-26 v30.6.0 — a program name can untick any question its loan type asks, per loan type; what the quote reads is locked (`questionLockReason`), and the questions board shows 10 per page.
- 2026-09-25 v30.5.1 — the two dead lookup lists go: "Units owned" (`unit_count_owned`, with ABK's never-firing +10% multi-unit adjustment and the compound product's uplift) and the retired "Unit ownership", both with their switched-off questions; `check:question-scope` and `check:questionnaire` green again.
- 2026-09-24 v30.5.0 — every question checked against its readers and the bank sheets: no-payslip names ask debts, duration and employment type again; employment type no longer dropped on payslip names; mortgage term to 300; net-income wording; duplicate "لواء" grades retired; used-car model year required; `check:questionnaire` guards seven invariants.
- 2026-09-24 v30.4.2 — a car applicant is asked every debt they tick (car loan, mortgage, card were counted as zero), and car insurance / new-or-used / club branch / existing-bank questions leave car: nothing there reads them.
- 2026-09-24 v30.4.1 — the auto product stops asking a car buyer about a business and a compound: its four always-pass sheet conditions and three of their questions are removed; home ownership stays for the financed-share table.
- 2026-09-21 v30.3.0 — I-Score becomes program-level policy: every programme can state a bureau-score table, payslip ones included. (DBR was already on all 71.)
- 2026-09-15 v30.2.1 — step ② of the auto-loan product leads with the plan table, and the frame around it stops shouting over it.
- 2026-09-14 v30.2.0 — the plans card is three tabs, and its table header has nothing in it that can be pressed.
- 2026-09-14 v30.1.0 — a car finance plan is ONE LINE on screen, not five collapsed tables.
- 2026-09-14 v30.1.1 — one column per figure, and the exceptions said once.
- 2026-09-13 v30.0.0 — a car finance PLAN is a row, the product states five of them once, and the five Suez Canal down-payment tiers become ONE programme.
- 2026-09-13 v29.1.0 — a surrogate product states the loan duration once, and a bank program that states none reads it.
- 2026-09-10 v29.0.0 — every program asks only its own questions, payslip and no-payslip alike.
- 2026-09-09 v28.0.0 — the conditions the sheets print stop being prose in `notes` and start refusing, and the exemption lives in the ANSWER because it cannot live in a gate…
- 2026-09-09 v27.1.0 — the two Suez Canal auto products are ONE product with two ways, and a second column may belong to one way.
- 2026-09-08 v27.0.0 — a down payment is proof of income, and the share of a car's price a bank finances finally caps the loan.
- 2026-09-07 v26.2.1 — a compound is priced in ONE class, and the class board finally says so: the cards stop being checkboxes.
- 2026-09-07 v26.2.0 — I-Score is a TIER TABLE the surrogate product states once, and the debt-burden cap for its figure too; a bank program overrides either.
- 2026-09-07 v26.1.0 — the bank-program wizard is five steps, not eight, and three refusals that blocked Continue in silence now say what is wrong.
- 2026-09-06 v26.0.0 — every surrogate bank program picks exactly ONE way, no product exempt; the choice moves to its own step BEFORE the amounts; and I-Score becomes statab…
- 2026-09-06 v25.1.0 — the wizard's income step is one card of three labelled bands, and the table of "other money the bank counts" stops asking what percentage of a contrac…
- 2026-09-05 v25.0.0 — the match percentage is deleted, and what the customer was shown is stored as an ORDER instead of re-derived from a score.
- 2026-09-05 v25.0.0 — the two ABK doctor sheets become two PRODUCTS, and the applicant's own pick is what tells them apart.
- 2026-09-05 v24.0.0 — the two ABK doctor sheets quote their own figures, to their own applicant: Giza is re-tiered, the cap reads where the doctor PRACTISES, and one answer…
- 2026-09-04 v23.1.0 — step ③ names the catalog name instead of printing its slug, a bank programme keeps the name the bank gave it, and every focus ring that was invisible…
- 2026-09-04 v23.0.2 — step ③ of a product names the bank programmes under it instead of printing their codes.
- 2026-09-04 v23.1.0 — a share of a unit is a NUMBER the applicant types, not a yes/no over a list, and the ceiling is scaled by it.
- 2026-09-04 v23.0.1 — the doctors product is named after the profession, and the product grid is ordered by the name on the card.
- 2026-09-03 v23.0.0 — what a no-payslip product ASKS is picked from the question pool, per loan type, and membership becomes a table.
- 2026-09-03 v22.1.0 — the amount each answer carries is typed beside the answers, on every surrogate product.
- 2026-09-03 v22.0.0 — a no-payslip product is SEEDED, not created: the admin's only lifecycle action on one is ON / OFF, and OFF stops it being used anywhere.
- 2026-09-03 v21.0.0 — a no-payslip product is PICKED from a library of real products, not assembled from a shape; picking one builds everything it asks; and the raw step bu…
- 2026-09-01 v20.4.0 — a product's ways are picked where the product is created: the shape cards go multi-select, and a ceiling may be keyed by a plain choice.
- 2026-09-01 v20.3.0 — the six gaps between `docs/surrogate-income-templates-implementation-spec.md` and the code, closed.
- 2026-08-31 v20.2.0 — surrogate products move ONTO the program catalog: one section, one sidebar item, and the Surrogate chip stops filtering names and starts listing calcu…
- 2026-08-29 v20.1.0 — a list is loaded by PASTING it: one request, one transaction, one questionnaire publish. The compound lists are back on, and an untick has somewhere t…
- 2026-08-28 v20.0.0 — a no-payslip product is AUTHORED by answering three plain questions; the graph editor becomes Advanced, and it is one-way.
- 2026-08-27 v19.1.0 — an add/edit form is a SIDE SHEET, not a modal; a form too big for a sheet gets its own SCREEN.
- 2026-08-26 v19.0.0 — a surrogate product AUTHORS what it asks: the list, the question and the fact, from its own screen. The compound demo is deleted.
- 2026-08-25 v18.4.0 — a no-payslip product is a ROW, not a copy: `surrogate_product` archetypes, and the compound lists move onto the product that reads them.
- 2026-08-24 v18.3.0 — the compound-class board's tick is a real checkbox: unticking takes the compound out of its class and leaves it in none.
- 2026-08-23 v18.2.0 — three compound classes instead of five, and a board that says where each compound is priced.
- 2026-08-23 v18.1.7 — a code-review pass over the compound-owner product: five live defects in the rule engine and its two screens, plus the review's reuse and convention f…
- 2026-08-23 v18.1.6 — "The whole calculation, step by step" numbers its lines in a grid column and says what each one reads.
- 2026-08-23 v18.1.5 — the group rail is one segmented control, and a figure carries its unit inside the field.
- 2026-08-23 v18.1.4 — step 1 of the program-name screen fits a screen, and its Save works for the first time.
- 2026-08-23 v18.1.3 — `/program-catalog/:key` is three steps, and the loan-type assignment is ONE screen instead of four tab clicks.
- 2026-08-23 v18.1.2 — "How the income is worked out" is grouped by what the operator has to DECIDE, and the section is styled by tokens that exist.
- 2026-08-23 v18.1.1 — the collateral DEMO is two products, and the retired one is deleted rather than left live.
- 2026-08-22 v18.1.0 — the second column: a bank may lend more to a customer it already has, and the applicant is who says so.
- 2026-08-19 v18.0.0 — a rule may output a borrowing CEILING instead of an income: collateral products (compound ownership, club membership) are DATA.
- 2026-08-17 v17.0.0 — a catalog program name states exactly ONE income proof; every surrogate program under it reads that one, and a bank changes only the AMOUNTS.
- 2026-08-16 v16.5.0 — a catalog name states ONE income basis per loan type, not a set: radios, and a seed that converges on one.
- 2026-08-16 v16.4.1 — the catalog name's income BASIS is back on Add and Edit program name; its ENFORCEMENT stays gone.
- 2026-08-16 v16.4.0 — the stored income BASIS on a catalog name is DELETED; the bank's own program is the only place the basis is stated, and the catalog REPORTS it.
- 2026-08-15 v16.3.0 — the operator-facing surrogate-fact surfaces are DELETED: the per-name fact tick-list and the Manage values "Income facts" rail.
- 2026-08-15 v16.2.0 — the surrogate income FACT registry is DATA: an operator adds one on Manage values.
- 2026-08-15 v16.1.0 — the income basis is STORED on the catalog name, per loan category, and the API enforces the pairing.
- 2026-08-14 v16.0.0 — `fast` removed; no-payslip is an income BASIS, not a loan category.
- 2026-08-14 v15.1.0 — surrogate-CAPABLE ≠ surrogate-REQUIRED.
- 2026-08-14 v15.0.0 — fifth loan category `fast` = "Fast Loans", the no-payslip product.
- 011-surrogate-admin-panel: Added Node.js 22 LTS + TypeScript 5.6 (`strict`, `noUncheckedIndexedAccess`) · +…
- 2026-08-06 v14.0.0 — Principle V: every question type is scoreable.
- 2026-08-06 v13.0.0 — Principle V: the score is normalised over the questions the applicant was ASKED

<!-- MANUAL ADDITIONS START -->
<!-- MANUAL ADDITIONS END -->
