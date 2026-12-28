import { Injectable } from '@nestjs/common';
import { BankProgramType, LoanCategory } from '@prisma/client';
import { Decimal } from '@prisma/client/runtime/library';
import { DomainException } from '@/common/errors/domain.exceptions';
import { ERROR_CODES } from '@/common/errors/error-codes';
import { QuestionnaireRepository } from '@/questionnaire/questionnaire.repository';
import { BankProgramRepository } from '@/bank-programs/bank-programs.repository';
import { toBankProgramSnapshot } from '@/bank-programs/bank-program-snapshot.mapper';
import { matchesRequestedScope } from '@/bank-programs/program-scope';
import { ProgramNameScopeService } from '@/platform-enumerations/program-name-scope.service';
import { PlatformEnumerationsRepository } from '@/platform-enumerations/platform-enumerations.repository';
import { quoteProgram } from '@/matching/pipeline/quote';
import {
  failedMatchRules,
  hidesProgram,
  mostYouCanBorrow,
  resolveGateIncome,
} from '@/matching/pipeline/match-gate';
import type { MortgageMostLimit } from '@/matching/pipeline/mortgage-calculator';
import { depositRowsFor, type DepositRow } from './deposit-rows';
import { carInsuranceDisclosureOf } from '@/matching/pipeline/fees';
import {
  CAR_DOWN_PAYMENT_FACT_KEY,
  CAR_PRICE_FACT_KEY,
  carDetailsFrom,
} from '@/matching/pipeline/car-details';
import { mortgageDetailsFrom } from '@/matching/pipeline/mortgage-details';
import {
  DEBT_TYPES_QUESTION_CODE,
  MONEY_FIELD_BINDINGS,
  PRIORITY_QUESTION_CODE,
  resolveObligations,
  type ObligationsResolution,
} from '@/matching/pipeline/money-field-bindings';
import {
  surrogateFactsFromAnswers,
  type SurrogateFacts,
} from '@/matching/pipeline/surrogate-facts-from-answers';
import {
  employmentInputsFromAnswers,
  type EmploymentInputs,
} from '@/matching/pipeline/engine-inputs-from-answers';
import {
  answerEffectsFromAnswers,
  answerPicksFromMaps,
  type AnswerEffect,
} from '@/matching/pipeline/answer-effects';
import type { ApplicantProfile, ApplicationPriority, Quote } from '@/matching/types';
import { rankOffers } from '@/matching/pipeline/ranking';
import { priorityFromAnswer } from '@/matching/pipeline/base-question-set';
import type { SubmittedAnswerDto } from '@/questionnaire/dto/questionnaire.dto';
import { questionsAnsweredIn, readSubmittedAnswers, type Snapshot } from './answer-reading';
import { narrowAskedQuestions } from '@/questionnaire/validation/question-scope';
import { frozenFixedServedOn } from '@/questionnaire/validation/fixed-questions';

/** The money block a quoted program carries. Decimal strings (Principle I). */
export interface PreviewFigures {
  offeredAmountEGP: string;
  cashToCustomerEGP: string;
  totalFeesEGP: string;
  monthlyInstallmentEGP: string;
  effectiveTenorMonths: number;
  effectiveRatePercent: string;
  /** How that rate is charged: `reducing` or `flat` (`pipeline/rate-basis.ts`). */
  rateBasis: string;
  totalPayableEGP: string;
  totalCostOfCreditEGP: string;
  dbrPercent: string;
  dbrCapPercent: string;
  dbrBandIndex: number | null;
  maxAffordableAmountEGP: string;
  bindingConstraint: string;
  /** v36.4.0 — the bank's case that set these figures, by its number in the list. */
  appliedCaseNumber: number | null;
  /**
   * What this applicant's COLLATERAL supports at this program — the ceiling the product
   * rule derived, before obligations.
   *
   * Beside `maxAffordableAmountEGP`, not instead of it: the two answer different questions
   * ("what does the unit carry" vs "what do your existing payments leave"), and a card that
   * shows only the second cannot explain a ceiling the applicant did not state.
   * `null` for every program that does not price off collateral.
   */
  collateralCeilingEGP: string | null;
  /** Car programs: the most this program finances against the stated price. */
  ltvCeilingEGP: string | null;
  /** Car programs: the price less the cash paid out — what the customer puts in. */
  requiredDownPaymentEGP: string | null;
  vehicleMaxTenorMonths: number | null;
  /** v37.10.0 — the financed share applied, this instalment ÷ income, and its cap. */
  ltvCeilingPercent: string | null;
  installmentPercent: string | null;
  installmentCapPercent: string | null;
  fees: {
    adminFeeEGP: string;
    stampDutyEGP: string;
    lifeInsuranceEGP: string;
    /**
     * Comprehensive cover on the car, when the programme demands it at this deposit. All
     * four present together or all four absent — see `carInsuranceDisclosureOf`. Projected
     * here as well as on the applied offer because a cost the applicant meets only AFTER
     * applying is the drift A33 names.
     */
    carInsuranceRatePercent?: string;
    carInsuranceAnnualEGP?: string;
    carInsuranceYears?: number;
    carInsuranceTotalEGP?: string;
  };
}

export interface PreviewMatch {
  bankProgramId: string | null;
  programCode: string;
  bankName: string;
  bankIsFeatured: boolean;
  isShariaCompliant: boolean;
  programFriendlyName: string;
  eligible: boolean;
  monthlyInstallmentEGP: string | null;
  effectiveRatePercent: string | null;
  /** The applicant's ceiling at this program; null until the money answers are in. */
  maxAffordableAmountEGP: string | null;
  figures: PreviewFigures | null;
  /** Why `figures` is null. `MONEY_FIGURE_MISSING` = the answers aren't in yet. */
  figuresUnavailableReason: string | null;
  /**
   * When the reason is `PRODUCT_RULE_GATE_FAILED`: which condition refused, as one of the closed
   * `GATE_REASON_CODES`. Same field the apply response carries, so preview and apply explain the
   * same refusal in the same words.
   */
  gateReasonCode: string | null;
  /** When a product rule read answers the applicant has not given: which ones. */
  missingFactKeys: string[] | null;
  rejectionReasons: string[];
  requiredDocuments: string[];
  optionalDocuments: string[];
  /**
   * Admin simulator only: the same applicant quoted at the start of every deposit row a car
   * program states (`deposit-rows.ts`), the applicant's own row marked.
   */
  depositRows?: DepositRow[];
}

/** The four bound money figures, once resolved. */
/** A program the customer was not shown, and why — for the admin simulator. */
interface HiddenProgram {
  programCode: string;
  bankName: string;
  programFriendlyName: string;
  /** `NOT_ELIGIBLE` (a rule failed — see `failedRules`) or the reason the figures refused. */
  reason: string;
  failedRules?: string[];
  gateReasonCode?: string;
  missingFactKeys?: string[];
  /** `MORTGAGE_LIMITS_NOT_MET`: which of the client calculator's limits broke (v37.14.0). */
  failedLimits?: string[];
  /** `MORTGAGE_LIMITS_NOT_MET`: the most this program would lend (the spec's `most`). */
  maxAffordableAmountEGP?: string;
  /** `MORTGAGE_LIMITS_NOT_MET`: what set that figure — `unit_value` or `income` (v37.14.1). */
  mostLimitedBy?: MortgageMostLimit;
}

interface MoneyInputs {
  requestedAmountEGP: Decimal;
  tenorMonths: number;
  monthlyIncomeEGP: Decimal;
  /**
   * False when no salary was answered. A no-payslip name never asks it — the product works the
   * income out — so the figure is 0, exactly what the app's apply mapper sends; an income-proof
   * program is still left unpriced until the salary is in (`MONEY_FIGURE_MISSING`).
   */
  incomeDeclared: boolean;
  /** Summed from the per-debt answers when the snapshot serves them. */
  existingObligationsEGP: Decimal;
  hasCurrentLoan: boolean;
}

/**
 * Fallback for the ADMIN simulator only, where no customer exists and the admin
 * left the sample applicant's age blank: the youngest adult, so the
 * age-at-maturity rule never shortens a term. The customer preview always passes
 * the age derived from its caller's `birthday` (Principle XXXVII / A31).
 */
export const SIMULATOR_DEFAULT_AGE = 18;

/**
 * Mobile matching preview (MVP). Validates the submitted answers against the
 * active questionnaire snapshot, then ranks EVERY active program in the category
 * by the per-bank per-answer weighted score (Principle V). Eligibility gating is
 * dropped — there are no hard filters; all programs are returned. JWT-gated.
 */
@Injectable()
export class MatchingPreviewService {
  constructor(
    private readonly questionnaire: QuestionnaireRepository,
    private readonly programs: BankProgramRepository,
    private readonly programNames: ProgramNameScopeService,
    private readonly enumerations: PlatformEnumerationsRepository,
  ) {}

  /**
   * `age` prices the tenor through the age-at-maturity rule, so it must be the
   * SAME number apply would use: the customer controller derives it from the
   * caller's `birthday`, the admin simulator passes the sample applicant's.
   *
   * `programNameKey` narrows the matched set to one catalog archetype. Validated
   * BEFORE any work: a stale key must come back as a typed rejection the app can
   * act on ("pick again"), not as an empty shortlist indistinguishable from
   * "no bank offers this".
   *
   * `programType` narrows it to one income basis. NOT validated up front, unlike
   * the key: both values are always legal (the enum partitions every active
   * program), so the only failure mode is "nothing offered on that basis right
   * now", which is a shortlist outcome rather than a bad request.
   */
  async preview(args: {
    category: LoanCategory;
    answers: SubmittedAnswerDto[];
    age: number;
    programNameKey?: string;
    programType?: BankProgramType;
    /** The admin simulator also wants what the customer was NOT shown, and why. */
    includeHidden?: boolean;
    /**
     * Admin simulator only (feature 013): the Loan Engine's unsaved drafts, applied to the
     * in-memory rows of this one preview. Never set on the customer path.
     */
    programRowTransform?: <T extends { programCode: string }>(row: T) => T;
  }) {
    if (args.programNameKey) {
      await this.programNames.assertOfferedUnder(args.programNameKey, args.category);
    }
    const { money, surrogateFacts, employment, answerEffects } = await this.resolveSelectedOptions(
      args.answers,
      args.category,
      args.programNameKey,
    );
    return this.runAndAssemble(
      args.category,
      money,
      args.age,
      args.programNameKey ?? null,
      surrogateFacts,
      args.programType ?? null,
      employment,
      answerEffects,
      priorityFromAnswer(
        args.answers.find((a) => a.questionCode === PRIORITY_QUESTION_CODE)?.optionCode,
      ),
      args.includeHidden === true,
      args.programRowTransform,
    );
  }

  /**
   * Validate answers against the active GLOBAL snapshot and return the figures the
   * quote consumes.
   *
   * Feature 010: the pool holds all four question types, so every answer is
   * validated through the shared `validateAnswer` (same rules as apply — type,
   * bounds, option membership). Only SINGLE_SELECT carries an answer score (R9),
   * so multi-pick / text / number answers are validated and then dropped from
   * the scoring input rather than rejected — they exist to feed the figures.
   *
   * `isRequired` is forced off: preview and the admin simulator accept a PARTIAL
   * answer set by design; required-question enforcement belongs to apply.
   *
   * What was ASKED comes from the program the applicant picked, through the same
   * function apply uses (`question-scope.ts`), so the two paths cannot disagree
   * about which questions an applicant was put in front of.
   */
  private async resolveSelectedOptions(
    answers: SubmittedAnswerDto[],
    category: LoanCategory,
    programNameKey?: string,
  ): Promise<{
    money: MoneyInputs | null;
    /** Feature 011 — the facts an income rule looks its table up by (FR-018). */
    surrogateFacts: SurrogateFacts;
    /** The job type, months in the job and salary transfer — the function apply reads (A33). */
    employment: EmploymentInputs;
    /** What the applicant's picks do to every offer — the functions apply calls (A33). */
    answerEffects: AnswerEffect[];
  }> {
    const version = await this.questionnaire.activeVersion();
    if (!version) throw new DomainException(ERROR_CODES.QUESTIONNAIRE_NOT_PUBLISHED);
    const snapshot = version.snapshot as unknown as Snapshot;
    // Every answerable question — the same reading the loan calculator makes
    // (`answer-reading.ts`).
    const questions = questionsAnsweredIn(snapshot);
    const byCode = new Map(questions.map((q) => [q.code, q]));

    // The program the applicant picked, through the SAME function serve and apply use.
    // Acceptance below stays wide, exactly as apply's does — exploring must never 422, and the
    // admin simulator posts whatever answer set it likes.
    const decision = narrowAskedQuestions(
      questions.map((q) => ({
        code: q.code,
        enabledWhen: q.enabledWhen ?? null,
        // An OLD snapshot's frozen fixed mark holds only in the loan types it froze.
        fixedServedOn: frozenFixedServedOn(q as unknown as Record<string, unknown>, category),
      })),
      programNameKey === undefined
        ? null
        : await this.enumerations.narrowingScopeFor(programNameKey, category),
    );
    /** Was this question SERVED for this request — not merely answerable. `keep` is
     * authoritative with or without a name, exactly as serve and apply read it. */
    const served = (code: string): boolean => decision.keep.has(code);

    // Every answer validated and read through the helper the loan calculator shares
    // (`answer-reading.ts`): the SINGLE_SELECT picks for the surrogate facts (FR-017), the
    // multi-picks (the bank-relationship answer is a set), the numbers and the text presence —
    // collected once, because `validateAnswer` has already normalised them against the snapshot
    // and re-reading the raw answers would be a second derivation of the same input (A33).
    const read = readSubmittedAnswers(byCode, answers);
    const numeric = read.numericByCode;
    const { optionByCode, multiByCode, textByCode } = read;
    /** The debt-type picks, once validated — the basis for the obligations sum. */
    const pickedDebtTypes: readonly string[] | undefined =
      read.normalisedByCode.get(DEBT_TYPES_QUESTION_CODE)?.selectedOptionCodes;

    // Itemised obligations. Three distinct states, and collapsing any two of them
    // would produce a wrong figure rather than no figure:
    //   not served  → this snapshot predates the feature; fall back to the stated
    //                 lump sum, exactly as before.
    //   served, unanswered → mid-questionnaire. NOT zero: quoting "no debts" here
    //                 would show full affordability right up until he declares
    //                 his debts, then shrink it.
    //   served, answered   → sum the visible per-debt amounts (picking "none"
    //                 sums to a real, stated 0).
    const obligations = served(DEBT_TYPES_QUESTION_CODE)
      ? pickedDebtTypes === undefined
        ? null
        : resolveObligations({ numericByCode: numeric, pickedDebtTypes })
      : resolveObligations({ numericByCode: numeric });

    return {
      money: this.resolveMoneyInputs(numeric, obligations),
      // Feature 011 — the SAME mapper apply reads (FR-019). Preview and apply
      // deriving the same engine input differently is a review block (A33), and this
      // is the input an income rule looks its table up by.
      surrogateFacts: surrogateFactsFromAnswers(
        { optionByCode, numericByCode: numeric, multiByCode, textByCode },
        // Read here, not at construction: a fact an operator adds or repoints must
        // move the next preview, and this service is a singleton that would otherwise
        // hold the registry it booted with until the process restarted.
        await this.enumerations.surrogateFactRegistry(),
      ),
      employment: employmentInputsFromAnswers({ optionByCode, numericByCode: numeric }),
      // Live, like apply: an effect is pricing, not snapshot content (v31.2.0).
      answerEffects: answerEffectsFromAnswers(
        await this.questionnaire.answerEffectSources(),
        answerPicksFromMaps({ optionByCode, multiByCode, numericByCode: numeric }),
      ),
    };
  }

  /**
   * The four bound numeric answers → the economic inputs (FR-042). All or
   * nothing: a partial set yields no figures rather than a figure computed on a
   * guessed income. A preview is explicitly answer-by-answer, so an incomplete
   * set is the normal mid-questionnaire state, not an error (contrast apply,
   * which raises `MONEY_FIGURE_MISSING`).
   */
  private resolveMoneyInputs(
    numeric: Map<string, string>,
    obligations: ObligationsResolution | null,
  ): MoneyInputs | null {
    // The amount, or — when it was not asked — the price minus the down payment, the same
    // derivation the app's apply mapper makes (`apply_mapping.dart`): a no-payslip car name
    // asks the two car figures and not the amount. Preview deriving it differently from apply
    // is the drift A33 forbids, and it left every such program without figures here.
    const amount = numeric.get(MONEY_FIELD_BINDINGS.requested_amount) ?? derivedCarAmount(numeric);
    const tenor = numeric.get(MONEY_FIELD_BINDINGS.tenor_months);
    const income = numeric.get(MONEY_FIELD_BINDINGS.monthly_income);
    if (!amount || !tenor || obligations === null) return null;
    return {
      requestedAmountEGP: new Decimal(amount),
      tenorMonths: Math.floor(Number(tenor)),
      // No salary answered is 0, as apply receives it: a no-payslip product works the income
      // out, and the loop below holds an income-proof program back until the salary is in.
      monthlyIncomeEGP: new Decimal(income ?? '0'),
      incomeDeclared: income !== undefined && income !== '',
      // The SUM is authoritative. A stated `current_installments` that disagrees
      // is ignored here rather than rejected: preview is an advisory read and the
      // admin simulator shares it, so exploring must never 422. Apply, the
      // committing action, raises `OBLIGATIONS_TOTAL_MISMATCH` instead — both use
      // the same number, they differ only in tolerance for a lying client.
      existingObligationsEGP: obligations.totalEGP,
      hasCurrentLoan: obligations.hasCurrentLoan,
    };
  }

  /**
   * Quote every active program in the requested scope and order the list. Scope is the
   * (category, programNameKey, programType) triple the
   * applicant asked for — a null on either optional axis means "not narrowed by
   * it", so `programNameKey` null means the whole category, which is what a
   * client that predates the catalog picker sends.
   */
  private async runAndAssemble(
    category: LoanCategory,
    money: MoneyInputs | null,
    age: number,
    programNameKey: string | null,
    surrogateFacts: SurrogateFacts,
    programType: BankProgramType | null,
    employment: EmploymentInputs,
    answerEffects: AnswerEffect[],
    priority: ApplicationPriority,
    includeHidden: boolean,
    programRowTransform?: <T extends { programCode: string }>(row: T) => T,
  ) {
    const rows = (await this.programs.findAllActive())
      .map((p) => (programRowTransform === undefined ? p : programRowTransform(p)))
      .filter((p) => matchesRequestedScope(p, category, programNameKey, programType));
    const profile: ApplicantProfile | null = money
      ? {
          ...this.buildProfile(money, age, surrogateFacts, employment),
          ...(answerEffects.length > 0 ? { answerEffects } : {}),
        }
      : null;
    // Read once, outside the loop. Preview and apply must derive the same figure from
    // the same rule — a preview that priced off the program's stripped table while
    // apply priced off the catalog's would disagree on the amount it just advertised.
    const catalogRules = await this.enumerations.programNameIncomeRules();
    // Same contract, same reason: one read for the whole book, and preview must resolve a
    // product rule's parents from the same map apply does or the two would price a
    // recategorised compound differently.
    const parentKeyByValue = await this.enumerations.enumerationParentKeys();

    const matches: PreviewMatch[] = [];
    // Constitution v36.0.0: the customer is shown only what they match (`match-gate.ts`, the
    // same rules apply uses). What is left out goes to `hidden`, served to the admin only.
    const hidden: HiddenProgram[] = [];
    for (const p of rows) {
      // Mid-questionnaire on a payslip program: "the answers aren't in yet", as before.
      const awaitsSalary = money !== null && !money.incomeDeclared && p.programType === 'income_proof';
      const snapshot = toBankProgramSnapshot(p, catalogRules);
      const gate =
        profile && !awaitsSalary ? resolveGateIncome({ profile, program: snapshot, parentKeyByValue }) : null;
      const failedRules = profile && gate ? failedMatchRules(profile, snapshot, gate.assumedIncome) : [];
      if (failedRules.length > 0) {
        hidden.push({
          programCode: p.programCode,
          bankName: p.bankName,
          programFriendlyName: p.friendlyName,
          reason: 'NOT_ELIGIBLE',
          failedRules,
        });
        continue;
      }
      const priced =
        profile && gate
          ? quoteProgram({
              profile,
              program: snapshot,
              incomeResolution: gate.incomeResolution,
              parentKeyByValue,
            })
          : null;
      const quote = priced?.ok ? priced.quote : null;
      if (priced && !priced.ok && hidesProgram(priced.unavailable.reason)) {
        hidden.push({
          programCode: p.programCode,
          bankName: p.bankName,
          programFriendlyName: p.friendlyName,
          reason: priced.unavailable.reason,
          ...(priced.unavailable.gateReasonCode ? { gateReasonCode: priced.unavailable.gateReasonCode } : {}),
          ...(priced.unavailable.missingFactKeys?.length
            ? { missingFactKeys: [...priced.unavailable.missingFactKeys] }
            : {}),
          ...(priced.unavailable.failedLimits?.length
            ? { failedLimits: [...priced.unavailable.failedLimits] }
            : {}),
          ...(priced.unavailable.reason === 'MORTGAGE_LIMITS_NOT_MET' &&
          priced.unavailable.maxAffordableAmountEGP
            ? { maxAffordableAmountEGP: priced.unavailable.maxAffordableAmountEGP.toFixed(2) }
            : {}),
          ...(priced.unavailable.mostLimitedBy
            ? { mostLimitedBy: priced.unavailable.mostLimitedBy }
            : {}),
        });
        continue;
      }
      matches.push({
        bankProgramId: p.id,
        programCode: p.programCode,
        bankName: p.bankName,
        bankIsFeatured: p.bank?.isFeatured ?? false,
        isShariaCompliant: p.isShariaCompliant,
        programFriendlyName: p.friendlyName,
        // Always true: figures shape the AMOUNT, never the listing (A33).
        eligible: true,
        monthlyInstallmentEGP: quote?.monthlyInstallmentEGP.toFixed(2) ?? null,
        effectiveRatePercent: quote?.effectiveRatePercent.toFixed(4) ?? null,
        maxAffordableAmountEGP:
          quote?.maxAffordableAmountEGP.toFixed(2) ??
          (priced && !priced.ok
            ? (priced.unavailable.maxAffordableAmountEGP?.toFixed(2) ?? null)
            : null),
        figures: quote ? toPreviewFigures(quote) : null,
        ...(includeHidden && profile
          ? (() => {
              const depositRows = depositRowsFor({
                profile,
                program: snapshot,
                quoteAt: (at) => {
                  const atGate = resolveGateIncome({ profile: at, program: snapshot, parentKeyByValue });
                  return quoteProgram({
                    profile: at,
                    program: snapshot,
                    incomeResolution: atGate.incomeResolution,
                    parentKeyByValue,
                  });
                },
              });
              return depositRows ? { depositRows } : {};
            })()
          : {}),
        figuresUnavailableReason: quote
          ? null
          : priced && !priced.ok
            ? priced.unavailable.reason
            : 'MONEY_FIGURE_MISSING',
        gateReasonCode:
          !quote && priced && !priced.ok ? (priced.unavailable.gateReasonCode ?? null) : null,
        missingFactKeys:
          !quote && priced && !priced.ok ? (priced.unavailable.missingFactKeys ?? null) : null,
        rejectionReasons: [],
        requiredDocuments: (p.requiredDocuments as string[]) ?? [],
        optionalDocuments: (p.optionalDocuments as string[] | undefined) ?? [],
      });
    }

    // ORDER: the applicant's own "what matters most" answer, through `rankOffers` — the one
    // function apply freezes its order with, so preview and apply cannot derive it two ways
    // (A33). Preview persists nothing, so it has no `rankIndex` to read.
    //
    // Unquotable programs sort LAST rather than first: a null installment is "we could not
    // price this yet", not "this one is free". They keep the featured-then-code tiebreak.
    const quoted = matches.filter((m) => m.figures !== null && m.monthlyInstallmentEGP !== null);
    const unquoted = matches.filter((m) => m.figures === null || m.monthlyInstallmentEGP === null);
    const ranked = rankOffers(
      quoted.map((m) => ({
        match: m,
        programCode: m.programCode,
        bankIsFeatured: m.bankIsFeatured,
        requiredDocuments: m.requiredDocuments,
        monthlyInstallmentEGP: new Decimal(m.monthlyInstallmentEGP ?? '0'),
        effectiveRatePercent: new Decimal(m.effectiveRatePercent ?? '0'),
      })),
      priority,
    ).map((r) => r.match);
    unquoted.sort(
      (a, b) =>
        Number(b.bankIsFeatured) - Number(a.bankIsFeatured) ||
        a.programCode.localeCompare(b.programCode),
    );

    // No bank shown: the most a hidden mortgage program would lend (`mostYouCanBorrow`, the
    // same function apply tells the customer with), on the amount question's grid (v37.14.1).
    // Absent whenever something is shown.
    const most =
      matches.length === 0 && hidden.some((h) => h.reason === 'MORTGAGE_LIMITS_NOT_MET')
        ? mostYouCanBorrow(
            hidden.map((h) => ({
              reason: h.reason,
              mostLimitedBy: h.mostLimitedBy,
              ...(h.maxAffordableAmountEGP !== undefined
                ? { maxAffordableAmountEGP: new Decimal(h.maxAffordableAmountEGP) }
                : {}),
            })),
            await this.questionnaire.numericRules(MONEY_FIELD_BINDINGS.requested_amount),
          )
        : null;

    return {
      category,
      matches: [...ranked, ...unquoted],
      suggestions: [],
      ...(most !== null
        ? {
            mostYouCanBorrowEGP: most.amountEGP.toFixed(2),
            mostYouCanBorrowLimitedBy: most.limitedBy,
          }
        : {}),
      ...(includeHidden ? { hidden } : {}),
    };
  }

  /**
   * A profile carrying only what the questionnaire actually asked about. The job type, the
   * months in the job and the salary transfer come from the answers through the function apply
   * reads them with (v30.11.0); unanswered, preview prices a salaried applicant with no
   * transfer, as it always did.
   */
  private buildProfile(
    money: MoneyInputs,
    age: number,
    surrogateFacts: SurrogateFacts,
    answered: EmploymentInputs,
  ): ApplicantProfile {
    const carDetails = carDetailsFrom(surrogateFacts.byKey);
    // v37.10.0 — the unit, from the same answer and through the same function apply reads it
    // with (A33). No body fallback: preview has no request body.
    const mortgageDetails = mortgageDetailsFrom(surrogateFacts.byKey, money.requestedAmountEGP);
    return {
      age,
      loanPurpose: 'personal',
      requestedAmountEGP: money.requestedAmountEGP,
      preferredTenorMonths: money.tenorMonths,
      priority: 'lowest_installment',
      employment: {
        employmentType: answered.employmentType ?? 'salaried',
        monthlyNetSalaryEGP: money.monthlyIncomeEGP,
        monthsInJob: answered.monthsInJob ?? 0,
        salaryTransferType: answered.salaryTransferType ?? 'none',
        companyName: '',
        companyType: '',
        // Feature 011 — spread from the shared mapper, so preview looks a bank's
        // table up by exactly the value apply will (FR-019). Each field stays
        // `undefined` when the fact was not answered, which the resolver reports as
        // `SURROGATE_FACT_MISSING` rather than pricing a guess (FR-020).
        ...surrogateFacts.employment,
      },
      answered: {
        monthsInJob: answered.monthsInJob !== undefined,
        salaryTransfer: answered.salaryTransferType !== undefined,
      },
      obligations: {
        existingMonthlyObligationsEGP: money.existingObligationsEGP,
        // From the debt-type picks when itemised, not from `total > 0`: a card
        // carried at a zero minimum payment is still a loan on book, and the
        // lump-sum derivation could never express that.
        hasCurrentLoan: money.hasCurrentLoan,
        hasPreviousRejection: false,
      },
      // Was `{}` — which is exactly why `byCreditCardLimit` resolved to nothing on
      // preview even for an applicant who had answered the card-limit question.
      assets: { ...surrogateFacts.assets },
      // The operator-defined facts, keyed — the same map apply builds, from the same
      // mapper, so a `fact:` rule prices identically before and after apply (A33).
      surrogateFacts: surrogateFacts.byKey,
      // The car, from the two numeric answers. Preview built none of this until now, so an
      // LTV-capped program quoted its full ceiling here and the capped figure after apply —
      // the same input derived two ways, which A33 forbids. No body fallback: preview has no
      // request body.
      ...(carDetails !== undefined ? { carDetails } : {}),
      ...(mortgageDetails !== undefined ? { mortgageDetails } : {}),
      ...(surrogateFacts.bankAxisSlugs !== undefined
        ? { bankAxisSlugs: surrogateFacts.bankAxisSlugs }
        : {}),
    };
  }
}

function toPreviewFigures(q: Quote): PreviewFigures {
  return {
    offeredAmountEGP: q.offeredAmountEGP.toFixed(2),
    cashToCustomerEGP: q.cashToCustomerEGP.toFixed(2),
    totalFeesEGP: q.totalFeesEGP.toFixed(2),
    monthlyInstallmentEGP: q.monthlyInstallmentEGP.toFixed(2),
    effectiveTenorMonths: q.effectiveTenorMonths,
    effectiveRatePercent: q.effectiveRatePercent.toFixed(4),
    // The rate and the basis travel together: the operator comparing two programs in the
    // simulator cannot read one figure without the other (`rate-basis.ts`).
    rateBasis: q.rateBasis,
    totalPayableEGP: q.totalPayableEGP.toFixed(2),
    totalCostOfCreditEGP: q.totalCostOfCreditEGP.toFixed(2),
    dbrPercent: q.dbrPercent.toFixed(2),
    dbrCapPercent: q.dbrCapPercent.toFixed(4),
    dbrBandIndex: q.dbrBandIndex,
    maxAffordableAmountEGP: q.maxAffordableAmountEGP.toFixed(2),
    bindingConstraint: q.bindingConstraint,
    appliedCaseNumber: q.cascadeTrace.appliedCaseNumber ?? null,
    collateralCeilingEGP: q.collateralCeilingEGP?.toFixed(2) ?? null,
    ltvCeilingEGP: q.ltvCeilingEGP?.toFixed(2) ?? null,
    requiredDownPaymentEGP: q.requiredDownPaymentEGP?.toFixed(2) ?? null,
    vehicleMaxTenorMonths: q.vehicleMaxTenorMonths ?? null,
    ltvCeilingPercent: q.ltvCeilingPercent?.toFixed(4) ?? null,
    installmentPercent: q.installmentPercent?.toFixed(2) ?? null,
    installmentCapPercent: q.installmentCapPercent?.toFixed(4) ?? null,
    fees: {
      adminFeeEGP: new Decimal(q.feesBreakdown.adminFeeEGP).toFixed(2),
      stampDutyEGP: new Decimal(q.feesBreakdown.stampDutyEGP).toFixed(2),
      lifeInsuranceEGP: new Decimal(q.feesBreakdown.lifeInsuranceEGP).toFixed(2),
      ...carInsuranceDisclosureOf(q.feesBreakdown),
    },
  };
}

/**
 * The amount a car applicant was not asked: price minus down payment, when both are answered and
 * the price is the larger — the app's own derivation (`apply_mapping.dart`), read off the
 * questions bound to the two car facts, which carry the same codes.
 */
function derivedCarAmount(numeric: Map<string, string>): string | undefined {
  const price = numeric.get(CAR_PRICE_FACT_KEY);
  const down = numeric.get(CAR_DOWN_PAYMENT_FACT_KEY);
  if (price === undefined || down === undefined) return undefined;
  const amount = new Decimal(price).minus(down);
  return amount.greaterThan(0) ? amount.toFixed(2) : undefined;
}
