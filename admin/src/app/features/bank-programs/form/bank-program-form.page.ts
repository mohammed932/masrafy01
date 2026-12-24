import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  LOCALE_ID,
  OnInit,
  computed,
  effect,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import {
  AbstractControl,
  FormArray,
  FormBuilder,
  FormControl,
  FormGroup,
  FormsModule,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzFormModule } from 'ng-zorro-antd/form';
import { NzIconModule, provideNzIconsPatch } from 'ng-zorro-antd/icon';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalService } from 'ng-zorro-antd/modal';
import { NzNotificationService } from 'ng-zorro-antd/notification';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import {
  ArrowLeftOutline,
  ArrowRightOutline,
  ExclamationCircleOutline,
  PlusOutline,
  SaveOutline,
  ReloadOutline,
  CloudOutline,
  DownOutline,
  UpOutline,
  DeleteOutline,
  CompassOutline,
  UserOutline,
  CarOutline,
  HomeOutline,
  ShopOutline,
  AppstoreOutline,
  CalculatorOutline,
  DatabaseOutline,
  EditOutline,
  FileTextOutline,
  QuestionCircleOutline,
  WarningOutline,
} from '@ant-design/icons-angular/icons';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { map } from 'rxjs';
import { MoneyInputDirective } from '../../../core/directives/money-input.directive';
import { ErrorCodeService } from '../../../core/errors/error-code.service';
import { PlatformEnumerationsService } from '../../../core/platform-enumerations/platform-enumerations.service';
import type { EnumerationMember } from '../../../core/platform-enumerations/platform-enumerations.types';
import { categoryLabel, isLoanCategory, type LoanCategory } from '@core/loan-category';
import { basisOf, incomeBasisLabel, programTypeOf, type IncomeBasis } from '@core/income-basis';
import { BankProgramsApiService } from '../bank-programs.api.service';
import type {
  BankProgramCreatePayload,
  BankProgramResponse,
  BankProgramUpdatePayload,
  DbrBand,
  IncomeAssumptionStrategy,
  IncomeAssumptionConfig,
  IncomeBand,
  IncomeKeyTableRow,
  PricingConfig,
  ProgramNameIncomeRule,
  ProgramType,
  RateBandMap,
  RateBasis,
  TenorConfig,
  LoanAmountDefaults,
  RateDefaults,
  TenorDefaults,
  PlanDefaults,
  PlansSource,
  DbrSource,
  DbrDefaults,
  LoanLimitsConfig,
  FeesConfig,
} from '../bank-programs.types';
import {
  PRODUCT_RULE_STRATEGY,
  incomeMethodLabel,
  incomeMethodShape,
  type ProductRuleOutput,
  type RuleGate,
  type RuleStep,
  type StepFigures,
  registryFacts,
  type CarCondition,
  type IScoreTiers,
} from '../bank-programs.types';
import { IncomeAssumptionSectionComponent } from '@shared/income-rule/income-assumption-section.component';
import {
  FactGridEditorComponent,
  emptyFactGrid,
  factGridErrorFor,
} from '@shared/ui/fact-grid-editor.component';
import type { FactGridConfig } from '@shared/ui/fact-grid-editor.component';
import { DOWN_PAYMENT_PERCENT_FACT_KEY } from '@shared/ui/fact-grid.rules';
import { PlanRowsEditorComponent } from '@shared/ui/plan-rows-editor.component';
import { ProgramCasesEditorComponent } from './program-cases-editor.component';
import { casesHaveProblem, type ProgramCase } from './program-cases.rules';
import { planRowsErrorFor, planRowsFrom } from '@shared/ui/plan-rows.rules';
import type { PlanSlotKey } from '@shared/ui/plan-rows.rules';
import { incomeRuleHasError, productRuleHasError } from '@shared/income-rule/income-rule.rules';
import { catalogRuleIsProductBacked, catalogRuleOf } from '@shared/income-rule/catalog-rule';
import { nameChangeLoss, type NameChangeLoss } from './name-change-losses';
import {
  bandsToRelock,
  sameRanges,
  slotShapes,
  slotsMissingDefault,
  withAllDefaults,
  withLockedBands,
  type SlotDefault,
} from '@shared/income-rule/catalog-defaults';
import { gateTitleFor } from '@shared/income-rule/gate-labels';
import {
  I_SCORE_CLASS_TYPE,
  iScoreClassRows,
  type IScoreClassRow,
} from '@shared/income-rule/iscore-classes';
import {
  IScoreTableComponent,
  isIScorePercent,
  type IScoreTableChange,
  type IScoreTableRow,
} from '@shared/income-rule/iscore-table.component';
import { LookupsApiService } from '@features/lookups/lookups.api.service';
import {
  filledWayIds,
  mustPickWayFirst,
  picksBetweenWays,
  wayOwnedSlots,
  waysOfRule,
  type WaysAre,
} from '@shared/income-rule/product-rule-ways';
import {
  STEP_ORDER,
  indexOfOrPreceding,
  indexOfStep,
  isLaterStep,
  stepIdsFor,
  type StepId,
} from './wizard-step-plan';
import { FigureFieldComponent } from '@shared/income-rule/figure-field.component';
import { DbrCapsComponent } from '@shared/income-rule/dbr-caps.component';
import { IncomeBandsEditorComponent } from '@shared/income-rule/income-bands-editor.component';
import { BanksApiService } from '../../banks/banks.api.service';
import { followsCatalogName, type PickedNameLabels } from './friendly-name-seed';
import { newProgramDefaults } from './new-program-defaults';
import { NzRadioModule } from 'ng-zorro-antd/radio';
import { CarPricingCardComponent } from '@shared/ui/car-pricing/car-pricing-card.component';
import { carListOptions } from '@shared/ui/car-pricing/car-pricing.text';
import {
  carPricingFromGrids,
  carPricingProblem,
  carPricingToGrids,
  emptyCarPricing,
  hasCarPricingGrids,
  type CarPricing,
  type CarPricingGrids,
} from '@shared/ui/car-pricing/car-pricing.rules';
import type { BankWithProgramCount } from '../../banks/banks.types';
import {
  WizardStepsComponent,
  capConfigFrom,
  capGridFrom,
  dbrBandsErrorFor,
  IncomeBasisCardsComponent,
  type AdditionalIncomeConfig,
  type DbrBandsError,
  type MaxLoanByFactConfig,
  type MaxLoanByFactRow,
  type ProductCapShape,
  type WizardStepItem,
} from '@shared/ui';

/** The one remaining genuine opt-in — see `BankProgramFormPage.toggles`. */
type ToggleKey = 'tieredRates' | 'rateGrid' | 'vehicleGrid' | 'carInsuranceGrid';

/**
 * Wizard steps, in order.
 *
 * `income` and `review` own no CONTROL groups: the first writes `identity.programType`
 * through a signal, the last only reads the form back. Both therefore need their
 * validity and their "done" marker answered explicitly rather than by walking a group
 * — see `isStepValid` / `isStepComplete`.
 */
// `StepId` — and which steps a given program walks — lives in `wizard-step-plan.ts`.

/** A step verdict that lives in a signal rather than in a form control. */
type StepIssue =
  | 'basis'
  | 'carCondition'
  | 'nameCategory'
  | 'incomeRule'
  | 'dbrBands'
  | 'iScoreTiers'
  | 'dbrOverride'
  | 'rateGrid'
  | 'vehicleGrid'
  | 'carInsuranceGrid'
  | 'planCard'
  | 'cases'
  | 'carPricing'
  | 'tenor'
  | 'loanAmounts';

interface WizardStep {
  readonly id: StepId;
  /** The step's full name. Printed by the step caption ("Step 3 of 5 · Amount & pricing"). */
  readonly label: string;
  /**
   * What the RAIL prints. Optional — falls back to `label`.
   *
   * Two names because the two surfaces are read differently: a rail is scanned
   * sideways, where the names compete for one row and the shared component
   * MEASURES itself and drops every inactive label to a bare numeral once they
   * stop fitting — with these five that is 860px — while the caption below it
   * sits alone and can afford "Amount & pricing" in full.
   *
   * NOT the review's headings any more: three steps now host two review groups
   * each, so the review names its own sections (`reviewTitle`) and is
   * deliberately finer-grained than the rail.
   */
  readonly railLabel?: string;
  /** Top-level form-group names validated when this step is left. */
  readonly groups: readonly string[];
}

/** One label/value line on the review step. */
interface ReviewRow {
  readonly label: string;
  readonly value: string;
}

interface ReviewGroup {
  /**
   * `@for` track key. NOT the step index any more: three steps host two groups each
   * (the money step reads back as amount + pricing, requirements as eligibility +
   * documents, program as income + name), and duplicate track keys make Angular throw
   * NG0955 and mis-reconcile the list.
   */
  readonly key: string;
  /** Step index the "Edit" affordance jumps to. */
  readonly step: number;
  /**
   * `id` of the card on that step to land on. Without it Edit on "Pricing & fees" lands
   * at the top of a five-card step, two cards above what the operator clicked — which
   * would make the merge measurably worse at the one thing this step promises ("any row
   * can be corrected in place"). Omitted where the group IS the top of its step.
   */
  readonly anchor?: string;
  readonly title: string;
  readonly rows: readonly ReviewRow[];
}

/**
 * Cross-field guard for the tenor group: maximum duration must be ≥ minimum.
 * Surfaced inline in the Loan-duration section (error key `minGtMax`) so the
 * dual-handle range + precise inputs can't be saved in an inverted state.
 *
 * BOTH BLANK IS LEGAL and returns null: that is how a program says "read the surrogate
 * product's duration". Whether a product actually stands behind it is a step verdict
 * (`signalIssues('money')`), not a control error — the answer lives in a response this group
 * cannot see, and a control that refuses on it would refuse before the name is even picked.
 *
 * A HALF-STATED pair is refused here (`halfStated`). It would otherwise pass both the
 * inversion check below — `typeof undefined === 'number'` is false — and the required check
 * that no longer exists, leaving a range neither the bank nor the product stated.
 */
function tenorRangeValidator(group: AbstractControl): ValidationErrors | null {
  const min = group.get('minMonths')?.value;
  const max = group.get('maxMonths')?.value;
  const statesMin = typeof min === 'number';
  const statesMax = typeof max === 'number';
  if (statesMin !== statesMax) {
    return { halfStated: true };
  }
  if (statesMin && statesMax && max < min) {
    return { minGtMax: true };
  }
  return null;
}

/**
 * Cross-row guard for the tiered-rate table. Band floors become OBJECT KEYS on
 * the wire, so two rows sharing a floor silently collapse into one on save —
 * the admin watches a row they configured disappear with no message. Descending
 * floors are just as bad: the engine picks the highest floor ≤ the applicant's
 * amount, so a table read top-to-bottom would not mean what it appears to.
 *
 * Blank rows are the leaf `required`'s job, so they are skipped here rather than
 * counted twice in the step's issue banner.
 */
function rateBandsOrder(control: AbstractControl): ValidationErrors | null {
  if (!(control instanceof FormArray)) return null;
  let previous: number | null = null;
  for (const row of control.controls) {
    const raw = String(row.get('minAmountEGP')?.value ?? '').trim();
    if (raw === '') continue;
    const edge = Number(raw);
    if (!Number.isFinite(edge)) continue;
    if (previous !== null && edge === previous) return { bandDuplicate: true };
    if (previous !== null && edge < previous) return { bandOrder: true };
    previous = edge;
  }
  return null;
}

/**
 * The `pricing` keys this form owns — the only ones it may rewrite on a save.
 *
 * The update is a FULL REPLACEMENT (`UpdateBankProgramDto extends CreateBankProgramDto`), so
 * whatever the payload omits is deleted. This form draws one tier table out of eight, which
 * meant a save from any step silently deleted `rateByTenor`, `rateByDownPaymentPercent`,
 * `rateByAssetValueBand`, `rateByEmploymentType`, `rateBySeniority`, `rateByTransferType`,
 * both spreads and all six waiver fields — a whole price book destroyed by an operator
 * correcting a typo three steps away, with nothing on screen to say so.
 *
 * Stated as what the form EDITS rather than as a list of what to carry, and that direction is
 * the point: a field added to `PricingConfig` tomorrow is carried automatically, where a
 * carry-list would have to be remembered and would silently go stale. The same reasoning and
 * the same fix as `maxLoanAdjustments`, applied to the rest of the block.
 */
const PRICING_KEYS_EDITED_HERE = [
  'isVariableRate',
  'rateBasis',
  'baseRatePercent',
  'currentEffectiveRatePercent',
  'variableRateNote',
  'rateByLoanAmountBand',
  'rateByFact',
  'interestFreeYearsByFact',
] as const;
type CarriedPricing = Omit<PricingConfig, (typeof PRICING_KEYS_EDITED_HERE)[number]>;

/** The `tenor` keys this form owns. Same hazard: `maxMonthsByEmploymentType` had no editor
 *  and no carry, so a seeded per-employment ceiling died on the first wizard save. */
// `minMonthsByFact` joins the moment the field exists, or the first wizard save deletes a
// seeded one — the same hazard the docstring above records for `maxMonthsByEmploymentType`.
/**
 * The `loanLimits` keys this form owns. Everything else on that blob is CARRIED.
 *
 * It had no carry list at all: the payload hand-enumerated seven keys, so `maxByCDTier`,
 * `maxByPropertyType`, `maxByTransferType`, `maxByEmploymentType`, `maxTopUpEGP` and
 * `otherCitiesMaxEGP` — all of them on the DTO, none of them edited here — were deleted by
 * any save from any step. Latent on today's data (no stored row carries one), and the two new
 * plan grids must not become the seventh and eighth.
 */
const LOAN_LIMIT_KEYS_EDITED_HERE = [
  'minAmountEGP',
  'maxAmountEGP',
  'qualitativeReviewMaxEGP',
  'ltvCeilingPercent',
  'minDownPaymentPercent',
  'maxLoanByFact',
  'maxLoanAdjustments',
  'ltvCeilingByFact',
  'minAmountByFact',
] as const;

const TENOR_KEYS_EDITED_HERE = [
  'minMonths',
  'maxMonths',
  'maxMonthsByFact',
  'minMonthsByFact',
  'maxCarAgeAtEndYearsByFact',
  'maxVehicleAgeYearsByFact',
] as const;
/**
 * The `fees` keys this form owns. Everything else on that blob is CARRIED.
 *
 * `fees` had no carry list either, and it is the worst of the four: the payload
 * hand-enumerated SEVEN keys while the engine reads sixteen, so `stampDutyEGP`,
 * `adminFeeMinEGP`, `adminFeeMaxEGP`, `collateralFeeEGP`, the four `feeWaiver*` fields and
 * the two `insuranceWaiver*` ones were all deleted by any save from any step. Unlike the
 * `loanLimits` case this is not a theoretical list: every one of them has a reader in
 * `calculateFees`, so a bank whose stamp duty was a flat amount would have gone to zero the
 * next time anybody touched its name.
 *
 * Latent on today's data — a `jsonb_object_keys` census over all 71 programmes returns
 * exactly the seven this form writes — which is why nothing has broken yet, and exactly why
 * the cover table must not become the eighth.
 */
const FEES_KEYS_EDITED_HERE = [
  'adminFeePercent',
  'stampDutyPercent',
  'lifeInsurancePercent',
  'lifeInsuranceMandatory',
  'latePaymentFeePercent',
  'payoffCashPercent',
  'payoffBuyoutPercent',
  'carInsuranceRateByFact',
] as const;

type CarriedTenor = Omit<TenorConfig, (typeof TENOR_KEYS_EDITED_HERE)[number]>;
type CarriedLoanLimits = Omit<LoanLimitsConfig, (typeof LOAN_LIMIT_KEYS_EDITED_HERE)[number]>;
type CarriedFees = Omit<FeesConfig, (typeof FEES_KEYS_EDITED_HERE)[number]>;

/** Everything the stored config holds that this form does not edit, ready to send back. */
function carriedKeysOf<T extends object, K extends readonly (keyof T & string)[]>(
  stored: T | undefined,
  edited: K,
): Omit<T, K[number]> {
  const out: Record<string, unknown> = {};
  if (stored === undefined) return out as Omit<T, K[number]>;
  for (const [key, value] of Object.entries(stored)) {
    if ((edited as readonly string[]).includes(key)) continue;
    if (value === undefined) continue;
    out[key] = value;
  }
  return out as Omit<T, K[number]>;
}


/** Is this table keyed on the down payment first — a table the plans card can draw? */
function keyedByDeposit(grid: FactGridConfig): boolean {
  return grid.axes[0]?.factKey === DOWN_PAYMENT_PERCENT_FACT_KEY;
}

@Component({
  selector: 'app-bank-program-form-page',
  standalone: true,
  imports: [
    // FormsModule is here for ONE control: the rate-band table's mirrored upper
    // edge, a standalone `ngModel` view of the next band's reactive control. The
    // form itself stays fully reactive and typed (Principle XXII).
    FormsModule,
    ReactiveFormsModule,
    RouterLink,
    NzButtonModule,
    NzCheckboxModule,
    NzFormModule,
    NzIconModule,
    NzInputModule,
    NzInputNumberModule,
    NzSelectModule,
    NzSwitchModule,
    FigureFieldComponent,
    DbrCapsComponent,
    IncomeBandsEditorComponent,
    IScoreTableComponent,
    IncomeBasisCardsComponent,
    IncomeAssumptionSectionComponent,
    FactGridEditorComponent,
    PlanRowsEditorComponent,
    ProgramCasesEditorComponent,
    CarPricingCardComponent,
    NzRadioModule,
    MoneyInputDirective,
    WizardStepsComponent,
  ],
  providers: [
    provideNzIconsPatch([
      ArrowLeftOutline,
      ArrowRightOutline,
      ExclamationCircleOutline,
      PlusOutline,
      SaveOutline,
      ReloadOutline,
      CloudOutline,
      DownOutline,
      UpOutline,
      DeleteOutline,
      CompassOutline,
      UserOutline,
      CarOutline,
      HomeOutline,
      ShopOutline,
      AppstoreOutline,
      CalculatorOutline,
      DatabaseOutline,
      EditOutline,
      FileTextOutline,
      QuestionCircleOutline,
      WarningOutline,
    ]),
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="page">
      <header class="page-header">
        <a [routerLink]="backLink()" class="back-link">
          <span nz-icon nzType="arrow-left" nzTheme="outline" aria-hidden="true"></span>
          <span i18n="@@bank_programs.form.back">Back</span>
        </a>
        <div class="header-row">
          <div class="title-block">
            <h1 class="page-title">{{ isEditMode() ? editTitle() : createTitle() }}</h1>
            <p class="page-subtitle">{{ subtitle() }}</p>
            @if (!isEditMode() && copiedFrom(); as from) {
              <p class="page-subtitle" i18n="@@bank_programs.form.copied_from">
                A copy of {{ from }} — every step is filled in. Change what differs, then create it.
              </p>
            }
          </div>
          <!-- What was already decided BEFORE this form opened — the bank and
               the loan type. They belong to the whole program, not to a step,
               so they sit with the title rather than inside step 1's body.
               Both read-only. The bank chip carried a "Change" action; it is gone,
               because re-picking either of these mid-form silently re-classifies the
               program — a different bank is a different program entirely, and a
               different loan type invalidates the program-name list. The wizard is
               entered from a bank, so the way to change it is to leave and re-enter
               from the right one. -->
          <!-- Always rendered: the income basis is always decided, even when the bank and
               loan type arrived from the URL and have no chip of their own. -->
          <div class="context-row">
            @if (!isEditMode() && preselectedBank; as b) {
              <div class="bank-chip">
                <span class="bank-chip-avatar" aria-hidden="true">{{
                  initialsOf(b.nameEnglish)
                }}</span>
                <span class="bank-chip-body">
                  <span class="bank-chip-eyebrow" i18n="@@bank_programs.form.for_bank"
                    >For bank</span
                  >
                  <span class="bank-chip-name">{{ b.nameEnglish }}</span>
                </span>
              </div>
            }
            @if (lockedCategory(); as cat) {
              <div class="bank-chip" [style.--cat]="catColor(cat)">
                <span class="bank-chip-avatar cat-chip-avatar" aria-hidden="true">
                  <span nz-icon [nzType]="catIcon(cat)" nzTheme="outline"></span>
                </span>
                <span class="bank-chip-body">
                  <span class="bank-chip-eyebrow" i18n="@@bank_programs.form.loan_type"
                    >Loan type</span
                  >
                  <span class="bank-chip-name">{{ categoryLabelOf(cat) }}</span>
                </span>
              </div>
            }
            <!-- The income basis joins the two things that were already decided, because
                   after step 1 it behaves like them: it is not re-asked, and it changes
                   what steps 1 and 4 mean. Without it here, an operator four steps deep
                   typing a grade table has nothing on screen saying why. -->
            <div class="bank-chip" [style.--cat]="basisAccent()">
              <span class="bank-chip-avatar cat-chip-avatar" aria-hidden="true">
                <span nz-icon [nzType]="basisIcon()" nzTheme="outline"></span>
              </span>
              <span class="bank-chip-body">
                <span class="bank-chip-eyebrow" i18n="@@bank_programs.form.income">Income</span>
                <span class="bank-chip-name">{{ basisChipLabel() }}</span>
              </span>
            </div>
          </div>
        </div>
      </header>

      @if (enums.unavailable()) {
        <div class="unavailable">
          <span
            class="unavailable-icon"
            nz-icon
            nzType="cloud"
            nzTheme="outline"
            aria-hidden="true"
          ></span>
          <p class="unavailable-text" i18n="@@bank_programs.form.enums_unavailable">
            Enumerations unavailable, retry shortly.
          </p>
          <button nz-button type="button" (click)="retryEnums()">
            <span nz-icon nzType="reload" nzTheme="outline" aria-hidden="true"></span>
            <span i18n="@@bank_programs.form.retry">Retry</span>
          </button>
        </div>
      } @else {
        <!-- Shared validation-error template, applied via [nzErrorTip] to every
             nz-form-control with typed validators. Declared inside readyTpl so
             the reference is in scope for the form controls below. -->
        <ng-template #fieldErrorTpl let-control>
          @if (control.hasError('required')) {
            <span i18n="@@bank_programs.err.required">This field is required.</span>
          } @else if (control.hasError('min')) {
            <span i18n="@@bank_programs.err.min">Value is below the minimum.</span>
          } @else if (control.hasError('max')) {
            <span i18n="@@bank_programs.err.max">Value is above the maximum.</span>
          } @else if (control.hasError('minlength')) {
            <span i18n="@@bank_programs.err.minlength">Too short.</span>
          } @else if (control.hasError('maxlength')) {
            <span i18n="@@bank_programs.err.maxlength">Too long.</span>
          } @else if (control.hasError('pattern')) {
            <span i18n="@@bank_programs.err.pattern">Format is invalid.</span>
          } @else if (control.hasError('email')) {
            <span i18n="@@bank_programs.err.email">Email format is invalid.</span>
          }
        </ng-template>

        <form [formGroup]="form" (ngSubmit)="submit()" class="form-body">
          <!-- ═══ STEP RAIL ═══════════════════════════════════════════════════
               Navigation, not decoration: every step is reachable the moment it
               has been visited, and a step that failed validation keeps a red
               marker so the admin can always see WHERE the blocker is. -->
          <div class="wizard-rail">
            <!-- Shared rail (app-wizard-steps): done / needs-attention markers,
               the disabled gate and the responsive collapse all live there. The
               caption is screen-reader-only here — the rail already names the
               step in print and the sentence only repeated it. -->
            <app-wizard-steps
              [steps]="railSteps()"
              [activeIndex]="stepIndex()"
              [ariaLabel]="stepsAria"
              [caption]="stepCaption()"
              [captionSrOnly]="true"
              (stepSelect)="goTo($event)"
            />

            @if (showStepIssues() && stepIssueCount() > 0) {
              <div class="step-alert" role="alert">
                <span
                  nz-icon
                  nzType="exclamation-circle"
                  nzTheme="outline"
                  aria-hidden="true"
                ></span>
                <span>{{ stepIssueLabel() }}</span>
              </div>
            }
          </div>

          <!-- ═══ STEP BODY ═══════════════════════════════════════════════════
               A plain stack. It owns no scrollport: the shell scrolls the whole
               page, so a long step never squeezes itself into a short box with
               its own scrollbar. The action bar below scrolls with it. -->
          <div class="step-stack">
            <!-- ═══ STEP 1 — PROGRAM ════════════════════════════════════════════
                 The income question is the first CARD here rather than a step of its own.
                 It still reshapes what comes after — it narrows the program names, and it
                 decides whether a Calculation step exists at all — but it also disables the
                 two controls six inches below it, and that is the version an operator can
                 watch. A gate you see unlock teaches more than a page turn. -->
            @if (currentStepId() === 'program') {
              <!-- Create reached without a loan type (direct URL): the value is not
               guessable, and defaulting it would file the program under the
               wrong product. Say where the choice is made instead. -->
              @if (!isEditMode() && !lockedCategory()) {
                <div class="ctx-missing" role="alert">
                  <span nz-icon nzType="compass" nzTheme="outline" aria-hidden="true"></span>
                  <span i18n="@@bank_programs.form.category_missing"
                    >Start from a bank’s loan type so this program is filed under the right
                    product.</span
                  >
                  <a routerLink="/banks" i18n="@@bank_programs.form.category_missing_cta"
                    >Go to banks</a
                  >
                </div>
              }

              <!-- v37.2.2 — A CAR PROGRAM SAYS FIRST WHAT IT FINANCES. Customers answer "Is the
                   car new or used?" and only see programs that finance that kind, so this is
                   the first decision about a car program, and it has no default: a
                   preselected "Both" let a program finance both without anyone deciding it. -->
              @if (isAutoLoan()) {
                <section id="card-car-condition" class="card" formGroupName="identity">
                  <header class="card-head">
                    <div>
                      <h2
                        class="card-title"
                        id="car-condition-title"
                        i18n="@@bank_programs.form.car_condition.title"
                      >
                        What does this program finance?
                      </h2>
                      <p class="card-sub" i18n="@@bank_programs.field.car_condition_hint">
                        Customers who say the other kind don't see this program. A bank can keep one
                        new-car and one used-car program under the same name.
                      </p>
                    </div>
                  </header>
                  <nz-radio-group
                    formControlName="carCondition"
                    nzButtonStyle="solid"
                    id="carCondition"
                    aria-labelledby="car-condition-title"
                  >
                    <label nz-radio-button nzValue="new" i18n="@@bank_programs.car_condition.new"
                      >New cars</label
                    >
                    <label nz-radio-button nzValue="used" i18n="@@bank_programs.car_condition.used"
                      >Used cars</label
                    >
                    <label nz-radio-button nzValue="any" i18n="@@bank_programs.car_condition.any"
                      >Both</label
                    >
                  </nz-radio-group>
                </section>
              }

              <!-- is-bare: this step's body IS two tiles, so the panel behind them
                   was a card holding cards — three nested surfaces for one question.
                   Dropping its fill and border leaves the rail and the two answers,
                   which is all the step ever had. -->
              <section id="card-income-basis" class="card is-bare">
                <header class="card-head">
                  <div>
                    <h2 class="card-title" i18n="@@bank_programs.form.income_step.title">Income</h2>
                    <p class="card-sub" i18n="@@bank_programs.form.income_step.sub_v2">
                      How does this bank check what the customer earns? Your answer decides which
                      program names you can pick below.
                    </p>
                  </div>
                </header>

                <!-- Shared with the catalog's own create screen: two copies of the one
                     question the whole platform turns on is how two screens come to
                     describe one decision in different words. What the answer COMMITS the
                     operator to is still this wizard's own — it names THIS wizard's later
                     steps — so it arrives as the effects input. -->
                <app-income-basis-cards
                  [value]="basisAnswered()"
                  [ariaLabel]="incomeStepAria"
                  [effects]="basisEffects()"
                  groupName="incomeBasis"
                  (picked)="pickBasis($event)"
                />
              </section>

              <section id="card-program" class="card" formGroupName="identity">
                <header class="card-head">
                  <div>
                    <h2 class="card-title" i18n="@@bank_programs.form.core.title_v2">Name</h2>
                    <p class="card-sub" i18n="@@bank_programs.form.core.sub">
                      The name customers see. The catalog fills in how the bank reads an income —
                      change it if this bank differs.
                    </p>
                  </div>
                </header>

                <div class="grid">
                  <!-- Shown whenever the bank did NOT arrive in the URL — including
                   after one has been picked here, so the pick stays changeable. It
                   used to disappear the moment a bank was chosen, and the chip's
                   "Change" action was the only way back to it; with that action gone
                   the field has to stay. A URL-borne bank has no picker at all: the
                   wizard was entered FROM that bank. -->
                  @if (!bankFromUrl() && !isEditMode()) {
                    <nz-form-item>
                      <nz-form-label [nzFor]="'bankId'" nzRequired i18n="@@bank_programs.field.bank"
                        >Bank</nz-form-label
                      >
                      <nz-form-control [nzErrorTip]="fieldErrorTpl">
                        <nz-select
                          id="bankId"
                          [formControl]="bankIdControl"
                          [nzDropdownStyle]="dropdownStyle"
                          nzShowSearch
                          nzAllowClear
                          nzPlaceHolder="Pick a bank"
                          i18n-nzPlaceHolder="@@bank_programs.field.bank.placeholder"
                        >
                          @for (b of activeBanks(); track b.id) {
                            <nz-option [nzValue]="b.id" [nzLabel]="b.nameEnglish"></nz-option>
                          }
                        </nz-select>
                        @if (identityGroup.controls['bankName']?.touched && !selectedBankId()) {
                          <div class="manual-error" i18n="@@bank_programs.err.bank_required">
                            Bank is required.
                          </div>
                        }
                      </nz-form-control>
                    </nz-form-item>
                  }
                  @if (isEditMode()) {
                    <nz-form-item class="span-2">
                      <nz-form-label
                        [nzFor]="'programCode'"
                        i18n="@@bank_programs.field.program_code"
                        >Program code</nz-form-label
                      >
                      <nz-form-control>
                        <input nz-input id="programCode" formControlName="programCode" />
                      </nz-form-control>
                    </nz-form-item>
                  }
                  <!-- Filtered by the answer given on the Income step, so the list is
                   already narrowed by the time it is opened. Full width whenever it is
                   not sharing the row with the bank picker. -->
                  <nz-form-item [class.span-2]="bankFromUrl() || isEditMode()">
                    <nz-form-label
                      [nzFor]="'programNameKey'"
                      nzRequired
                      i18n="@@bank_programs.field.catalog_program"
                      >Catalog program</nz-form-label
                    >
                    <nz-form-control
                      [nzErrorTip]="friendlyNameErrorTpl"
                      [nzValidateStatus]="productPickerStatus()"
                    >
                      <!-- UNDER NO PAYSLIP THE OPERATOR PICKS THE PRODUCT — "Car buyers", not
                       the catalog name that sells it. The program is still stored against a
                       name (programNameKey), so picking a product files it under that
                       product's name: its only one, or the first, with a second picker below
                       when there are several. The value is derived FROM the name, so an edit
                       load and a cancelled re-pick both repaint it (resyncProductPicker). -->
                      @if (basisAnswered() === 'no_payslip') {
                        <nz-select
                          id="programNameKey"
                          [formControl]="productPicker"
                          nzShowSearch
                          [nzDropdownStyle]="dropdownStyle"
                          [nzNotFoundContent]="emptyPickerLabel()"
                          [nzPlaceHolder]="productPlaceholder"
                        >
                          @for (group of programNameGroups().groups; track group.key) {
                            <nz-option
                              [nzValue]="'p:' + group.key"
                              [nzLabel]="group.label"
                              [nzDisabled]="group.taken"
                            ></nz-option>
                          }
                          @for (opt of programNameGroups().loose; track opt.value) {
                            <nz-option
                              [nzValue]="'n:' + opt.value"
                              [nzLabel]="opt.label"
                              [nzDisabled]="opt.taken"
                            ></nz-option>
                          }
                        </nz-select>
                        @if (pickedProductNames(); as names) {
                          @if (names.length === 1) {
                            <p class="field-hint">
                              <span i18n="@@bank_programs.field.filed_under"
                                >Filed under: {{ names[0]?.label }}</span
                              >
                            </p>
                          } @else if (names.length > 1) {
                            <label
                              class="filed-under-label"
                              for="programNameKeyUnder"
                              i18n="@@bank_programs.field.filed_under_pick"
                              >Filed under which of this product's names</label
                            >
                            <nz-select
                              id="programNameKeyUnder"
                              formControlName="programNameKey"
                              [nzDropdownStyle]="dropdownStyle"
                            >
                              @for (opt of names; track opt.value) {
                                <nz-option
                                  [nzValue]="opt.value"
                                  [nzLabel]="opt.label"
                                  [nzDisabled]="opt.taken"
                                ></nz-option>
                              }
                            </nz-select>
                          }
                        }
                      } @else {
                        <nz-select
                          id="programNameKey"
                          formControlName="programNameKey"
                          nzShowSearch
                          [nzDisabled]="!basisAnswered()"
                          [nzDropdownStyle]="dropdownStyle"
                          [nzNotFoundContent]="emptyPickerLabel()"
                          [nzPlaceHolder]="namePlaceholder()"
                        >
                          @for (opt of programNameGroups().loose; track opt.value) {
                            <nz-option
                              [nzValue]="opt.value"
                              [nzLabel]="opt.label"
                              [nzDisabled]="opt.taken"
                            ></nz-option>
                          }
                          <!-- Under no payslip, grouped by the calculation each name quotes
                         from — the shape of the catalog's no-payslip panel. -->
                          @for (group of programNameGroups().groups; track group.key) {
                            <nz-option-group [nzLabel]="group.label">
                              @for (opt of group.options; track opt.value) {
                                <nz-option
                                  [nzValue]="opt.value"
                                  [nzLabel]="opt.label"
                                  [nzDisabled]="opt.taken"
                                ></nz-option>
                              }
                            </nz-option-group>
                          }
                        </nz-select>
                      }
                      <!-- Required is the only CONTROL error reachable: the value
                       comes from a fixed option list, so it cannot overflow the
                       key length. The name-vs-category mismatch is not a control
                       error — it is rendered as a warning below. -->
                      <ng-template #friendlyNameErrorTpl let-control>
                        @if (control.hasError('required')) {
                          <span i18n="@@bank_programs.err.friendly_name_required"
                            >Program name is required.</span
                          >
                        }
                      </ng-template>
                      <!-- The catalog's basis is INTENT, and a bank may legitimately sell
                       a name the other way — the API refuses nothing on it. So the filter
                       above is a default view, never a wall: whatever it hides stays one
                       click away, with the count said out loud rather than left as a
                       shorter list nobody can explain. -->
                      @if (namesHiddenByBasis() > 0) {
                        <button type="button" class="link-btn" (click)="toggleAllNames()">
                          @if (showAllNames()) {
                            <span i18n="@@bank_programs.field.friendly_name.show_matching"
                              >Show only names filed under this income</span
                            >
                          } @else {
                            <span i18n="@@bank_programs.field.friendly_name.show_all"
                              >Show {{ namesHiddenByBasis() }} more names filed under the other
                              income</span
                            >
                          }
                        </button>
                      }
                      @if (programNameMismatch(); as mismatch) {
                        <p class="field-warn" role="alert">
                          <span i18n="@@bank_programs.warn.name_not_in_category"
                            >“{{ mismatch.name }}” isn’t offered for {{ mismatch.category }}. Pick
                            another name, or add it to this loan type in the program catalog.</span
                          >
                        </p>
                      }
                    </nz-form-control>
                  </nz-form-item>

                  <!-- No "Name at this bank" inputs: the offer screens name the bank "Partner
                   bank A", so the name never reached a customer. It follows the catalog name
                   (seedFriendlyName) and an existing program keeps the one it has. -->
                </div>
              </section>
            }

            <!-- ═══ STEP — CALCULATION (surrogate programs only) ═══════════════════════
                 The one step the payslip wizard does not have. It sits BEFORE Amount on
                 purpose: the operator states how the bank works the figure out — which of
                 the product's ways, its numbers, the I-Score table, the rule's own DBR cap —
                 before typing the amounts that live downstream of it. The whole income block
                 moved here from the old Eligibility step verbatim; only the wrapper changed.
                 Exists iff incomeSurrogateActive() is true; see wizard-step-plan.ts. -->
            @if (currentStepId() === 'calculation') {
              <!-- ONE CARD, TWO BANDS.
                   Three, until the sample-applicant checker was taken off the step: it ran a
                   made-up applicant against the figures above it and printed a trace, which
                   is a debugging surface, and it was the tallest thing on a step already
                   past 2000px — thirteen empty inputs and a Check button standing between
                   the operator and Continue. The panel is gone; the endpoint behind it is
                   untouched. What is left is the two bands that are actually the answer:
                   how the figure is worked out, and what else counts as income. -->
              <section class="card income-block">
                <!-- Same head every other step draws, so the class is what makes this one
                     read as a peer of Eligibility and Debt burden rather than as loose
                     markup: title, the sentence under it, then the controls at full
                     width. -->
                <header class="card-head">
                  <div>
                    <!-- The STEP's own name, not a second one: a card headed "Income
                         assumption" inside a step called "Calculation" is two names for one
                         thing on one screen. -->
                    <h2 class="card-title" i18n="@@bank_programs.step.calculation">Calculation</h2>
                    @if (catalogProof(); as proof) {
                      <p class="income-lede" i18n="@@bank_programs.income.reads">
                        {{ programNameLabel() }} works the income out from
                        <strong>{{ proof }}</strong
                        >.
                      </p>
                    }
                    <!-- Under the sentence it belongs to, not on the far end of a
                         space-between row — at full width that put the link a screen away
                         from the name it sets. -->
                    @if (programNameKeyValue()) {
                      <a
                        class="income-catalog-link"
                        [routerLink]="['/program-catalog', programNameKeyValue()]"
                        i18n="@@bank_programs.income.set_on_catalog"
                        >Set on the catalog</a
                      >
                    }
                  </div>
                </header>

                @if (catalogRuleLoading()) {
                  <p class="income-loading" i18n="@@bank_programs.income.loading">
                    Reading what this program name says…
                  </p>
                } @else if (!programNameKeyValue()) {
                  <!-- Reachable only by going back to step 2 and clearing the name, so
                       it states the missing input rather than scolding about a proof
                       nobody could have set. -->
                  <p class="income-loading" i18n="@@bank_programs.income.no_name">
                    Pick a program name on the Program step first — the name decides what the income
                    is worked out from.
                  </p>
                } @else if (!catalogProof()) {
                  <!-- Fails on screen before it fails on save. The server would answer
                       PROGRAM_NAME_INCOME_PROOF_MISSING; saying it here, next to the
                       link that fixes it, costs the operator nothing. -->
                  <p class="income-blocked" role="status">
                    <span nz-icon nzType="warning" nzTheme="outline" aria-hidden="true"></span>
                    <span i18n="@@bank_programs.income.no_proof"
                      >Nobody has said what {{ programNameLabel() }} reads its income from. Set it
                      once on the program catalog and every bank starts from the same table.</span
                    >
                  </p>
                } @else {
                  <!-- NOT a choice any more. The operator does not pick "whose amounts"
                       up front and then go looking for an editor: the catalog's figures
                       are already in the grid below, and touching one is what makes them
                       this bank's. So this is a LABEL on that grid — where the numbers
                       came from, and the way back — not a third container around it.
                       A spine on the editor's own inset surface, the same idiom the
                       blocked-notice above uses to state a condition.

                       One slot, two states, so the strip never moves under the pointer
                       while the operator is typing in the row beneath it. -->
                  <p
                    class="income-source"
                    [class.is-own]="amountsValue() === 'own'"
                    [class.is-empty]="catalogStatesNothing()"
                    [class.just-detached]="justDetached()"
                    role="status"
                  >
                    <span class="income-source-medallion" aria-hidden="true">
                      <span nz-icon [nzType]="sourceIcon()" nzTheme="outline"></span>
                    </span>
                    <span class="income-source-body">
                      @if (amountsValue() === 'own') {
                        <span class="income-source-line" i18n="@@bank_programs.income.src_own"
                          >This bank uses its own numbers. Changes on the catalog no longer reach
                          it.</span
                        >
                      } @else if (catalogStatesNothing()) {
                        <!-- The state the two-branch strip could not say, and the one every
                             product starts in: the name states a proof and the catalog
                             states no amounts, so the grid below is empty, the save
                             succeeds, and every applicant is quoted nothing. Advisory, not
                             a gate — the fix is on a screen this operator may not own. -->
                        <span
                          class="income-source-line"
                          i18n="@@bank_programs.income.src_catalog_empty"
                          >{{ programNameLabel() }} states no amounts on the catalog yet, so this
                          program would quote nobody. Type them below to make them this bank's, or
                          set them once on the product so every bank starts from the same
                          table.</span
                        >
                      } @else {
                        <span class="income-source-line" i18n="@@bank_programs.income.src_catalog"
                          >These are {{ programNameLabel() }}'s numbers from the catalog. Change any
                          of them and this bank keeps its own copy.</span
                        >
                      }
                    </span>
                    @if (amountsValue() === 'own' && catalogHasFigures()) {
                      <button
                        type="button"
                        class="income-source-reset"
                        (click)="resetToCatalog()"
                        i18n="@@bank_programs.income.src_reset"
                      >
                        Back to the catalog's
                      </button>
                    }
                  </p>

                  <!-- WHAT THE FILL DID, named.
                       A blank gate reads as "this bank does not apply this condition", so
                       filling one switches a refusal ON. The count alone would not say
                       which, and the operator has no other record of what was blank when
                       they opened the program — so every filled figure is listed, and
                       undoing is one click. Nothing has been sent: the form is merely
                       dirty. -->
                  @if (filledFromProduct().length > 0) {
                    <p class="income-filled" role="status">
                      <span>{{ filledNotice() }}</span>
                      <button
                        type="button"
                        class="income-filled-undo"
                        (click)="undoFillFromProduct()"
                        i18n="@@bank_programs.income.filled_undo"
                      >
                        Undo the fill
                      </button>
                    </p>
                  }
                }

                <!-- Both of these used to be projected INSIDE the editor, which now
                     renders only for a bank on its own amounts. They belong to the
                     whole block: a program on CATALOG amounts is quoted off a table
                     too, so an unasked fact silences it just as completely, and the
                     check panel is the only way to see what either table pays. -->
                @if (catalogProof()) {
                  <div class="income-band">
                    <h3 class="band-label" i18n="@@bank_programs.income.band_calculation">
                      The calculation
                    </h3>

                    <!-- ALWAYS rendered, pre-filled from the catalog when this program is
                       inheriting. It used to appear only once the operator had committed
                       to "own amounts", which put the numbers a bank is about to sell
                       behind a decision they could not yet see the consequence of.
                       Editing any cell is what commits — the onKeyTableEdit /
                       onBandsEdit / onStepFiguresEdit trio below is where that flip
                       happens. So nothing here is read-only, and the pre-filled copy is
                       never persisted: the payload omits figures while the program is
                       still on the catalog's amounts. -->
                    <app-income-assumption-section
                      [group]="incomeAssumptionGroup"
                      [keyTable]="incomeKeyTable()"
                      (keyTableChange)="onKeyTableEdit($event)"
                      [bands]="incomeBands()"
                      (bandsChange)="onBandsEdit($event)"
                      [ruleSteps]="ruleSteps()"
                      [ruleGates]="ruleGates()"
                      [ruleOutput]="ruleOutput()"
                      [stepFigures]="stepFigures()"
                      (stepFiguresChange)="onStepFiguresEdit($event)"
                      (stepFiguresTouched)="markIncomeRuleDirty()"
                      [waysAre]="ruleWaysAre()"
                      [wayId]="wayIdValue()"
                      (wayIdChange)="onWayPicked($event)"
                      (wayTitleChange)="currentWayTitle.set($event)"
                      [figuresAreOwn]="amountsValue() === 'own'"
                      [catalogFigures]="ruleCatalogFigures()"
                      [showsCatalogDefaults]="amountsValue() === 'own'"
                    ></app-income-assumption-section>
                  </div>

                  <!-- "Other money the bank counts" used to sit here: five weights and a
                       ceiling, on a step whose whole subject is the ONE figure the product
                       states this program reads. Nothing on a new program ever filled it,
                       and on an existing one it invited an edit to a table that no longer
                       belongs to this wizard. What is STORED is untouched — the read
                       hydrates the additionalIncome signal and payloadFromForm sends it
                       back unchanged, so a program that carries weights keeps them and the
                       engine keeps reading them. -->
                }
              </section>
            }

            <!-- ═══ STEP 3 — AMOUNT & PRICING ═══════════════════════════════════
                 What the loan is and what it costs. Five cards, in the order they
                 reference each other: amount → duration → rate → bands → fees. -->
            @if (currentStepId() === 'money') {
              <section id="card-amount" class="card" formGroupName="loanLimits">
                <header class="card-head">
                  <div>
                    <h2 class="card-title" i18n="@@bank_programs.form.amount.title">Loan amount</h2>
                    <p class="card-sub" i18n="@@bank_programs.form.amount.sub">
                      Minimum and maximum loan size in EGP.
                    </p>
                  </div>
                </header>
                <!-- SAID ONCE, at the top of the card, never per field: the same sentence on
                     three controls is read at the first and skipped at the rest, and a disabled
                     input announces nothing — so the notice carries the role and the action. -->
                @if (amountsLocked()) {
                  <p class="amount-locked" role="status">
                    <span i18n="@@bank_programs.form.amount.locked"
                      >This program has not said how it works the figure out yet. Pick the way on
                      the Calculation step, then set the amounts.</span
                    >
                    <button
                      type="button"
                      class="amount-locked-cta"
                      (click)="goTo(indexOf('calculation'))"
                      i18n="@@bank_programs.form.amount.locked_cta"
                    >
                      Go to Calculation
                    </button>
                  </p>
                }
                <!-- THREE STATES, the same three the Loan duration card below draws and for
                     the same reason: empty boxes under a product that states a size do not
                     mean "left to fill in", they mean this bank lends the product's amounts
                     — so that state renders as a STATEMENT with a verb, not as an empty
                     pair of inputs. Same shape, same two verbs and the same tag. -->
                @if (loanAmountsInherit()) {
                  <div class="tenor-inherited">
                    <p class="tenor-inherited-value" id="amounts-from-product">
                      <span class="tenor-months"
                        >{{ formatMoney(productLoanAmounts()?.minAmountEGP) }} –
                        {{ formatMoney(productLoanAmounts()?.maxAmountEGP) }} EGP</span
                      >
                      <span class="tag" i18n="@@bank_programs.amount.from_product"
                        >The product’s amounts apply</span
                      >
                    </p>
                    <p class="tenor-inherited-note" i18n="@@bank_programs.amount.from_product_note">
                      This bank has not stated amounts of its own, so it lends the sizes the product
                      states. Change them there and this program follows.
                    </p>
                    <button
                      nz-button
                      nzType="default"
                      type="button"
                      (click)="stateOwnLoanAmounts()"
                      aria-describedby="amounts-from-product"
                      i18n="@@bank_programs.amount.set_own"
                    >
                      Set this bank’s own amounts
                    </button>
                  </div>
                } @else {
                  <div class="grid">
                    <nz-form-item [class.is-locked]="amountsLocked()">
                      <nz-form-label
                        [nzFor]="'minAmountEGP'"
                        nzRequired
                        i18n="@@bank_programs.field.min_amount"
                        >Minimum amount</nz-form-label
                      >
                      <nz-form-control [nzErrorTip]="fieldErrorTpl">
                        <nz-input-group nzAddOnAfter="EGP" class="money-group">
                          <input
                            nz-input
                            appMoneyInput
                            id="minAmountEGP"
                            formControlName="minAmountEGP"
                            inputmode="numeric"
                            placeholder="50,000"
                            [attr.disabled]="amountsLocked() ? '' : null"
                            [attr.aria-disabled]="amountsLocked()"
                          />
                        </nz-input-group>
                      </nz-form-control>
                    </nz-form-item>
                    <nz-form-item [class.is-locked]="amountsLocked()">
                      <nz-form-label
                        [nzFor]="'maxAmountEGP'"
                        nzRequired
                        i18n="@@bank_programs.field.max_amount"
                        >Maximum amount</nz-form-label
                      >
                      <nz-form-control [nzErrorTip]="fieldErrorTpl">
                        <nz-input-group nzAddOnAfter="EGP" class="money-group">
                          <input
                            nz-input
                            appMoneyInput
                            id="maxAmountEGP"
                            formControlName="maxAmountEGP"
                            inputmode="numeric"
                            placeholder="1,500,000"
                            [attr.disabled]="amountsLocked() ? '' : null"
                            [attr.aria-disabled]="amountsLocked()"
                          />
                        </nz-input-group>
                      </nz-form-control>
                    </nz-form-item>
                  </div>
                  @if (loanAmountsInheritable()) {
                    <button
                      nz-button
                      nzType="link"
                      type="button"
                      class="tenor-back"
                      (click)="backToProductLoanAmounts()"
                      i18n="@@bank_programs.amount.back_to_product"
                    >
                      Back to the product’s amounts
                    </button>
                  }
                }

                <!-- The share of the asset's price this program finances. Shown on a car or
                     a mortgage program only: on a personal loan there is no price to take a
                     share of, and an empty percent box on every program would read as a
                     setting somebody forgot. -->
                @if (financesAnAsset()) {
                  <div class="grid">
                    <nz-form-item>
                      <nz-form-label [nzFor]="'ltvCeilingPercent'" i18n="@@bank_programs.field.ltv"
                        >Share of the price financed</nz-form-label
                      >
                      <nz-form-control [nzErrorTip]="fieldErrorTpl">
                        <nz-input-group nzAddOnAfter="%" class="rate-group">
                          <input
                            nz-input
                            id="ltvCeilingPercent"
                            formControlName="ltvCeilingPercent"
                            inputmode="decimal"
                            placeholder="60"
                            aria-describedby="ltvCeilingPercentHint"
                          />
                        </nz-input-group>
                        <!-- Described-by, and a live region on the derived half: the down
                             payment changes as the share is typed, and a screen-reader user
                             who never hears it is the one who most needs it said. -->
                        <p
                          id="ltvCeilingPercentHint"
                          class="field-hint is-read"
                          [attr.role]="impliedDownPaymentPercent() !== null ? 'status' : null"
                        >
                          @if (impliedDownPaymentPercent() !== null) {
                            <span i18n="@@bank_programs.field.ltv.implied"
                              >The customer puts in the rest — {{ impliedDownPaymentPercent() }}%
                              down.</span
                            >
                          } @else {
                            <span i18n="@@bank_programs.field.ltv.hint"
                              >Leave it blank when the program lends against the whole price.</span
                            >
                          }
                        </p>
                      </nz-form-control>
                    </nz-form-item>
                  </div>
                }

                <!-- The per-answer maximum is not edited here any more. It is the
                 product's own ceiling table and the Calculation step already shows those
                 figures beside the way they belong to, so a second grid on this step was
                 one number with two homes. What a program already stores is still read on
                 load and sent back unchanged, the same way maxLoanAdjustments is. -->
              </section>

              <!-- Tenor -->
              <section id="card-tenor" class="card" formGroupName="tenor">
                <header class="card-head">
                  <div>
                    <h2 class="card-title" i18n="@@bank_programs.form.tenor.title">
                      Loan duration
                    </h2>
                    <p class="card-sub" i18n="@@bank_programs.form.tenor.sub">
                      Minimum and maximum months a customer can borrow over.
                    </p>
                  </div>
                </header>
                <!-- THREE STATES, and two would be a lie. Empty boxes under a product that
                     states a duration do not mean "left to fill in", they mean this bank
                     lends over the product's months — so that state renders as a STATEMENT
                     with a verb, not as an empty pair of inputs. Same shape, same two verbs
                     and the same tag as the I-Score tier row one step to the left. -->
                @if (tenorInherits()) {
                  <div class="tenor-inherited">
                    <p class="tenor-inherited-value" id="tenor-from-product">
                      <span class="tenor-months"
                        >{{ formatMonths(productTenor()?.minMonths ?? 0) }} –
                        {{ formatMonths(productTenor()?.maxMonths ?? 0) }}</span
                      >
                      <span class="tag" i18n="@@bank_programs.tenor.from_product"
                        >The product’s duration applies</span
                      >
                    </p>
                    <p class="tenor-inherited-note" i18n="@@bank_programs.tenor.from_product_note">
                      This bank has not stated a duration of its own, so it lends over the months
                      the product states. Change them there and this program follows.
                    </p>
                    <button
                      nz-button
                      nzType="default"
                      type="button"
                      (click)="stateOwnTenor()"
                      aria-describedby="tenor-from-product"
                      i18n="@@bank_programs.tenor.set_own"
                    >
                      Set this bank’s own duration
                    </button>
                  </div>
                } @else {
                  <div class="grid">
                    <nz-form-item>
                      <nz-form-label
                        [nzFor]="'minMonths'"
                        nzRequired
                        i18n="@@bank_programs.field.min_months"
                        >Minimum months</nz-form-label
                      >
                      <nz-form-control [nzErrorTip]="fieldErrorTpl">
                        <nz-input-number
                          id="minMonths"
                          class="num-field"
                          formControlName="minMonths"
                          [nzMin]="1"
                          [nzMax]="600"
                          [nzStep]="1"
                          [nzPrecision]="0"
                        ></nz-input-number>
                        <span class="field-hint">≈ {{ minMonthsHint() }}</span>
                      </nz-form-control>
                    </nz-form-item>
                    <nz-form-item>
                      <nz-form-label
                        [nzFor]="'maxMonths'"
                        nzRequired
                        i18n="@@bank_programs.field.max_months"
                        >Maximum months</nz-form-label
                      >
                      <nz-form-control [nzErrorTip]="fieldErrorTpl">
                        <nz-input-number
                          id="maxMonths"
                          class="num-field"
                          formControlName="maxMonths"
                          [nzMin]="1"
                          [nzMax]="600"
                          [nzStep]="1"
                          [nzPrecision]="0"
                        ></nz-input-number>
                        <span class="field-hint">≈ {{ maxMonthsHint() }}</span>
                        @if (
                          tenorGroup.hasError('minGtMax') &&
                          tenorGroup.controls['maxMonths']?.touched
                        ) {
                          <span
                            class="field-error"
                            role="alert"
                            i18n="@@bank_programs.tenor.min_gt_max"
                            >Maximum must be greater than or equal to minimum.</span
                          >
                        }
                        @if (tenorGroup.hasError('halfStated')) {
                          <span
                            class="field-error"
                            role="alert"
                            i18n="@@bank_programs.tenor.half_stated"
                            >Fill both months, or clear both to follow the product’s duration.</span
                          >
                        }
                      </nz-form-control>
                    </nz-form-item>
                  </div>
                  @if (tenorInheritable()) {
                    <button
                      nz-button
                      nzType="link"
                      type="button"
                      class="tenor-back"
                      (click)="backToProductTenor()"
                      i18n="@@bank_programs.tenor.back_to_product"
                    >
                      Back to the product’s duration
                    </button>
                  }
                }
              </section>
              <!-- Rate, bands and fees continue on the same step. The band table's own note
                   — "loans under X fall outside every band" — is about the minimum loan
                   amount typed at the top of this step; as two steps that sentence pointed
                   somewhere the operator could not see without navigating. -->
              <!-- THE PRICE. The card that asked for one is GONE, and what stands here in
                   its place is a read-back.

                   An interest rate is a statement about the PRODUCT, not a figure every
                   operator retypes per bank: it is stated once on the product's own screen,
                   beside the duration and the loan size it already states there, and every
                   programme selling that product is quoted at it unless it says otherwise
                   (effectiveRate, merged in toBankProgramSnapshot). So this step no
                   longer asks — it SAYS, which is the same move the duration card makes when
                   a programme is reading the product's months.

                   THE CARD SURVIVES FOR ONE STATE, and only one: a name whose product states
                   no rate at all. Deleting it there would leave the programme with no price
                   anywhere on the platform and no screen to give it one — a save the server
                   refuses ("baseRate is REQUIRED") with nothing on screen to fix. That is the
                   blank-with-nothing-behind-it state the money step already refuses for the
                   duration, and the honest answer to it is a box, not a silence.

                   The rate TABLES below are untouched. They are a different level of the
                   pricing cascade and they are the bank's own: a bank that prices this
                   product differently per band still says so here. -->
              <!-- ONE CARD FOR THE PRICE. The basis, the flat rate and the two tables were
                   two cards, and an operator had to read both to learn what one programme
                   charges — while "Tiered interest rates" carried a heading of its own for a
                   single checkbox. Everything that decides the rate now lives under one
                   heading, in the order it is decided: whose rate, how it is charged, then
                   the tables that override it. -->
              @if (isAutoLoan()) {
                <section id="card-car-pricing" class="card">
                  <header class="card-head">
                    <div>
                      <h2 class="card-title" i18n="@@bank_programs.car_pricing.title">Pricing by down payment</h2>
                      <p class="card-sub" i18n="@@bank_programs.car_pricing.sub">A rate for each down-payment band, and the brands, categories or electric cars this bank prices differently.</p>
                    </div>
                  </header>
                  @if (carPricingUnreadable()) {
                    <p class="field-hint is-read" i18n="@@bank_programs.car_pricing.unreadable">This program's tables are not in this card's shape, so they are kept as they are and shown in the older editors below.</p>
                  } @else {
                    <app-car-pricing-card
                      [pricing]="carPricing()"
                      [categories]="carLists().categories"
                      [brands]="carLists().brands"
                      [models]="carLists().models"
                      [newCarsOnly]="carConditionSignal() === 'new'"
                      (pricingChange)="onCarPricingChange($event)"
                    />
                  }
                </section>
              }
              @if (!carCardOn()) {
              <section id="card-pricing" class="card" formGroupName="pricing">
                <header class="card-head">
                  <div>
                    <h2 class="card-title" i18n="@@bank_programs.form.rate.title">Interest rate</h2>
                    @if (rateInheritable() && !isAutoLoan()) {
                      <p class="card-sub" i18n="@@bank_programs.form.rate.from_product">
                        Stated once on the product. Change it there and every programme selling the
                        product moves with it.
                      </p>
                    } @else if (ratePricedByTable()) {
                      <p class="card-sub" i18n="@@bank_programs.form.rate.sub_table">
                        Priced from the rate table below. An answer it does not cover is refused
                        rather than priced from here.
                      </p>
                    } @else {
                      <p class="card-sub" i18n="@@bank_programs.form.rate.sub">
                        One annual rate. Switch to a band table below if the rate depends on loan
                        size.
                      </p>
                    }
                  </div>
                </header>
                <div class="card-body">
                  <!-- A car program edits its own rate: it starts from a copy of the product's
                       (Bank defaults), and a blank box reads the product's. -->
                  @if (rateInheritable() && !isAutoLoan()) {
                    <div class="tenor-inherited">
                      <p class="tenor-inherited-value" id="rate-from-product">
                        <span class="tenor-months">{{ productRateFigure() }}</span>
                        <span class="tag">{{ productRateBasis() }}</span>
                      </p>
                      @if (productRateNote(); as note) {
                        <p class="tenor-inherited-note">{{ note }}</p>
                      }
                      <!-- ONLY when this programme carries a price of its own — which, since the
                           card stopped asking, means a row saved before this change or one a seed
                           wrote. It is SAID rather than hidden: the card above would otherwise
                           read as the price this programme quotes, and it is not. One verb, and
                           it is the giving-back one — there is no "state your own" here, because
                           stating one is what this step no longer does. -->
                      @if (!rateInherits()) {
                        <p class="tenor-inherited-note">
                          <span i18n="@@bank_programs.form.rate.own"
                            >This programme prices itself at {{ ownRateFigure() }} and is quoted at
                            that instead.</span
                          >
                        </p>
                        <button
                          nz-button
                          nzType="default"
                          type="button"
                          (click)="backToProductRate()"
                          aria-describedby="rate-from-product"
                          i18n="@@bank_programs.form.rate.back_to_product"
                        >
                          Use the product's rate
                        </button>
                      }
                    </div>
                  } @else {
                    <div class="grid">
                      <!-- THE FLAT RATE IS NOT ASKED FOR when a table prices every applicant.
                         It used to render disabled-looking with a sentence explaining why it
                         was not needed — a box, its label, its hint and a variable-rate switch,
                         four controls for a figure the cascade reaches for nobody. A number an
                         operator curates and that moves nothing is the defect this codebase
                         deletes on sight; asking for one behind an explanation is the same
                         defect with prose in front of it. The card's own sub-line says where
                         the price comes from instead.

                         Both halves of the test, as on the server (aRateGridPrices): the grid
                         must APPLY, and it must REFUSE on no-match. useFallback sends an
                         unmatched applicant back down the cascade to this very figure, so a
                         table that falls back has not priced everyone and the box stays. -->
                      @if (!ratePricedByTable() && !isVariableRateSignal()) {
                        <nz-form-item>
                          <nz-form-label
                            [nzFor]="'baseRatePercent'"
                            [nzRequired]="!rateInheritable()"
                            i18n="@@bank_programs.field.base_rate"
                            >Base rate</nz-form-label
                          >
                          <nz-form-control [nzErrorTip]="fieldErrorTpl">
                            <nz-input-group nzAddOnAfter="%" class="rate-group">
                              <input
                                nz-input
                                id="baseRatePercent"
                                formControlName="baseRatePercent"
                                inputmode="decimal"
                                placeholder="24.0000"
                              />
                            </nz-input-group>
                            @if (rateInheritable() && rateInherits()) {
                              <p class="field-hint" i18n="@@bank_programs.form.rate.blank_product">
                                Blank: the product's {{ productRateFigure() }} applies.
                              </p>
                            }
                          </nz-form-control>
                        </nz-form-item>
                      }
                      <!-- HOW THE INTEREST IS CHARGED is not asked. Every programme on the
                     platform is priced on a declining balance, so the radio pair asked an
                     operator a question with one answer. The rateBasis control stays in the
                     form at its 'reducing' default and is still sent, so a stored row keeps
                     what it says and the server reads the same basis (rate-basis.ts). -->
                      <!-- The RESET RULE goes with the figure it resets. A table-priced
                         programme has no flat rate for the CBE to move, and the disclosure
                         note is about that figure — leaving the switch on screen would offer
                         to make a price variable that is not this programme's price. -->
                      @if (!ratePricedByTable()) {
                        <nz-form-item class="span-2">
                          <label
                            nz-checkbox
                            formControlName="isVariableRate"
                            i18n="@@bank_programs.field.is_variable_rate"
                            >Variable rate (CBE-linked, quarterly reset)</label
                          >
                        </nz-form-item>
                      }
                      @if (!ratePricedByTable() && isVariableRateSignal()) {
                        <nz-form-item>
                          <nz-form-label i18n="@@bank_programs.field.current_effective_rate"
                            >Current effective rate</nz-form-label
                          >
                          <nz-form-control [nzErrorTip]="fieldErrorTpl">
                            <nz-input-group nzAddOnAfter="%" class="rate-group">
                              <input
                                nz-input
                                formControlName="currentEffectiveRatePercent"
                                inputmode="decimal"
                                placeholder="26.5500"
                              />
                            </nz-input-group>
                          </nz-form-control>
                        </nz-form-item>
                      }
                    </div>
                  }

                  <!-- A RATE PER LOAN-AMOUNT BAND is not offered. No programme prices by it, so
                       the switch is not on screen. A programme that already holds bands still
                       opens with them (autodetectToggles turns the toggle on), so the band
                       editor below keeps showing them and they are still saved. -->

                  <!-- WHOSE PLAN TABLES. Three states, and two would be a lie: a program
                       reading the product's tables is not one with "no table yet", it is one
                       priced by a card stated somewhere else. The inheriting state renders as
                       a STATEMENT with a verb and no inputs at all — never disabled ones,
                       which drop a control out of group validity. -->
                  <!-- PLANS BY DEPOSIT — the product's own card, drawn here with the product's
                       figures as this bank's defaults. The bank edits them in place: the first
                       change takes a copy and stops following the product; "Back to the
                       product's plans" follows again. Replaces the statement-and-button card
                       below, which showed a count of tables and none of their figures. -->
                  @if (planCardShown()) {
                    <div class="plan-card">
                      <h3 class="dbr-bands-title" i18n="@@bank_programs.plans.card_title">
                        Plans by deposit
                      </h3>
                      @if (plansInheritable()) {
                        <p class="tenor-inherited-value">
                          @if (plansInherits()) {
                            <span class="tag" i18n="@@bank_programs.plans.from_product"
                              >The product's plans apply</span
                            >
                          } @else {
                            <span class="tag" i18n="@@bank_programs.plans.own_tag"
                              >This bank's own plans</span
                            >
                          }
                        </p>
                      }
                      <p class="tenor-inherited-note">
                        @if (plansInherits()) {
                          <span i18n="@@bank_programs.plans.card_note_inherited"
                            >These are the product's figures. Change any of them and this bank gets
                            its own copy — the product and the other banks on it stay as they
                            are.</span
                          >
                        } @else if (plansInheritable()) {
                          <span i18n="@@bank_programs.plans.card_note_own"
                            >This bank prices, lends and finances on the figures below. Changing the
                            product no longer moves them.</span
                          >
                        } @else {
                          <span i18n="@@bank_programs.plans.card_note_bank"
                            >What this bank charges, lends over and finances, by how much the
                            customer puts down. A figure left blank uses this program's own.</span
                          >
                        }
                      </p>
                      <app-plan-rows-editor
                        [grids]="planCardGrids()"
                        [facts]="incomeFacts()"
                        [startFigures]="planStartFigures()"
                        [moreQuestions]="planQuestions()"
                        (bindQuestion)="bindPlanQuestion($event)"
                        (gridsChange)="onPlanCardGrids($event)"
                        (removeRequest)="onPlanCardGrids($event.next)"
                      />
                      @if (planCardError()) {
                        <p class="field-error" role="alert" i18n="@@bank_programs.plans.card_error">
                          A figure in the table is empty — type it, or clear its whole column or
                          row.
                        </p>
                      }
                      <div class="plans-verbs">
                        @if (!plansInheritable()) {
                          <button
                            nz-button
                            nzType="link"
                            nzSize="small"
                            type="button"
                            (click)="stateNoPlans()"
                            i18n="@@bank_programs.plans.remove_table"
                          >
                            Remove the table
                          </button>
                        } @else if (plansInherits()) {
                          <button
                            nz-button
                            nzType="link"
                            nzSize="small"
                            type="button"
                            (click)="stateNoPlans()"
                            i18n="@@bank_programs.plans.state_none"
                          >
                            This bank states no plans
                          </button>
                        } @else {
                          <button
                            nz-button
                            nzType="link"
                            nzSize="small"
                            type="button"
                            (click)="backToProductPlans()"
                            i18n="@@bank_programs.plans.back_to_product"
                          >
                            Back to the product's plans
                          </button>
                        }
                      </div>
                    </div>
                  } @else if (planStartShown()) {
                    <div class="plan-card">
                      <h3 class="dbr-bands-title" i18n="@@bank_programs.plans.card_title">
                        Plans by deposit
                      </h3>
                      <p class="tenor-inherited-note" i18n="@@bank_programs.plans.start_note">
                        Every car is priced the same here. Start a table if this bank's rate,
                        longest term or financed share depends on how much the customer puts down.
                      </p>
                      <div class="plans-verbs">
                        <button
                          nz-button
                          nzType="default"
                          nzSize="small"
                          type="button"
                          [disabled]="!planStartFigures().rateByFact"
                          (click)="startPlans()"
                        >
                          <span nz-icon nzType="plus" aria-hidden="true"></span>
                          <span i18n="@@bank_programs.plans.start">Start the table</span>
                        </button>
                      </div>
                      @if (!planStartFigures().rateByFact) {
                        <p class="field-hint" i18n="@@bank_programs.plans.start_needs_rate">
                          Type the base rate above first: every row of the table starts at it.
                        </p>
                      }
                    </div>
                  } @else if (plansInheritable()) {
                    @if (plansInherits()) {
                      <div class="tenor-inherited">
                        <p class="tenor-inherited-value" id="plans-from-product">
                          <!-- The COUNT and the list must name the same tables. The count is
                               derived from the slots the product states, so adding a sixth
                               moved it to 5 while the sentence went on naming four — a line
                               that contradicts its own number, on the one statement an
                               operator reads to learn what this bank is inheriting. -->
                          <span i18n="@@bank_programs.plans.from_product_value"
                            >{{ productPlanCount() }} table(s) — the rate, the term, the share
                            financed, the smallest loan and the insurance, by the deposit</span
                          >
                          <span class="tag" i18n="@@bank_programs.plans.from_product"
                            >The product's plans apply</span
                          >
                        </p>
                        <p class="field-hint" i18n="@@bank_programs.plans.from_product_note">
                          This bank has not stated plans of its own, so it prices, lends and
                          finances on the product's. Change them there and this program follows.
                        </p>
                        <div class="plans-verbs">
                          <button
                            nz-button
                            nzType="default"
                            nzSize="small"
                            type="button"
                            aria-describedby="plans-from-product"
                            (click)="stateOwnPlans()"
                            i18n="@@bank_programs.plans.set_own"
                          >
                            Set this bank's own plans
                          </button>
                          <!-- THE THIRD VERB, and it is a different decision from the one
                               beside it. "Set this bank's own" COPIES the product's tables so
                               they can be edited; this states that the bank prices and caps by
                               nothing at all. Both land on plansSource 'own' — the difference
                               is whether the tables come with it — and without this the only
                               way to say "I do not cap by the deposit" was to take a copy and
                               then delete it table by table, on a card with editors for two of
                               the five. -->
                          <button
                            nz-button
                            nzType="link"
                            nzSize="small"
                            type="button"
                            aria-describedby="plans-from-product"
                            (click)="stateNoPlans()"
                            i18n="@@bank_programs.plans.state_none"
                          >
                            This bank states no plans
                          </button>
                        </div>
                      </div>
                    } @else {
                      <p class="field-hint">
                        <button
                          nz-button
                          nzType="link"
                          nzSize="small"
                          type="button"
                          (click)="backToProductPlans()"
                          i18n="@@bank_programs.plans.back_to_product"
                        >
                          Back to the product's plans
                        </button>
                      </p>
                    }
                  }

                  <!-- THE GRID. A separate switch from the band table above, and they are
                       genuinely different things: that one is one axis (the amount) and this
                       one is keyed by down payment — the only axis this card has ever sold
                       against, so the general N-axis controls are withheld (lockAxisToDownPayment,
                       see fact-grid-editor.component.ts) rather than offering a second or
                       third question nobody asked for. The grid outranks every other rate
                       setting when it matches, which the hint says outright rather than
                       leaving an operator to discover it from a quote. -->
                  @if (!plansInherits() && !planCardShown() && !planStartShown()) {
                    <label
                      nz-checkbox
                      [nzChecked]="toggles.rateGrid()"
                      (nzCheckedChange)="setToggle('rateGrid', $event)"
                      i18n="@@bank_programs.toggle.rate_grid"
                      >Price this program from a table of the customer's answers</label
                    >
                  }
                  @if (
                    !plansInherits() && !planCardShown() && toggles.rateGrid() && rateByFact();
                    as grid
                  ) {
                    <p class="field-hint" i18n="@@bank_programs.rate_grid.hint">
                      When a row matches, this table sets the rate and every other rate setting on
                      this card is ignored.
                    </p>
                    <!-- FIVE ROWS, then a scrollbar. This card's real table is the Suez Canal
                         one: 5 deposit bands x origin x fuel is 20 bank-quoted rows, and unfolded
                         that is most of a screen before the next control comes into view. The
                         rows are all still there and all still editable — the cap is on the BOX,
                         not on the list: no row is dropped — and "Add a row" sits OUTSIDE the
                         scroll, so adding a sixth is one click from anywhere in the list. -->
                    <app-fact-grid-editor
                      [config]="grid"
                      (configChange)="rateByFact.set($event)"
                      [facts]="incomeFacts()"
                      valueKind="ratePercent"
                      [maxVisibleRows]="5"
                      [lockAxisToDownPayment]="true"
                    />
                  }

                  @if (toggles.tieredRates()) {
                    <div class="bands">
                      @if (rateBandsArray.length === 0) {
                        <div class="bands-empty">
                          <p class="bands-empty-text" i18n="@@bank_programs.bands.empty">
                            No bands — every loan uses the single rate above.
                          </p>
                          <button type="button" nz-button nzType="default" (click)="addRateBand()">
                            <span nz-icon nzType="plus" nzTheme="outline" aria-hidden="true"></span>
                            <span i18n="@@bank_programs.bands.seed">Add the first band</span>
                          </button>
                        </div>
                      } @else {
                        <div class="bands-head" aria-hidden="true">
                          <span class="bands-head-range">
                            <span i18n="@@bank_programs.bands.col_min">Loan amount from</span>
                            <span class="band-arrow">→</span>
                            <span i18n="@@bank_programs.bands.col_max">to</span>
                          </span>
                          <span i18n="@@bank_programs.bands.col_rate">Rate</span>
                          <span></span>
                        </div>
                        @for (band of rateBandsArray.controls; track band; let i = $index) {
                          <div class="band-row">
                            <!-- The row reads as one sentence: 0 → 250,000 → and above. A
                           band's upper box IS the next band's lower control (see
                           setBandUpperEdge), so a gap or an overlap between bands
                           cannot be typed — the boundary has one owner, not two. -->
                            <div class="band-range">
                              <nz-form-item class="band-cell">
                                <nz-form-control [nzErrorTip]="fieldErrorTpl">
                                  <input
                                    nz-input
                                    appMoneyInput
                                    class="band-edge"
                                    inputmode="numeric"
                                    [formControl]="bandEdgeControl(i)"
                                    [attr.aria-label]="bandAriaMin"
                                    placeholder="0"
                                  />
                                </nz-form-control>
                              </nz-form-item>
                              <span class="band-arrow" aria-hidden="true">→</span>
                              @if (i < rateBandsArray.length - 1) {
                                <!-- Mirror view of the NEXT band's lower edge. Standalone
                               ngModel, not a second formControl binding: two views
                               of one control do not repaint each other on typing. -->
                                <input
                                  nz-input
                                  appMoneyInput
                                  class="band-edge"
                                  inputmode="numeric"
                                  [ngModel]="bandEdgeValue(i + 1)"
                                  (ngModelChange)="setBandUpperEdge(i, $event)"
                                  [ngModelOptions]="{ standalone: true }"
                                  [attr.aria-label]="bandAriaMax"
                                />
                              } @else {
                                <span class="band-open" i18n="@@bank_programs.bands.and_above"
                                  >and above</span
                                >
                              }
                              <!-- Unit per row, not only in the column head: the head is
                             hidden on narrow screens, and a loan-amount box with no
                             visible unit is the ambiguity this pass exists to kill. -->
                              <span class="band-unit">EGP</span>
                            </div>
                            <nz-form-item class="band-cell">
                              <nz-form-control [nzErrorTip]="fieldErrorTpl">
                                <nz-input-group nzAddOnAfter="%" class="rate-group">
                                  <input
                                    nz-input
                                    inputmode="decimal"
                                    [formControl]="bandRateControl(i)"
                                    [attr.aria-label]="bandAriaRate"
                                    placeholder="28.0000"
                                  />
                                </nz-input-group>
                              </nz-form-control>
                            </nz-form-item>
                            <button
                              type="button"
                              class="band-remove"
                              (click)="removeRateBand(i)"
                              [attr.aria-label]="bandAriaRemove"
                            >
                              <span
                                nz-icon
                                nzType="delete"
                                nzTheme="outline"
                                aria-hidden="true"
                              ></span>
                            </button>
                          </div>
                        }

                        @if (rateBandsError(); as err) {
                          <p class="bands-error" role="alert">
                            @switch (err) {
                              @case ('DUPLICATE') {
                                <span i18n="@@bank_programs.bands.error_duplicate"
                                  >Two bands start at the same amount — one would overwrite the
                                  other on save. Give each band its own starting amount.</span
                                >
                              }
                              @case ('ORDER') {
                                <span i18n="@@bank_programs.bands.error_ascending"
                                  >Each band must start higher than the one before it.</span
                                >
                              }
                            }
                          </p>
                        }
                        @if (bandsBelowFloorNote(); as note) {
                          <p class="bands-note">
                            <span
                              nz-icon
                              nzType="exclamation-circle"
                              nzTheme="outline"
                              aria-hidden="true"
                            ></span>
                            <span>{{ note }}</span>
                          </p>
                        }
                        <p class="bands-hint" i18n="@@bank_programs.bands.link_hint">
                          A band's end is the next band's start — edit either box and the other
                          follows.
                        </p>

                        <button
                          type="button"
                          nz-button
                          nzType="dashed"
                          class="bands-add"
                          (click)="addRateBand()"
                        >
                          <span nz-icon nzType="plus" nzTheme="outline" aria-hidden="true"></span>
                          <span i18n="@@bank_programs.bands.add">Add band</span>
                        </button>
                      }
                    </div>
                  }
                </div>
              </section>
              }

              <!-- Every fee the backend requires is on this step, in the open. -->
              <section class="card" formGroupName="fees">
                <header class="card-head">
                  <div>
                    <h2 class="card-title" i18n="@@bank_programs.form.fees_core.title">Fees</h2>
                    <p class="card-sub" i18n="@@bank_programs.form.fees_core.sub">
                      Pre-filled with platform defaults — change only what this program charges
                      differently.
                    </p>
                  </div>
                </header>
                <div class="grid">
                  <nz-form-item>
                    <nz-form-label
                      [nzFor]="'adminFeePercent2'"
                      nzRequired
                      i18n="@@bank_programs.field.admin_fee"
                      >Admin fee</nz-form-label
                    >
                    <nz-form-control [nzErrorTip]="fieldErrorTpl">
                      <nz-input-group nzAddOnAfter="%" class="rate-group">
                        <input
                          nz-input
                          id="adminFeePercent2"
                          formControlName="adminFeePercent"
                          inputmode="decimal"
                          placeholder="1.0000"
                        />
                      </nz-input-group>
                    </nz-form-control>
                  </nz-form-item>
                  <nz-form-item>
                    <nz-form-label nzRequired i18n="@@bank_programs.field.stamp_duty"
                      >Stamp duty</nz-form-label
                    >
                    <nz-form-control [nzErrorTip]="fieldErrorTpl">
                      <nz-input-group nzAddOnAfter="%" class="rate-group">
                        <input
                          nz-input
                          formControlName="stampDutyPercent"
                          inputmode="decimal"
                          placeholder="0.5000"
                        />
                      </nz-input-group>
                    </nz-form-control>
                  </nz-form-item>
                  <nz-form-item>
                    <nz-form-label nzRequired i18n="@@bank_programs.field.life_insurance"
                      >Life insurance</nz-form-label
                    >
                    <nz-form-control [nzErrorTip]="fieldErrorTpl">
                      <nz-input-group nzAddOnAfter="%" class="rate-group">
                        <input
                          nz-input
                          formControlName="lifeInsurancePercent"
                          inputmode="decimal"
                          placeholder="0.5000"
                        />
                      </nz-input-group>
                    </nz-form-control>
                  </nz-form-item>
                  <!-- Late payment, the two payoff figures and "life insurance mandatory" are
                   not on the form: no quote, offer or app screen reads them. Stored values are
                   kept and sent back as they are. -->
                </div>

                <!-- COVER ON THE CAR, and the deposit is what decides it. A car or mortgage
                     program only, for the reason the financed share is: on a personal loan
                     there is no price to take a percent of.

                     There is no "below 50%" field, deliberately — the operator draws the
                     line by typing a band. One bank demands cover under 40% and another
                     under 50%, and a number in code would be wrong for one of them. Hidden
                     while this bank reads the product's plans: the table it would edit is
                     not this bank's to change. -->
                @if (isAutoLoan() && !carCardOn() && !plansInherits() && !planCardShown() && !planStartShown()) {
                  <div class="fees-cover">
                    <label
                      nz-checkbox
                      [nzChecked]="toggles.carInsuranceGrid()"
                      (nzCheckedChange)="setToggle('carInsuranceGrid', $event)"
                      aria-describedby="carInsuranceGridHint"
                      i18n="@@bank_programs.toggle.car_insurance_grid"
                      >Require insurance on the car below a deposit</label
                    >
                    <p id="carInsuranceGridHint" class="field-hint is-read">
                      <span i18n="@@bank_programs.car_insurance.hint"
                        >State a row per deposit band and what cover costs there, as a percent of
                        the car's price charged every year. A band with no row means this bank asks
                        for no cover at that deposit. The customer pays the insurer — it does not
                        change the instalment.</span
                      >
                    </p>
                    @if (toggles.carInsuranceGrid() && carInsuranceRateByFact(); as grid) {
                      <app-fact-grid-editor
                        [config]="grid"
                        (configChange)="carInsuranceRateByFact.set($event)"
                        [facts]="incomeFacts()"
                        valueKind="sharePercent"
                        shareOf="car_insurance"
                        [lockAxisToDownPayment]="true"
                      />
                    }
                  </div>
                }
              </section>
              <!-- The bank's cases: a combination of answers that changes its offer (car loans). -->
              <!-- On a card program the cases stay on screen while it still has any: they still
                   price, so they must be seen to be removed. -->
              @if (isAutoLoan() && (!carCardOn() || cases().length > 0)) {
                <section id="card-cases" class="card">
                  <app-program-cases-editor
                    [cases]="cases()"
                    [facts]="incomeFacts()"
                    (casesChange)="onCasesChange($event)"
                  />
                </section>
              }
            }

            <!-- ═══ STEP 4 — REQUIREMENTS ═══════════════════════════════════════
                 Who qualifies, how much of their income the bank will commit, and what
                 they have to bring. Debt burden reads the minimum income typed in the
                 card above it, so the order is forced, not preferred. -->
            @if (currentStepId() === 'requirements') {
              <section id="card-eligibility" class="card" formGroupName="eligibility">
                <header class="card-head">
                  <div>
                    <h2 class="card-title" i18n="@@bank_programs.form.eligibility_core.title">
                      Eligibility
                    </h2>
                    <p class="card-sub" i18n="@@bank_programs.form.eligibility_core.sub">
                      Who qualifies — age, income, employment.
                    </p>
                  </div>
                </header>
                <div class="grid">
                  <nz-form-item>
                    <nz-form-label
                      [nzFor]="'ageMin'"
                      nzRequired
                      i18n="@@bank_programs.field.age_min"
                      >Minimum age</nz-form-label
                    >
                    <nz-form-control [nzErrorTip]="fieldErrorTpl">
                      <nz-input-number
                        id="ageMin"
                        class="num-field"
                        formControlName="ageMin"
                        [nzMin]="18"
                        [nzMax]="80"
                        [nzStep]="1"
                        [nzPrecision]="0"
                      ></nz-input-number>
                    </nz-form-control>
                  </nz-form-item>
                  <nz-form-item>
                    <nz-form-label
                      [nzFor]="'ageMax'"
                      nzRequired
                      i18n="@@bank_programs.field.age_max"
                      >Maximum age</nz-form-label
                    >
                    <nz-form-control [nzErrorTip]="fieldErrorTpl">
                      <nz-input-number
                        id="ageMax"
                        class="num-field"
                        formControlName="ageMax"
                        [nzMin]="18"
                        [nzMax]="80"
                        [nzStep]="1"
                        [nzPrecision]="0"
                      ></nz-input-number>
                    </nz-form-control>
                  </nz-form-item>
                  <nz-form-item>
                    <nz-form-label
                      [nzFor]="'minMonthlyIncomeEGP'"
                      nzRequired
                      i18n="@@bank_programs.field.min_income"
                      >Minimum monthly income</nz-form-label
                    >
                    <nz-form-control [nzErrorTip]="fieldErrorTpl">
                      <nz-input-group nzAddOnAfter="EGP" class="money-group">
                        <input
                          nz-input
                          appMoneyInput
                          id="minMonthlyIncomeEGP"
                          formControlName="minMonthlyIncomeEGP"
                          inputmode="numeric"
                          placeholder="5,000"
                        />
                      </nz-input-group>
                      <!-- Re-framed, never hidden: both fields still feed matching on a
                       no-payslip program, so removing them would be a lie. What changes
                       is which figure they are compared against. -->
                      @if (incomeSurrogateActive()) {
                        <p
                          class="field-hint"
                          i18n="@@bank_programs.field.min_income.no_payslip_hint_v2"
                        >
                          Checked against the figure the Calculation step produces, not income
                          proof.
                        </p>
                      }
                    </nz-form-control>
                  </nz-form-item>
                  <nz-form-item>
                    <nz-form-label
                      [nzFor]="'minMonthsInJob'"
                      nzRequired
                      i18n="@@bank_programs.field.min_months_job"
                      >Minimum months in job</nz-form-label
                    >
                    <nz-form-control [nzErrorTip]="fieldErrorTpl">
                      <nz-input-number
                        id="minMonthsInJob"
                        class="num-field"
                        formControlName="minMonthsInJob"
                        [nzMin]="0"
                        [nzMax]="240"
                        [nzStep]="1"
                        [nzPrecision]="0"
                      ></nz-input-number>
                      @if (incomeSurrogateActive()) {
                        <p
                          class="field-hint"
                          i18n="@@bank_programs.field.min_months_job.no_payslip_hint"
                        >
                          Still asked — tenure is not the same thing as income proof.
                        </p>
                      }
                    </nz-form-control>
                  </nz-form-item>
                  <!-- No "Accepted employment types": nobody is asked the job (v30.18.0) and
                   match-gate.ts does not enforce it, so the list changed nothing. The stored
                   value is kept and sent back as it is. -->
                  <!-- Asked of payslip applicants only, and enforced on payslip programs only
                   (match-gate.ts); on a no-payslip program it changed nothing. -->
                  @if (!incomeSurrogateActive()) {
                    <nz-form-item class="span-2">
                      <nz-form-label nzRequired i18n="@@bank_programs.field.accepted_transfer"
                        >Accepted transfer types</nz-form-label
                      >
                      <nz-form-control [nzErrorTip]="fieldErrorTpl">
                        <nz-select
                          formControlName="acceptedTransferTypes"
                          nzMode="multiple"
                          nzPlaceHolder="Pick one or more"
                          [nzDropdownStyle]="dropdownStyle"
                        >
                          @for (o of transferOptions(); track o.value) {
                            <nz-option [nzValue]="o.value" [nzLabel]="o.label"></nz-option>
                          }
                        </nz-select>
                      </nz-form-control>
                    </nz-form-item>
                  }
                </div>
              </section>

              <!-- Debt burden: cap is REQUIRED, so it is visible on the step that
               owns eligibility rather than buried in an "advanced" panel. -->
              <section class="card" formGroupName="eligibility">
                <header class="card-head">
                  <div>
                    <h2 class="card-title" i18n="@@bank_programs.form.dbr.title">Debt burden</h2>
                    <p class="card-sub" i18n="@@bank_programs.form.dbr.sub">
                      Share of monthly income that may go to instalments.
                    </p>
                  </div>
                </header>
                <div class="card-body">
                  <!-- WHOSE CAPS (v37.8.0). The program catalog states them -- the product's
                       page for a no-payslip name, the name's own page otherwise -- and a
                       program follows them until the bank overrides. Following, the figures
                       are shown, not typed: a change there rewrites this program. Overriding
                       copies them into this bank's own boxes, and nothing typed here ever
                       reaches the catalog. Said only once a name is picked and its catalog
                       read has landed, so the sentence is never a guess. -->
                  @if (programNameKeyValue() && catalogRule()) {
                    <div class="dbr-source" [class.is-own]="!dbrFollows()">
                      @if (dbrFollows()) {
                        <p class="dbr-emp-note" i18n="@@bank_programs.dbr.follows">
                          These are the program catalog's figures for {{ catalogNameLabel() }}, and
                          this program follows them: a change there changes this program too.
                        </p>
                        <p class="take-default-line">
                          <!-- Named apart from the I-Score row's button of the same words
                               further down this card; the visible words stay in the name. -->
                          <button
                            type="button"
                            class="take-default"
                            (click)="overrideCatalogDbr()"
                            [attr.aria-label]="dbrOverrideAria"
                            i18n="@@bank_programs.eligibility.iscore.override"
                          >
                            Override for this bank
                          </button>
                          <span class="dbr-source-sep" aria-hidden="true">·</span>
                          <a
                            class="take-default"
                            [routerLink]="catalogDbrLink()"
                            [queryParams]="{ step: 3 }"
                            target="_blank"
                            rel="noopener"
                            i18n="@@bank_programs.dbr.open_catalog"
                            >Open in the program catalog</a
                          >
                        </p>
                      } @else {
                        @if (catalogDbr(); as cat) {
                          <p class="dbr-emp-note" i18n="@@bank_programs.dbr.own">
                            This bank's own figures. Nothing typed here changes the program catalog,
                            which states {{ cat.dbrCapPercent }}% for {{ catalogNameLabel() }}.
                          </p>
                          @if (dbrBands().length > 0) {
                            <p
                              class="dbr-emp-note"
                              role="status"
                              i18n="@@bank_programs.dbr.bands_dropped"
                            >
                              This program also caps by income. Going back to the catalog's figures
                              drops those income caps.
                            </p>
                          }
                          <p class="take-default-line">
                            <button
                              type="button"
                              class="take-default"
                              (click)="followCatalogDbr()"
                              i18n="@@bank_programs.dbr.back_to_catalog"
                            >
                              Back to the program catalog's figures
                            </button>
                          </p>
                        } @else {
                          <p class="dbr-emp-note" i18n="@@bank_programs.dbr.no_catalog">
                            The program catalog states no debt burden for {{ catalogNameLabel() }}
                            yet, so these figures are this bank's own.
                          </p>
                          <p class="take-default-line">
                            <a
                              class="take-default"
                              [routerLink]="catalogDbrLink()"
                              [queryParams]="{ step: 3 }"
                              target="_blank"
                              rel="noopener"
                              i18n="@@bank_programs.dbr.set_in_catalog"
                              >Set it in the program catalog</a
                            >
                          </p>
                        }
                      }
                    </div>
                  }

                  @if (dbrFollows()) {
                    @if (catalogDbr(); as cat) {
                      <app-dbr-caps
                        class="dbr-mirror"
                        [class.is-muted]="skipDbr"
                        idPrefix="dbrCatalog"
                        [readonly]="true"
                        [cap]="cat.dbrCapPercent ?? ''"
                        [byEmployment]="cat.dbrCapPercentByEmploymentType ?? {}"
                      />
                    }
                  } @else {
                    <!-- One number: a hand-sized field rather than one stretching half
                   the card. -->
                    <div class="dbr-grid">
                      <nz-form-item class="dbr-cap" [class.is-muted]="skipDbr">
                        <nz-form-label [nzFor]="'dbrCapPercent'" nzRequired>
                          <span i18n="@@bank_programs.field.dbr_cap">DBR cap</span>
                        </nz-form-label>
                        <nz-form-control [nzErrorTip]="fieldErrorTpl">
                          <nz-input-group nzAddOnAfter="%" class="rate-group">
                            <input
                              nz-input
                              id="dbrCapPercent"
                              formControlName="dbrCapPercent"
                              inputmode="decimal"
                              placeholder="50.0000"
                            />
                          </nz-input-group>
                          <p class="field-hint" i18n="@@bank_programs.field.dbr_cap.hint">
                            Counts every instalment the customer already carries.
                          </p>
                        </nz-form-control>
                      </nz-form-item>
                    </div>

                    <!-- A cap that depends on WHO the applicant is rather than on what they
                         earn — the "50% salaried / 40% self-employed" half the sheets state.
                         It beats the band table when set, which is what the sheet means. -->
                    <div class="dbr-bands" [class.is-muted]="skipDbr">
                      <h3
                        class="dbr-bands-title"
                        id="dbrEmpTitle"
                        i18n="@@bank_programs.eligibility.dbr_by_employment"
                      >
                        Caps by kind of applicant
                      </h3>
                      <!-- The sentence branches because the old one was FALSE half the time:
                           it said "falls through to the bands above" on a program with no band
                           table, which is the default. Where a blank row lands is a fact this
                           card already knows, so it says the true half. -->
                      <p class="dbr-emp-note">
                        @if (dbrBands().length > 0) {
                          <ng-container
                            i18n="@@bank_programs.eligibility.dbr_by_employment.note_bands"
                            >A figure here wins for that kind of applicant whatever they earn. Leave
                            a row blank and the income bands above apply.</ng-container
                          >
                        } @else {
                          <ng-container
                            i18n="@@bank_programs.eligibility.dbr_by_employment.note_flat"
                            >A figure here wins for that kind of applicant whatever they earn. Leave
                            a row blank and the cap above applies.</ng-container
                          >
                        }
                      </p>
                      <!-- Rows, not a three-column auto-fit grid. The grid gave each 6rem field a
                           14rem cell, so every field trailed half a column of dead space and the
                           three of them never lined up under one another. -->
                      <!-- Named by its own heading: a bare list of three percentages announces as
                           "list, 3 items" with nothing saying what the three are caps ON. Each field
                           carries the fall-through in words itself, so the list needs no description
                           on top of that. -->
                      <ul class="dbr-emp" aria-labelledby="dbrEmpTitle">
                        @for (bucket of employmentBuckets; track bucket) {
                          <li class="dbr-emp-row">
                            <label class="dbr-emp-label" [attr.for]="'dbrEmp-' + bucket">{{
                              employmentBucketLabel(bucket)
                            }}</label>
                            <!-- The house field (v18.1.5): the unit lives INSIDE the box. As a bare
                                 input with a floating "%" beside it, the three of these read as
                                 unlabelled slabs with stray symbols after them — and it was the only
                                 figure input on this card outside the shared control. -->
                            <app-figure-field
                              [fieldId]="'dbrEmp-' + bucket"
                              [value]="dbrByEmployment()[bucket] ?? ''"
                              (valueChange)="setDbrForEmployment(bucket, $event)"
                              unit="%"
                              [placeholder]="dbrEmploymentFallback()"
                              [placeholderNote]="dbrEmploymentFallbackNote()"
                            ></app-figure-field>
                          </li>
                        }
                      </ul>
                    </div>
                  }

                  <!-- THIS LOAN'S OWN INSTALMENT (v37.10.0). The client's mortgage rule is two
                       limits: this loan's instalment at most 40% of income, and every instalment
                       together at most the cap above. The bank's own figure either way, never the
                       catalog's, so it sits outside the follow / override block. Shown on a
                       mortgage program, or wherever one is already stored. -->
                  @if (showsInstallmentCap()) {
                    <div class="dbr-grid">
                      <nz-form-item class="dbr-cap" [class.is-muted]="skipDbr">
                        <nz-form-label [nzFor]="'installmentCapPercent'">
                          <span i18n="@@bank_programs.field.installment_cap"
                            >Limit on this loan's instalment</span
                          >
                        </nz-form-label>
                        <nz-form-control [nzErrorTip]="fieldErrorTpl">
                          <nz-input-group nzAddOnAfter="%" class="rate-group">
                            <input
                              nz-input
                              id="installmentCapPercent"
                              formControlName="installmentCapPercent"
                              inputmode="decimal"
                              placeholder="40"
                              aria-describedby="installmentCapPercentHint"
                            />
                          </nz-input-group>
                          <p
                            id="installmentCapPercentHint"
                            class="field-hint"
                            i18n="@@bank_programs.field.installment_cap.hint"
                          >
                            The most this loan's monthly instalment may take of the income. The cap
                            above counts every instalment together. Leave it blank for no such
                            limit.
                          </p>
                        </nz-form-control>
                      </nz-form-item>
                    </div>
                  }

                  <!-- WHAT THE BUREAU SCORE IS WORTH. On this card and not on the money
                       step, beside the three debt-burden caps, because it is the other half
                       of the same sentence: those decide what share of the income may go to
                       an instalment, this decides what share of the income counts at all.
                       The product screen already states its cap and its tiers on one step
                       for exactly that reason (v26.2.0).

                       EVERY PROGRAM TYPE reaches it. Until v30.3.0 the tiers were four steps
                       inside a surrogate product's calculation, so this row could only ever
                       have appeared on the Calculation step — which a payslip program does
                       not walk at all. 54 of 71 programs could not state a table. Nothing
                       here asks what kind of program this is. -->
                  <div class="dbr-bands">
                    <h3 class="dbr-bands-title" i18n="@@bank_programs.eligibility.iscore">
                      What each I-Score is worth
                    </h3>
                    <!-- THE ROWS ARE THE I-SCORE CLASSES ON MANAGE VALUES -- or the product's
                         tiers, when the product behind this program states some -- and only the
                         percentage beside each one is ever this bank's. No row is added,
                         removed or re-cut here: which score ranges exist is a platform fact. An
                         override is a COPY of the classes carrying this bank's figures, and
                         Manage values itself is never written from this screen.

                         Two states, each offered as what it is. Following the defaults, the
                         table is the fact the engine quotes and a button takes a copy; on a
                         copy, every figure is a box and a link gives the table back. A new
                         program starts on the first, so it quotes the classes as they stand. -->
                    @if (iScoreBaseRows().length === 0) {
                      <p
                        class="dbr-emp-note"
                        i18n="@@bank_programs.eligibility.iscore.note_no_classes"
                      >
                        The I-Score classes on Manage values are missing or incomplete, so every
                        score counts in full. Complete them on Manage values first.
                      </p>
                    } @else {
                      @if (iScoreInherits()) {
                        <p class="dbr-emp-note">
                          @if (iScoreBaseSource() === 'product') {
                            <ng-container i18n="@@bank_programs.eligibility.iscore.note_inherited"
                              >The product's tiers apply. A score this table does not raise or lower
                              counts the figure in full.</ng-container
                            >
                          } @else {
                            <ng-container i18n="@@bank_programs.eligibility.iscore.note_classes"
                              >These are the I-Score classes on Manage values, and this program
                              quotes them. Override them only where this bank counts a score
                              differently.</ng-container
                            >
                          }
                        </p>
                        <p class="take-default-line">
                          <button
                            type="button"
                            class="take-default"
                            (click)="stateOwnIScoreTiers()"
                            i18n="@@bank_programs.eligibility.iscore.override"
                          >
                            Override for this bank
                          </button>
                        </p>
                      } @else {
                        <p class="dbr-emp-note" i18n="@@bank_programs.eligibility.iscore.note_own">
                          This bank's own figures. The classes and their scores cannot change here,
                          and nothing typed here changes Manage values.
                        </p>
                        @if (iScoreOffClasses()) {
                          <p
                            class="dbr-emp-note"
                            role="status"
                            i18n="@@bank_programs.eligibility.iscore.off_classes"
                          >
                            This bank's table was cut on other score ranges than these classes. Type
                            each figure again, or go back to the defaults.
                          </p>
                        }
                        <p class="take-default-line">
                          @if (iScoreBaseSource() === 'product') {
                            <button
                              type="button"
                              class="take-default"
                              (click)="backToIScoreDefaults()"
                              i18n="@@bank_programs.eligibility.iscore.back_to_product"
                            >
                              Back to the product's tiers
                            </button>
                          } @else {
                            <button
                              type="button"
                              class="take-default"
                              (click)="backToIScoreDefaults()"
                              i18n="@@bank_programs.eligibility.iscore.back_to_classes"
                            >
                              Back to the Manage values figures
                            </button>
                          }
                        </p>
                      }
                      <app-iscore-table
                        [rows]="iScoreRows()"
                        [inherited]="iScoreInherits()"
                        (valueChange)="setIScoreFigure($event)"
                      ></app-iscore-table>
                    }
                  </div>

                  <!-- The narrowest cap of the four, and the one that beats the other three —
                       so it closes the card, continuing the broad-to-narrow order the three
                       above already read in (flat, then by income, then by applicant).

                       It used to be a field on the Calculation step with a sentence pointing
                       across the step boundary at this card's flat cap, and a second sentence
                       here pointing back. Two controls a step apart, both called a debt-burden
                       cap, is what made one setting out of two: the resolver reads the rule
                       override, then the by-applicant map, then the bands, then the flat cap,
                       and all four of those are now on one card in that order.

                       Rendered only where it can ever apply. The value is scoped to the income
                       rule — it is stored on the income assumption, not on eligibility — and the
                       resolver is handed
                       it ONLY for a surrogate-derived income — a salary the applicant states is a
                       payslip figure and gets the caps above, even on a surrogate program — so on
                       a payslip program, or a surrogate one whose method states no figure of its
                       own, the box would have no consequence. -->
                  @if (ruleCapApplies()) {
                    <div class="dbr-bands" [class.is-muted]="skipDbr">
                      <h3 class="dbr-bands-title" i18n="@@bank_programs.eligibility.dbr_rule_cap">
                        Cap for the calculation's figure
                      </h3>
                      <!-- Both halves of the scope, because either alone misleads: it wins over
                           everything on this card, AND only over a figure the calculation worked
                           out. A bank that states 45 here has not capped the applicant who brings
                           a payslip. -->
                      <p class="dbr-emp-note">
                        @if (productDbrCap(); as productCap) {
                          <!-- The product states one, so the true sentence is a different one:
                               blank does NOT fall through to this card's caps, it reads the
                               product's. Said here rather than only in the field's hint,
                               because it changes what the three controls above this one mean
                               for a surrogate-derived figure. -->
                          <ng-container i18n="@@bank_programs.eligibility.dbr_rule_cap.note_product"
                            >The product this name takes its calculation from caps that figure at
                            {{ productCap }}%. A figure here replaces it for this bank only. Either
                            way the caps above still apply to a salary the applicant
                            states.</ng-container
                          >
                        } @else if (dbrBands().length > 0 || dbrByEmploymentSet()) {
                          <ng-container
                            i18n="@@bank_programs.eligibility.dbr_rule_cap.note_narrowed"
                            >A figure here wins over every cap above, but only when the income came
                            from the Calculation step. A salary the applicant states gets the caps
                            above. Leave it empty and so does the calculation's
                            figure.</ng-container
                          >
                        } @else {
                          <ng-container i18n="@@bank_programs.eligibility.dbr_rule_cap.note_flat"
                            >A figure here wins over the cap above, but only when the income came
                            from the Calculation step. A salary the applicant states gets the cap
                            above. Leave it empty and so does the calculation's
                            figure.</ng-container
                          >
                        }
                      </p>
                      <!-- Bound by value, not by control NAME: the control belongs to the income
                           assumption group and this card element carries a form-group name of
                           "eligibility", so a control name here would resolve to
                           eligibility -> dbrCapPercentOverride and throw. Same shared field the
                           three by-applicant rows use, so the four caps are one control drawn four
                           times rather than two shapes on one card. -->
                      <app-figure-field
                        fieldId="dbrCapPercentOverride"
                        [value]="dbrOverrideValue() ?? ''"
                        (valueChange)="setDbrOverride($event)"
                        unit="%"
                        [ariaLabel]="dbrRuleCapAriaLabel"
                        [placeholder]="dbrRuleCapFallback()"
                        [placeholderNote]="dbrRuleCapFallbackNote()"
                      ></app-figure-field>
                      @if (dbrOverrideError()) {
                        <p
                          class="field-warn"
                          role="alert"
                          i18n="@@bank_programs.eligibility.dbr_rule_cap.error"
                        >
                          The cap must be greater than 0 and at most 100.
                        </p>
                      }
                    </div>
                  }
                </div>
              </section>
              <!-- Documents closes the step, and it has no validator — it can never be what
                   the step banner is talking about. The operator-notes box is gone: no quote,
                   offer or app screen read it (a stored note is kept and sent back). -->
              <section id="card-documents" class="card" formGroupName="documents">
                <header class="card-head">
                  <div>
                    <h2 class="card-title" i18n="@@bank_programs.review.group.documents">Documents</h2>
                    <p class="card-sub" i18n="@@bank_programs.form.documents.sub_v2">
                      What the customer uploads before the application is sent.
                    </p>
                  </div>
                </header>
                <div class="grid">
                  <nz-form-item class="span-2">
                    <nz-form-label nzFor="documentKeys" i18n="@@bank_programs.field.documents"
                      >Documents</nz-form-label
                    >
                    <nz-form-control [nzErrorTip]="fieldErrorTpl">
                      <nz-select
                        nzId="documentKeys"
                        formControlName="documentKeys"
                        nzMode="multiple"
                        nzPlaceHolder="Pick documents"
                        i18n-nzPlaceHolder="@@bank_programs.field.documents_placeholder"
                      >
                        @for (o of documentOptions(); track o.value) {
                          <nz-option [nzValue]="o.value" [nzLabel]="o.label"></nz-option>
                        }
                      </nz-select>
                    </nz-form-control>
                  </nz-form-item>
                  <!-- v37.6.0 — each picked document is Required (the app sends nothing until
                       it is in) or Optional (listed, marked, skippable). New picks start
                       Required: that is what every document meant before. -->
                  @if (pickedDocuments().length > 0) {
                    <ul class="span-2 doc-list">
                      @for (d of pickedDocuments(); track d.key) {
                        <li class="doc-row">
                          <span class="doc-name" [id]="'doc-' + d.key">{{ d.label }}</span>
                          <div
                            class="seg"
                            role="radiogroup"
                            [attr.aria-labelledby]="'doc-' + d.key"
                          >
                            <button
                              type="button"
                              role="radio"
                              [attr.aria-checked]="!d.optional"
                              (click)="setDocumentOptional(d.key, false)"
                              i18n="@@bank_programs.documents.required"
                            >
                              Required
                            </button>
                            <button
                              type="button"
                              role="radio"
                              [attr.aria-checked]="d.optional"
                              (click)="setDocumentOptional(d.key, true)"
                              i18n="@@bank_programs.documents.optional"
                            >
                              Optional
                            </button>
                          </div>
                        </li>
                      }
                    </ul>
                    <p
                      class="span-2 field-hint is-read"
                      i18n="@@bank_programs.documents.optional_hint"
                    >
                      The customer can send the application without an optional document. Required
                      ones must all be uploaded first.
                    </p>
                  }
                </div>
              </section>
            }

            <!-- ═══ STEP 5 — REVIEW ═════════════════════════════════════════════
               A read-back, not a form: every row is a value the admin typed, and
               every group jumps straight back to the CARD that owns it. Deliberately
               finer than the rail — a merged money step read back as one twelve-row
               list is worse to scan than two named halves. -->
            @if (currentStepId() === 'review') {
              <section class="card review">
                <header class="card-head">
                  <div>
                    <h2 class="card-title" i18n="@@bank_programs.form.review.title">Review</h2>
                    <p class="card-sub" i18n="@@bank_programs.form.review.sub">
                      Last look before this program starts producing offers. Any row can be
                      corrected in place.
                    </p>
                  </div>
                </header>

                <div class="card-body">
                  @for (g of reviewGroups(); track g.key) {
                    <div class="review-group">
                      <div class="review-group-head">
                        <h3 class="review-group-title">{{ g.title }}</h3>
                        <button type="button" class="review-edit" (click)="goTo(g.step, g.anchor)">
                          <span i18n="@@bank_programs.form.review.edit">Edit</span>
                        </button>
                      </div>
                      <dl class="review-list">
                        @for (r of g.rows; track r.label) {
                          <div class="review-row">
                            <dt>{{ r.label }}</dt>
                            <dd [class.is-empty]="!r.value">{{ r.value || emptyValueLabel }}</dd>
                          </div>
                        }
                      </dl>
                    </div>
                  }
                </div>
              </section>
            }
          </div>

          <!-- Pinned below the scrolling body, so the next action is always one
               glance away whatever the step's height. Submit stays enabled and
               REPORTS what is missing instead of going dead with no explanation. -->
          <footer class="form-footer">
            <button nz-button type="button" (click)="cancel()" [disabled]="busy()">
              <span i18n="@@bank_programs.form.cancel">Cancel</span>
            </button>
            <span class="footer-spacer"></span>
            @if (stepIndex() > 0) {
              <button nz-button type="button" (click)="prev()" [disabled]="busy()">
                <span nz-icon nzType="arrow-left" nzTheme="outline" aria-hidden="true"></span>
                <!-- "Previous", not "Back": the header link already means
                     "leave this form", and two Backs is one too many. -->
                <span i18n="@@bank_programs.form.back_step">Previous</span>
              </button>
            }
            @if (!isLastStep()) {
              <button nz-button nzType="primary" type="button" (click)="next()" [disabled]="busy()">
                <span i18n="@@bank_programs.form.next_step">Continue</span>
                <span nz-icon nzType="arrow-right" nzTheme="outline" aria-hidden="true"></span>
              </button>
            } @else {
              <button
                nz-button
                nzType="primary"
                type="button"
                (click)="submit()"
                [disabled]="busy() || enums.unavailable()"
                [nzLoading]="busy()"
              >
                @if (!busy()) {
                  <span
                    nz-icon
                    [nzType]="isEditMode() ? 'save' : 'plus'"
                    nzTheme="outline"
                    aria-hidden="true"
                  ></span>
                }
                <span>{{ isEditMode() ? saveLabel() : createLabel() }}</span>
              </button>
            }
          </footer>
        </form>
      }
    </section>
  `,
  styles: [
    `
      /* ── Debt burden card ─────────────────────────────────────────────────
         A percentage never needs half a card's width, and the toggle that
         overrides it is a decision, not a stray tick-box — so it gets a row of
         its own with the consequence spelled out under the label. */
      .dbr-grid {
        display: flex;
        flex-direction: column;
        gap: var(--space-4);
      }
      .dbr-cap {
        max-inline-size: 16rem;
        transition: opacity 160ms cubic-bezier(0.4, 0, 0.2, 1);
      }
      /* Dimmed, never disabled: the value still submits and still validates —
         the fade only says "this is not what decides the match right now". */
      .dbr-cap.is-muted {
        opacity: 0.55;
      }
      label.option-row {
        display: flex;
        align-items: flex-start;
        gap: var(--space-3);
        margin: 0;
        padding: var(--space-3) var(--space-4);
        border: 1px solid var(--border-default, var(--color-border-default));
        border-radius: var(--radius-lg);
        background: var(--bg-subtle, var(--color-surface-row-hover));
        transition:
          border-color 160ms cubic-bezier(0.4, 0, 0.2, 1),
          background-color 160ms cubic-bezier(0.4, 0, 0.2, 1);
      }
      label.option-row:hover:not(.is-locked) {
        border-color: color-mix(
          in oklab,
          var(--primary, var(--color-brand-primary)) 38%,
          var(--border-default, var(--color-border-default))
        );
      }
      /* Muted, not hidden: the row still says what it is and what unlocks it.
         The pointer is refused on the whole label because the hit area IS the
         label — a not-allowed cursor over the text and a live one over the box
         would read as two different controls. */
      label.option-row.is-locked {
        opacity: 0.55;
        cursor: not-allowed;
      }
      label.option-row:focus-within {
        border-color: var(--primary, var(--color-brand-primary));
        box-shadow: var(--focus-halo);
      }
      label.option-row.is-on {
        border-color: color-mix(
          in oklab,
          var(--primary, var(--color-brand-primary)) 55%,
          transparent
        );
        background: var(--accent-subtle, var(--color-tonal-accent-bg));
      }
      .option-text {
        display: flex;
        flex-direction: column;
        gap: 2px;
        max-inline-size: 64ch;
        white-space: normal;
      }
      .option-title {
        font-size: var(--text-sm);
        font-weight: var(--font-weight-semibold);
        color: var(--text-primary, var(--color-text-primary));
      }
      .option-hint {
        font-size: var(--text-xs);
        line-height: var(--line-height-base);
        color: var(--text-secondary, var(--color-text-secondary));
      }
      /* The band table is a second act inside the same card, so it gets a rule
         and an eyebrow rather than a card of its own — the cap and the bands are
         one decision read top to bottom. */
      .dbr-bands {
        margin-block-start: var(--space-4);
        padding-block-start: var(--space-4);
        border-block-start: 1px solid var(--border-default, var(--color-border-default));
        transition: opacity var(--motion-duration-base) var(--motion-easing-standard);
      }
      .dbr-bands.is-muted {
        opacity: 0.55;
      }
      /* Same row idiom as the band table one section up: a bordered row on the card's own
         ground, the same radius, the same focus-within edge. The two sub-sections refine
         the one cap between them, so they read as one control learned once. */
      .dbr-emp {
        list-style: none;
        display: flex;
        flex-direction: column;
        gap: var(--space-2);
        margin: var(--space-3) 0 0;
        padding: 0;
        max-inline-size: 34rem;
      }
      .dbr-emp-row {
        display: grid;
        grid-template-columns: minmax(0, 1fr) auto;
        align-items: center;
        gap: var(--space-3);
        padding: var(--space-2) var(--space-3);
        border: 1px solid var(--color-border-default);
        border-radius: var(--radius-md);
        background: var(--color-surface-default);
        transition: border-color var(--motion-duration-base) var(--motion-easing-standard);
      }
      .dbr-emp-row:focus-within {
        border-color: var(--color-border-focus);
      }
      /* The row's identity, so it carries the row the way .band__index carries a band --
         primary ink at body size, not the xs secondary micro-label it was, which put the
         name of the applicant below the name of the unit beside it. */
      .dbr-emp-label {
        font-size: var(--text-sm);
        font-weight: var(--font-semibold);
        color: var(--color-text-primary);
        cursor: pointer;
      }
      /* Matches .bands__hint exactly -- these are the two sub-sections of one card and
         their explanatory lines were set two steps apart on the ramp. */
      .dbr-emp-note {
        margin: 0;
        max-inline-size: 60ch;
        font-size: var(--text-xs);
        color: var(--color-text-secondary);
        line-height: var(--line-height-base);
      }
      /* The two verbs on the I-Score row -- take a copy, or give the table back. A text
         button, matching the rule editor's own .take-default exactly, because it is the
         same affordance: an offer beside a figure, not an action on the card. */
      .take-default-line {
        margin: 0 0 var(--space-2);
      }
      /* Whose caps (v37.8.0): one line of where the figures come from and the one verb that
         changes it, above the figures it is about. */
      .dbr-source {
        display: flex;
        flex-direction: column;
        gap: var(--space-1);
        margin-block-end: var(--space-4);
        padding: var(--space-3) var(--space-4);
        border-radius: var(--radius-md);
        background: var(--color-surface-row-hover);
        max-inline-size: 46rem;
      }
      .dbr-source .take-default-line {
        margin: 0;
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: var(--space-2);
      }
      .dbr-source-sep {
        color: var(--color-text-tertiary);
      }
      .dbr-mirror {
        transition: opacity var(--motion-duration-base) var(--motion-easing-standard);
      }
      .dbr-mirror.is-muted {
        opacity: 0.55;
      }
      .take-default {
        border: 0;
        background: none;
        padding: 0;
        font: inherit;
        font-size: var(--text-xs);
        color: var(--color-brand-primary);
        text-decoration: underline;
        text-underline-offset: 2px;
        cursor: pointer;
      }
      .take-default:hover {
        color: var(--color-tonal-accent);
      }
      .take-default:active {
        color: var(--color-brand-primary);
      }
      /* Replaced, never removed: the halo alone measures 1.24:1 in light mode, which is
         under SC 1.4.11's 3:1 for a non-text indicator. */
      .take-default:focus-visible {
        outline: var(--focus-ring-width) solid var(--focus-ring-color);
        outline-offset: 2px;
        border-radius: var(--radius-sm);
      }
      /* A pointer target can be 20px of underlined text; a thumb cannot. */
      @media (hover: none) {
        .take-default {
          min-block-size: 44px;
          display: inline-flex;
          align-items: center;
        }
      }

      /* Same ramp and the same ink as .band-label. It was tertiary, which measures
         3.83:1 against the filled card it sits on — under AA at 12px, and this is the
         only thing naming the two tables under it. */
      .dbr-bands-title {
        /* Tight to the sentence it names (one group), while the sentence sits a step
           further from the control it introduces. */
        margin: 0 0 var(--space-2);
        font-size: var(--text-xs);
        font-weight: var(--font-semibold);
        letter-spacing: var(--tracking-wide);
        text-transform: uppercase;
        color: var(--color-text-secondary);
      }
      @media (prefers-reduced-motion: reduce) {
        .dbr-cap,
        .dbr-bands,
        .dbr-emp-row,
        label.option-row {
          transition: none;
        }
      }

      /* THE INHERITED DURATION — a statement with a verb, not a disabled pair of inputs.
         Rendering it as greyed-out boxes would say "left to fill in" about the one state
         that is a live decision, and a disabled control also drops out of the group's
         validity, so the step would report itself complete with two empty required fields. */
      .tenor-inherited {
        display: flex;
        flex-direction: column;
        align-items: flex-start;
        gap: var(--space-2);
      }

      /* Two verbs on one row, wrapping rather than shrinking: they are peers of different
         weights — one takes a copy to edit, one declines the whole card — and a link beside a
         button is what says that without a second heading. */
      /* The plan card: the product screen's table, with whose figures they are said above it. */
      .plan-card {
        display: flex;
        flex-direction: column;
        gap: var(--space-2);
        min-inline-size: 0;
      }
      .plan-card .tag {
        padding: 2px var(--space-2);
        border-radius: var(--radius-sm);
        background: var(--color-surface-muted);
        font-size: var(--text-xs);
        font-weight: var(--font-medium);
        color: var(--color-text-secondary);
      }

      /* The second question under the product picker: which of its names. */
      .filed-under-label {
        display: block;
        margin-block: var(--space-3) var(--space-1);
        font-size: var(--text-sm);
        color: var(--color-text-secondary);
      }

      .plans-verbs {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: var(--space-2);
      }

      .tenor-inherited-value {
        display: flex;
        flex-wrap: wrap;
        align-items: baseline;
        gap: var(--space-2);
        margin: 0;
      }

      .tenor-months {
        font-size: var(--text-lg);
        font-weight: var(--font-semibold);
        color: var(--color-text-primary);
      }

      /* The chip says WHOSE months these are. Primary ink on a muted ground rather than
         accent-on-accent: the pair above is the figure, and a coloured chip beside it would
         compete with the thing it is labelling. */
      .tenor-inherited .tag {
        padding: 2px var(--space-2);
        border-radius: var(--radius-sm);
        background: var(--color-surface-muted);
        font-size: var(--text-xs);
        font-weight: var(--font-medium);
        color: var(--color-text-secondary);
      }

      /* SECONDARY, not tertiary: it states that editing the product moves this program,
         which is the sentence an operator has to read. Tertiary measures 3.83:1 here. */
      .tenor-inherited-note {
        margin: 0;
        max-inline-size: 60ch;
        font-size: var(--text-sm);
        line-height: var(--line-height-base);
        color: var(--color-text-secondary);
      }

      /* Logical properties only — never margin-left (A19). */
      .tenor-back {
        margin-block-start: var(--space-2);
        padding-inline: 0;
      }

      .field-hint {
        margin: var(--space-1) 0 0;
        font-size: var(--text-xs);
        line-height: var(--line-height-base);
        color: var(--color-text-tertiary);
      }

      /* A hint that states a CONSEQUENCE rather than an aside — "the customer puts in the
         rest, 40% down" is the other half of the number being typed. Tertiary ink measures
         3.83:1 on this ground in light mode (v23.1.0), which is under AA for a line meant to
         be read; secondary is 5.29:1. */
      .field-hint.is-read {
        color: var(--color-text-secondary);
      }

      /* v37.6.0 — the picked documents, one row each with its Required / Optional switch. */
      .doc-list {
        list-style: none;
        margin: 0;
        padding: 0;
        border: 1px solid var(--color-border-default);
        border-radius: var(--radius-md);
      }
      .doc-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        flex-wrap: wrap;
        gap: var(--space-2) var(--space-3);
        padding: var(--space-2) var(--space-3);
      }
      .doc-row + .doc-row {
        border-block-start: 1px solid var(--color-border-default);
      }
      .doc-name {
        min-inline-size: 0;
        overflow-wrap: anywhere;
        color: var(--color-text-primary);
      }
      .seg {
        display: inline-flex;
        flex-shrink: 0;
        border: 1px solid var(--color-border-default);
        border-radius: var(--radius-md);
        overflow: hidden;
      }
      .seg button {
        border: 0;
        background: var(--color-surface-default);
        padding: var(--space-1) var(--space-3);
        cursor: pointer;
        font: inherit;
        font-size: var(--text-sm);
        color: var(--color-text-primary);
      }
      .seg button + button {
        border-inline-start: 1px solid var(--color-border-default);
      }
      .seg button[aria-checked='true'] {
        background: var(--color-brand-primary);
        color: var(--color-text-on-brand);
        font-weight: var(--font-weight-semibold);
      }
      .seg button:focus-visible {
        outline: 2px solid var(--focus-ring-color);
        outline-offset: -2px;
      }

      /* The cover control sits BELOW the fee grid rather than inside it: it is a table, not
         a percent box, and a full-width row in a two-column grid reads as a field that
         overflowed. Logical properties throughout (A19). */
      .fees-cover {
        margin-block-start: var(--space-4);
        padding-block-start: var(--space-4);
        border-block-start: 1px solid var(--border-default, var(--color-border-default));
        display: flex;
        flex-direction: column;
        gap: var(--space-2);
      }

      /* Not an nz-form error: the verdict comes from a signal, so nzErrorTip
         never fires for it. Styled to read at the same weight as one.

         The amber is a DOT, not the ink. Coloured warning on this text measured
         2.89:1 on the card ground in light mode (8.71:1 in dark, which is why a light-only
         failure survives a dark-mode review) — under AA, on the one sentence that says what
         is wrong. Primary ink carries the words and the warning-dot token carries the state,
         the same trade the .tag.warn chips already make, and the token exists for it. */
      .field-warn {
        display: flex;
        align-items: baseline;
        gap: var(--space-2);
        margin: var(--space-1) 0 0;
        font-size: var(--text-xs);
        line-height: var(--line-height-base);
        color: var(--color-text-primary);
      }
      .field-warn::before {
        content: '';
        flex: none;
        inline-size: 0.375rem;
        block-size: 0.375rem;
        /* Nudged off the baseline onto the x-height, where a round mark reads as level
           with the text rather than sitting under it. */
        transform: translateY(-0.15em);
        border-radius: 50%;
        background: var(--color-warning-dot);
      }

      /* Visually hidden but still focusable and still a real form control. Declared
         here because this component had none: the choice cards this block replaced
         set class="sr-only" on their radio and nothing defined it, so the native
         input rendered VISIBLE beside the faux dot — two radio affordances per
         card. The pills below use the same pattern and would inherit that. */
      .sr-only {
        position: absolute;
        inline-size: 1px;
        block-size: 1px;
        margin: -1px;
        padding: 0;
        overflow: hidden;
        clip-path: inset(50%);
        white-space: nowrap;
        border: 0;
      }

      /* Lifts the basis filter on the name picker. Quiet: the filtered view is the
         right one nearly always, and this is the exception. */
      .link-btn {
        align-self: flex-start;
        margin-block-start: var(--space-1);
        padding: 0;
        border: 0;
        background: transparent;
        font: inherit;
        font-size: var(--text-xs);
        font-weight: var(--font-weight-semibold);
        color: var(--color-brand-primary);
        cursor: pointer;
        text-align: start;
      }
      .link-btn:hover {
        text-decoration: underline;
      }
      .link-btn:focus-visible {
        outline: 2px solid var(--color-brand-primary);
        outline-offset: 2px;
        border-radius: var(--radius-sm);
      }

      /* --- The Calculation step: one card of two bands ------------------------ */
      /* No rule of its own, and that is the point: this section is a plain .card now,
         laid out exactly like Eligibility and Debt burden, and every declaration it used
         to carry either restated .card verbatim or lost to it in the cascade. What went
         with them: a hairline under the head, which never rendered anyway (it named
         --color-border-subtle, which this theme does not define, so the shorthand was
         invalid at computed-value time), and the head's two-up row. */
      .income-lede {
        margin: var(--space-1) 0 0;
        max-inline-size: 68ch;
        font-size: var(--text-sm);
        line-height: 1.55;
        color: var(--color-text-secondary);
      }

      /*
       * ONE BAND PER DECISION, one label each, separated by a hairline.
       *
       * The three used to be a bordered section, a bare block and a bordered elevated
       * card — three treatments for three peers, which is why the step read as a list of
       * unrelated things rather than as one answer in three parts.
       */
      .income-band + .income-band {
        margin-block-start: var(--space-2);
        padding-block-start: var(--space-4);
        border-block-start: 1px solid var(--color-border-default);
      }
      /* SECONDARY, never tertiary: tertiary is #8C7E75, which measures 3.54:1 on this
         card and 3.83:1 on the filled one below — both under AA, and these labels are
         what the operator navigates the step by. */
      .band-label {
        margin: 0 0 var(--space-3);
        font-size: var(--text-xs);
        font-weight: var(--font-semibold);
        letter-spacing: var(--tracking-wide);
        text-transform: uppercase;
        color: var(--color-text-secondary);
      }
      .income-lede strong {
        font-weight: 650;
        color: var(--color-text-primary);
      }
      .income-catalog-link {
        display: inline-block;
        margin-block-start: var(--space-2);
        font-size: var(--text-sm);
      }
      .income-loading,
      .income-blocked {
        margin: 0;
        font-size: 0.8125rem;
        line-height: 1.55;
        color: var(--color-text-secondary);
      }
      /* The one state that stops the step. Warning ink and an accent spine, not an error
         card: nothing is broken, a decision is simply missing one screen away. */
      .income-blocked {
        display: flex;
        align-items: flex-start;
        gap: var(--space-2);
        padding: var(--space-3);
        border-radius: var(--radius-md);
        border-inline-start: var(--rule-width-accent) solid var(--ant-warning-color);
        background: var(--color-surface-elevated);
        color: var(--color-text-primary);
      }
      .income-blocked [nz-icon] {
        flex: none;
        margin-block-start: 0.15em;
        color: var(--ant-warning-color);
      }
      /* The amount fields wait for the method — same construction as the blocked notice
         (accent spine, inset surface), with the action inline. Ink at primary; the state is
         carried by the spine, because warning ink on its own wash measures 2.53:1. */
      .amount-locked {
        display: flex;
        flex-wrap: wrap;
        align-items: baseline;
        gap: var(--space-2);
        margin: 0 0 var(--space-4);
        padding: var(--space-3);
        border-radius: var(--radius-md);
        border-inline-start: var(--rule-width-accent) solid var(--ant-warning-color);
        background: var(--color-surface-elevated);
        color: var(--color-text-primary);
        font-size: 0.8125rem;
        line-height: 1.55;
      }
      .amount-locked-cta {
        padding: 0;
        border: 0;
        background: none;
        color: var(--primary);
        font: inherit;
        font-weight: var(--font-semibold);
        text-decoration: underline;
        text-underline-offset: 0.15em;
        cursor: pointer;
      }
      .amount-locked-cta:hover {
        color: var(--primary-visible);
      }
      .amount-locked-cta:focus-visible {
        outline: var(--focus-ring-width) solid var(--focus-ring-color);
        outline-offset: var(--focus-ring-offset);
        border-radius: var(--radius-sm);
      }
      /* ── Where the numbers came from ─────────────────────────────────────
         A LABEL on the grid below, not a container around it. The editor draws its own
         borders and the header above draws a rule, so a third box here would be the
         hierarchy failure the block comment at the top of this step warns about.

         Same construction as the blocked notice above — inset surface, accent spine,
         medallion — because it does the same job: state a condition about what follows.
         The spine hue is the whole signal, so it is the only thing that moves between the
         two states: azure while the figures are the catalog's, bronze once they are this
         bank's. Bronze rather than a warning amber, because owning your own numbers is
         not a problem — it is the second brand hue doing what it is for. */
      .income-source {
        --source-accent: var(--color-brand-primary);
        position: relative;
        display: flex;
        align-items: flex-start;
        gap: var(--space-2-5);
        margin: 0 0 var(--space-4);
        padding: var(--space-3);
        overflow: hidden;
        border-radius: var(--radius-md);
        border-inline-start: var(--rule-width-accent) solid var(--source-accent);
        background: var(--color-surface-elevated);
        transition: border-color var(--motion-duration-base) var(--motion-easing-standard);
      }
      .income-source.is-own {
        --source-accent: var(--color-tonal-accent);
      }
      /* The catalog has nothing to inherit — a state to act on, not a fault in this form,
         so it is a warning accent and a wash rather than an error. */
      .income-source.is-empty {
        --source-accent: var(--color-warning);
        background: color-mix(in srgb, var(--color-warning) 12%, var(--color-surface-elevated));
      }
      /* Sized off the type, not a fixed pixel box, so it stays centred on the first line
         at every text scale. */
      .income-source-medallion {
        flex: none;
        display: grid;
        place-items: center;
        inline-size: 1.75em;
        block-size: 1.75em;
        border-radius: var(--radius-sm);
        background: color-mix(in srgb, var(--source-accent) 12%, transparent);
        color: var(--source-accent);
        font-size: 0.8125rem;
        transition:
          background-color var(--motion-duration-base) var(--motion-easing-standard),
          color var(--motion-duration-base) var(--motion-easing-standard);
      }
      /* The measure, not the bar, is what caps: the strip is full-bleed like every other
         status line on the step, and the sentence stops at a readable length so the action
         that follows it sits beside the words rather than a screen-width away. Before the
         card lost its 17rem label rail there was no room for that gap to open; at full
         width there is 700px of it. */
      .income-source-body {
        flex: 0 1 auto;
        min-inline-size: 0;
        max-inline-size: 78ch;
      }
      .income-source-line {
        display: block;
        max-inline-size: 68ch;
        font-size: 0.8125rem;
        line-height: 1.55;
        color: var(--color-text-secondary);
      }
      /* Quiet by construction: it undoes work, so it must not compete with the grid it
         sits above. Underline on hover rather than a filled button — the same treatment
         the name-picker's escape hatch uses two steps back. */
      /* WHAT THE FILL DID. Below the source strip and separate from it: the strip says
         whose numbers these are, which is a standing fact; this says what changed just now,
         which is a one-off. Secondary ink, because it is a sentence that has to be read and
         tertiary measures 3.83:1 on this ground in light mode. */
      .income-filled {
        display: flex;
        flex-wrap: wrap;
        align-items: baseline;
        gap: var(--space-2);
        margin: var(--space-2) 0 0;
        font-size: var(--text-xs);
        color: var(--color-text-secondary);
        animation: income-filled-in var(--motion-duration-base) var(--motion-easing-standard);
      }
      .income-filled-undo {
        padding: 0;
        border: 0;
        background: none;
        font: inherit;
        font-size: var(--text-xs);
        color: var(--color-brand-primary);
        text-decoration: underline;
        text-underline-offset: 2px;
        cursor: pointer;
      }
      .income-filled-undo:hover {
        color: var(--color-tonal-accent);
      }
      .income-filled-undo:focus-visible {
        outline: var(--focus-ring-width) solid var(--focus-ring-color);
        outline-offset: 2px;
        border-radius: var(--radius-sm);
      }
      @media (hover: none) {
        .income-filled-undo {
          min-block-size: 44px;
          display: inline-flex;
          align-items: center;
        }
      }
      /* Entry only, ease-out, no bounce. */
      @keyframes income-filled-in {
        from {
          opacity: 0;
          transform: translateY(-2px);
        }
        to {
          opacity: 1;
          transform: none;
        }
      }
      @media (prefers-reduced-motion: reduce) {
        .income-filled {
          animation: none;
        }
      }

      /* Directly after the sentence — it was pushed to the end edge by the body's
         flex-grow, which reads as an unrelated control once the row is 1000px wide. */
      .income-source-reset {
        margin-inline-start: var(--space-4);
        flex: none;
        align-self: center;
        padding: 0;
        border: 0;
        background: transparent;
        font: inherit;
        font-size: 0.75rem;
        font-weight: var(--font-weight-semibold);
        color: var(--color-tonal-accent);
        cursor: pointer;
        white-space: nowrap;
      }
      .income-source-reset:hover {
        text-decoration: underline;
      }
      .income-source-reset:focus-visible {
        outline: var(--focus-ring-width) solid var(--source-accent);
        outline-offset: var(--focus-ring-offset);
        border-radius: var(--radius-sm);
      }
      /* The detach beat. One sweep along the spine, once, the moment a program stops
         following the catalog — because that is a consequential and quiet change, and a
         toast for something the operator is mid-typing would be worse than nothing.
         Transform and opacity only; the element itself never moves. */
      .income-source.just-detached::after {
        content: '';
        position: absolute;
        inset-block: 0;
        inset-inline-start: 0;
        inline-size: 40%;
        pointer-events: none;
        background: linear-gradient(
          to inline-end,
          transparent,
          color-mix(in srgb, var(--source-accent) 14%, transparent),
          transparent
        );
        animation: source-sweep 620ms var(--motion-easing-standard) 1;
      }
      /* The sweep is the one piece of motion here that MOVES. Killed outright rather
         than shortened: its whole job is to draw the eye across, and a 0.01ms version is
         a flash, which is worse for exactly the users this query is for. The colour
         transitions stay — they carry the state, not the movement. */
      @media (prefers-reduced-motion: reduce) {
        .income-source {
          transition: none;
        }
        .income-source-medallion {
          transition: none;
        }
        .income-source.just-detached::after {
          animation: none;
          content: none;
        }
      }
      @keyframes source-sweep {
        from {
          transform: translateX(-100%);
          opacity: 0;
        }
        40% {
          opacity: 1;
        }
        to {
          transform: translateX(350%);
          opacity: 0;
        }
      }
      @supports selector(:has(*)) {
      }

      /* ── App-frame layout ────────────────────────────────────────
         The page grows to its content and lets the SHELL scroll it
         (<main class="content"> in app.component owns overflow-y). It used to
         pin itself to the scrollport and hand its overflow to an inner band,
         which squeezed the step body into whatever height the step rail and the
         action bar left over — about 400px on a laptop — so a six-field step
         grew a scrollbar inside the white card while the window itself had
         none. One scrollbar, on the window, is the honest one.
         padding-block is 0 because .content already spends --space-6 top and
         bottom; the page was paying it twice, for 128px of dead vertical room.
         box-sizing is set here because this app has no global border-box
         reset — without it the inline padding would push the host past the
         scrollport and hand the shell a horizontal scrollbar. */
      :host {
        box-sizing: border-box;
        display: block;
        padding-block: 0;
        padding-inline: var(--space-6);
        max-width: var(--content-max-width);
        margin-inline: auto;
      }
      .page {
        display: flex;
        flex-direction: column;
      }
      .page-header {
        display: flex;
        flex-direction: column;
        gap: var(--space-2);
        margin-block-end: var(--space-4);
      }
      .header-row {
        display: flex;
        flex-wrap: wrap;
        align-items: flex-start;
        justify-content: space-between;
        gap: var(--space-3) var(--space-5);
      }
      .title-block {
        flex: 1 1 340px;
      }
      .back-link {
        display: inline-flex;
        align-items: center;
        gap: var(--space-1);
        color: var(--text-secondary, var(--color-text-secondary));
        text-decoration: none;
        font-size: var(--text-sm);
        width: max-content;
      }
      .back-link:hover {
        color: var(--primary, var(--color-brand-primary));
      }
      .title-block {
        display: flex;
        flex-direction: column;
        gap: var(--space-1);
      }
      .page-title {
        font-size: var(--text-2xl);
        font-weight: 700;
        margin: 0;
        color: var(--text-primary, var(--color-text-primary));
        letter-spacing: -0.01em;
      }
      .page-subtitle {
        margin: 0;
        font-size: var(--text-md);
        max-width: 72ch;
        color: var(--text-secondary, var(--color-text-secondary));
      }
      .form-body {
        display: flex;
        flex-direction: column;
        gap: var(--space-4);
      }
      /* The step body. Named for what it is — a stack of step cards — since it
         stopped owning a scrollport: the window scrolls it now. The inline
         padding + matching negative margin let focus halos and card shadows
         breathe instead of being clipped at the column edge. */
      .step-stack {
        display: flex;
        flex-direction: column;
        /* Sections are distinct decisions, fields inside one are not — so the
           gap BETWEEN cards has to beat the gap between the rows inside them,
           or the step reads as one undifferentiated wall. */
        gap: var(--space-5);
        padding-block: var(--space-2);
        padding-inline: var(--space-2);
        margin-inline: calc(var(--space-2) * -1);
      }

      /* ── Given chips (bank + loan type) ─────────────────────────────
         One shell for both so the row reads as a single band of decisions
         already made, not two unrelated badges. Colour lives in the avatar
         only — tinting the whole pill made the bank look like the selected
         item in a set of two, which it is not. */
      .bank-chip {
        display: inline-flex;
        align-items: center;
        gap: var(--space-2);
        padding: 4px var(--space-3) 4px 4px;
        background: var(--bg-surface, var(--color-surface-default));
        border: 1px solid var(--border-default, var(--color-border-default));
        border-radius: var(--radius-pill);
        align-self: flex-start;
      }
      .bank-chip-avatar {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        inline-size: 28px;
        block-size: 28px;
        border-radius: 50%;
        background: var(--primary, var(--color-brand-primary));
        color: var(--text-on-primary, var(--color-text-on-brand));
        font-size: 12px;
        font-weight: 700;
        letter-spacing: 0.02em;
      }
      .bank-chip-body {
        display: flex;
        flex-direction: column;
        gap: 2px;
      }
      .bank-chip-eyebrow {
        font-size: 10px;
        font-weight: 700;
        letter-spacing: 0.09em;
        text-transform: uppercase;
        color: var(--text-tertiary, var(--color-text-tertiary));
        line-height: 1;
      }
      .bank-chip-name {
        font-size: 13px;
        font-weight: 700;
        line-height: 1.25;
        color: var(--text-primary, var(--color-text-primary));
      }
      /* ── Context row: decisions made BEFORE this form (bank + loan type) ──
         Same chip shell so they read as one band of givens. The loan-type chip
         carries no action: it is a fact, and the only affordance would be a
         picker this step deliberately does not offer. */
      .context-row {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: var(--space-2);
        padding-block-start: var(--space-1);
      }
      .cat-chip-avatar {
        background: color-mix(in srgb, var(--cat) 13%, transparent);
        color: var(--cat);
        font-size: 14px;
      }

      /* Create with no loan type: a dead end unless we say where the choice is
         made, so the notice names the destination instead of just refusing. */
      .ctx-missing {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: var(--space-2);
        padding: var(--space-3) var(--space-4);
        border-radius: var(--radius-lg);
        background: var(--color-warning-bg, var(--accent-subtle, var(--color-tonal-accent-bg)));
        border: 1px solid
          color-mix(in srgb, var(--color-warning, var(--color-brand-primary)) 28%, transparent);
        color: var(--text-primary, var(--color-text-primary));
        font-size: var(--text-sm);
      }
      .ctx-missing a {
        font-weight: 600;
        color: var(--primary, var(--color-brand-primary));
        text-decoration: underline;
        text-underline-offset: 3px;
        border-radius: var(--radius-sm);
      }
      .ctx-missing a:focus-visible {
        outline: 2px solid var(--primary, var(--color-brand-primary));
        outline-offset: 2px;
      }
      .footer-spacer {
        flex: 1 1 auto;
      }

      .card {
        background: var(--bg-surface, var(--color-surface-default));
        border: 1px solid var(--border-default, var(--color-border-default));
        border-radius: var(--radius-lg);
        padding: var(--space-6);
        display: flex;
        flex-direction: column;
        gap: var(--space-4);
      }
      /* A step whose whole body is already a set of surfaces does not need a surface
         behind it — that is a card holding cards, and the middle one carries no
         information. The geometry stays; only the fill, the border and the inline
         padding go, so the tiles sit on the page and the step reads as one question
         with two answers. */
      .card.is-bare {
        background: transparent;
        border-color: transparent;
        padding-inline: 0;
        padding-block: var(--space-1);
      }
      .card-head {
        display: flex;
        align-items: flex-start;
        gap: var(--space-3);
        margin-block-end: var(--space-1);
      }
      .card-icon {
        font-size: 22px;
        color: var(--accent, var(--color-tonal-accent));
        flex-shrink: 0;
      }
      .card-title {
        font-size: var(--text-lg);
        font-weight: 700;
        margin: 0 0 var(--space-1);
        color: var(--text-primary, var(--color-text-primary));
        letter-spacing: -0.005em;
      }
      .card-sub {
        font-size: var(--text-sm);
        margin: 0;
        max-width: 72ch;
        color: var(--text-secondary, var(--color-text-secondary));
      }

      /* ── Section shape: head over controls, at every width ────────────────
         This used to be a 17rem label rail from 1024 up, with every control in
         the column beside it. What that bought on a short card — a scannable
         left edge of section names — it lost several times over on a tall one:
         the Calculation step runs past 2000px, so the rail held four lines and
         then two thousand pixels of nothing, while the controls were squeezed
         into two thirds of a screen that had room for four columns of fields.
         A title is not worth a third of the page. It sits above the fields now,
         the fields take the full width, and the same shape holds at every
         breakpoint instead of switching at 1024. */
      /* A card whose controls are more than one block wraps them here, so the whole
         body scrolls as one column with one gap. It was load-bearing under the old
         label rail, where an unwrapped second block claimed its own grid row and
         landed a paragraph below the control it belongs to; it is now simply the
         card's body rhythm, and every card that uses it keeps it. */
      .card-body {
        display: flex;
        flex-direction: column;
        gap: var(--space-4);
      }

      /* Columns are FLUID and floor-bounded, and the count is the width's to
         decide: auto-fill at a 15rem floor lays four fields across the card
         a full-width step now has, two at tablet and one on a phone, with no
         breakpoint of its own. It replaced a fixed two columns of 20rem, which
         under the old rail meant a form 40rem wide inside a 78rem card — the
         four age/income/tenure fields stacked into two rows with half the page
         empty beside them. The floor is what keeps a pair readable as a pair.

         .span-2 is 1 / -1 and NOT span 2: it has always meant "the full
         row", which is only the same thing while there are exactly two columns.
         With the count now decided by the viewport, span 2 would silently
         become half a row on a wide screen — a multi-select for accepted
         employment types sharing a line with the next control. */
      .grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(min(15rem, 100%), 1fr));
        column-gap: var(--space-5);
        row-gap: var(--space-4);
        align-items: start;
      }
      .grid > * {
        align-self: start;
        min-block-size: 0;
      }
      .grid .span-2 {
        grid-column: 1 / -1;
      }

      /* ── Numeric fields ───────────────────────────────────────────────────
         Field width is a claim about the value. A rate is never longer than
         "26.5500" and a term never longer than "600", so boxes sized for a
         program name read as a different kind of question than they are.
         Tabular figures keep a column of amounts comparable digit-by-digit,
         which is the whole reason these numbers are here. */
      .money-group {
        max-inline-size: 20rem;
      }
      .rate-group {
        max-inline-size: 11rem;
      }
      nz-input-number.num-field {
        inline-size: 9rem;
      }
      :host ::ng-deep .money-group input.ant-input,
      :host ::ng-deep .rate-group input.ant-input {
        font-variant-numeric: tabular-nums lining-nums;
        font-feature-settings: var(--font-feature-tabular);
        letter-spacing: 0.01em;
      }
      /* The unit trails the number it belongs to — "50,000 EGP", the order it
         is read and spoken. Logical start, never left: in Arabic the addon
         flips to the other edge and the digits have to follow it. */
      :host ::ng-deep .money-group input.ant-input,
      :host ::ng-deep .rate-group input.ant-input {
        text-align: start;
      }
      :host ::ng-deep .num-field .ant-input-number-input {
        font-variant-numeric: tabular-nums lining-nums;
        font-feature-settings: var(--font-feature-tabular);
      }
      /* The addon is a unit, not a value: muted chip, never competing with the
         number it labels. */
      :host ::ng-deep .money-group .ant-input-group-addon,
      :host ::ng-deep .rate-group .ant-input-group-addon {
        background: var(--bg-muted, var(--color-surface-muted));
        color: var(--text-secondary, var(--color-text-secondary));
        font-size: var(--text-xs);
        font-weight: var(--font-weight-semibold);
        letter-spacing: 0.04em;
        text-transform: uppercase;
        border-color: var(--border-default, var(--color-border-default));
        min-inline-size: 56px;
        text-align: center;
      }
      :host ::ng-deep .rate-group .ant-input-group-addon {
        min-inline-size: 44px;
      }

      /* Cross-field tenor error (max < min), shown under the Maximum input. */
      .field-error {
        display: block;
        margin-block-start: var(--space-1);
        font-size: var(--text-xs);
        font-weight: var(--font-weight-medium);
        color: var(--color-error);
      }

      .form-footer {
        display: flex;
        align-items: center;
        justify-content: flex-end;
        gap: var(--space-3);
        border: none;
        border-block-start: 1px solid var(--border-default, var(--color-border-default));
      }
      .manual-error {
        margin-block-start: 4px;
        font-size: 12px;
        color: var(--error, var(--color-error));
        line-height: 1.4;
      }
      .unavailable {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        padding: var(--space-10);
        gap: var(--space-3);
        text-align: center;
        background: var(--bg-surface, var(--color-surface-default));
        border: 1px solid var(--border-default, var(--color-border-default));
        border-radius: var(--radius-lg);
      }
      .unavailable-icon {
        font-size: 56px;
        width: 56px;
        height: 56px;
        color: var(--text-tertiary, var(--color-text-tertiary));
      }
      .unavailable-text {
        margin: 0;
        font-size: var(--text-md);
        color: var(--text-primary, var(--color-text-primary));
      }

      /* Tiered-rate band editor */
      .bands {
        display: flex;
        flex-direction: column;
        gap: var(--space-3);
      }
      .bands-empty {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: var(--space-4);
        margin: 0;
        padding: var(--space-4);
        border: 1px dashed var(--border-default, var(--color-border-default));
        border-radius: var(--radius-lg);
        background: var(--bg-subtle, var(--color-surface-row-hover));
      }
      .bands-empty-text {
        margin: 0;
        max-inline-size: 46ch;
        font-size: var(--text-sm);
        color: var(--text-secondary, var(--color-text-secondary));
      }
      .bands-head {
        display: grid;
        grid-template-columns: minmax(0, 26rem) minmax(0, 11rem) 44px;
        justify-content: start;
        gap: var(--space-3);
        padding-inline: var(--space-1);
        font-size: var(--text-xs);
        font-weight: 600;
        letter-spacing: 0.02em;
        text-transform: uppercase;
        color: var(--text-tertiary, var(--color-text-tertiary));
      }
      /* Mirrors .band-range so "From"/"To" sit over the boxes they name. */
      .bands-head-range {
        display: inline-flex;
        align-items: center;
        gap: var(--space-2);
      }
      .bands-head-range > span:first-child,
      .bands-head-range > span:last-child {
        inline-size: 10.5rem;
      }
      .band-row {
        display: grid;
        grid-template-columns: minmax(0, 26rem) minmax(0, 11rem) 44px;
        justify-content: start;
        gap: var(--space-3);
        align-items: start;
      }
      /* from → to reads as one range, so the boundary being typed is the boundary
         whose effect is visible. */
      .band-range {
        display: flex;
        align-items: flex-start;
        gap: var(--space-2);
        min-inline-size: 0;
      }
      /* The two edge boxes hold their width so the arrow, the open end and the
         unit stay on one vertical line all the way down the table. */
      .band-range > .band-cell,
      .band-range > .band-edge {
        flex: 0 0 auto;
      }
      .band-edge {
        inline-size: 10.5rem;
        font-variant-numeric: tabular-nums;
      }
      .band-arrow {
        display: inline-flex;
        align-items: center;
        block-size: 44px;
        color: var(--text-tertiary, var(--color-text-tertiary));
      }
      /* The arrow points from the lower edge to the upper one, which is the
         reading direction — it must flip in Arabic, and no logical property can
         do that to a glyph. */
      :host-context([dir='rtl']) .band-arrow {
        transform: scaleX(-1);
      }
      .band-unit {
        display: inline-flex;
        align-items: center;
        block-size: 44px;
        font-size: var(--text-xs);
        color: var(--text-tertiary, var(--color-text-tertiary));
      }
      /* The open end. Sized like an edge box so the arrow stays on one vertical
         line down the table instead of stepping in and out. */
      .band-open {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        inline-size: 10.5rem;
        block-size: 44px;
        font-size: var(--text-sm);
        color: var(--text-tertiary, var(--color-text-tertiary));
      }
      .bands-hint {
        margin: 0;
        font-size: var(--text-xs);
        color: var(--text-tertiary, var(--color-text-tertiary));
      }
      .bands-error {
        margin: 0;
        font-size: var(--text-xs);
        color: var(--danger, #b42318);
      }
      /* Bands below the first floor fall through to the flat rate above — a
         legal configuration, so this informs rather than blocks. */
      .bands-note {
        display: flex;
        align-items: flex-start;
        gap: var(--space-2);
        margin: 0;
        padding: var(--space-2) var(--space-3);
        border-radius: var(--radius-md, 8px);
        font-size: var(--text-xs);
        color: var(--text-secondary, var(--color-text-secondary));
        background: var(--color-warning-bg, var(--bg-subtle));
      }
      .bands-note [nz-icon] {
        color: var(--color-warning);
      }
      .band-cell {
        margin: 0;
      }
      .band-remove {
        inline-size: 44px;
        block-size: 44px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        border: 1px solid var(--border-default, var(--color-border-default));
        border-radius: var(--radius-md, 8px);
        background: var(--bg-surface, var(--color-surface-default));
        color: var(--text-tertiary, var(--color-text-tertiary));
        cursor: pointer;
        transition:
          color 160ms cubic-bezier(0.4, 0, 0.2, 1),
          border-color 160ms cubic-bezier(0.4, 0, 0.2, 1),
          background-color 160ms cubic-bezier(0.4, 0, 0.2, 1);
      }
      .band-remove:hover {
        color: var(--danger, #b42318);
        border-color: color-mix(in oklab, var(--danger, #b42318) 50%, var(--border-default));
        background: color-mix(in oklab, var(--danger, #b42318) 7%, var(--bg-surface));
      }
      .band-remove:focus-visible {
        outline: none;
        border-color: var(--danger, #b42318);
        box-shadow: var(--focus-halo);
      }
      .bands-add {
        align-self: flex-start;
      }
      @media (max-width: 720px) {
        .bands-head {
          display: none;
        }
        /* Range on its own line: two money boxes and a rate do not fit one row.
           A band now spans two lines, so a hairline says where one band ends —
           otherwise it is guesswork which rate belongs to which range. */
        .band-row {
          grid-template-columns: minmax(0, 1fr) 44px;
          row-gap: var(--space-2);
          padding-block-end: var(--space-3);
          border-block-end: 1px dashed var(--border-default, var(--color-border-default));
        }
        .band-row:last-of-type {
          padding-block-end: 0;
          border-block-end: 0;
        }
        /* Wrap rather than squeeze: a clipped "350,0" is worse than a second line. */
        .band-range {
          grid-column: 1 / -1;
          flex-wrap: wrap;
        }
        .band-range > .band-cell,
        .band-range > .band-edge,
        .band-open {
          flex: 1 1 8rem;
          min-inline-size: 0;
          inline-size: auto;
        }
        .band-cell .band-edge {
          inline-size: 100%;
        }
      }

      /* ── Wizard: rail block + issue banner ──────────────────────── */
      /* The rail and the issue banner sit together as ONE block above the step
         body. It scrolls away with the page — the action bar is what has to stay
         reachable, and two pinned bars on a 800px viewport is most of the screen
         spent on chrome. */
      .wizard-rail {
        display: flex;
        flex-direction: column;
        gap: var(--space-3);
        padding-block-end: var(--space-3);
      }
      /* The rail itself is app-wizard-steps — chip, marker words, disabled
         gate and both responsive collapses are the component's, not this
         page's. Only the banner that reports THIS form's validation is local. */
      .step-alert {
        display: flex;
        align-items: center;
        gap: var(--space-2);
        padding: var(--space-3) var(--space-4);
        border-radius: var(--radius-lg);
        border: 1px solid color-mix(in oklab, var(--color-error) 32%, transparent);
        background: var(--color-error-bg);
        color: var(--error-500);
        font-size: var(--text-sm);
        font-weight: var(--font-weight-medium);
      }

      /* Cards are re-created on every step change, so the entry animation plays
         once per step — a directional cue, not decoration. */
      .step-stack > .card,
      .step-stack > app-income-assumption-section,
      .step-stack > .ctx-missing {
        animation: step-enter var(--motion-duration-base) var(--motion-easing-standard) both;
      }
      .step-stack > section.card:nth-of-type(2) {
        animation-delay: 30ms;
      }
      .step-stack > section.card:nth-of-type(3) {
        animation-delay: 60ms;
      }
      /* Four and five exist now: the money step is amount → duration → rate → bands →
         fees. Without these the last two land at 0ms alongside the first while cards
         two and three are still staggered, which reads as a stutter, not a cue. */
      .step-stack > section.card:nth-of-type(4) {
        animation-delay: 90ms;
      }
      .step-stack > section.card:nth-of-type(5) {
        animation-delay: 120ms;
      }
      @keyframes step-enter {
        from {
          opacity: 0;
          transform: translateY(6px);
        }
        to {
          opacity: 1;
          transform: none;
        }
      }
      @media (prefers-reduced-motion: reduce) {
        .step-stack > .card,
        .step-stack > app-income-assumption-section,
        .step-stack > .ctx-missing {
          animation: none;
        }
      }

      /* ── Review step ────────────────────────────────────────────── */
      .review-group + .review-group {
        border-block-start: 1px solid var(--border-default, var(--color-border-default));
        padding-block-start: var(--space-4);
      }
      .review-group-head {
        display: flex;
        align-items: baseline;
        justify-content: space-between;
        gap: var(--space-3);
        margin-block-end: var(--space-2);
      }
      .review-group-title {
        margin: 0;
        font-size: var(--text-sm);
        font-weight: var(--font-weight-bold);
        letter-spacing: 0.04em;
        text-transform: uppercase;
        color: var(--text-tertiary, var(--color-text-tertiary));
      }
      .review-edit {
        appearance: none;
        background: transparent;
        border: none;
        cursor: pointer;
        padding: var(--space-1) var(--space-2);
        border-radius: var(--radius-pill);
        font-size: var(--text-sm);
        font-weight: var(--font-weight-semibold);
        color: var(--primary, var(--color-brand-primary));
        transition: background var(--motion-duration-fast) var(--motion-easing-standard);
      }
      .review-edit:hover {
        background: var(--accent-subtle, var(--color-tonal-accent-bg));
      }
      .review-edit:focus-visible {
        outline: var(--focus-ring-width) solid var(--primary, var(--color-brand-primary));
        outline-offset: var(--focus-ring-offset);
      }
      .review-list {
        margin: 0;
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: var(--space-2) var(--space-5);
      }
      .review-row {
        display: flex;
        align-items: baseline;
        justify-content: space-between;
        gap: var(--space-3);
        padding-block: var(--space-1);
        border-block-end: 1px dotted var(--border-default, var(--color-border-default));
      }
      .review-row dt {
        font-size: var(--text-sm);
        color: var(--text-secondary, var(--color-text-secondary));
      }
      .review-row dd {
        margin: 0;
        font-size: var(--text-sm);
        font-weight: var(--font-weight-semibold);
        color: var(--text-primary, var(--color-text-primary));
        text-align: end;
        font-variant-numeric: tabular-nums;
      }
      .review-row dd.is-empty {
        font-weight: var(--font-weight-regular);
        color: var(--text-tertiary, var(--color-text-tertiary));
      }
      @media (max-width: 720px) {
        .review-list {
          grid-template-columns: minmax(0, 1fr);
        }
      }

      /* In-flow action bar, at the END of the step — not pinned. It used to be
         position: sticky / inset-block-end: 0 against the shell scrollport, so
         on a short step it floated in the middle of empty page and on a long one
         it hovered over the cards it belongs after. The step body is the thing
         being read; the bar is what you reach when it is done.
         Inline padding + matching negative margin are kept so the top rule spans
         the full width of .step-stack rather than stopping inside it. */
      .form-footer {
        padding-block: var(--space-4);
        padding-inline: var(--space-2);
        margin-inline: calc(var(--space-2) * -1);
      }
      /* Direction arrows are glyphs, not logical properties — flip them in RTL
         so "Back" and "Continue" keep pointing the way the reader travels. */
      :host-context([dir='rtl']) .form-footer .anticon-arrow-left,
      :host-context([dir='rtl']) .form-footer .anticon-arrow-right {
        transform: scaleX(-1);
      }
    `,
  ],
})
export class BankProgramFormPage implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly fb = inject(FormBuilder);
  private readonly api = inject(BankProgramsApiService);
  private readonly message = inject(NzMessageService);
  /** Via NzModalService so the scrim covers the whole viewport, never the panel (A34). */
  private readonly modal = inject(NzModalService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly notification = inject(NzNotificationService);
  private readonly lookupsApi = inject(LookupsApiService);
  private readonly errorsService = inject(ErrorCodeService);
  readonly enums = inject(PlatformEnumerationsService);

  /**
   * The operator-defined income FACTS, from the same signal cache every picker reads.
   *
   * Held here as well as in the section because two things outside it need the list:
   * the review read-back (a fact's NAME, not its key) and the payload builder (which
   * shape the rule is, which for a fact follows its bound question).
   */
  protected readonly incomeFacts = computed(() =>
    registryFacts(
      this.enums.membersFor('surrogate_fact')(),
      document.documentElement.lang.startsWith('ar'),
    ),
  );
  /**
   * This program's additional-income policy. `null` = it counts none, which is every program
   * written before the field existed.
   *
   * CARRIED, never edited here: the editor is off this wizard, so this holds exactly what the
   * read gave it and `payloadFromForm` sends exactly that back. Dropping the signal would
   * make a full-replacement PUT delete a table the operator never saw.
   */
  readonly additionalIncome = signal<AdditionalIncomeConfig | null>(null);

  private readonly banksApi = inject(BanksApiService);
  private readonly localeIsAr = inject(LOCALE_ID).toLowerCase().startsWith('ar');

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly busy = signal(false);
  readonly dropdownStyle: Record<string, string> = { 'max-height': '360px', 'min-height': '120px' };
  readonly activeBanks = signal<BankWithProgramCount[]>([]);
  /** Typed Reactive Form control backing the bank picker (UI-side; not part of the
   *  main form group — its value drives bankId in the create/update payload and
   *  mirrors into identity.bankName via valueChanges). */
  readonly bankIdControl = new FormControl<string | null>(null);
  /** Mirror of bankIdControl.value as a signal for template + payload reads. */
  readonly selectedBankId = toSignal(this.bankIdControl.valueChanges, {
    initialValue: this.bankIdControl.value,
  });

  /** Back / cancel target: the selected bank's detail page (registry fallback). */
  readonly backLink = computed<unknown[]>(() => {
    const id = this.selectedBankId();
    return id ? ['/banks', id] : ['/banks'];
  });

  // ── Wizard (FR-011 revisited) ────────────────────────────────────────────
  /**
   * A 5-step wizard, with the defect that killed the first one designed out:
   * **no control hides behind a disclosure.** Every fee, the DBR cap and the rate
   * all render in the open on the step that owns them, so an admin can never be
   * blocked by a field they were never shown, and the rail marks the exact step
   * that still needs attention. Five steps rather than eight does not weaken that
   * — nothing folded away, three steps became cards on the step they belonged to.
   *
   * WHAT EARNS A STEP: something an operator can be BLOCKED on. `income` asked one
   * question and owned no control; `documents` carried no validator on either of its
   * two fields, so it could never be what a step banner was talking about — a step
   * structurally incapable of failing; and `terms` was four numbers that the pricing
   * step's own band note then cross-references ("loans under X fall outside every
   * band"), a sentence that pointed across a step boundary at a figure the operator
   * could not see. What is left is who the program is, how its figure is worked out,
   * what it costs, who qualifies, and the read-back.
   *
   * The income question keeps every argument it had for being its own step — it
   * narrows the program names, and it decides whether a `calculation` step exists at
   * all — and loses on the one that matters: it also disables the two controls
   * directly beneath it, so as a card the dependency is watched instead of described.
   */
  private readonly stepDefs: Readonly<Record<StepId, WizardStep>> = {
    program: {
      id: 'program',
      label: $localize`:@@bank_programs.step.program:Program`,
      groups: ['identity'],
    },
    // Surrogate programs only. The income block — the ways, their figures, the I-Score
    // table, the check panel — is stated BEFORE the amounts it governs. See
    // `wizard-step-plan.ts`. The rule's own DBR cap was here too and is on `requirements`
    // now, beside the three program-level caps it takes precedence over.
    calculation: {
      id: 'calculation',
      label: $localize`:@@bank_programs.step.calculation:Calculation`,
      groups: ['incomeAssumption'],
    },
    // `railLabel` on this one only, and it earns it: the shared rail MEASURES itself and
    // collapses every inactive step to a bare numeral when the names stop fitting — with
    // these five it already does that at 860px — so one 16-character name costs the whole
    // rail its words. "Requirements" at 12 fits. The short form is "Money" rather than
    // "Amount" because this step is also the rate, the bands and seven fees: naming it
    // after its first card is shorter than the truth AND wrong, where "Money" is only
    // vaguer. The precise name is one line down in the caption ("Step 3 of 5 · Amount &
    // pricing") and in the review's two headings.
    money: {
      id: 'money',
      label: $localize`:@@bank_programs.step.money:Amount & pricing`,
      railLabel: $localize`:@@bank_programs.step.money_short:Money`,
      groups: ['loanLimits', 'tenor', 'pricing', 'fees'],
    },
    requirements: {
      id: 'requirements',
      label: $localize`:@@bank_programs.step.requirements:Requirements`,
      groups: ['eligibility', 'documents'],
    },
    review: { id: 'review', label: $localize`:@@bank_programs.step.review:Review`, groups: [] },
  };
  /**
   * The steps THIS program walks. Five for a surrogate program, four for a payslip one —
   * keyed off the same synchronous boolean the income block was always gated on, so the list
   * can only change shape while the operator stands on the Program step, where the question
   * that reshapes it is asked.
   */
  readonly steps = computed<readonly WizardStep[]>(() =>
    stepIdsFor(this.incomeSurrogateActive()).map((id) => this.stepDefs[id]),
  );
  readonly stepsAria = $localize`:@@bank_programs.steps.aria:Program setup steps`;
  /**
   * The step on stage, held as an ID. Indices are DERIVED from it against the current list,
   * so a list that changes shape moves nobody: `indexOfOrPreceding` answers the nearest
   * earlier step still present rather than `-1`.
   */
  readonly currentStepId = signal<StepId>('program');
  readonly stepIndex = computed(() => indexOfOrPreceding(this.steps(), this.currentStepId()));
  /** Highest step reached — the rail only lets an admin jump to what they've seen. */
  readonly furthestStepId = signal<StepId>('program');
  readonly furthestStep = computed(() => indexOfOrPreceding(this.steps(), this.furthestStepId()));
  /** Set when Continue / Create is refused, cleared on every step change. */
  readonly showStepIssues = signal(false);

  readonly isLastStep = computed(() => this.stepIndex() === this.steps().length - 1);
  readonly stepCaption = computed(() => {
    const current = this.stepIndex() + 1;
    const total = this.steps().length;
    const label = this.steps()[this.stepIndex()]?.label ?? '';
    return $localize`:@@bank_programs.step.caption:Step ${current}:current: of ${total}:total: · ${label}:label:`;
  });
  /** "Seven short steps" was a literal; the count is the list's, so 4 and 5 both read true. */
  readonly subtitle = computed(() => {
    const count = this.steps().length;
    return $localize`:@@bank_programs.form.subtitle_counted:${count}:COUNT: short steps. Every number belongs to this program alone, and nothing is saved until you confirm on the last step.`;
  });

  /** A step's position on THIS program's rail — `-1` when the program does not walk it. */
  indexOf(id: StepId): number {
    return indexOfStep(this.steps(), id);
  }

  /**
   * The shared rail's model.
   *
   * Deliberately a method, not a `computed`: a step's marker turns on `touched`
   * + `invalid`, and `touched` flips on blur without emitting through any of
   * this page's `toSignal(valueChanges)` streams — a computed would show a stale
   * rail until the next keystroke. Change detection already re-reads it; the
   * cache keeps the child's input identity stable so re-reading is not a
   * re-render.
   */
  railSteps(): readonly WizardStepItem[] {
    const next = this.steps().map((s, i) => ({
      id: s.id,
      label: s.railLabel ?? s.label,
      status: this.isStepInvalidTouched(i)
        ? ('invalid' as const)
        : this.isStepComplete(i)
          ? ('done' as const)
          : ('todo' as const),
      disabled: !this.canJumpTo(i),
    }));
    const key = next.map((s) => `${s.id}:${s.status}${s.disabled ? '!' : ''}`).join('|');
    if (key !== this.railKey) {
      this.railKey = key;
      this.railCache = next;
    }
    return this.railCache;
  }
  private railKey = '';
  private railCache: readonly WizardStepItem[] = [];

  private stepControls(index: number): AbstractControl[] {
    const step = this.steps()[index];
    if (!step) return [];
    return step.groups
      .map((name) => this.form.get(name))
      .filter((c): c is AbstractControl => c !== null);
  }

  /**
   * The verdicts that block a step but live in SIGNALS rather than in controls.
   *
   * ONE list, read by four callers — `isStepValid` (may I leave?), `isStepInvalidTouched`
   * (does the rail mark it?), `stepIssueCount` (is there anything to say?) and
   * `stepIssueLabel` (what?). They used to be four hand-kept lists and they had drifted:
   * a `program` step blocked on the name↔category verdict has every control valid, so the
   * count read 0 while Continue refused — and the rail's alert is gated on the count being
   * above zero, so the operator got a refusal with an EMPTY banner and a grey rail chip.
   * Merging steps makes that state ordinary rather than rare, so the lists are collapsed
   * rather than extended.
   *
   * Order is REPORT order: a verdict that disables the controls under it comes first,
   * because filling the fields it locked is not something the operator can do.
   */
  private signalIssues(id: StepId | undefined): readonly StepIssue[] {
    const out: StepIssue[] = [];
    if (id === 'program') {
      // `programType` has a default, so the group the answer lives in is valid before
      // anybody has answered. This is what stops Continue walking past an unanswered
      // question into a name picker that would have nothing to filter on.
      if (this.basisAnswered() === null) out.push('basis');
      // A car program says what it finances — new cars, used cars or both — before anything
      // else. No default, so Continue would otherwise pass an unanswered question.
      if (this.isAutoLoan() && this.carConditionSignal() === null) out.push('carCondition');
      // The name↔category verdict is a signal, so Continue would sail past it and the
      // save would fail on the server (`PROGRAM_NAME_KEY_NOT_IN_CATEGORY`).
      if (this.programNameMismatch() !== null) out.push('nameCategory');
    }
    // Same reason for the income rule — its way, its tables. Without this the wizard's
    // "which step is blocked" search could not find the one holding a broken rule, and
    // `submit()` would return having moved nowhere.
    if (id === 'calculation' && this.incomeRuleError()) out.push('incomeRule');
    // And for the DBR band table, which lives in a signal, not a control: a broken table
    // would sail past Continue and only fail on the server (`DBR_BANDS_INVALID`).
    if (id === 'requirements' && this.dbrBandsError() !== null) out.push('dbrBands');
    // Without this, Continue stays enabled with the editor's own error on screen and the
    // server's refusal arrives three steps later — v26.2.0's defect 2, which cost a release.
    if (id === 'requirements' && this.iScoreTiersError()) out.push('iScoreTiers');
    // The two grids, same reason as the DBR table one line up: both live in a signal rather
    // than a control, so without this Continue walks past a broken table and the save comes
    // back `FACT_GRID_INVALID` from the server three steps later.
    // On a car program the pricing card holds these grids and gates the step itself (below).
    if (id === 'money' && !this.carCardOn() && this.rateGridError() !== null) out.push('rateGrid');
    // The cover table, on the money step beside the rate grid, for the same reason: a table
    // held in a signal walks past Continue and comes back `FACT_GRID_INVALID` from the
    // server. It is the one grid on this card that changes no figure, and it still must
    // block — a disclosure saved broken is a disclosure that never appears.
    if (id === 'money' && !this.carCardOn() && this.carInsuranceGridError() !== null) {
      out.push('carInsuranceGrid');
    }
    // The plan card, for the same reason as the two grids above: six tables in signals, so a
    // half-typed row walks past Continue and comes back FACT_GRID_INVALID from the server.
    if (id === 'money' && !this.carCardOn() && this.planCardError()) out.push('planCard');
    if (id === 'money' && this.isAutoLoan() && casesHaveProblem(this.cases())) {
      out.push('cases');
    }
    if (id === 'money' && this.carCardOn() && carPricingProblem(this.carPricing()) !== null) {
      out.push('carPricing');
    }
    // The DURATION, which is a verdict and not a control error for one reason: blank is legal
    // exactly when a surrogate product stands behind the program's name, and that answer
    // lives in a response the control cannot see. Without this the step would report every
    // control valid while the server refuses the save with `PROGRAM_RANGE_INVALID` — and the
    // rail's alert is gated on the count being above zero, so Continue would refuse with an
    // EMPTY banner, which is the bug this list was collapsed to make unrepresentable.
    if (id === 'money' && (this.tenorUnanswered() || this.tenorGroup.invalid)) out.push('tenor');
    // The SIZE, a verdict for exactly the reason the duration above is one: blank is legal
    // precisely when a surrogate product stands behind the name and states amounts, and that
    // answer lives in a response no control can see. This is where the requiredness the two
    // amount controls used to carry went — a `Validators.required` would refuse the one
    // state the product's default exists to make possible.
    if (id === 'money' && this.loanAmountsUnanswered()) out.push('loanAmounts');
    if (id === 'requirements' && !this.carCardOn() && this.vehicleGridError() !== null) {
      out.push('vehicleGrid');
    }
    // The rule's own cap, same card, same reason and one step further: its control carries no
    // validator at all, so an out-of-range figure used to pass Continue AND Save and come back
    // as `INCOME_RULE_DBR_OVERRIDE_INVALID` from the server. Gated on the field being on screen
    // — a hidden box is cleared, but a verdict about one nobody can see is a refusal with
    // nothing to fix.
    if (id === 'requirements' && this.ruleCapApplies() && this.dbrOverrideError()) {
      out.push('dbrOverride');
    }
    return out;
  }

  /**
   * The verdict on this step that DISABLES the controls under it, if there is one.
   *
   * Only `basis` so far, and it is load-bearing rather than tidy. Before the merge, the
   * income question was a step owning NO groups, so `commitStep`'s escape — "every control
   * is valid, so there is nothing to reveal" — was vacuously true and a refusal drew the
   * banner and moved nothing. Merged into `program`, the step owns `identity`, whose
   * `programNameKey` is REQUIRED and empty on a new program — so the escape stopped firing,
   * and the first Continue revealed a red "needs a value" on the picker that the unanswered
   * income question has deliberately disabled, then focused it, scrolling away from the card
   * the banner is telling the operator to answer. Filling it is not something they are
   * allowed to do. A gated step reports the gate and nothing else.
   */
  private gatingIssue(id: StepId | undefined): StepIssue | null {
    return this.signalIssues(id)[0] === 'basis' ? 'basis' : null;
  }

  isStepValid(index: number): boolean {
    if (!this.stepControls(index).every((c) => c.valid)) return false;
    return this.signalIssues(this.steps()[index]?.id).length === 0;
  }

  /**
   * Green check: a step already visited, left behind, and holding valid values.
   *
   * Keyed off the review step by NAME, not by "owns no groups". Since `income` became a
   * card the two tests happen to coincide — `review` is the only groupless step left —
   * and the name is still the right one: a groupless step is not inherently
   * uncompletable, `review` is, because reading the form back is not a thing that can
   * be finished.
   */
  isStepComplete(index: number): boolean {
    const step = this.steps()[index];
    if (!step || step.id === 'review') return false;
    return index !== this.stepIndex() && index <= this.furthestStep() && this.isStepValid(index);
  }

  /** Red marker: a visited step the admin still has to come back to. */
  isStepInvalidTouched(index: number): boolean {
    if (index === this.stepIndex()) return false;
    if (this.stepControls(index).some((c) => c.touched && c.invalid)) return true;
    // A step blocked only by a SIGNAL has no touched control for the walk above to find,
    // so the rail painted it grey while Continue refused it. Reachable on an ordinary
    // edit: a saved program whose name has since left its loan type opens with `program`
    // blocked and, until now, unmarked. Gated on having been REACHED, so a step nobody
    // has opened is not accused of anything.
    return index <= this.furthestStep() && this.signalIssues(this.steps()[index]?.id).length > 0;
  }

  canJumpTo(index: number): boolean {
    return index <= this.furthestStep();
  }

  /** `anchor` is a card `id` on the destination step — the review's Edit uses it. */
  goTo(index: number, anchor?: string): void {
    if (index === this.stepIndex() || !this.canJumpTo(index)) return;
    // Jumping forward through the rail passes the same gate as Continue.
    if (index > this.stepIndex() && !this.commitStep()) return;
    this.showStepIssues.set(false);
    this.currentStepId.set(this.steps()[index]?.id ?? 'program');
    this.revealStepStart(anchor);
  }

  next(): void {
    if (this.isLastStep() || !this.commitStep()) return;
    const target = this.steps()[this.stepIndex() + 1];
    if (target === undefined) return;
    this.currentStepId.set(target.id);
    this.reach(target.id);
    this.showStepIssues.set(false);
    this.revealStepStart();
  }

  prev(): void {
    if (this.stepIndex() === 0) return;
    this.showStepIssues.set(false);
    this.currentStepId.set(this.steps()[this.stepIndex() - 1]?.id ?? 'program');
    this.revealStepStart();
  }

  /** Advance the furthest-reached marker, in canonical order, never backwards. */
  private reach(id: StepId): void {
    this.furthestStepId.update((reached) => (isLaterStep(id, reached) ? id : reached));
  }

  /**
   * Validates the step being left. On failure it marks the step's controls so the
   * inline errors appear, surfaces the count, and focuses the first bad field —
   * the admin never has to hunt for what blocked them.
   */
  private commitStep(): boolean {
    const controls = this.stepControls(this.stepIndex());
    if (!this.isStepValid(this.stepIndex())) {
      // A step whose verdict is a SIGNAL rather than a control has nothing for the control
      // walk to reveal: `program` (the income question unanswered, or the name↔category
      // verdict), `calculation` (an unpicked way beside a valid group) and `requirements`
      // (a broken band table). The old escape keyed on "owns no groups", so the last two
      // fell through to the control walk, found every control valid, and Continue advanced
      // past a broken table with nothing said.
      if (
        this.gatingIssue(this.steps()[this.stepIndex()]?.id) !== null ||
        controls.every((c) => c.valid)
      ) {
        this.showStepIssues.set(true);
        // Nothing was revealed and focus did not move, so the banner is the only thing that
        // changed — and a merged step is tall enough that it can be off-screen above the
        // operator. Bring the sentence they were refused with into view.
        this.revealStepIssues();
        return false;
      }
      for (const c of controls) revealErrors(c);
      this.showStepIssues.set(true);
      this.focusFirstInvalid();
      return false;
    }
    this.showStepIssues.set(false);
    return true;
  }

  /**
   * How many things on this step are stopping Continue.
   *
   * ADDITIVE, never an early return: a signal verdict contributes on top of the field
   * count rather than instead of it. That is the whole point — the rail's alert is
   * `@if (showStepIssues() && stepIssueCount() > 0)`, so any verdict that can block
   * while counting 0 is a refusal with an empty banner. Two of them could, before the
   * verdicts were collapsed into one list.
   */
  stepIssueCount(): number {
    const id = this.steps()[this.stepIndex()]?.id;
    // A gated step counts its gate and nothing else: the fields below it are disabled, and
    // "2 fields need a value" about boxes the operator cannot type in is worse than silence.
    if (this.gatingIssue(id) !== null) return 1;
    return this.controlIssueCount() + this.signalIssues(id).length;
  }

  /** Fields on this step that fail validation — what a human would count on screen. */
  private controlIssueCount(): number {
    return this.stepControls(this.stepIndex()).reduce((sum, c) => sum + countInvalidLeaves(c), 0);
  }

  stepIssueLabel(): string {
    const issues = this.signalIssues(this.steps()[this.stepIndex()]?.id);
    // A verdict that DISABLES the controls beneath it is what to say, whatever else is
    // empty: filling the fields it locked is not something the operator can do.
    if (issues[0] === 'basis') {
      return $localize`:@@bank_programs.step.issue_income:Choose how the bank reads the income before you continue.`;
    }
    // The car kind is the first card on the step, so it is said first — "2 fields need a
    // value" points below it while the unanswered question sits at the top.
    if (issues.includes('carCondition')) {
      return $localize`:@@bank_programs.step.issue_car_condition:Say whether this program finances new cars, used cars or both before you continue.`;
    }
    const count = this.controlIssueCount();
    // Otherwise the fields win — they are visible, individually flagged and countable.
    // A verdict speaks only when nothing else on the step is wrong, and each gets its own
    // sentence rather than borrowing `issue_fix`: that one says "see the message in red",
    // and `.field-warn` is amber, so it would send the operator hunting for the wrong colour.
    if (count === 0 && issues.length > 0) {
      switch (issues[0]) {
        case 'nameCategory':
          return $localize`:@@bank_programs.step.issue_name_category:This program name is not offered for this loan type. Pick another name, or add this loan type to it in the program catalog.`;
        case 'incomeRule': {
          const empty = this.pickedWayEmpty();
          if (empty !== null) {
            const way = empty.title;
            return empty.productHasFigure
              ? $localize`:@@bank_programs.step.issue_way_empty_default:${way}:WAY: has no amount yet. The grey number in its box is the product's, not this bank's — press Use it to take it, or type this bank's own.`
              : $localize`:@@bank_programs.step.issue_way_empty:${way}:WAY: has no amount yet. Type this bank's figure in its box before you continue.`;
          }
          return $localize`:@@bank_programs.step.issue_calculation:Say how this bank works the figure out — pick a way and fill its numbers — before you continue.`;
        }
        case 'dbrBands':
          return $localize`:@@bank_programs.step.issue_dbr_bands:The caps by income band need fixing before you continue — see the message on the table.`;
        case 'dbrOverride':
          return $localize`:@@bank_programs.step.issue_dbr_override:The cap for the calculation's figure must be greater than 0 and at most 100.`;
        case 'rateGrid':
          return $localize`:@@bank_programs.step.issue_rate_grid:The rate table needs fixing before you continue — see the message under it.`;
        case 'vehicleGrid':
          return $localize`:@@bank_programs.step.issue_vehicle_grid:The table of shorter terms for some cars needs fixing before you continue — see the message under it.`;
        case 'carInsuranceGrid':
          return $localize`:@@bank_programs.step.issue_car_insurance_grid:The car-insurance table needs fixing before you continue — see the message under it.`;
        case 'planCard':
          return $localize`:@@bank_programs.step.issue_plan_card:A row of this bank's plans is not finished — fill it in, or remove the row.`;
        case 'cases':
          return $localize`:@@bank_programs.step.issue_cases:A case is not finished — see the message on it.`;
        case 'carPricing':
          return $localize`:@@bank_programs.step.issue_car_pricing:The pricing by down payment is not finished — see the message under the line.`;
        case 'tenor':
          return $localize`:@@bank_programs.step.issue_tenor:Say how long this bank lends for — both months, or neither if it follows the product's duration.`;
        case 'loanAmounts':
          return $localize`:@@bank_programs.step.issue_loan_amounts:Say how much this bank lends — both amounts, or neither if it follows the product's.`;
      }
    }
    // A cross-field verdict (tenor min > max, rate bands out of order) leaves
    // every field filled, so "needs a value" would send the admin hunting for an
    // empty box that does not exist.
    const empties = this.stepControls(this.stepIndex()).reduce(
      (sum, c) => sum + countInvalidFields(c),
      0,
    );
    if (empties === 0 && count > 0) {
      return $localize`:@@bank_programs.step.issue_fix:Something on this step needs fixing before you continue — see the message in red.`;
    }
    return count === 1
      ? $localize`:@@bank_programs.step.issue_one:1 field on this step needs a value before you continue.`
      : $localize`:@@bank_programs.step.issue_many:${count}:count: fields on this step need a value before you continue.`;
  }

  private get prefersReducedMotion(): boolean {
    return globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
  }

  /**
   * A new step starts at its own top.
   *
   * The scroller is the SHELL's (`<main class="content">`), not a band inside this
   * page — so the reset has to reach up to it. Landing halfway down step 4 because
   * step 3 was scrolled that far is the same disorientation the old inner scroller
   * was reset to avoid; only the element that holds the offset changed.
   * Falls back to the window in case the page is ever hosted outside the shell.
   */
  private revealStepStart(anchor?: string): void {
    const behavior = this.prefersReducedMotion ? 'auto' : 'smooth';
    if (anchor !== undefined) {
      // One tick out: the destination step's cards have not been stamped into the DOM
      // yet when `currentStepId` is written. A card that is not there falls back to the
      // top of the step rather than leaving the operator wherever they were standing.
      setTimeout(() => {
        const card = this.host.nativeElement.querySelector<HTMLElement>(`#${anchor}`);
        if (card) card.scrollIntoView({ block: 'start', behavior });
        else this.scrollStepToTop(behavior);
      });
      return;
    }
    this.scrollStepToTop(behavior);
  }

  /** Bring the refusal banner into view. One tick out: it renders on `showStepIssues`. */
  private revealStepIssues(): void {
    setTimeout(() => {
      this.host.nativeElement.querySelector<HTMLElement>('.step-alert')?.scrollIntoView({
        block: 'center',
        behavior: this.prefersReducedMotion ? 'auto' : 'smooth',
      });
    });
  }

  private scrollStepToTop(behavior: ScrollBehavior): void {
    const scroller = this.host.nativeElement.closest<HTMLElement>('.content');
    if (scroller) {
      scroller.scrollTo({ top: 0, behavior });
      return;
    }
    globalThis.scrollTo?.({ top: 0, behavior });
  }

  private focusFirstInvalid(): void {
    // One tick out so ng-zorro has stamped `.ant-form-item-has-error`.
    setTimeout(() => {
      const el = this.host.nativeElement.querySelector<HTMLElement>(
        '.ant-form-item-has-error input:not([disabled]), .ant-form-item-has-error textarea, .ant-form-item-has-error .ant-select-selector',
      );
      if (!el) return;
      el.focus();
      el.scrollIntoView({
        block: 'center',
        behavior: this.prefersReducedMotion ? 'auto' : 'smooth',
      });
    });
  }

  initialsOf(name: string): string {
    const parts = name.trim().split(/\s+/);
    if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
    return ((parts[0]?.[0] ?? '') + (parts[1]?.[0] ?? '')).toUpperCase();
  }

  /**
   * Feature 010: the "Optional features" checkbox grid is gone. Five of its six
   * switches gated fields the matching engine never read (buyout rate delta +
   * floor, Sharia contract type, down-payment percent + LTV ceiling) or merely
   * duplicated a field that already existed:
   *   - variable rate      -> `pricing.isVariableRate`, a checkbox beside the rate
   *   - income surrogate   -> derived from `identity.programType`
   *   - Sharia-compliant   -> `identity.isShariaCompliant`, a program attribute
   * Only tiered-by-amount rates remain a real opt-in, because it swaps a single
   * rate for a band table. It lives in Advanced.
   */
  readonly toggles = {
    tieredRates: signal(false),
    rateGrid: signal(false),
    vehicleGrid: signal(false),
    carInsuranceGrid: signal(false),
  } as const;

  /**
   * The two N-axis tables, and the errors that block Continue.
   *
   * Held as signals rather than form controls for the reason `maxLoanByFact` is: what an
   * operator edits is a nested object with a variable number of axes and rows, which a
   * `FormGroup` can only express as a `FormArray` of `FormArray`s that has to be rebuilt on
   * every axis change.
   */
  readonly rateByFact = signal<FactGridConfig | null>(null);
  readonly maxMonthsByFact = signal<FactGridConfig | null>(null);

  /**
   * The three plan tables this form has no EDITOR for, held so it can still carry them.
   *
   * They are on `LOAN_LIMIT_KEYS_EDITED_HERE` / `TENOR_KEYS_EDITED_HERE`, which means
   * `carriedKeysOf` strips them out of the carried spread — so without a signal to re-emit
   * them, a full-replacement save DELETES a table a seed or the API wrote. That is the
   * seventh-and-eighth hazard the docstring above those lists names, arrived at from the
   * other direction: naming a key as this form's is only safe if this form sends it back.
   *
   * No editor is deliberate (a bank authoring its own financed-share table is a seed edit
   * today). Held, hydrated and re-sent unchanged is exactly what `maxLoanAdjustments` does
   * one block down, and for the same reason.
   */
  readonly ltvCeilingByFact = signal<FactGridConfig | null>(null);
  readonly minAmountByFact = signal<FactGridConfig | null>(null);
  readonly minMonthsByFact = signal<FactGridConfig | null>(null);
  /** The oldest the car may be when the loan ends — a column of the plan table only. */
  readonly maxCarAgeAtEndYearsByFact = signal<FactGridConfig | null>(null);
  /** The car pricing card's two figures with no older editor (v37.0.0). */
  readonly interestFreeYearsByFact = signal<FactGridConfig | null>(null);
  readonly maxVehicleAgeYearsByFact = signal<FactGridConfig | null>(null);

  /**
   * THE CAR PRICING CARD (v37.0.0) — the one place a car program's price is stated. It reads
   * the program's own five grids, or, while the program follows its product, the product's
   * (a copy: the first edit makes them this bank's). Grids the card cannot read are left as
   * they are and the older editors stay on screen.
   */
  private readonly carPricingEdited = signal<CarPricing | null>(null);
  /** This program's own five grids, as the save would send them. */
  private readonly ownCarGrids = computed<CarPricingGrids>(() => ({
    ...(this.toggles.rateGrid() && this.rateByFact() ? { rateByFact: this.rateByFact()! } : {}),
    ...(this.toggles.vehicleGrid() && this.maxMonthsByFact() ? { maxMonthsByFact: this.maxMonthsByFact()! } : {}),
    ...(this.toggles.carInsuranceGrid() && this.carInsuranceRateByFact()
      ? { carInsuranceRateByFact: this.carInsuranceRateByFact()! }
      : {}),
    ...(this.interestFreeYearsByFact() ? { interestFreeYearsByFact: this.interestFreeYearsByFact()! } : {}),
    ...(this.maxVehicleAgeYearsByFact() ? { maxVehicleAgeYearsByFact: this.maxVehicleAgeYearsByFact()! } : {}),
  }));
  private readonly carPricingStart = computed<{ pricing: CarPricing; unreadable: boolean }>(() => {
    // The product's figures only while this program follows them; a program on its own reads
    // its own (none yet → one band at its current flat rate, so nothing it quotes moves).
    const source = this.plansInherits() ? this.productPlans() : this.ownCarGrids();
    if (source === null || !hasCarPricingGrids(source)) {
      const empty = emptyCarPricing();
      const base = this.pricingGroup.controls.baseRatePercent?.value;
      if (!this.plansInherits() && base) empty.rows[0] = { rate: String(base) };
      return { pricing: empty, unreadable: false };
    }
    const read = carPricingFromGrids(source);
    return read === null ? { pricing: emptyCarPricing(), unreadable: true } : { pricing: read, unreadable: false };
  });
  readonly carPricing = computed<CarPricing>(() => this.carPricingEdited() ?? this.carPricingStart().pricing);
  readonly carPricingUnreadable = computed(
    () => this.carPricingEdited() === null && this.carPricingStart().unreadable,
  );
  readonly carCardOn = computed(() => this.isAutoLoan() && !this.carPricingUnreadable());
  /** The card's car lists — categories, brands under them, models under those (v37.2.0). */
  protected readonly carLists = computed(() =>
    carListOptions(
      {
        categories: this.enums.membersFor('car_category')(),
        brands: this.enums.membersFor('car_brand')(),
        models: this.enums.membersFor('car_model')(),
      },
      this.localeIsAr,
    ),
  );

  /** Every edit on the card becomes this bank's own grids, written where the save reads them. */
  protected onCarPricingChange(next: CarPricing): void {
    // Following the product's plans: take ALL of them as this bank's own first (financed share,
    // smallest loan, shortest term, end-of-loan age), or 'own' would drop them on the save.
    if (this.plansInherits()) this.stateOwnPlans();
    this.carPricingEdited.set(next);
    const g = carPricingToGrids(next);
    this.rateByFact.set(g.rateByFact ?? null);
    this.toggles.rateGrid.set(g.rateByFact !== undefined);
    this.maxMonthsByFact.set(g.maxMonthsByFact ?? null);
    this.toggles.vehicleGrid.set(g.maxMonthsByFact !== undefined);
    this.carInsuranceRateByFact.set(g.carInsuranceRateByFact ?? null);
    this.toggles.carInsuranceGrid.set(g.carInsuranceRateByFact !== undefined);
    this.interestFreeYearsByFact.set(g.interestFreeYearsByFact ?? null);
    this.maxVehicleAgeYearsByFact.set(g.maxVehicleAgeYearsByFact ?? null);
    this.plansSource.set('own');
    this.markPlansDirty();
  }
  readonly rateGridError = computed(() =>
    this.toggles.rateGrid() ? factGridErrorFor(this.rateByFact(), 'ratePercent') : null,
  );
  readonly vehicleGridError = computed(() =>
    this.toggles.vehicleGrid() ? factGridErrorFor(this.maxMonthsByFact(), 'months') : null,
  );
  readonly carInsuranceGridError = computed(() =>
    this.carInsuranceOn() ? factGridErrorFor(this.carInsuranceRateByFact(), 'sharePercent') : null,
  );

  /**
   * Income-assumption fields follow the program TYPE rather than a separate
   * switch — an `income_surrogate` program by definition estimates income, and
   * having two controls that had to agree was a standing source of bad data.
   */
  readonly incomeSurrogateActive = computed(() => this.programTypeSignal() === 'income_surrogate');

  readonly mode = toSignal(
    this.route.url.pipe(map((seg) => (seg[seg.length - 1]?.path === 'edit' ? 'edit' : 'create'))),
    { initialValue: 'create' as const },
  );
  readonly editProgramCode = toSignal(
    this.route.paramMap.pipe(map((p) => p.get('programCode') ?? '')),
    { initialValue: '' },
  );
  readonly isEditMode = computed(() => this.mode() === 'edit');

  readonly createTitle = signal($localize`:@@bank_programs.form.title_create:Add bank program`);
  /** Bank name of the program being edited; drives the named edit title. */
  readonly editBankName = signal<string>('');
  readonly editTitle = computed(() => {
    const name = this.editBankName();
    return name
      ? $localize`:@@bank_programs.form.title_edit_named:Edit ${name}:bankName: bank program`
      : $localize`:@@bank_programs.form.title_edit:Edit bank program`;
  });
  readonly createLabel = signal($localize`:@@bank_programs.form.cta_create:Create bank program`);
  readonly saveLabel = signal($localize`:@@bank_programs.form.cta_save:Save changes`);

  private currentVersion = 0;
  /**
   * The code of the program actually LOADED from the API, or `null` while creating.
   *
   * A signal rather than a plain field because `editingProgramCode` derives from it:
   * the rule-check panel must be enabled by "a saved program exists", not by "a code
   * has been typed into the identity box", which on the create wizard is neither.
   */
  private readonly loadedProgramCode = signal<string | null>(null);

  // Enum-driven option signals
  readonly transferOptions = computed(() =>
    this.enums
      .membersFor('transfer_type')()
      .map((m) => ({ value: m.key, label: m.labelEn })),
  );
  // Localised, unlike the transfer-type list directly above: a doctor's syndicate card and
  // facility licence have no English name a Cairo operator would recognise, and this list is
  // read beside Arabic values everywhere else on the form (Principle IV / A20).
  readonly documentOptions = computed(() =>
    this.enums
      .membersFor('required_document')()
      .map((m) => ({ value: m.key, label: this.localeIsAr ? m.labelAr : m.labelEn })),
  );
  /** Marks one picked document Optional (or back to Required). */
  setDocumentOptional(key: string, optional: boolean): void {
    const ctl = this.form.controls.documents.controls.optionalDocuments;
    const rest = ctl.value.filter((k) => k !== key);
    ctl.setValue(optional ? [...rest, key] : rest);
    ctl.markAsDirty();
  }

  /**
   * The picked list split into the two stored ones, each in the operator's order. A key marked
   * Optional and then unpicked is in neither.
   */
  private splitDocuments(dc: { documentKeys: string[]; optionalDocuments: string[] }): {
    required: string[];
    optional: string[];
  } {
    const optional = new Set(dc.optionalDocuments);
    return {
      required: dc.documentKeys.filter((k) => !optional.has(k)),
      optional: dc.documentKeys.filter((k) => optional.has(k)),
    };
  }
  /**
   * The loan type this form is operating under, or `null` when it has not been
   * decided (create reached without `?category=`). Read-only by design: the
   * choice is made one screen earlier, so this is a fact the form displays, not
   * a field it collects.
   */
  readonly lockedCategory = computed<LoanCategory | null>(() => {
    const cat = this.productCategorySignal();
    return isLoanCategory(cat) ? cat : null;
  });

  /** Template-side access to the shared category label (Principle II / A20). */
  protected categoryLabelOf(cat: LoanCategory): string {
    return categoryLabel(cat);
  }

  /** ng-zorro icon nzType per loan category — generic map, no bank branching. */
  private static readonly CAT_ICONS: Readonly<Record<LoanCategory, string>> = {
    personal: 'user',
    car: 'car',
    mortgage: 'home',
    business: 'shop',
  };

  protected catIcon(cat: LoanCategory): string {
    return BankProgramFormPage.CAT_ICONS[cat] ?? 'appstore';
  }

  /** Per-category accent, resolved against the theme tokens (A18). */
  private static readonly CAT_COLORS: Readonly<Record<LoanCategory, string>> = {
    personal: 'var(--color-cat-personal)',
    car: 'var(--color-cat-car)',
    mortgage: 'var(--color-cat-mortgage)',
    business: 'var(--color-cat-business)',
  };

  protected catColor(cat: LoanCategory): string {
    return BankProgramFormPage.CAT_COLORS[cat] ?? 'var(--color-cat-other)';
  }

  readonly form = this.fb.nonNullable.group({
    identity: this.fb.nonNullable.group({
      // Read-only display on edit; auto-generated by backend on create (never user-typed).
      programCode: new FormControl('', { nonNullable: true }),
      bankName: new FormControl('', {
        nonNullable: true,
        validators: [Validators.required, Validators.maxLength(80)],
      }),
      /**
       * The predefined catalog archetype this program instantiates. This is what
       * the picker binds and what the API persists; `friendlyName` below is
       * derived from it (the member's English label) and never typed by hand.
       */
      programNameKey: new FormControl('', {
        nonNullable: true,
        validators: [Validators.required, Validators.maxLength(64)],
      }),
      // Not on the form (the offer screens never show it): follows the catalog name, see
      // seedFriendlyName. No validator — a hidden field must not block a step.
      friendlyName: new FormControl('', { nonNullable: true }),
      friendlyNameAr: new FormControl<string | null>(null, {
        validators: [Validators.maxLength(120)],
      }),
      programType: new FormControl<ProgramType>('income_proof', {
        nonNullable: true,
        validators: [Validators.required],
      }),
      productCategory: new FormControl('personal', {
        nonNullable: true,
        validators: [Validators.required],
      }),
      /**
       * Islamic-finance program, asked as the last row of step 1.
       *
       * (The comment here used to say the checkbox was hidden because the
       * customer-facing half — offer badge, Islamic-only filter, "profit rate"
       * wording — was never built. It has been on screen for some time; the
       * customer-facing caveat is still true, so what the flag reaches remains
       * the API field, the DB column and the offer snapshot.)
       */
      isShariaCompliant: new FormControl(false, { nonNullable: true }),
      // No default: on a car program this is the first thing asked, and a preselected "Both"
      // let a program finance both kinds without anyone deciding it. Required on car only —
      // a verdict (`signalIssues('program')`), since the group is shared with every loan type.
      carCondition: new FormControl<CarCondition | null>(null),
    }),
    // NOT `Validators.required`, and not `nonNullable`, on the two months. Blank is a real
    // answer now — it means "read the surrogate product's duration" — and a required control
    // would refuse the one state the product's default exists to make possible. Requiredness
    // did not disappear: it moved to `signalIssues('money')`, which can see whether a product
    // stands behind the name and a control cannot.
    tenor: this.fb.group(
      {
        minMonths: new FormControl<number | null>(newProgramDefaults().tenor.minMonths, {
          validators: [Validators.min(1), Validators.max(600)],
        }),
        maxMonths: new FormControl<number | null>(newProgramDefaults().tenor.maxMonths, {
          validators: [Validators.min(1), Validators.max(600)],
        }),
      },
      { validators: [tenorRangeValidator] },
    ),
    loanLimits: this.fb.nonNullable.group({
      // NOT `Validators.required`, and not `nonNullable`, on either amount — the same move
      // the two months above made and for the same reason. Blank is a real answer now: it
      // means "read the surrogate product's size" (`effectiveLoanAmounts`), and a required
      // control would refuse the one state the product's default exists to make possible.
      // Requiredness did not disappear; it moved to `signalIssues('money')`, which can see
      // whether a product stands behind the name and a control cannot.
      minAmountEGP: new FormControl<string | null>(newProgramDefaults().loanLimits.minAmountEGP),
      maxAmountEGP: new FormControl<string | null>(newProgramDefaults().loanLimits.maxAmountEGP),
      // Not rendered — the "Optional ceilings" disclosure that edited it is
      // gone. The control stays so an EXISTING program's ceiling survives an
      // edit: `payloadFromForm` reads the form, and update is a
      // full-replacement PUT, so dropping the control would silently clear a
      // value the admin never saw and never asked to change. New programs leave
      // it null, exactly as before.
      qualitativeReviewMaxEGP: new FormControl<string | null>(null),
      /**
       * The share of the asset's price this program finances — 40% against a 60% down
       * payment. Rendered on a car or a mortgage program only, and the engine reads it on both
       * (`pipeline/ltv-ceiling.ts`): of the car's price, or (v37.10.0) of the unit's value the
       * mortgage applicant states.
       */
      ltvCeilingPercent: new FormControl<string | null>(null, {
        // Bounded here as well as at the DTO: an out-of-range share is refused by the server
        // at the END of a five-step wizard, and the operator has to find their way back to
        // this card to learn what was wrong with it.
        validators: [
          Validators.pattern(/^\d{1,3}(\.\d{1,4})?$/),
          Validators.min(0.01),
          Validators.max(100),
        ],
      }),
      /**
       * Carried, never edited, and never sent as anything but what was read. The engine
       * reads the LTV only, and this used to be dropped by the full-replacement PUT above —
       * an operator editing a rate silently deleted a figure they never saw.
       */
      minDownPaymentPercent: new FormControl<string | null>(null),
    }),
    pricing: this.fb.nonNullable.group({
      isVariableRate: new FormControl(newProgramDefaults().pricing.isVariableRate, {
        nonNullable: true,
      }),
      // Declining unless the sheet says otherwise: it is what every program in the book is
      // priced at, and a new program that copies an existing one must not change basis by
      // arriving on a screen.
      rateBasis: new FormControl<RateBasis>(newProgramDefaults().pricing.rateBasis, {
        nonNullable: true,
      }),
      baseRatePercent: new FormControl<string | null>(newProgramDefaults().pricing.baseRatePercent),
      currentEffectiveRatePercent: new FormControl<string | null>(
        newProgramDefaults().pricing.currentEffectiveRatePercent,
      ),
      variableRateNote: new FormControl<string | null>(
        newProgramDefaults().pricing.variableRateNote,
      ),
      rateByLoanAmountBands: new FormArray<FormGroup>([], {
        validators: [rateBandsOrder],
      }),
    }),
    eligibility: this.fb.nonNullable.group({
      // Not on the form (nobody is asked the job, match-gate.ts does not enforce it): kept so
      // a save sends back what is stored. No validator — a hidden field must not block a step.
      acceptedEmploymentTypes: new FormControl<string[]>(['salaried'], { nonNullable: true }),
      // Defaults to the transfer types an applicant can actually answer. The old
      // default was the three bank-internal payroll grades, which no applicant
      // can ever produce — every new program rejected everyone on this check.
      acceptedTransferTypes: new FormControl<string[]>(
        ['payroll', 'salary_transfer_letter', 'income_transfer_letter'],
        { nonNullable: true, validators: [Validators.required] },
      ),
      ageMin: new FormControl(21, {
        nonNullable: true,
        validators: [Validators.required, Validators.min(18), Validators.max(80)],
      }),
      ageMax: new FormControl(60, {
        nonNullable: true,
        validators: [Validators.required, Validators.min(18), Validators.max(80)],
      }),
      minMonthlyIncomeEGP: new FormControl('5000', {
        nonNullable: true,
        validators: [Validators.required],
      }),
      minMonthsInJob: new FormControl(6, {
        nonNullable: true,
        validators: [Validators.required, Validators.min(0)],
      }),
      dbrCapPercent: new FormControl(DEFAULT_DBR_CAP_PERCENT, {
        nonNullable: true,
        validators: [Validators.required],
      }),
      /**
       * v37.10.0 — the most THIS loan's instalment may take of the income (a mortgage's 40%),
       * beside the cap above, which counts every instalment. Blank = no such limit. Bounded
       * here as well as at the DTO, for the reason `ltvCeilingPercent` states.
       */
      installmentCapPercent: new FormControl<string | null>(null, {
        validators: [
          Validators.pattern(/^\d{1,3}(\.\d{1,4})?$/),
          Validators.min(0.01),
          Validators.max(100),
        ],
      }),
      skipDbrCheck: new FormControl(false, { nonNullable: true }),
      requiresCD: new FormControl(false, { nonNullable: true }),
      requiresAutoLoanAtABK: new FormControl(false, { nonNullable: true }),
      requiresAutoLoanAtOtherBank: new FormControl(false, { nonNullable: true }),
      requiresCreditCardAtOtherBank: new FormControl(false, { nonNullable: true }),
      requiresCompoundProperty: new FormControl(false, { nonNullable: true }),
      requiresCollateral: new FormControl(false, { nonNullable: true }),
      requiresClubMembership: new FormControl(false, { nonNullable: true }),
      requiresExistingLoan: new FormControl(false, { nonNullable: true }),
      requiresFRMUVerification: new FormControl(false, { nonNullable: true }),
      requiresQualitativeReview: new FormControl(false, { nonNullable: true }),
      requiresNoDocuments: new FormControl(false, { nonNullable: true }),
      minBankStatementBalanceEGP: new FormControl<string | null>(null),
      minAssetsValueEGP: new FormControl<string | null>(null),
    }),
    incomeAssumption: this.fb.nonNullable.group({
      /**
       * NOT a picker any more. The catalog program name states the one figure the income
       * is worked out from, and this control is SET from it — the server refuses a
       * program whose strategy is anything else. Kept as a control rather than derived
       * at payload time because the shared editor, the check panel and the review row
       * all read the rule through this group.
       */
      strategy: new FormControl<IncomeAssumptionStrategy>('declared', {
        nonNullable: true,
        validators: [Validators.required],
      }),
      /**
       * Whose figures the tables are. `'own'` is the default and what every program
       * saved before this field existed means, so the default has to be the one that
       * changes nothing about a legacy program on read-back.
       */
      amounts: new FormControl<'catalog' | 'own'>(newProgramDefaults().incomeAssumptionAmounts, {
        nonNullable: true,
      }),
      /**
       * Which of the product's ways this bank sells, when the product holds them as
       * alternatives. `null` everywhere else, and on every program saved before the field
       * existed — the server refuses a way named on a product that combines its ways.
       */
      wayId: new FormControl<string | null>(null),
      /**
       * Feature 011 — the CANONICAL scalar shape replaces the four per-method
       * fields. `unit` travels with the value so the stored blob says what
       * arithmetic it means, and the read path normalizes a legacy
       * `carInstallmentMultiplier` into exactly this pair.
       */
      scalar: this.fb.group({
        value: new FormControl<string | null>(null),
        unit: new FormControl<'percent' | 'multiplier'>('percent', { nonNullable: true }),
      }),
      /** FR-012 — empty means "use the program's own cap", which is the common case. */
      dbrCapPercentOverride: new FormControl<string | null>(null),
      /** FR-013 — `required_document` keys. A gap is warned about, never blocked. */
      requiredDocuments: new FormControl<string[]>([], { nonNullable: true }),
      /** Absent = the rule's figure REPLACES a declared salary. */
      combinationRule: new FormControl<'lesser_of' | 'greater_of' | null>(null),
    }),
    fees: this.fb.nonNullable.group({
      adminFeePercent: new FormControl('1.0', {
        nonNullable: true,
        validators: [Validators.required],
      }),
      stampDutyPercent: new FormControl('0.5', {
        nonNullable: true,
        validators: [Validators.required],
      }),
      lifeInsurancePercent: new FormControl('0.5', {
        nonNullable: true,
        validators: [Validators.required],
      }),
      lifeInsuranceMandatory: new FormControl(false, { nonNullable: true }),
      latePaymentFeePercent: new FormControl('4.0', {
        nonNullable: true,
        validators: [Validators.required],
      }),
      payoffCashPercent: new FormControl('12.0', {
        nonNullable: true,
        validators: [Validators.required],
      }),
      payoffBuyoutPercent: new FormControl('15.0', {
        nonNullable: true,
        validators: [Validators.required],
      }),
    }),
    documents: this.fb.nonNullable.group({
      /**
       * Every document the bank lists, in the operator's order — required AND optional. The
       * save splits it by `optionalDocuments` into the two stored lists (v37.6.0).
       */
      documentKeys: new FormControl<string[]>([], { nonNullable: true }),
      /** The picked keys marked Optional. A key no longer picked is ignored on save. */
      optionalDocuments: new FormControl<string[]>([], { nonNullable: true }),
      operatorNotes: new FormControl<string | null>(null),
      operatorTips: this.fb.nonNullable.array<string>([]),
    }),
  });

  get identityGroup(): FormGroup {
    return this.form.controls.identity as FormGroup;
  }
  get tenorGroup(): FormGroup {
    return this.form.controls.tenor as FormGroup;
  }
  get loanLimitsGroup(): FormGroup {
    return this.form.controls.loanLimits as FormGroup;
  }
  get pricingGroup(): FormGroup {
    return this.form.controls.pricing as FormGroup;
  }
  get eligibilityGroup(): FormGroup {
    return this.form.controls.eligibility as FormGroup;
  }
  /** Drives the dimmed cap field + the lit toggle row on the Debt burden card. */
  get skipDbr(): boolean {
    return this.eligibilityGroup.get('skipDbrCheck')?.value === true;
  }
  get isSharia(): boolean {
    return this.identityGroup.get('isShariaCompliant')?.value === true;
  }
  get incomeAssumptionGroup(): FormGroup {
    return this.form.controls.incomeAssumption as FormGroup;
  }
  get feesGroup(): FormGroup {
    return this.form.controls.fees as FormGroup;
  }
  get documentsGroup(): FormGroup {
    return this.form.controls.documents as FormGroup;
  }

  // ── Loan-duration helpers ────────────────────────────────────────────────
  // Plain min/max month inputs (consistent with the rest of the form, e.g. the
  // age fields). tenor.minMonths/maxMonths remain the source of truth; these
  // signals only drive the "≈ N years" hint shown under each input.
  private readonly documentsValue = toSignal(this.form.controls.documents.valueChanges, {
    initialValue: this.form.controls.documents.getRawValue(),
  });
  /** The picked documents in the operator's order, each with its Required / Optional mark. */
  readonly pickedDocuments = computed(() => {
    const v = this.documentsValue();
    const labels = new Map(this.documentOptions().map((o) => [o.value, o.label]));
    const optional = new Set(v.optionalDocuments ?? []);
    return (v.documentKeys ?? []).map((key) => ({
      key,
      label: labels.get(key) ?? key,
      optional: optional.has(key),
    }));
  });

  private readonly tenorValue = toSignal(this.form.controls.tenor.valueChanges, {
    initialValue: this.form.controls.tenor.getRawValue(),
  });
  /**
   * The same, for the two amounts: the Loan amount card has three states like the duration
   * card, and the statement has to follow the two verbs immediately rather than after a save.
   */
  private readonly loanLimitsValue = toSignal(this.form.controls.loanLimits.valueChanges, {
    initialValue: this.form.controls.loanLimits.getRawValue(),
  });
  /**
   * The same, for the PRICE: the rate card reads back what this programme is quoted at, and
   * its one verb has to move the card on the click rather than after a save.
   */
  private readonly pricingValue = toSignal(this.form.controls.pricing.valueChanges, {
    initialValue: this.form.controls.pricing.getRawValue(),
  });
  /** Years-equivalent hint under the Minimum months input ("≈ 1 yr"). */
  readonly minMonthsHint = computed(() => this.formatMonths(this.tenorValue().minMonths ?? 0));
  /** Years-equivalent hint under the Maximum months input ("≈ 7 yr"). */
  readonly maxMonthsHint = computed(() => this.formatMonths(this.tenorValue().maxMonths ?? 0));

  /**
   * Grouped digits for the template, which cannot reach the module-level `money`.
   *
   * A thin delegate rather than a second implementation: the Loan amount card's inherited
   * statement and the review row must group identically, and two formatters is how they
   * stop doing that.
   */
  readonly formatMoney = (raw: string | null | undefined): string => money(raw);

  /** Months → years label: 84 → "7 yr", 18 → "1 yr 6 mo", 1 → "1 mo". */
  readonly formatMonths = (total: number): string => {
    const years = Math.floor(total / 12);
    const months = total % 12;
    if (years > 0 && months > 0) {
      return $localize`:@@bank_programs.tenor.ym:${years}:years: yr ${months}:months: mo`;
    }
    if (years > 0) {
      return $localize`:@@bank_programs.tenor.y:${years}:years: yr`;
    }
    return $localize`:@@bank_programs.tenor.m:${months}:months: mo`;
  };

  // Reactive view of identity.productCategory so the template + effects react.
  /**
   * Whether this program lends against something with a price — a car or a property.
   *
   * The LTV field is theirs alone: a personal loan has no price to take a share of. The engine
   * reads the percentage of the car's price, or (v37.10.0) of the unit's value a mortgage
   * applicant types — an exact amount now, not the bucket it once was.
   */
  protected financesAnAsset(): boolean {
    const cat = this.productCategorySignal();
    return cat === 'car' || cat === 'mortgage';
  }

  /**
   * The "this loan's instalment" limit (v37.10.0): a mortgage program states it; any other
   * shows it only where a figure is already stored, so a stored limit is never invisible.
   */
  protected showsInstallmentCap(): boolean {
    if (this.productCategorySignal() === 'mortgage') return true;
    const stored = this.form.controls.eligibility.controls.installmentCapPercent.value;
    return stored !== null && stored.trim() !== '';
  }

  /**
   * An auto loan. Car insurance is asked, priced and saved on these alone (operator decision,
   * 2026-09-23): a mortgage finances an asset too, but "cover on the car" means nothing there.
   */
  protected isAutoLoan(): boolean {
    return this.productCategorySignal() === 'car';
  }

  /** The cover toggle as it applies to THIS program — always off off an auto loan. */
  private carInsuranceOn(): boolean {
    return this.isAutoLoan() && this.toggles.carInsuranceGrid();
  }

  /**
   * The down payment the share implies, said back to the operator in the words the sheets
   * use: a bank that finances 40% is a 60%-down programme, and one of the two numbers is
   * always the one they have in front of them.
   */
  protected impliedDownPaymentPercent(): string | null {
    const raw = this.loanLimitsGroup.controls.ltvCeilingPercent?.value;
    if (raw === undefined) return null;
    if (raw === null || raw.trim() === '') return null;
    const ltv = Number(raw);
    if (!Number.isFinite(ltv) || ltv <= 0 || ltv > 100) return null;
    return String(Math.round((100 - ltv) * 100) / 100);
  }

  readonly productCategorySignal = toSignal(
    this.form.controls.identity.controls.productCategory.valueChanges,
    { initialValue: this.form.controls.identity.controls.productCategory.value },
  );
  /** What a car program finances; `null` until answered. Drives the pricing card's figures. */
  readonly carConditionSignal = toSignal(
    this.form.controls.identity.controls.carCondition.valueChanges,
    { initialValue: this.form.controls.identity.controls.carCondition.value },
  );
  /** Reactive view of identity.programType — drives the income-assumption block. */
  readonly programTypeSignal = toSignal(
    this.form.controls.identity.controls.programType.valueChanges,
    { initialValue: this.form.controls.identity.controls.programType.value },
  );

  /**
   * The same value in the words the operator sees. `programType` stays the stored value
   * and the only source of truth; this is a lens over it, so there is no second field to
   * keep in step.
   */
  readonly incomeBasis = computed<IncomeBasis>(() => basisOf(this.programTypeSignal()));

  /** Plum for no-payslip, neutral for the ordinary case (and for the unanswered
   * one) — the board-wide pairing. */
  protected basisAccent(): string {
    return this.basisAnswered() === 'no_payslip'
      ? 'var(--color-income-surrogate)'
      : 'var(--color-text-secondary)';
  }

  /**
   * The chip's glyph follows the chip's WORDS: a payslip page for the ordinary case,
   * a calculator for the worked-out one, and a question mark while the chip is still
   * saying "Not set yet" — a document icon beside those words reads as an answer.
   */
  protected basisIcon(): string {
    const basis = this.basisAnswered();
    if (!basis) return 'question-circle';
    return this.basisIconFor(basis);
  }

  /**
   * The glyph for a named basis, so the two pills carry the SAME marks as the header
   * chip they set. A radio dot said only "one of these" — the icons say which is
   * which before the label is read, and they are what the operator will keep seeing
   * in the chip for the remaining five steps.
   */
  protected basisIconFor(basis: IncomeBasis): string {
    return basis === 'no_payslip' ? 'calculator' : 'file-text';
  }

  protected readonly incomeStepAria = $localize`:@@bank_programs.income.aria:How the bank reads the income`;
  /** Named for a screen reader, which has no card heading in view when it reaches the pair. */

  /**
   * What the answer COMMITS the operator to, said on the card before it is picked.
   *
   * The nearest consequence is now visible — the picker this unlocks is the next card
   * down — so these lines carry the one an operator still cannot see: a no-payslip
   * program gains a whole Calculation step that a payslip one does not have. The
   * wizard growing a step under you reads as it changing its mind unless it was named.
   */
  /** The two consequence lines, as the shared component's `effects` map. */
  protected readonly basisEffects = computed<Partial<Record<IncomeBasis, string>>>(() => ({
    payslip: this.basisEffect('payslip'),
    no_payslip: this.basisEffect('no_payslip'),
  }));

  private basisEffect(basis: IncomeBasis): string {
    return basis === 'no_payslip'
      ? // NOT "you fill in the bank's table". Of the eleven methods only two
        // (`byProfessorRank`, `byMilitaryGrade`) are a key table — four are bands, four
        // are a single number, and `declared` is nothing at all, which seven seeded
        // business/professional programs use on purpose. Promising a table here
        // described one method in eleven, so it named the SETTING instead.
        $localize`:@@bank_programs.income.effect.no_payslip_v3:Pick this and the picker below shows the program names sold on a surrogate basis. The wizard then adds a Calculation step where you set how the bank works the income out.`
      : $localize`:@@bank_programs.income.effect.payslip_v2:Pick this and the picker below shows the program names that need income proof.`;
  }

  /**
   * Answer the income question. `programType` stays the stored value and the only
   * thing that ships; `basisPicked` records that a human answered, which the control's
   * default cannot express.
   *
   * Changing the answer re-narrows the name list, so the "show the rest" escape is
   * dropped: it was granted against the previous basis, and leaving it on would hand
   * the operator an unfiltered list they never asked to see twice. A name already
   * picked is deliberately left alone — the catalog refuses nothing, so a program
   * whose name the new basis hides is legal, and clearing it would throw away a
   * choice over a disagreement the API does not care about.
   */
  protected pickBasis(basis: IncomeBasis): void {
    this.basisPicked.set(basis);
    this.showAllNamesSignal.set(false);
    this.form.controls.identity.controls.programType.setValue(programTypeOf(basis));
    this.form.controls.identity.controls.programType.markAsDirty();
  }

  /**
   * Put the catalog's figures into the editor, so the operator sees the numbers this bank
   * will quote instead of an empty grid beside a promise that a table exists somewhere.
   *
   * Called on every arrival of a catalog rule, and again by `resetToCatalog`. It
   * OVERWRITES while the program is inheriting — that is the point, the grid is a view of
   * the catalog until someone edits it — and does nothing once the program is on its own
   * figures, or a name change would silently replace numbers a bank had typed.
   */
  private seedFromCatalog(): void {
    if (this.amountsValue() !== 'catalog') return;
    const catalog = this.catalogEffectiveRule();
    if (!catalog) {
      this.incomeKeyTable.set([]);
      this.incomeBands.set([]);
      this.stepFigures.set({});
      return;
    }
    this.incomeKeyTable.set((catalog.keyTable ?? []).map((row: IncomeKeyTableRow) => ({ ...row })));
    this.incomeBands.set((catalog.bands ?? []).map((band: IncomeBand) => ({ ...band })));
    // Cloned one level deeper than the tables: a step's figure is itself a table or a
    // pair of bounds, and a shallow copy would hand the editor the catalog's own arrays
    // to mutate in place — the operator's first keystroke would then edit the catalog
    // copy this program is supposed to be detaching FROM.
    this.stepFigures.set(cloneStepFigures(catalog.stepParams));
    this.form.controls.incomeAssumption.controls.scalar.patchValue({
      value: catalog.scalar?.value ?? null,
      ...(catalog.scalar ? { unit: catalog.scalar.unit } : {}),
    });
  }

  /**
   * The detachment. One edit anywhere in the grid and this program stops following the
   * catalog — for good, until someone asks for the catalog's figures back.
   *
   * The whole figure set is already in the signals (`seedFromCatalog` put it there), so
   * flipping the flag is all this does. That ordering is load-bearing: if the grid held
   * only the row being edited, saving would store a one-row table and the program would
   * quote nothing for every key the operator never touched.
   */
  private detachFromCatalog(): void {
    if (this.amountsValue() !== 'catalog') return;
    this.setAmountsSource('own');
    // Marks the strip for its one-shot sweep. A state this consequential should be
    // felt, and a toast for something the operator is mid-typing would be worse.
    //
    // Cleared once it has played. The class has to stop describing a transition that is
    // over, or leaving and re-entering step 5 would destroy and rebuild the strip and the
    // sweep would fire again on a program that detached ten minutes ago.
    this.justDetached.set(true);
    setTimeout(() => this.justDetached.set(false), SOURCE_SWEEP_MS);
  }

  /** Every figure edit routes through one of these three, and each detaches first. */
  protected onKeyTableEdit(rows: IncomeKeyTableRow[]): void {
    this.detachFromCatalog();
    this.incomeKeyTable.set(rows);
  }

  protected onBandsEdit(bands: IncomeBand[]): void {
    this.detachFromCatalog();
    this.incomeBands.set(bands);
  }

  protected onStepFiguresEdit(figures: Record<string, StepFigures>): void {
    this.detachFromCatalog();
    this.stepFigures.set(figures);
  }

  /**
   * Back to the catalog's figures. Warns first, because the numbers this bank typed are
   * dropped — and names them as lost rather than asking whether the operator is sure.
   *
   * The guard covers every shape a bank can have typed, not just the two tables: a
   * program whose only own figure was a percentage or a step figure used to revert with
   * no prompt at all, and the branch that would have cleared it never ran.
   */
  protected resetToCatalog(): void {
    if (this.amountsValue() === 'catalog') return;
    const hasOwn =
      this.incomeKeyTable().length > 0 ||
      this.incomeBands().length > 0 ||
      Object.keys(this.stepFigures()).length > 0 ||
      Boolean(this.form.controls.incomeAssumption.controls.scalar.controls.value.value);

    const commit = (): void => {
      this.setAmountsSource('catalog');
      this.justDetached.set(false);
      this.seedFromCatalog();
    };

    if (!hasOwn) {
      commit();
      return;
    }
    this.modal.confirm({
      nzTitle: $localize`:@@bank_programs.income.revert_title:Go back to the catalog amounts?`,
      nzContent: $localize`:@@bank_programs.income.revert_body:The figures you typed for this bank are dropped, and it starts quoting the catalog's.`,
      nzOkText: $localize`:@@bank_programs.income.revert_ok:Use the catalog amounts`,
      nzCancelText: $localize`:@@bank_programs.income.revert_cancel:Keep this bank's amounts`,
      nzOnOk: commit,
    });
  }

  private setAmountsSource(value: 'catalog' | 'own'): void {
    const control = this.form.controls.incomeAssumption.controls.amounts;
    control.setValue(value);
    control.markAsDirty();
  }

  /**
   * Read what the picked program name says. Runs on every name change, because the
   * proof is the NAME's property — switching the name changes the whole block.
   */
  private async loadCatalogRule(): Promise<void> {
    const key = this.programNameKeyValue();
    if (!key) {
      this.catalogRule.set(null);
      return;
    }
    this.catalogRuleLoading.set(true);
    try {
      const { data } = await this.api.getProgramNameIncomeRule(key);
      this.catalogRule.set(data);
    } catch {
      // Left as "states nothing", which renders the blocked notice and the catalog link.
      // Silent because the notice IS the report, and a toast on a background read would
      // fire while the operator is typing three steps away.
      this.catalogRule.set(null);
    } finally {
      this.catalogRuleLoading.set(false);
    }
    // The grid is a VIEW of the catalog until someone edits it, so the figures have to
    // arrive with the rule. Seeding here rather than in the template keeps one owner for
    // the signals the editor writes to — a computed view would be read-only, and the
    // operator has to be able to type straight into it.
    this.seedFromCatalog();
    this.syncDbrWithCatalog();
    this.seedMoneyFromProduct();
    this.seedCapFromProduct();
    this.recordSingleWay();
    if (this.fillOnArrival) {
      this.fillOnArrival = false;
      this.fillFromProduct();
    }
    this.relockBands();
  }

  /**
   * Put this program's band tables back on the product's ranges.
   *
   * A bank states the FIGURE beside each range and never the ranges themselves, so a stored
   * table cut on edges the product no longer publishes is a table the editor cannot draw —
   * it renders the product's ranges under a lock, and without this the screen and the payload
   * would be two different tables.
   *
   * Runs on every arrival of the rule, not only the armed one: a name change re-seeds from the
   * new product, and the check is a no-op for a table already on its ranges. Blank tables are
   * already covered one line up — `fillFromProduct` writes the product's whole band table into
   * an empty box — so what is left here is the legacy case, which is why it is worth marking
   * dirty when it moves anything.
   */
  private relockBands(): void {
    if (this.amountsValue() !== 'own') return;
    const catalog = this.catalogEffectiveRule();
    if (!catalog) return;
    const figures = this.stepFigures();
    const relocked = withLockedBands(
      figures,
      bandsToRelock(slotShapes(this.ruleSteps(), this.ruleGates()), figures, catalog.stepParams, {
        ownedSlots: this.ownedSlotIdsForFill(),
      }),
    );
    if (relocked === figures) return;
    this.stepFigures.set(relocked);
    this.markIncomeRuleDirty();
  }

  // --- the product's maximum-loan grid, copied ------------------------------------------

  /**
   * What we last seeded, so a name change can replace an untouched copy and nothing else.
   *
   * A COPY, not a link: the bank stores its own rows, and editing the product's defaults
   * later moves no program that has already saved. That is the right semantics on a platform
   * whose offers are immutable (Principle I / A6), and it is why there is no
   * `amounts: 'catalog' | 'own'` machinery here.
   */
  private capSeededSignature: string | null = null;

  /** The last `onNoMatch` this bank actually held, so a re-seed cannot overwrite it. */
  private capNoMatch: 'useProgramMax' | 'reject' | null = null;

  /**
   * Put the product's amounts into the grid, once.
   *
   * WITHOUT THIS the boxes would render the product's figures — `capGridFrom` falls back to
   * them — and save nothing, because the config would still be `null`. The operator would be
   * looking at six numbers that do not exist.
   *
   * Never overwrites a table this bank has touched: only a `null` config, or one byte-equal
   * to the copy we ourselves seeded, is replaced. So switching the name re-shapes an
   * untouched grid and leaves a typed one alone — and a typed one that no longer matches the
   * new product is shown on the free-form controls and refused by name on the next save,
   * rather than silently re-keyed to axes it was never written for.
   */
  private seedCapFromProduct(): void {
    const shape = this.productCap();
    const defaults = this.productCapDefaults();
    if (shape === null || defaults.length === 0) return;

    const current = this.maxLoanByFact();
    const untouched = current === null || JSON.stringify(current) === this.capSeededSignature;
    if (!untouched) return;

    // The BANK's answer survives a re-seed. `onNoMatch` is not the product's to force —
    // `ABK-PER-DOCTORS_CLINIC` stores `reject` where its blueprint declares `useProgramMax` —
    // and re-picking the name after clearing the amounts used to flip a deliberate `reject`
    // back to the default with no interaction and nothing on screen saying it had moved.
    const onNoMatch = this.capNoMatch ?? shape.onNoMatch;
    const seeded = capConfigFrom(shape, capGridFrom(shape, null, defaults), onNoMatch);
    if (seeded === null) return;
    this.capSeededSignature = JSON.stringify(seeded);
    this.maxLoanByFact.set(seeded);
  }

  // --- the product's defaults, on a program that already has its own figures -------------

  /**
   * Arm the fill for the next catalog rule to arrive.
   *
   * The rule is fetched asynchronously and `applyInitial` runs before it lands, so the fill
   * cannot be done where the stored figures are set — there would be nothing to compare them
   * against. A flag rather than an effect, because this must happen exactly once per load and
   * never again as the operator edits.
   */
  private fillOnArrival = false;

  /** Slot ids filled on open, and the figure map as it was before. Both empty = no fill. */
  protected readonly filledFromProduct = signal<readonly SlotDefault[]>([]);
  private figuresBeforeFill: Record<string, StepFigures> | null = null;

  /**
   * Put the product's amount into every box this bank left blank.
   *
   * ONLY on a program already on its own figures: one still inheriting has the product's
   * numbers in every box already, and filling would be a no-op that printed a banner.
   *
   * The form is marked dirty and nothing is sent. That is the whole safety property: a blank
   * GATE reads as "this bank does not apply this condition", so a fill can switch a refusal
   * on, and the operator has to see which before it reaches a save.
   */
  private fillFromProduct(): void {
    if (this.amountsValue() !== 'own') return;
    const catalog = this.catalogEffectiveRule();
    if (!catalog) return;
    const missing = slotsMissingDefault(
      slotShapes(this.ruleSteps(), this.ruleGates()),
      this.stepFigures(),
      catalog.stepParams,
      { ownedSlots: this.ownedSlotIdsForFill() },
    );
    if (missing.length === 0) return;
    this.figuresBeforeFill = this.stepFigures();
    this.stepFigures.set(withAllDefaults(this.stepFigures(), missing).figures);
    this.filledFromProduct.set(missing);
    this.markIncomeRuleDirty();
  }

  /**
   * The slots a fill may touch: the way this bank sells, plus every slot no way owns.
   *
   * Mirrors the editor's own narrowing, through the same `wayOwnedSlots` — `undefined` when
   * the product does not make its ways exclusive, which means every slot is in play.
   */
  private ownedSlotIdsForFill(): ReadonlySet<string> | undefined {
    const steps = this.ruleSteps();
    const waysAre = this.ruleWaysAre();
    if (!picksBetweenWays(steps, waysAre)) return undefined;
    const chosen = this.wayIdValue();
    if (chosen === null) return new Set<string>();
    const owned = wayOwnedSlots(steps, chosen, waysAre);
    const everyWaySlot = new Set(waysOfRule(steps, waysAre).flatMap((way) => way.slots));
    for (const slot of slotShapes(steps, this.ruleGates()).keys()) {
      if (!everyWaySlot.has(slot)) owned.add(slot);
    }
    return owned;
  }

  /**
   * The banner's sentence: how many, and — for the ones that change who is refused — which.
   *
   * CONDITIONS are named and the rest are counted, deliberately. A blank condition reads as
   * "this bank does not apply this" (`gateIsConfigured`), so filling one switches a refusal
   * ON, and that is the only part of a fill an operator cannot infer from the boxes in front
   * of them. A filled table or percentage is visible where it landed; a condition that
   * quietly started refusing applicants is not.
   *
   * The gate's own title, not the slot id: the box holding `cond__paidenough__bound` is drawn
   * on the `cond__paidenough` row, and naming the bound step would point at a heading that is
   * not on screen.
   */
  protected filledNotice(): string {
    const filled = this.filledFromProduct();
    const gates = this.ruleGates();
    const conditions = filled
      .map((slot) => gates.find((gate) => gate.id === slot.rowId))
      .filter((gate): gate is RuleGate => gate !== undefined)
      .map((gate) => gateTitleFor(gate));
    const count = filled.length;
    const name = this.programNameLabel();
    // TWO SENTENCES, each agreeing with its own count. One sentence carrying both counts
    // read "1 figures were filled … and 1 of them turn a condition on" the moment a single
    // condition was the only thing filled — wrong in English, and worse in Arabic, where
    // the verb agrees too.
    const names = conditions.join(' · ');
    // The one-and-the-same case gets its own sentence: "One figure was filled … One of them
    // turns a condition on" is two sentences about one figure, and "of them" has nothing to
    // refer back to.
    if (count === 1 && conditions.length === 1) {
      return $localize`:@@bank_programs.income.filled_one_condition:One figure was filled from ${name}:NAME: and it turns a condition on — ${names}:NAMES:. It applies when you save.`;
    }
    const head =
      count === 1
        ? $localize`:@@bank_programs.income.filled_one:One figure was filled from ${name}:NAME:. It applies when you save.`
        : $localize`:@@bank_programs.income.filled_many:${count}:COUNT: figures were filled from ${name}:NAME:. They apply when you save.`;
    if (conditions.length === 0) return head;
    const tail =
      conditions.length === 1
        ? $localize`:@@bank_programs.income.filled_condition_one:One of them turns a condition on — ${names}:NAMES:.`
        : $localize`:@@bank_programs.income.filled_condition_many:${conditions.length}:COUNT: of them turn a condition on — ${names}:NAMES:.`;
    return `${head} ${tail}`;
  }

  /**
   * Put back exactly the boxes the fill touched — and nothing else.
   *
   * PER SLOT, never the whole map. Restoring the load-time snapshot undid every edit made
   * since: switch the way (which prunes the losing way's figures), type the new way's table,
   * then click Undo, and the pruned way came back while the freshly typed one vanished — a
   * state where `filledWayIds` disagrees with `wayId` and Save is refused, with no second
   * undo to escape it.
   */
  protected undoFillFromProduct(): void {
    const before = this.figuresBeforeFill;
    const filled = this.filledFromProduct();
    if (before === null || filled.length === 0) {
      this.clearFillBanner();
      return;
    }
    const next = { ...this.stepFigures() };
    for (const slot of filled) {
      const original = before[slot.id];
      if (original === undefined) delete next[slot.id];
      else next[slot.id] = original;
    }
    this.stepFigures.set(next);
    this.clearFillBanner();
  }

  /**
   * Drop the banner without touching a figure.
   *
   * Called when the fill stops describing the truth: picking a way prunes the losing way's
   * slots (`commitWay`), so an offer to undo figures that no longer exist counts boxes the
   * operator can no longer see.
   */
  private clearFillBanner(): void {
    this.figuresBeforeFill = null;
    this.filledFromProduct.set([]);
  }

  /**
   * Re-read the picked name's rule and take its proof as this program's.
   *
   * The strategy is COPIED onto the program rather than left to the server, because
   * every reader on this page switches on it — the editor's shape, the check panel's
   * sample field, the review row. Copying it keeps them all working against the form
   * alone, which is the same reason the backend stores it on the program.
   *
   * A proof change clears the bank's own tables: they are keyed by the OLD figure (rank
   * rows against a grade answer), so carrying them over would leave the operator looking
   * at a table that cannot match anything. Nothing is lost silently — the tables belong
   * to a name this program no longer uses.
   */
  private async adoptCatalogProof(): Promise<void> {
    const before = this.form.controls.incomeAssumption.controls.strategy.value;
    await this.loadCatalogRule();
    const proof = this.catalogEffectiveRule()?.strategy;
    if (proof === undefined || proof === before) return;

    const income = this.form.controls.incomeAssumption;
    income.controls.strategy.setValue(proof);
    income.controls.strategy.markAsDirty();
    // Back to the catalog's figures, because that is now the only table this program has.
    this.setAmountsSource('catalog');
    this.justDetached.set(false);
    // RE-SEEDED, not cleared. This used to blank all three shapes and leave the operator
    // on an empty editor under a line saying the catalog states a table — true, and
    // invisible. The old tables still have to go: they are keyed by the OLD figure (rank
    // rows against a grade answer) and could match nothing, and `seedFromCatalog` replaces
    // rather than merges, so the new name's rows are the only ones left standing.
    this.seedFromCatalog();
  }

  /** The chosen way's title, as the editor names it — for the name-change confirmation. */
  readonly currentWayTitle = signal<string | null>(null);

  /**
   * The way this bank sells holds none of its own figures — or `null` when it does, or when
   * there is no picked way to speak of.
   *
   * The commonest road to the calculation refusal: picking a way clears the way being left
   * (`commitWay`), and the way picked is empty unless someone typed into it. Its box then
   * shows the PRODUCT's figure in grey beside "Use it" — a placeholder, not a value — so the
   * generic "pick a way and fill its numbers" sent the operator hunting for a fault on a
   * screen that already showed a picked way and a number. This names the way and the fix.
   *
   * Only on a bank's OWN figures: one still on the catalog's has the product's numbers in
   * every box, so an empty picked way there is not something this sentence describes.
   */
  private readonly pickedWayEmpty = computed<{ title: string; productHasFigure: boolean } | null>(
    () => {
      if (!this.productBacked() || this.amountsValue() !== 'own') return null;
      const steps = this.ruleSteps();
      const waysAre = this.ruleWaysAre();
      const chosen = this.wayIdValue();
      const title = this.currentWayTitle();
      if (chosen === null || title === null) return null;
      if (!waysOfRule(steps, waysAre).some((way) => way.id === chosen)) return null;
      if (filledWayIds(steps, this.stepFigures(), waysAre).includes(chosen)) return null;
      return {
        title,
        productHasFigure: filledWayIds(steps, this.ruleCatalogFigures(), waysAre).includes(chosen),
      };
    },
  );

  /**
   * A product with ONE way has nothing to choose, and every surrogate program records the way
   * it sells — so the one way is written without asking, the moment the rule is on hand. A
   * stored way wins (this runs after `applyInitial` has patched the form); marked dirty only
   * when it actually changed, so an untouched edit stays pristine.
   */
  private recordSingleWay(): void {
    if (!this.productBacked()) return;
    const ways = waysOfRule(this.ruleSteps(), this.ruleWaysAre());
    const [only] = ways;
    if (ways.length !== 1 || only === undefined) return;
    const control = this.form.controls.incomeAssumption.controls.wayId;
    if (control.value === only.id) return;
    control.setValue(only.id);
    control.markAsDirty();
  }

  /**
   * The name change, applied — everything that used to run inline in the subscription, so a
   * confirmation can put ALL of it behind OK. Order matters at step 3: the grid is cleared
   * BEFORE the re-read, because `seedCapFromProduct` seeds only into an empty or still-seeded
   * grid, and `capNoMatch` goes with it — one bank's deliberate `reject` must not be carried
   * onto a different product's table.
   */
  private commitNameChange(key: string | null): void {
    const match = this.programNameMembers().find((m) => m.key === key);
    if (match) {
      this.seedFriendlyName(this.form.controls.identity.controls.friendlyName, match.labelEn);
      this.seedFriendlyName(this.form.controls.identity.controls.friendlyNameAr, match.labelAr);
    }
    this.lastPickedNameKey = key;
    const way = this.form.controls.incomeAssumption.controls.wayId;
    if (way.value !== null) {
      way.setValue(null);
      way.markAsDirty();
    }
    this.maxLoanByFact.set(null);
    this.capSeededSignature = null;
    this.capNoMatch = null;
    // The income proof is the NAME's property, so changing the name changes what this program
    // reads. Re-read, then adopt — the alternative is a program still carrying the previous
    // name's proof, which the server refuses on save with a message about a name the operator
    // has already moved away from.
    void this.adoptCatalogProof();
  }

  /**
   * Put the picker back on cancel. A `formControlName`-bound select has a real value accessor,
   * so `setValue` alone repaints it; `emitEvent: false` keeps this subscription from re-entering
   * and asking again. Strictly simpler than the radios' `syncRadios`, whose `[checked]` binding
   * is not re-applied when its value has not changed — do not "fix" this into a DOM write.
   */
  private restoreName(previous: string | null): void {
    this.form.controls.identity.controls.programNameKey.setValue(previous ?? '', {
      emitEvent: false,
    });
    this.resyncProductPicker(previous);
  }

  /**
   * Two clauses, each agreeing with its own count — never one sentence carrying two.
   *
   * Named after the program the operator is LEAVING. `programNameLabel()` is derived from the
   * control, which the picker has already moved, so it answers with the new name — the dialog
   * then read "Armed Forces works its figure out from …" about a way that belongs to Compound
   * Owner. Measured in a browser, not reasoned about.
   */
  private nameChangeBody(loss: NameChangeLoss, previousKey: string | null): string {
    const name = this.labelForNameKey(previousKey);
    const clauses: string[] = [];
    if (loss.wayTitle !== null) {
      clauses.push(
        $localize`:@@bank_programs.name_change.confirm_way:${name}:NAME: works its figure out from: ${loss.wayTitle}:WAY:. That choice goes.`,
      );
    }
    if (loss.typedCapRows === 1) {
      clauses.push(
        $localize`:@@bank_programs.name_change.confirm_cap_one:One maximum-by-answer row you typed goes.`,
      );
    } else if (loss.typedCapRows > 1) {
      const count = loss.typedCapRows;
      clauses.push(
        $localize`:@@bank_programs.name_change.confirm_cap_many:${count}:COUNT: maximum-by-answer rows you typed go.`,
      );
    }
    return clauses.join(' ');
  }

  private keepNameLabel(previousKey: string | null): string {
    return $localize`:@@bank_programs.name_change.confirm_cancel:Keep ${this.labelForNameKey(previousKey)}:OLDNAME:`;
  }

  /** A catalog name key → the words the picker shows, falling back to the key itself. */
  private labelForNameKey(key: string | null): string {
    if (key === null) return '';
    return this.programNameMembers().find((m) => m.key === key)?.labelEn ?? key;
  }

  /** A strategy token → the words the picker used, built-in or registry fact. */
  private incomeMethodLabelFor(strategy: IncomeAssumptionStrategy): string {
    return incomeMethodLabel(strategy, this.incomeFacts());
  }

  /** Reactive view of pricing.isVariableRate — decides which rate key ships. */
  readonly isVariableRateSignal = toSignal(
    this.form.controls.pricing.controls.isVariableRate.valueChanges,
    { initialValue: this.form.controls.pricing.controls.isVariableRate.value },
  );

  // ── Review step (read-back) ──────────────────────────────────────────────
  /** Any-value mirror of the form so the review rows recompute as fields change. */
  private readonly formValue = toSignal(this.form.valueChanges, {
    initialValue: this.form.value,
  });
  readonly emptyValueLabel = $localize`:@@bank_programs.review.empty:Not set`;

  /**
   * The review step is a read-back of what the admin typed — no new inputs, no
   * derived numbers the engine would disagree with. Percentages are trimmed as
   * STRINGS (never parsed to a float, Principle I) and money is grouped digit-wise.
   */
  /**
   * The review's own headings.
   *
   * NOT `labelOf(<step id>)` any more, and the reason is structural rather than a
   * knock-on: the review is deliberately FINER than the rail — a merged money step read
   * back as one twelve-row list is worse to scan than two named halves — so borrowing
   * the rail's vocabulary would print "Amount & pricing" over rows that are only the
   * amount. (`labelOf` on a merged-away id would also throw, but that is the small half.)
   */
  private readonly reviewTitle = {
    income: $localize`:@@bank_programs.review.group.income:Income`,
    program: $localize`:@@bank_programs.review.group.program:Program`,
    calculation: $localize`:@@bank_programs.review.group.calculation:Calculation`,
    amount: $localize`:@@bank_programs.review.group.amount:Amount & duration`,
    pricing: $localize`:@@bank_programs.review.group.pricing:Pricing & fees`,
    eligibility: $localize`:@@bank_programs.review.group.eligibility:Eligibility`,
    documents: $localize`:@@bank_programs.review.group.documents:Documents`,
  } as const;

  readonly reviewGroups = computed<ReviewGroup[]>(() => {
    this.formValue();
    const v = this.form.getRawValue();
    const id = v.identity;
    const bands = this.dbrBands().length;
    // Says WHOSE rate this is, for the reason the duration and the amount rows say whose
    // months and whose amounts: a programme quoted at the product's price is the normal state
    // now that the rate card is gone, and a review printing "24%" without saying where it
    // came from would read as something this bank typed.
    const rateRows: ReviewRow[] = this.rateInherits()
      ? [
          {
            label: $localize`:@@bank_programs.review.rate_base:Base rate`,
            value: $localize`:@@bank_programs.review.rate_inherited:${this.productRateFigure()}:rate: · the product's`,
          },
        ]
      : v.pricing.isVariableRate
        ? [
            {
              label: $localize`:@@bank_programs.review.rate_variable:Rate (variable)`,
              value: pct(v.pricing.currentEffectiveRatePercent),
            },
          ]
        : [
            {
              label: $localize`:@@bank_programs.review.rate_base:Base rate`,
              value: pct(v.pricing.baseRatePercent),
            },
          ];
    // The basis rides WITH the rate, never on its own line elsewhere: a review that shows
    // "24%" and leaves the basis to another screen is the misread §10.6 is about.
    // The basis rides WITH the rate, never on its own line elsewhere — and off the SAME side
    // the figure above came from: a programme reading the product's price reads its basis too
    // (`effectiveRate` replaces the whole statement), so taking this from the form would print
    // a basis that qualifies a figure the engine is not quoting.
    rateRows.push({
      label: $localize`:@@bank_programs.review.rate_basis:Charged on`,
      value: this.rateInherits()
        ? this.productRateBasis()
        : v.pricing.rateBasis === 'flat'
          ? $localize`:@@bank_programs.review.rate_basis_flat:The full amount (flat)`
          : $localize`:@@bank_programs.review.rate_basis_reducing:What is still owed (declining)`,
    });
    if (this.toggles.tieredRates() && this.rateBandsArray.length > 0) {
      rateRows.push({
        label: $localize`:@@bank_programs.review.rate_bands:Rate bands`,
        value: this.countLabel(this.rateBandsArray.length),
      });
    }

    return [
      // Its own group even though it shares a step with the name: what the reviewer is
      // checking is one answer, and folding it into "Program" would bury it under three
      // rows about identity. Edit lands on the income card, which is the top of the step
      // anyway — hence no anchor.
      {
        key: 'income',
        step: this.indexOf('program'),
        title: this.reviewTitle.income,
        rows: [
          {
            label: $localize`:@@bank_programs.review.income_basis:Income`,
            value: incomeBasisLabel(basisOf(id.programType)),
          },
        ],
      },
      {
        key: 'program',
        step: this.indexOf('program'),
        anchor: 'card-program',
        title: this.reviewTitle.program,
        rows: [
          { label: $localize`:@@bank_programs.review.bank:Bank`, value: id.bankName },
          { label: $localize`:@@bank_programs.review.name:Program name`, value: id.friendlyName },
          {
            label: $localize`:@@bank_programs.review.product:Product`,
            value: isLoanCategory(id.productCategory)
              ? categoryLabel(id.productCategory)
              : id.productCategory,
          },
        ],
      },
      // Its own group because it is its own step: an Edit here has to land on the step that
      // asks the question, and the rule is no longer asked on Eligibility.
      ...(this.incomeSurrogateActive()
        ? [
            {
              key: 'calculation',
              step: this.indexOf('calculation'),
              title: this.reviewTitle.calculation,
              rows: [this.incomeRuleReviewRow()],
            },
          ]
        : []),
      {
        key: 'amount',
        step: this.indexOf('money'),
        title: this.reviewTitle.amount,
        rows: [
          {
            label: $localize`:@@bank_programs.review.amount:Loan amount`,
            // Says WHOSE amounts these are, for the reason the duration row below says whose
            // months: a program reading the product's is a normal state, and a review that
            // printed the figures without saying where they came from would read as
            // something this bank had typed. Blank on both sides printed " –  EGP".
            value: this.loanAmountsInherit()
              ? $localize`:@@bank_programs.review.amount_inherited:${money(this.productLoanAmounts()?.minAmountEGP)}:min: – ${money(this.productLoanAmounts()?.maxAmountEGP)}:max: EGP · the product's`
              : `${money(v.loanLimits.minAmountEGP)} – ${money(v.loanLimits.maxAmountEGP)} EGP`,
          },
          {
            label: $localize`:@@bank_programs.review.duration:Duration`,
            // Says WHOSE months these are, not only what they are. A program reading the
            // product's is the normal state for six of Suez Canal Bank's seven auto
            // programmes, and a review that printed "6 years" without saying where it came
            // from would read as something this bank had typed.
            value: this.tenorInherits()
              ? $localize`:@@bank_programs.review.duration_inherited:${this.formatMonths(this.productTenor()?.minMonths ?? 0)}:min: – ${this.formatMonths(this.productTenor()?.maxMonths ?? 0)}:max: · the product's`
              : `${this.formatMonths(v.tenor.minMonths ?? 0)} – ${this.formatMonths(v.tenor.maxMonths ?? 0)}`,
          },
        ],
      },
      {
        key: 'pricing',
        step: this.indexOf('money'),
        anchor: 'card-pricing',
        title: this.reviewTitle.pricing,
        rows: [
          ...rateRows,
          {
            label: $localize`:@@bank_programs.review.admin_fee:Admin fee`,
            value: pct(v.fees.adminFeePercent),
          },
          {
            label: $localize`:@@bank_programs.review.stamp_duty:Stamp duty`,
            value: pct(v.fees.stampDutyPercent),
          },
          {
            label: $localize`:@@bank_programs.review.life_insurance:Life insurance`,
            value: pct(v.fees.lifeInsurancePercent),
          },
        ],
      },
      {
        key: 'eligibility',
        step: this.indexOf('requirements'),
        title: this.reviewTitle.eligibility,
        rows: [
          {
            label: $localize`:@@bank_programs.review.age:Age`,
            value: `${v.eligibility.ageMin} – ${v.eligibility.ageMax}`,
          },
          {
            label: $localize`:@@bank_programs.review.min_income:Minimum income`,
            value: `${money(v.eligibility.minMonthlyIncomeEGP)} EGP`,
          },
          {
            label: $localize`:@@bank_programs.review.min_job:Minimum months in job`,
            value: String(v.eligibility.minMonthsInJob),
          },
          // Read back only where the editor shows it (payslip programs).
          ...(this.incomeSurrogateActive()
            ? []
            : [
                {
                  label: $localize`:@@bank_programs.review.transfer:Transfer types`,
                  value: this.labelsFor('transfer_type', v.eligibility.acceptedTransferTypes),
                },
              ]),
          {
            label: $localize`:@@bank_programs.review.dbr:DBR cap`,
            value: v.eligibility.skipDbrCheck
              ? $localize`:@@bank_programs.review.dbr_skipped:Check skipped`
              : this.dbrFollows()
                ? $localize`:@@bank_programs.review.dbr_catalog:${pct(v.eligibility.dbrCapPercent)}:cap: · from the program catalog`
                : bands > 0
                  ? $localize`:@@bank_programs.review.dbr_banded:${pct(v.eligibility.dbrCapPercent)}:cap: · ${bands}:bands: income bands`
                  : pct(v.eligibility.dbrCapPercent),
          },
          // Only when stated. It is the narrowest of the four caps and it beats the row above,
          // so a review that reads back 50% with no mention of it would be reading back a cap
          // this program does not apply to its own calculation's figure.
          ...(this.ruleCapApplies() && this.dbrOverrideValue()
            ? [
                {
                  label: $localize`:@@bank_programs.review.dbr_rule_cap:Cap for the calculation's figure`,
                  value: pct(this.dbrOverrideValue() ?? ''),
                },
              ]
            : []),
          // v37.10.0 — only when stated: this loan's own instalment limit.
          ...(v.eligibility.installmentCapPercent?.trim()
            ? [
                {
                  label: $localize`:@@bank_programs.review.installment_cap:Limit on this loan's instalment`,
                  value: pct(v.eligibility.installmentCapPercent),
                },
              ]
            : []),
          // Every program type, like the card it reads back: whose table the program quotes,
          // said in words — the defaults (the product's or Manage values'), or this bank's own.
          // An override equal to the defaults is saved as none, so it is reported as the
          // defaults too.
          {
            label: $localize`:@@bank_programs.review.iscore:I-Score tiers`,
            value: this.iScoreReviewText(),
          },
        ],
      },
      {
        key: 'documents',
        step: this.indexOf('requirements'),
        anchor: 'card-documents',
        title: this.reviewTitle.documents,
        rows: [
          {
            label: $localize`:@@bank_programs.review.documents:Required documents`,
            value: this.labelsFor('required_document', this.splitDocuments(v.documents).required),
          },
          {
            label: $localize`:@@bank_programs.review.documents_optional:Optional documents`,
            value: this.labelsFor('required_document', this.splitDocuments(v.documents).optional),
          },
        ],
      },
    ];
  });

  /**
   * How the income is worked out, in one row: the method, how much of its table is filled
   * in, and — when the fact is not set up for this loan type — that the rule will produce
   * nothing. The last part is why this is a row and not a heading: a table can be complete
   * and still never fire.
   */
  private incomeRuleReviewRow(): ReviewRow {
    const draft = this.liveIncomeRuleDraft();
    const label = $localize`:@@bank_programs.review.income_rule:How the income is worked out`;
    // A step pipeline is not one of the eleven methods, so `incomeMethodLabel` returns
    // nothing for it and this row used to open with a stray separator.
    const method =
      draft.strategy === PRODUCT_RULE_STRATEGY
        ? $localize`:@@bank_programs.review.income_rule_steps:worked out step by step`
        : incomeMethodLabel(draft.strategy, this.incomeFacts());
    const parts: string[] = method === '' ? [] : [method];
    // WHOSE amounts, before how many rows. A reviewer glancing at this line needs to
    // know whether the figures are this bank's at all — "4 bands" on a program that
    // inherits describes the catalog's table, not a decision made on this screen.
    if (this.amountsValue() === 'catalog') {
      parts.push($localize`:@@bank_programs.review.income_rule_catalog:catalog amounts`);
    } else {
      parts.push($localize`:@@bank_programs.review.income_rule_own:this bank's own amounts`);
      // A pipeline's figures live per STEP, so counting the two legacy shapes reported
      // "no rows" for a fully filled compound program.
      const rows =
        draft.strategy === PRODUCT_RULE_STRATEGY
          ? this.stepFigureRowCount()
          : this.incomeKeyTable().length || this.incomeBands().length;
      if (rows > 0) parts.push(this.countLabel(rows));
    }
    return { label, value: parts.join(' · ') };
  }

  /**
   * How many FIGURES this bank has typed into a pipeline — rows, bands, scalars and bounds.
   *
   * One number over the whole `stepParams` map rather than per step: the review row answers
   * "has this bank filled its side in", and a per-step breakdown is what the editor above is
   * for.
   */
  private stepFigureRowCount(): number {
    let count = 0;
    for (const figures of Object.values(this.stepFigures())) {
      count += figures.keyTable?.length ?? 0;
      count += figures.bands?.length ?? 0;
      if (figures.scalar?.value) count += 1;
      if (figures.valueEGP) count += 1;
      if (figures.minValue) count += 1;
      if (figures.maxValue) count += 1;
      if (figures.applies === true) count += 1;
    }
    return count;
  }

  /** Enum keys → their registry labels, joined for a review row. */
  private labelsFor(registry: string, keys: readonly string[]): string {
    if (keys.length === 0) return '';
    const members = this.enums.membersFor(registry as never)();
    return keys
      .map((k) => {
        const member = members.find((m) => m.key === k);
        if (!member) return k;
        return this.localeIsAr ? member.labelAr : member.labelEn;
      })
      .join(', ');
  }

  private countLabel(n: number): string {
    return n === 1
      ? $localize`:@@bank_programs.review.count_one:1 band`
      : $localize`:@@bank_programs.review.count_many:${n}:count: bands`;
  }

  /**
   * Income-banded DBR caps (FR-016), authored on this form by the DBR-bands
   * editor: the flat `eligibility.dbrCapPercent` is the program's floor for
   * every income and each band refines it above a salary threshold.
   *
   * Held in a signal rather than a FormArray because the editor owns its own
   * row-level validation and emits whole, already-sorted band lists. On edit the
   * program's stored bands are read in here and written straight back out, so a
   * save never silently wipes bands the admin did not touch.
   */
  readonly dbrBands = signal<DbrBand[]>([]);

  /**
   * The program's maximum loan keyed by an answer. `null` = this program states no such
   * table, which is the common case and the one every existing program is in.
   *
   * A signal rather than a form control for the same reason `dbrBands` is one: it is a
   * nested, variable-length shape, and a `FormArray` of `FormGroup`s whose CONTROLS change
   * with the picked fact is a second source of truth for what the rows are keyed by.
   */
  readonly maxLoanByFact = signal<MaxLoanByFactConfig | null>(null);

  /** Carried, never edited — see `LoanLimitsConfig.maxLoanAdjustments`. */
  private readonly maxLoanAdjustments = signal<NonNullable<
    BankProgramResponse['loanLimits']['maxLoanAdjustments']
  > | null>(null);

  /** Carried, never edited — see `PRICING_KEYS_EDITED_HERE` / `TENOR_KEYS_EDITED_HERE`. */
  private readonly carriedPricing = signal<CarriedPricing>({});
  private readonly carriedTenor = signal<CarriedTenor>({});
  private readonly carriedLoanLimits = signal<CarriedLoanLimits>({});
  private readonly carriedFees = signal<CarriedFees>({});

  /**
   * The cover this bank demands on the car, as its own table — or `null` while it states
   * none, which is every programme on this database until an operator opts one in.
   *
   * A plain signal seeded in `applyInitial`, never `toSignal(control.valueChanges)`: the
   * grid is not a form control, and the three siblings beside it are held this way for the
   * same reason.
   */
  protected readonly carInsuranceRateByFact = signal<FactGridConfig | null>(null);
  /** The loan-amount bands as STORED, kept only to carry each band's `derivation` chain
   *  through a save that did not change its figure — see `serializeRateBands`. */
  private readonly storedRateBands = signal<RateBandMap>({});

  /**
   * A DBR cap per kind of applicant — "50% salaried / 40% self-employed".
   *
   * A signal rather than a form control, exactly like `dbrBands` beside it and for the same
   * reason: it is a map, not a field, and the absorb / serialise pair has to be able to tell
   * "the admin cleared it" from "the admin never touched it".
   *
   * The BUCKETS are the bank's vocabulary, never the questionnaire's — the engine folds a
   * detailed answer (`business_owner_company_owner`) into one of these before it looks. Keys
   * outside this list are refused by the DTO, because a cap the engine never looks up reads
   * as configured on this screen and is dead at quote time.
   */
  // Three rows, as the program catalog states them (v37.8.0, the operator's call): the
  // 'retired' row is back so a bank's override reads the catalog's three rows one for one.
  readonly employmentBuckets = ['salaried', 'self_employed', 'retired'] as const;
  readonly dbrByEmployment = signal<Record<string, string>>({});

  protected employmentBucketLabel(bucket: string): string {
    return EMPLOYMENT_BUCKET_LABELS[bucket]?.() ?? bucket;
  }

  /**
   * What a BLANK row resolves to right now, shown in the field as grey placeholder text.
   *
   * `resolveDbrCap` reads rule override → by employment → bands → flat, so a row left empty
   * lands on the band table when there is one and on the flat cap when there is not. Only the
   * second of those is a single figure; with bands in play there is no one number to show and
   * a confident wrong one is worse than none, so it renders an em dash and the note above the
   * list carries the explanation. Never a value — this must not reach `dbrByEmployment`, or a
   * blank the bank meant would be saved as a stated cap.
   */
  readonly dbrEmploymentFallback = computed<string>(() =>
    this.dbrBands().length > 0 ? '—' : this.dbrFlatCap(),
  );

  /** The same fact in words, since a placeholder attribute is not reliably announced. */
  readonly dbrEmploymentFallbackNote = computed<string>(() =>
    this.dbrBands().length > 0
      ? $localize`:@@bank_programs.eligibility.dbr_by_employment.default_bands:Blank — the income bands above apply.`
      : $localize`:@@bank_programs.eligibility.dbr_by_employment.default_flat:Blank — the cap above applies.`,
  );

  /** Blank REMOVES the row — an empty string would be refused, and means "no cap here". */
  protected setDbrForEmployment(bucket: string, raw: string): void {
    this.dbrEmploymentTouched = true;
    const value = raw.trim();
    this.dbrByEmployment.update((current) => {
      const next = { ...current };
      if (value === '') delete next[bucket];
      else next[bucket] = value;
      return next;
    });
  }

  /** Set once the operator types in a per-applicant row; the product stops filling them. */
  private dbrEmploymentTouched = false;

  // ── Whose debt-burden caps (v37.8.0) ──────────────────────────────────────────────
  //
  // The program catalog states them (the product's page for a no-payslip name, the name's own
  // page otherwise) and a program FOLLOWS them until the bank overrides. The server is the
  // authority: a save with `dbrSource: 'catalog'` has the catalog's caps written over whatever
  // eligibility it carried, and every later catalog save rewrites them again. The form only
  // shows them and sends the choice.

  /** Whose caps this program holds. A new program follows the catalog when it states some. */
  protected readonly dbrSource = signal<DbrSource>('own');

  /** The program catalog's caps for the picked name, or `null` when it states none. */
  protected readonly catalogDbr = computed<DbrDefaults | null>(() => {
    const cat = this.catalogRule()?.catalogDbr ?? null;
    return cat?.dbrCapPercent ? cat : null;
  });

  /** Following AND there is something to follow; otherwise the card is the bank's own boxes. */
  protected readonly dbrFollows = computed<boolean>(
    () => this.dbrSource() === 'catalog' && this.catalogDbr() !== null,
  );

  /** The catalog name, in the dashboard's language, for the card's sentences. */
  protected readonly catalogNameLabel = computed<string>(() => {
    const rule = this.catalogRule();
    if (rule === null) return '';
    return this.localeIsAr ? rule.labelAr : rule.labelEn;
  });

  /** Where the catalog's caps are typed: the product's Amount step, or the name's own page. */
  protected readonly catalogDbrLink = computed<string[]>(() => {
    const rule = this.catalogRule();
    if (rule?.surrogateProduct) return ['/program-catalog/products', rule.surrogateProduct.key];
    return ['/program-catalog', this.programNameKeyValue()];
  });

  /** Set once the operator chooses here; a name re-pick then never flips the choice back. */
  private dbrSourceChosen = false;

  protected readonly dbrOverrideAria = $localize`:@@bank_programs.dbr.override_aria:Override for this bank: debt-burden caps`;

  /**
   * "Override for this bank": the catalog's caps become this bank's own boxes, as they are,
   * and the operator changes what differs. Nothing typed afterwards reaches the catalog.
   */
  protected overrideCatalogDbr(): void {
    this.dbrSourceChosen = true;
    this.showCatalogDbr();
    this.dbrSource.set('own');
    this.form.markAsDirty();
  }

  /** "Back to the program catalog's figures": follow again, income caps dropped. */
  protected followCatalogDbr(): void {
    if (this.catalogDbr() === null) return;
    this.dbrSourceChosen = true;
    this.dbrSource.set('catalog');
    this.showCatalogDbr();
    this.form.markAsDirty();
  }

  /**
   * The catalog's caps into the card's controls, so the payload carries what the server will
   * store anyway and an override starts from exactly what was followed.
   */
  private showCatalogDbr(): void {
    const cat = this.catalogDbr();
    if (cat === null) return;
    this.form.controls.eligibility.controls.dbrCapPercent.setValue(cat.dbrCapPercent ?? '');
    this.dbrByEmployment.set({ ...(cat.dbrCapPercentByEmploymentType ?? {}) });
    this.dbrBands.set([]);
  }

  /**
   * Run on every catalog read (a name pick or re-pick, and the first load). A NEW program
   * follows when the catalog states caps and starts on the form's default when it does not;
   * a follower shows the catalog's current figures; a follower whose new name states none
   * keeps the figures it showed, as its own. An edit or a copy keeps what it was given.
   */
  private syncDbrWithCatalog(): void {
    const isCreate = !this.editProgramCode() && !this.route.snapshot.queryParamMap.has('copy');
    if (isCreate && !this.dbrSourceChosen) {
      const cap = this.form.controls.eligibility.controls.dbrCapPercent;
      if (this.catalogDbr() !== null && !cap.dirty && !this.dbrEmploymentTouched) {
        this.dbrSource.set('catalog');
      } else if (this.catalogDbr() === null) {
        this.dbrSource.set('own');
        if (!cap.dirty) cap.setValue(DEFAULT_DBR_CAP_PERCENT);
        if (!this.dbrEmploymentTouched) this.dbrByEmployment.set({});
      }
    }
    if (this.dbrSource() !== 'catalog') return;
    if (this.catalogDbr() === null) this.dbrSource.set('own');
    else this.showCatalogDbr();
  }

  /**
   * A NEW car program starts its Money step from the product's Bank defaults: the loan size,
   * the term, the rate and the plans by down payment, COPIED into this program's own fields so
   * the bank edits its figures rather than following the product's. Same terms as the DBR
   * seed above: a plain create only, and never over a box the operator has typed in.
   */
  private seedMoneyFromProduct(): void {
    if (this.editProgramCode() || this.route.snapshot.queryParamMap.has('copy')) return;
    if (!this.isAutoLoan()) return;
    const product = this.catalogRule()?.surrogateProduct ?? null;
    if (product === null) return;
    const limits = this.form.controls.loanLimits;
    const amounts = product.loanAmountDefaults;
    if (amounts && !limits.controls.minAmountEGP.dirty && !limits.controls.maxAmountEGP.dirty) {
      limits.patchValue({ minAmountEGP: amounts.minAmountEGP, maxAmountEGP: amounts.maxAmountEGP });
    }
    const tenor = product.tenorDefaults;
    const t = this.form.controls.tenor;
    if (tenor && !t.controls.minMonths.dirty && !t.controls.maxMonths.dirty) {
      t.patchValue({ minMonths: tenor.minMonths, maxMonths: tenor.maxMonths });
    }
    const rate = product.rateDefaults;
    const base = this.pricingGroup.controls.baseRatePercent;
    if (rate && !rate.isVariableRate && rate.baseRatePercent && !base?.dirty) {
      this.pricingGroup.patchValue({
        baseRatePercent: rate.baseRatePercent,
        rateBasis: rate.rateBasis ?? 'reducing',
      });
    }
    if (product.planDefaults && this.ownPlans() === null) this.stateOwnPlans();
  }

  // ── The fourth cap on the Debt burden card: the income rule's own ──────────────────
  //
  // The VALUE stays where it has always been, on `incomeAssumption` — it is scoped to the
  // method, the payload writes it there, the backend carries it as a policy key, and it is
  // cleared when the method loses its shape and when the program stops being surrogate. Only
  // the field moved. Reading and writing it from here is what lets the card that already owns
  // the other three caps own this one too, without a second copy of the figure anywhere.

  /**
   * Does the rule's cap have anything to apply to on this program?
   *
   * Two conditions, and each rules out a box with no consequence. A payslip program reads no
   * rule at all. A surrogate program whose method states no figure of its own (`shape: 'none'`
   * — a declared salary used as-is) produces a `declared` origin, and the resolver is handed
   * the override only for a surrogate-derived income.
   *
   * Through `incomeMethodShape`, the same derivation the payload builder uses, so the screen
   * and the request cannot disagree about whether the method states a figure.
   */
  readonly ruleCapApplies = computed<boolean>(() => {
    if (!this.incomeSurrogateActive()) return false;
    this.formValue();
    const strategy = this.form.getRawValue().incomeAssumption.strategy;
    return incomeMethodShape(strategy, this.incomeFacts()) !== 'none';
  });

  /** Whether any by-applicant row is filled — which changes what a blank rule cap falls to. */
  protected readonly dbrByEmploymentSet = computed<boolean>(
    () => Object.keys(this.dbrByEmployment()).length > 0,
  );

  /**
   * Named by its own accessible label rather than by the heading above it.
   *
   * One field under a heading takes no visible label — a second "Cap" beside a heading that
   * already says "Cap for the calculation's figure" is the same word twice — but "edit text,
   * blank" is not a name, so the field carries the heading's words itself.
   */
  protected readonly dbrRuleCapAriaLabel = $localize`:@@bank_programs.eligibility.dbr_rule_cap.aria:Debt-burden cap for the calculation's figure, per cent`;

  /**
   * What a blank rule cap falls through to, shown in grey in the empty field.
   *
   * `—` once anything above narrows by who or by what they earn, because then the answer
   * depends on the applicant and a single figure here would be one of several. Same
   * construction as `dbrEmploymentFallback` one block up, one term longer: the by-applicant
   * map beats the bands, and both beat the flat cap, so either of them being present is
   * enough to make "what applies instead" un-nameable as one number.
   */
  readonly dbrRuleCapFallback = computed<string>(() => {
    // The PRODUCT's cap first, because that is what a blank box actually resolves to: the
    // engine reads the product's for any program that states none (`withInheritedDbrCap`).
    // Showing this bank's flat cap there was true until the product stated one and false
    // afterwards, on the field whose whole job is saying what blank means.
    const product = this.productDbrCap();
    if (product !== null) return product;
    return this.dbrBands().length > 0 || this.dbrByEmploymentSet() ? '—' : this.dbrFlatCap();
  });

  /** The same fact in words, since a placeholder attribute is not reliably announced. */
  readonly dbrRuleCapFallbackNote = computed<string>(() => {
    const product = this.productDbrCap();
    if (product !== null) {
      return $localize`:@@bank_programs.eligibility.dbr_rule_cap.default_product:Blank — the product's cap of ${product}:cap:% applies to the calculation's figure.`;
    }
    return this.dbrBands().length > 0 || this.dbrByEmploymentSet()
      ? $localize`:@@bank_programs.eligibility.dbr_rule_cap.default_narrowed:Blank — the caps above apply.`
      : $localize`:@@bank_programs.eligibility.dbr_rule_cap.default_flat:Blank — the cap above applies.`;
  });

  /**
   * The debt-burden cap the picked name's PRODUCT states, or `null`.
   *
   * Read from the catalog rule this page already fetches, so it follows a name re-pick with no
   * second request. Never written into this program's control: the value is the product's, and
   * copying it into the box would freeze a live default into this bank's own figure.
   */
  readonly productDbrCap = computed<string | null>(() => {
    const raw = this.catalogEffectiveRule()?.dbrCapPercentOverride;
    return raw === null || raw === undefined || raw.trim() === '' ? null : raw.trim();
  });

  /**
   * The verdict on the rule cap: empty is legal, anything else must be in (0, 100].
   *
   * NOT gated on touched or dirty, unlike the inline check this replaces. That one was
   * display-only — the control carries no validator and the value is not in
   * `incomeRuleError()` — so an out-of-range cap drew a red line, let Continue through, let
   * Save through, and was refused by the server as `INCOME_RULE_DBR_OVERRIDE_INVALID` three
   * steps back from the field. It is a step verdict now (see `signalIssues`), and a step gate
   * that waits for a blur is a step gate an operator can walk past with the caret still in
   * the box.
   */
  readonly dbrOverrideError = computed<boolean>(() => {
    const raw = this.dbrOverrideValue();
    if (raw === null) return false;
    const value = Number(raw);
    return !Number.isFinite(value) || value <= 0 || value > 100;
  });

  /** Blank means "use the caps above", which is the common case — so it stores `null`. */
  protected setDbrOverride(raw: string): void {
    const value = raw.trim();
    const control = this.form.controls.incomeAssumption.controls.dbrCapPercentOverride;
    control.setValue(value === '' ? null : value);
    control.markAsDirty();
  }

  /**
   * Feature 011 — the two TABLE shapes of the income rule.
   *
   * Signals rather than `FormArray`s, mirroring `dbrBands` above. The band table's
   * edges are LINKED (a band's end is the next band's start), so a `FormArray` would
   * give each boundary two owners — the array's control and the relink — which is
   * precisely how a gap nobody typed appears.
   */
  readonly incomeKeyTable = signal<IncomeKeyTableRow[]>([]);
  readonly incomeBands = signal<IncomeBand[]>([]);

  /**
   * Mark the rule dirty from a signal-backed edit.
   *
   * The figures live in a signal rather than in controls (the catalog decides how many there
   * are), and a signal cannot make the form dirty by itself — without this, an operator could
   * type a whole cap table and the wizard would still believe nothing had changed and let
   * them navigate away.
   */
  markIncomeRuleDirty(): void {
    this.form.controls.incomeAssumption.markAsDirty();
  }

  /**
   * The rule EXACTLY as it stands on screen, including unsaved edits.
   *
   * Recomputed from the same form value the save payload is built from, so nothing
   * downstream can read a rule different from the one Save would send.
   */
  readonly liveIncomeRuleDraft = computed<IncomeAssumptionConfig>(() => {
    // Touching the two table signals registers them as dependencies, so editing a row
    // re-derives the draft the panel holds.
    this.incomeKeyTable();
    this.incomeBands();
    // `formValue` is the existing any-value mirror of `form.valueChanges` — reading it
    // is what makes this recompute when the method select or a policy control moves.
    // The RAW value is then used, because `getRawValue()` includes disabled controls
    // and `formValue` alone would not.
    this.formValue();
    return this.incomeAssumptionPayload(this.form.getRawValue().incomeAssumption);
  });

  /**
   * The saved program's code, or `null` while creating.
   *
   * The check panel needs it because the check runs against THIS program's own rate,
   * fees, tenor and limits — a rule checked against nothing in particular would
   * produce an installment no bank would ever offer, which is worse than no check.
   */
  /**
   * A product rule's STRUCTURE, read off the catalog name's own rule.
   *
   * The wizard already fetches that rule for the whose-amounts card, so this adds no request.
   * It comes from there rather than from the program because the program does not store it:
   * `stripCatalogStructure` removes it on save, precisely so a bank cannot end up running a
   * pipeline the catalog has since changed.
   */
  readonly ruleSteps = computed<readonly RuleStep[]>(
    () => this.catalogEffectiveRule()?.steps ?? [],
  );
  readonly ruleGates = computed<readonly RuleGate[]>(
    () => this.catalogEffectiveRule()?.gates ?? [],
  );
  readonly ruleOutput = computed<ProductRuleOutput | null>(
    () => this.catalogEffectiveRule()?.output ?? null,
  );
  /**
   * Whether this product sells ONE of its ways, from the catalog rule beside the steps.
   *
   * The catalog's, like the steps — a bank cannot restate what the product IS. It travels on
   * the rule rather than being fetched from the product's form, because the rule is what both
   * the wizard and the server hold, and a calculation authored by hand has no form at all.
   */
  readonly ruleWaysAre = computed<WaysAre>(() => this.catalogEffectiveRule()?.waysAre ?? null);

  /**
   * Whether a surrogate PRODUCT stands behind the rule — which is what makes a way REQUIRED
   * (the server's `surrogateProductKey` gate). A name holding its own hand-wired rule is asked
   * for none, and neither is a payslip program.
   */
  readonly productBacked = computed<boolean>(() => catalogRuleIsProductBacked(this.catalogRule()));

  /**
   * The amount fields wait for the method. True only while a program WITH a choice of ways has
   * not made it — inert by construction for a payslip program (no steps), a single-way product
   * and a combined product, whose one way is recorded without asking. A create-time state in
   * practice: the backfill named every existing program's way, so an edit never opens locked.
   *
   * Only the POINTER is refused, never the control (`[attr.disabled]`, not `.disable()`): a
   * disabled control drops out of the group's validity, so the step would report itself
   * complete with two empty required fields, and it emits through `valueChanges`, which
   * every signal on this page hangs off. The Sharia checkbox states the same rule.
   */
  readonly amountsLocked = computed<boolean>(
    () =>
      this.incomeSurrogateActive() &&
      mustPickWayFirst(this.ruleSteps(), this.ruleWaysAre(), this.wayIdValue()),
  );

  /**
   * The rule's own debt-burden cap, when the bank stated one.
   *
   * Read by the field on the Debt burden card, by its verdict, and by the review row. Trimmed
   * to `null` when blank, which is what "use the caps above" is stored as.
   */
  readonly dbrOverrideValue = computed<string | null>(() => {
    this.formValue();
    const raw = this.form.getRawValue().incomeAssumption.dbrCapPercentOverride;
    return typeof raw === 'string' && raw.trim() !== '' ? raw.trim() : null;
  });

  /**
   * The surrogate product's own figures, whole.
   *
   * Not pruned to the chosen way: the editor already hides the ways this bank does not sell,
   * and `catalog-defaults.ts` narrows by `wayOwnedSlots` — which is the ONE owner of that
   * split. A second pruning here would be free to disagree with it.
   *
   * Cloned, for the hazard `cloneStepFigures` exists for: the editor writes into whatever it
   * is handed, and the operator's first keystroke would otherwise edit the catalog copy this
   * program is departing from.
   */
  readonly ruleCatalogFigures = computed<Record<string, StepFigures>>(() =>
    cloneStepFigures(this.catalogEffectiveRule()?.stepParams),
  );

  /**
   * The maximum-loan grid the picked name's product declares, or `null`.
   *
   * A property of the NAME's product, which is why it rides the rule payload this page
   * already fetches on load and on every name re-pick: changing the name re-shapes the grid
   * with no second request and no ordering to get wrong.
   */
  readonly productCap = computed<ProductCapShape | null>(
    () => this.catalogRule()?.surrogateProduct?.cap ?? null,
  );

  /**
   * The amounts a NEW program starts that grid from. Empty is the normal state.
   *
   * Withheld on an edit, deliberately. A grid that rendered the product's figures without
   * storing them would show six numbers that do not exist; and seeding them into a live
   * program would give it a maximum it has never had, silently, on a screen the operator
   * opened to change a fee. An existing program shows what it holds, and its empty boxes are
   * reported as empty.
   */
  readonly productCapDefaults = computed<readonly MaxLoanByFactRow[]>(() =>
    this.editProgramCode() ? [] : (this.catalogRule()?.surrogateProduct?.capDefaults ?? []),
  );

  // --- the product's default loan duration -------------------------------------------------
  //
  // The THIRD state this card has to be able to draw, and the reason two would be a lie: a
  // program with empty duration boxes is not a program with something left to fill in, it is a
  // program lending over the product's months. Mirrors the I-Score tier row one step to the
  // left (`product-rule-editor.component.ts`), down to the two verbs.

  /**
   * The months the product states, or `null` when it states none.
   *
   * A property of the NAME's product, like `productCap` above, so it rides the rule payload
   * this page already fetches on load and on every name re-pick. Changing the name can
   * therefore change whether this card has three states or one, with no second request.
   */
  // --- the product's PLAN tables, and whose this program reads ---

  /**
   * Whose plan tables this program reads. ABSENT READS AS `'own'`.
   *
   * A signal and not a control, like the grids themselves: it is one word with two values and
   * a whole `FormControl` for it would put a second authority beside the verbs below.
   */
  readonly plansSource = signal<PlansSource>(newProgramDefaults().plansSource);

  /**
   * v36.4.0 — the bank's CASES: answers that together replace a figure, or refuse. Held here
   * and posted whole with the program, like the plans; edited on the Money step of a car
   * program (`ProgramCasesEditorComponent`).
   */
  readonly cases = signal<ProgramCase[]>([]);

  protected onCasesChange(next: ProgramCase[]): void {
    this.cases.set(next);
    this.markPlansDirty();
  }

  readonly productPlans = computed<PlanDefaults | null>(
    () => this.catalogRule()?.surrogateProduct?.planDefaults ?? null,
  );

  /** Could this program read the product's tables if it said so? */
  readonly plansInheritable = computed<boolean>(() => this.productPlans() !== null);

  /** Is it reading them right now? */
  readonly plansInherits = computed<boolean>(
    () => this.plansInheritable() && this.plansSource() === 'product',
  );

  /**
   * Is every applicant priced by a rate TABLE rather than by the flat base rate?
   *
   * Mirrors the server's `aRateGridPrices` exactly, and has to: that check is what decides
   * whether a blank base rate saves, so a wizard that asterisked the field anyway would be
   * demanding a figure the save does not want — and one the table outranks for everybody.
   *
   * BOTH HALVES, as on the server. A grid must apply — this program's own, or the product's
   * when it reads the product's plans — and it must REFUSE on no-match: `useFallback` sends
   * an unmatched applicant down the cascade to this very box, so a blank one there is a
   * quote that fails, not a quote the table priced.
   */
  readonly ratePricedByTable = computed<boolean>(() => {
    // The own grid only counts when it is switched on and would actually be sent — the same
    // three conditions `payloadFromForm` spreads it under.
    const own = !this.plansInherits() && this.toggles.rateGrid() ? this.rateByFact() : null;
    const grid = own ?? (this.plansInherits() ? (this.productPlans()?.rateByFact ?? null) : null);
    return grid?.onNoMatch === 'reject';
  });

  /** How many tables the product states, for the statement in the inheriting card. */
  readonly productPlanCount = computed<number>(() => Object.keys(this.productPlans() ?? {}).length);

  /**
   * THIS BANK's six tables as the one object the plan card edits, or `null` when it states none.
   *
   * Each grid is read under exactly the condition `payloadFromForm` sends it under — a rate or
   * cover table whose toggle is off is held but not sent, so the card must not draw it either,
   * or it would show a figure the save drops.
   */
  readonly ownPlans = computed<PlanDefaults | null>(() => {
    const out: PlanDefaults = {};
    const rate = this.rateByFact();
    if (this.toggles.rateGrid() && rate !== null) out.rateByFact = rate;
    const maxMonths = this.maxMonthsByFact();
    if (this.toggles.vehicleGrid() && maxMonths !== null) out.maxMonthsByFact = maxMonths;
    const cover = this.carInsuranceRateByFact();
    if (this.carInsuranceOn() && cover !== null) out.carInsuranceRateByFact = cover;
    const ltv = this.ltvCeilingByFact();
    if (ltv !== null) out.ltvCeilingByFact = ltv;
    const minAmount = this.minAmountByFact();
    if (minAmount !== null) out.minAmountByFact = minAmount;
    const minMonths = this.minMonthsByFact();
    if (minMonths !== null) out.minMonthsByFact = minMonths;
    // Only when keyed on the down payment: the plans table draws deposit rows, and a car-age
    // table keyed on something else (ADIB's, by where the car was built) is kept and saved as
    // it is, not drawn here — one such table would stop the whole card from drawing.
    const ageAtEnd = this.maxCarAgeAtEndYearsByFact();
    if (ageAtEnd !== null && keyedByDeposit(ageAtEnd)) out.maxCarAgeAtEndYearsByFact = ageAtEnd;
    return Object.keys(out).length > 0 ? out : null;
  });

  /**
   * What the plan card draws: the product's tables while this bank reads them, its own after.
   *
   * The same card in both states, so the product's figures ARE the defaults the bank sees and
   * edits in place — the first change takes a copy (`onPlanCardGrids`), exactly what "Set this
   * bank's own plans" did, without a button between the operator and the figure.
   */
  readonly planCardGrids = computed<PlanDefaults | null>(() =>
    this.plansInherits() ? this.productPlans() : this.ownPlans(),
  );

  /**
   * Is the plan card on screen? Only under a product that states plans, and only while the
   * tables can be drawn as one card. Otherwise the per-table editors below stand, as before —
   * a program under no such product, or one that stated no plans, sees no change.
   */
  readonly planCardShown = computed<boolean>(
    () =>
      (this.plansInheritable() || this.isAutoLoan()) &&
      planRowsFrom(this.planCardGrids()) !== null,
  );

  /**
   * A car program with no plan table yet: one button starts it. Every car program edits its
   * plans in the one table (2026-11-20), so the per-table editors stay hidden behind it. A
   * program whose tables cannot be drawn as one table keeps those editors.
   */
  readonly planStartShown = computed<boolean>(
    () => this.isAutoLoan() && !this.plansInherits() && this.ownPlans() === null,
  );

  /** This program's own figures today, as each new column's starting value. */
  protected planStartFigures(): Partial<Record<PlanSlotKey, string>> {
    const v = this.form.getRawValue();
    const text = (x: unknown): string => (x === null || x === undefined ? '' : String(x));
    return {
      rateByFact: text(v.pricing.baseRatePercent),
      maxMonthsByFact: text(v.tenor.maxMonths),
      minMonthsByFact: text(v.tenor.minMonths),
      ltvCeilingByFact: text(v.loanLimits.ltvCeilingPercent),
      minAmountByFact: text(v.loanLimits.minAmountEGP),
    };
  }

  /**
   * Choice questions no fact reads yet, offered in the table's "which answer" list: any
   * question can price a car (e.g. "Do you want car insurance?"). Loaded once.
   */
  protected readonly planQuestions = signal<ReadonlyArray<{ code: string; label: string }>>([]);

  private async loadPlanQuestions(): Promise<void> {
    try {
      const isAr = document.documentElement.lang.startsWith('ar');
      const rows = (await this.api.listMethodQuestions()).data;
      this.planQuestions.set(
        rows
          .filter((q) => q.type === 'SINGLE_SELECT' && q.factKey === null)
          .map((q) => ({ code: q.code, label: (isAr ? q.labelAr : q.labelEn) || q.labelEn })),
      );
    } catch {
      // Not fatal: the table still offers every answer a fact already reads.
      this.planQuestions.set([]);
    }
  }

  /** A question picked in the table: give it a fact, so the table can key on its answers. */
  protected async bindPlanQuestion(code: string): Promise<void> {
    try {
      await this.api.ensureMethodFact(code);
      await this.enums.refresh('surrogate_fact');
      this.planQuestions.set(this.planQuestions().filter((q) => q.code !== code));
    } catch (err) {
      const envelope = (err as { error?: { code?: string; meta?: Record<string, unknown> } })
        ?.error;
      this.message.error(
        this.errorsService.toLocalizedMessage(
          (envelope?.code ?? 'INTERNAL_ERROR') as never,
          envelope?.meta,
        ),
      );
    }
  }

  /** "Start the table": one row for every down payment, at this program's own rate. */
  startPlans(): void {
    this.onPlanCardGrids({
      rateByFact: {
        axes: [{ factKey: 'car_down_payment_percent' }],
        cells: [
          {
            keys: [{ fromInclusive: '0', toExclusive: null }],
            value: this.planStartFigures().rateByFact ?? '',
          },
        ],
        onNoMatch: 'reject',
      },
    } as PlanDefaults);
  }

  /** A half-typed row in this bank's own plans. The product's are checked on its own screen. */
  readonly planCardError = computed<boolean>(
    () =>
      this.planCardShown() && !this.plansInherits() && planRowsErrorFor(this.ownPlans()) !== null,
  );

  /**
   * The plan card wrote something back — a figure, a band, a case, or a removal.
   *
   * While this bank reads the product's plans, the first change is where it takes its own
   * copy: cloned whole, because the editor's writers hand back the product's untouched grids
   * by reference, and the next keystroke would otherwise edit the catalog copy this program
   * is departing from. No confirm on a removal: nothing is saved until Save, and "Back to the
   * product's plans" undoes the lot.
   */
  onPlanCardGrids(next: PlanDefaults | null): void {
    if (next === this.planCardGrids()) return;
    const plans = next === null ? null : structuredClone(next);
    this.rateByFact.set(plans?.rateByFact ?? null);
    this.maxMonthsByFact.set(plans?.maxMonthsByFact ?? null);
    this.carInsuranceRateByFact.set(plans?.carInsuranceRateByFact ?? null);
    this.ltvCeilingByFact.set(plans?.ltvCeilingByFact ?? null);
    this.minAmountByFact.set(plans?.minAmountByFact ?? null);
    this.minMonthsByFact.set(plans?.minMonthsByFact ?? null);
    // A car-age table keyed on something other than the deposit is not on the card (see
    // `ownPlans`), so the card never hands it back — keep it rather than read that as a removal.
    const ageNow = this.maxCarAgeAtEndYearsByFact();
    if (ageNow === null || keyedByDeposit(ageNow)) {
      this.maxCarAgeAtEndYearsByFact.set(plans?.maxCarAgeAtEndYearsByFact ?? null);
    }
    // The toggles follow the tables, or a table the card shows is one the save drops.
    this.toggles.rateGrid.set(this.rateByFact() !== null);
    this.toggles.vehicleGrid.set(this.maxMonthsByFact() !== null);
    this.toggles.carInsuranceGrid.set(this.carInsuranceRateByFact() !== null);
    this.plansSource.set('own');
    this.markPlansDirty();
  }

  /**
   * Take the product's tables as this bank's own — a COPY, exactly as `stateOwnTenor` is.
   *
   * The grids are copied into this program's own signals so the first edit changes this
   * bank's figures and nothing else. Nothing is shared by reference: a stored copy that went
   * on following the product would be neither of the two things the operator can pick.
   */
  stateOwnPlans(): void {
    const plans = this.productPlans();
    if (plans !== null) {
      if (plans.rateByFact !== undefined) this.rateByFact.set(structuredClone(plans.rateByFact));
      if (plans.maxMonthsByFact !== undefined) {
        this.maxMonthsByFact.set(structuredClone(plans.maxMonthsByFact));
      }
      // ALL SIX, not only the ones with editors. Copying a subset is the whole loss: the
      // four below cap the financed share, floor the loan, floor the term and state the
      // cover the bank demands, so a copy that skipped them turned "take these as your own"
      // into "drop four of them" — and the programme fell back to a flat scalar share, a
      // 100,000 floor, the product's outer term and NO cover requirement at all, silently,
      // on an immutable offer.
      if (plans.ltvCeilingByFact !== undefined) {
        this.ltvCeilingByFact.set(structuredClone(plans.ltvCeilingByFact));
      }
      if (plans.minAmountByFact !== undefined) {
        this.minAmountByFact.set(structuredClone(plans.minAmountByFact));
      }
      if (plans.minMonthsByFact !== undefined) {
        this.minMonthsByFact.set(structuredClone(plans.minMonthsByFact));
      }
      if (plans.carInsuranceRateByFact !== undefined) {
        this.carInsuranceRateByFact.set(structuredClone(plans.carInsuranceRateByFact));
      }
      if (plans.maxCarAgeAtEndYearsByFact !== undefined) {
        this.maxCarAgeAtEndYearsByFact.set(structuredClone(plans.maxCarAgeAtEndYearsByFact));
      }
      // The car pricing card's other two (v37.0.0).
      if (plans.interestFreeYearsByFact !== undefined) {
        this.interestFreeYearsByFact.set(structuredClone(plans.interestFreeYearsByFact));
      }
      if (plans.maxVehicleAgeYearsByFact !== undefined) {
        this.maxVehicleAgeYearsByFact.set(structuredClone(plans.maxVehicleAgeYearsByFact));
      }
      // The toggles follow the copy, or the tables that DO have editors are held in signals
      // nothing renders and nothing emits — a copy that saves as a delete.
      this.toggles.rateGrid.set(this.rateByFact() !== null);
      this.toggles.vehicleGrid.set(this.maxMonthsByFact() !== null);
      this.toggles.carInsuranceGrid.set(this.carInsuranceRateByFact() !== null);
    }
    this.plansSource.set('own');
    this.markPlansDirty();
  }

  /**
   * Back to the product's tables — CLEARS this bank's own rather than storing a copy.
   *
   * A copy would stop following, which is the opposite of what the button says.
   */
  backToProductPlans(): void {
    this.rateByFact.set(null);
    this.maxMonthsByFact.set(null);
    // All five again, and here the completeness is load-bearing in the other direction: a
    // grid left on the programme WINS over the product's even under `plansSource: 'product'`
    // (`plan-inherit.ts`), so a partial clear leaves the card saying "the product's plans
    // apply" over a share this bank is still stating for itself.
    this.ltvCeilingByFact.set(null);
    this.minAmountByFact.set(null);
    this.minMonthsByFact.set(null);
    this.maxCarAgeAtEndYearsByFact.set(null);
    this.interestFreeYearsByFact.set(null);
    this.maxVehicleAgeYearsByFact.set(null);
    this.carInsuranceRateByFact.set(null);
    this.toggles.rateGrid.set(false);
    this.toggles.vehicleGrid.set(false);
    this.toggles.carInsuranceGrid.set(false);
    this.plansSource.set('product');
    this.markPlansDirty();
  }

  /**
   * The explicit opt-out: this bank prices, lends and caps by nothing the deposit says.
   *
   * `'own'` with no grid, which `plan-inherit.ts` documents as exactly this state. It is not
   * the same as the button above it — that one takes a COPY to edit — and it is not the same
   * as a blank product either: a product may state five tables and a bank still decline all
   * five, which is the case the selector exists to make sayable at all.
   */
  stateNoPlans(): void {
    this.rateByFact.set(null);
    this.maxMonthsByFact.set(null);
    this.ltvCeilingByFact.set(null);
    this.minAmountByFact.set(null);
    this.minMonthsByFact.set(null);
    this.maxCarAgeAtEndYearsByFact.set(null);
    this.interestFreeYearsByFact.set(null);
    this.maxVehicleAgeYearsByFact.set(null);
    this.carInsuranceRateByFact.set(null);
    this.toggles.rateGrid.set(false);
    this.toggles.vehicleGrid.set(false);
    this.toggles.carInsuranceGrid.set(false);
    this.plansSource.set('own');
    this.markPlansDirty();
  }

  private markPlansDirty(): void {
    // A signal write is not a form change, so the save button is told explicitly.
    this.form.markAsDirty();
  }

  /**
   * THIS BANK's I-Score tiers — the share of the worked-out figure it counts at each bureau
   * score. Empty = it states none, and the defaults apply: the product's tiers when the product
   * states some, else the I-Score classes on Manage values.
   *
   * When it states some they are an OVERRIDE of those defaults: always cut on the defaults'
   * own ranges (`setIScoreFigure` writes the rows' edges, never typed ones), so the only thing
   * a bank ever says here is a percentage per class.
   *
   * A signal rather than a form control, exactly like `dbrBands` above and for the same
   * reason: the table owns its own row-level validation and emits single figures.
   */
  readonly iScoreTiers = signal<IncomeBand[]>([]);

  /**
   * This bank's "No I-Score" figure — the share counted when the applicant gave no score.
   * `''` while it states none. Stored beside the bands as `noScorePercent`; without it an
   * override would quietly count a blank score at 100% where Manage values says 85.
   */
  readonly iScoreNoScorePercent = signal<string>('');

  /** The tiers the product states, when this program's catalog name sells one. */
  readonly productIScoreTiers = computed<IncomeBand[]>(
    () => this.catalogRule()?.surrogateProduct?.iScoreDefaults?.bands ?? [],
  );

  /** Does the product behind this program state a table of its own? */
  readonly iScoreInheritable = computed<boolean>(() => this.productIScoreTiers().length > 0);

  /** The I-Score classes on Manage values, as rows — loaded once, `[]` if unreachable. */
  protected readonly iScoreClasses = signal<IScoreClassRow[]>([]);

  /**
   * Whose table this program quotes while it states none — the server's own order
   * (`effectiveIScoreTiers`): the product's, else the shared classes. `null` when neither is
   * there to quote, and then every score counts in full.
   */
  readonly iScoreBaseSource = computed<'product' | 'platform' | null>(() => {
    if (this.iScoreInheritable()) return 'product';
    return this.iScoreClasses().length > 0 ? 'platform' : null;
  });

  /** The rows of the table: the defaults, one per class, each with its default figure. */
  readonly iScoreBaseRows = computed<IScoreClassRow[]>(() => {
    const source = this.iScoreBaseSource();
    if (source === 'platform') return this.iScoreClasses();
    if (source !== 'product') return [];
    const product = this.catalogRule()?.surrogateProduct?.iScoreDefaults ?? null;
    return tierRowsFor(product?.bands ?? [], product?.noScorePercent ?? null, this.iScoreClasses());
  });

  /**
   * Is it following the defaults right now — i.e. has this bank stated nothing?
   *
   * Reads the SIGNAL and not the stored row, so the card follows the operator's two verbs
   * immediately rather than after a save, exactly as `tenorInherits` below does.
   */
  readonly iScoreInherits = computed<boolean>(
    () => this.iScoreBaseRows().length > 0 && this.iScoreTiers().length === 0,
  );

  /** The rows on screen, each carrying this bank's figure matched BY RANGE, never by position. */
  readonly iScoreRows = computed<IScoreTableRow[]>(() => {
    const own = new Map(this.iScoreTiers().map((band) => [bandEdgeKey(band), band.incomeEGP]));
    return this.iScoreBaseRows().map((row) => ({
      key: row.key,
      label: row.label,
      range: row.range,
      base: row.percent,
      value:
        row.band === null ? this.iScoreNoScorePercent() : (own.get(bandEdgeKey(row.band)) ?? ''),
    }));
  });

  /**
   * A stored table cut on other ranges than the rows on screen — typed before the ranges were
   * locked, or the classes re-cut on Manage values since. Its figures cannot be placed on the
   * rows, so the card says so rather than quietly showing the defaults in their place.
   */
  readonly iScoreOffClasses = computed<boolean>(() => {
    const own = this.iScoreTiers();
    if (own.length === 0) return false;
    const base = this.iScoreBaseRows().flatMap((row) => (row.band === null ? [] : [row.band]));
    return base.length > 0 && !sameRanges(own, base);
  });

  /**
   * Does the override say exactly what the defaults say? Then it is no override, and the save
   * sends nothing — so the program goes on following Manage values (or the product) instead of
   * freezing a copy of them nobody changed.
   */
  readonly iScoreMatchesDefaults = computed<boolean>(() => {
    if (this.iScoreTiers().length === 0 || this.iScoreOffClasses()) return false;
    const rows = this.iScoreRows();
    return (
      rows.length > 0 &&
      rows.every((row) => isIScorePercent(row.value) && Number(row.value) === Number(row.base))
    );
  });

  /** The review step's line for the I-Score card. */
  private iScoreReviewText(): string {
    const own = this.iScoreTiers().length > 0 && !this.iScoreMatchesDefaults();
    if (own) return $localize`:@@bank_programs.review.iscore_overridden:Overridden for this bank`;
    switch (this.iScoreBaseSource()) {
      case 'product':
        return $localize`:@@bank_programs.review.iscore_product:The product's · ${this.productIScoreTiers().length}:count: tiers`;
      case 'platform':
        return $localize`:@@bank_programs.review.iscore_platform:The I-Score classes on Manage values`;
      default:
        return $localize`:@@bank_programs.review.iscore_none:None — every score counts at 100%`;
    }
  }

  /** Take a copy of the defaults for this bank to override. */
  protected stateOwnIScoreTiers(): void {
    const rows = this.iScoreBaseRows();
    if (rows.length === 0) return;
    // A COPY, deliberately: from here the bank states its own figures, which is what the
    // operator asked for by pressing the button. The ranges are the rows' and stay so.
    this.iScoreTiers.set(
      rows.flatMap((row) => (row.band === null ? [] : [{ ...row.band, incomeEGP: row.percent }])),
    );
    this.iScoreNoScorePercent.set(rows.find((row) => row.band === null)?.percent ?? '');
    this.form.markAsDirty();
  }

  /** Give the table back, so the defaults apply again. */
  protected backToIScoreDefaults(): void {
    // EMPTIED, not stored as an empty array: the save omits the key entirely when this is
    // empty, and an absent key is what makes the defaults apply.
    this.iScoreTiers.set([]);
    this.iScoreNoScorePercent.set('');
    this.form.markAsDirty();
  }

  /** One figure typed: the whole table is rewritten on the rows' own ranges. */
  protected setIScoreFigure(change: IScoreTableChange): void {
    const shown = this.iScoreRows();
    const bands: IncomeBand[] = [];
    this.iScoreBaseRows().forEach((row, index) => {
      if (row.band === null) {
        if (row.key === change.key) this.iScoreNoScorePercent.set(change.value);
        return;
      }
      const value = row.key === change.key ? change.value : (shown[index]?.value ?? '');
      bands.push({ ...row.band, incomeEGP: value });
    });
    this.iScoreTiers.set(bands);
    this.form.markAsDirty();
  }

  /**
   * What the save sends for the tiers: nothing while the program follows the defaults (or its
   * override says exactly what they say), else the bands with the "No I-Score" figure.
   */
  private iScoreTiersPayload(): IScoreTiers | null {
    const bands = this.iScoreTiers();
    if (bands.length === 0 || this.iScoreMatchesDefaults()) return null;
    const noScore = this.iScoreNoScorePercent().trim();
    return { bands, ...(noScore !== '' ? { noScorePercent: noScore } : {}) };
  }

  /**
   * Does the table on screen have a blank or out-of-range figure? Gates Continue and Save.
   *
   * The lesson of v26.2.0's defect 2, applied here from the start: judging only whether a
   * table HAS rows left Continue enabled with the editor's own error on screen and the
   * server's refusal arriving three steps later. Coverage needs no check: the rows are the
   * defaults' ranges, which cover every score.
   */
  readonly iScoreTiersError = computed<boolean>(() => {
    if (this.iScoreTiers().length === 0 || this.iScoreBaseRows().length === 0) return false;
    return this.iScoreRows().some((row) => !isIScorePercent(row.value));
  });

  readonly productTenor = computed<TenorDefaults | null>(
    () => this.catalogRule()?.surrogateProduct?.tenorDefaults ?? null,
  );

  /** Could this program read a duration if it stated none? */
  readonly tenorInheritable = computed<boolean>(() => this.productTenor() !== null);

  /**
   * Is it reading the product's right now — i.e. has this bank stated nothing?
   *
   * Reads the CONTROLS, not the stored row, so the card follows the operator's two verbs
   * immediately rather than after a save.
   */
  readonly tenorInherits = computed<boolean>(() => {
    if (!this.tenorInheritable()) return false;
    const v = this.tenorValue();
    // `== null` on purpose: the control holds `null` when cleared, and the raw value is
    // `undefined` before the group has ever been patched. Both mean "this bank states none".
    return v.minMonths == null && v.maxMonths == null;
  });

  /**
   * Blank with NOTHING behind it — the one state this card must refuse.
   *
   * Not a control error: whether a product stands behind the name lives in a response the
   * control cannot see, and a validator that refused on it would fire before the name has
   * been picked. It is a step verdict instead (`signalIssues('money')`).
   */
  readonly tenorUnanswered = computed<boolean>(() => {
    if (this.tenorInheritable()) return false;
    const v = this.tenorValue();
    return v.minMonths == null || v.maxMonths == null;
  });

  /**
   * The same one state the SIZE must refuse: blank with nothing behind it.
   *
   * A half-stated pair is refused in both directions and on both sides (`validateRanges`),
   * so it is reported here too — one amount typed and the other left empty is a range
   * neither this bank nor the product stated.
   */
  readonly loanAmountsUnanswered = computed<boolean>(() => {
    const v = this.loanLimitsValue();
    const blankMin = isBlankAmountValue(v.minAmountEGP);
    const blankMax = isBlankAmountValue(v.maxAmountEGP);
    if (blankMin !== blankMax) return true;
    if (!blankMin && !blankMax) return false;
    return !this.loanAmountsInheritable();
  });

  /**
   * Take a COPY of the product's months for this bank to edit.
   *
   * A copy, deliberately, exactly as the I-Score row's `stateOwnBands` is: from here the bank
   * states its own and stops following the product, which is what the operator asked for by
   * pressing the button.
   */
  protected stateOwnTenor(): void {
    const product = this.productTenor();
    if (product === null) return;
    this.form.controls.tenor.patchValue({
      minMonths: product.minMonths,
      maxMonths: product.maxMonths,
    });
    this.form.controls.tenor.markAsDirty();
  }

  /**
   * Give the months back to the product.
   *
   * CLEARS both controls rather than storing the product's figures — a stored copy would stop
   * following, which is the opposite of what the button says.
   */
  protected backToProductTenor(): void {
    this.form.controls.tenor.patchValue({ minMonths: null, maxMonths: null });
    this.form.controls.tenor.markAsDirty();
  }

  // ── The product's PRICE ─────────────────────────────────────────────────
  // The third of the family, and the one whose card is GONE: an interest rate is a statement
  // about the product, stated once on its own screen, and this step reads it back rather than
  // asking for it again per bank. Everything the duration's members above say about reading
  // the CONTROLS rather than the stored row applies here unchanged — the one verb this card
  // has must take effect on the screen, not after a save.

  readonly productRate = computed<RateDefaults | null>(
    () => this.catalogRule()?.surrogateProduct?.rateDefaults ?? null,
  );

  /** Could this programme read a price if it stated none? */
  readonly rateInheritable = computed<boolean>(() => this.productRate() !== null);

  /**
   * Is it reading the product's right now — i.e. has this bank stated nothing?
   *
   * Judged on the ONE figure the programme's own `isVariableRate` selects, which is the one
   * the pricing cascade would quote and the one the server's `statesOwnRate` reads. A stale
   * figure in the other box is not a price (the save refuses that pair), so counting it here
   * would report a programme as pricing itself when the engine is about to read the
   * product's.
   */
  readonly rateInherits = computed<boolean>(() => {
    if (!this.rateInheritable()) return false;
    const v = this.pricingValue();
    const own = v.isVariableRate ? v.currentEffectiveRatePercent : v.baseRatePercent;
    return own == null || String(own).trim() === '';
  });

  /** The product's price, as the card prints it. */
  readonly productRateFigure = computed<string>(() => {
    const rate = this.productRate();
    if (rate === null) return '';
    return pct(rate.isVariableRate ? rate.currentEffectiveRatePercent : rate.baseRatePercent);
  });

  /**
   * The BASIS, spelled out beside the figure and never left to another screen.
   *
   * Absent reads as declining, which is what `rateBasisOf` answers on the server — so the
   * card states what the engine will do, not what the column happens to hold.
   */
  readonly productRateBasis = computed<string>(() =>
    this.productRate()?.rateBasis === 'flat'
      ? $localize`:@@bank_programs.review.rate_basis_flat:The full amount (flat)`
      : $localize`:@@bank_programs.review.rate_basis_reducing:What is still owed (declining)`,
  );

  /** The reset rule, when the product prices off one. Empty is rendered as nothing at all. */
  readonly productRateNote = computed<string>(() => {
    const rate = this.productRate();
    return rate?.isVariableRate ? (rate.variableRateNote ?? '') : '';
  });

  /** What this programme prices itself at, for the one state that says so. */
  readonly ownRateFigure = computed<string>(() => {
    const v = this.pricingValue();
    return pct(v.isVariableRate ? v.currentEffectiveRatePercent : v.baseRatePercent);
  });

  /**
   * Give the price back to the product.
   *
   * CLEARS the three keys rather than copying the product's figures in, for the reason
   * `backToProductTenor` clears the months: a stored copy would stop following, which is the
   * opposite of what the button says. The BASIS goes with them — it qualified a figure this
   * programme no longer states, and `effectiveRate` replaces the whole statement.
   *
   * There is no `stateOwnRate` beside this, deliberately. Stating a price per bank is what
   * this step stopped doing; the way back is the product's own screen, or a programme that
   * genuinely prices differently getting a rate TABLE below.
   */
  protected backToProductRate(): void {
    this.pricingGroup.patchValue({
      isVariableRate: false,
      baseRatePercent: null,
      currentEffectiveRatePercent: null,
      variableRateNote: null,
      rateBasis: 'reducing',
    });
    this.pricingGroup.markAsDirty();
  }

  // ── The product's loan SIZE ──────────────────────────────────────────────
  // The twin of the four members above it, and deliberately drawn from the same template:
  // what a product lends between is a statement about the product, so a bank that says
  // nothing lends those sizes, and the card renders that state as a STATEMENT with a verb
  // rather than as two empty boxes. Everything the duration's own comments say about why a
  // copy is a copy and a clear is a clear applies here unchanged.

  readonly productLoanAmounts = computed<LoanAmountDefaults | null>(
    () => this.catalogRule()?.surrogateProduct?.loanAmountDefaults ?? null,
  );

  /** Could this program read a size if it stated none? */
  readonly loanAmountsInheritable = computed<boolean>(() => this.productLoanAmounts() !== null);

  /**
   * Is it reading the product's right now — i.e. has this bank stated nothing?
   *
   * Reads the CONTROLS for the reason `tenorInherits` does: the card has to follow the two
   * verbs immediately, not after a save. Blank is `null` from a clear and `''` from a money
   * input the operator emptied by hand, and both mean "this bank states none".
   */
  readonly loanAmountsInherit = computed<boolean>(() => {
    if (!this.loanAmountsInheritable()) return false;
    const v = this.loanLimitsValue();
    return isBlankAmountValue(v.minAmountEGP) && isBlankAmountValue(v.maxAmountEGP);
  });

  /**
   * Take a COPY of the product's amounts for this bank to edit — `stateOwnTenor`'s twin.
   */
  protected stateOwnLoanAmounts(): void {
    const product = this.productLoanAmounts();
    if (product === null) return;
    this.form.controls.loanLimits.patchValue({
      minAmountEGP: product.minAmountEGP,
      maxAmountEGP: product.maxAmountEGP,
    });
    this.form.controls.loanLimits.markAsDirty();
  }

  /**
   * Give the amounts back to the product — CLEARS both rather than storing a copy, because a
   * stored copy would stop following, which is the opposite of what the button says.
   */
  protected backToProductLoanAmounts(): void {
    this.form.controls.loanLimits.patchValue({ minAmountEGP: null, maxAmountEGP: null });
    this.form.controls.loanLimits.markAsDirty();
  }

  /**
   * The BANK's figures, by step id and gate id. A signal for the same reason `incomeKeyTable`
   * is one: a pipeline is not a fixed set of named fields, so there is no control shape to
   * declare — the catalog decides how many there are.
   */
  readonly stepFigures = signal<Record<string, StepFigures>>({});

  readonly editingProgramCode = computed<string | null>(() => {
    // The LOADED program's code, not whatever is typed in the identity box. On the
    // create wizard that box is editable and empty, so reading it enabled the Check
    // button the moment an admin typed a code — and the check then 404'd
    // `BANK_PROGRAM_NOT_FOUND` inside the panel, on a program that does not exist yet.
    // `loadedProgramCode` is set only by `loadForEdit`, which is exactly the condition
    // "there is a saved program to check against".
    return this.loadedProgramCode() ?? null;
  });

  /**
   * The flat cap, live, so the editor seeds new rows with what the admin just
   * typed above rather than a value read once at construction.
   */
  private readonly dbrCapValue = toSignal(
    this.form.controls.eligibility.controls.dbrCapPercent.valueChanges,
    { initialValue: this.form.controls.eligibility.controls.dbrCapPercent.value },
  );
  readonly dbrFlatCap = computed(() => {
    const cap = this.dbrCapValue();
    return typeof cap === 'string' && cap.trim() !== '' ? cap : '50.0';
  });

  /**
   * Same verdict the editor renders inline, computed from the shared rule so the
   * wizard can refuse a broken band table even from a step where the editor is
   * not on screen. The backend re-validates on save (`DBR_BANDS_INVALID`).
   */
  readonly dbrBandsError = computed<DbrBandsError>(() => dbrBandsErrorFor(this.dbrBands()));

  /**
   * Feature 011 — the same verdict the income section renders inline, through the
   * same shared function, so the wizard can refuse a broken rule from a step where
   * that section is not on screen. Without it an admin pressed Save on an empty key
   * table, waited for a round trip, and got `INCOME_RULE_EMPTY` pointing at a control
   * three steps back.
   *
   * Only consulted for programs that actually read a rule — a program typed
   * `income_proof` carries the section's controls but nothing reads what they hold,
   * so gating on them would block a save the server would have accepted.
   */
  readonly incomeRuleError = computed<boolean>(() => {
    if (!this.incomeSurrogateActive()) return false;
    this.formValue();
    const ia = this.form.getRawValue().incomeAssumption;
    // WHICH WAY is true regardless of whose figures they are — so it is asked before the
    // catalog escape below, not after it. A program on catalog amounts is exactly the case
    // that needs the choice most: it has typed no figure anywhere, and the compound catalog
    // fills four of the five heads, so without a way it would inherit the lower of four
    // mechanisms nobody sells. Gate it after the early return and the one case that needs a
    // choice is the one case the client never gates.
    if (
      this.productBacked() &&
      waysOfRule(this.ruleSteps(), this.ruleWaysAre()).length > 0 &&
      !this.wayIdValue()
    ) {
      return true;
    }
    // A program on CATALOG amounts has no table of its own to be wrong about. Gating on
    // the local editor here would block Continue on an empty table for every program
    // that takes the catalog's — which is the default, so the wizard would refuse to
    // advance out of the box. The catalog's own table is validated where it is authored,
    // and again by the server on this save.
    if (ia.amounts === 'catalog') return false;
    // The name has not stated a proof, so there is nothing valid to save. Blocked here
    // rather than at the server, next to the notice that says where to fix it.
    if (!this.catalogProof()) return true;
    const shape = incomeMethodShape(ia.strategy, this.incomeFacts());
    if (shape === 'steps') {
      return productRuleHasError({
        steps: this.ruleSteps(),
        gates: this.ruleGates(),
        figures: this.stepFigures(),
        waysAre: this.ruleWaysAre(),
        wayId: this.wayIdValue(),
        productBacked: this.productBacked(),
      });
    }
    return incomeRuleHasError({
      shape,
      keyTable: this.incomeKeyTable(),
      bands: this.incomeBands(),
      scalarValue: ia.scalar.value,
      isValueMethod: ia.strategy === 'byCDValue' || ia.strategy === 'byTotalDeposits',
    });
  });

  // --- The name's ONE income proof, and whose amounts this bank uses ---------
  //
  // The Method dropdown is GONE from this step. The catalog program name states the one
  // figure the income is worked out from, every bank selling that name reads it, and the
  // server refuses a program that reads anything else. What is left for the bank to
  // decide is the AMOUNTS, which is one radio pair.

  /** The catalog name's rule as the server holds it. `null` = the name states nothing. */
  protected readonly catalogRule = signal<ProgramNameIncomeRule | null>(null);
  protected readonly catalogRuleLoading = signal(false);

  /**
   * The rule this name actually quotes on — the linked PRODUCT's, or the name's own.
   *
   * Every read of the catalog rule on this page goes through here. Seven of them used to read
   * `incomeRule` alone, which is NULL on all eight linked names: step 5 rendered the "nobody
   * has said what this name reads its income from" blocker for every live surrogate program,
   * and the figures editor never mounted. The fallback itself is `catalogRuleOf`, shared with
   * the catalog name's own page so the two screens cannot answer this differently again.
   */
  private readonly catalogEffectiveRule = computed<IncomeAssumptionConfig | null>(() =>
    catalogRuleOf(this.catalogRule()),
  );

  /** The proof, in the operator's words. `null` means nothing is stated yet. */
  protected readonly catalogProof = computed<string | null>(() => {
    const strategy = this.catalogEffectiveRule()?.strategy;
    return strategy === undefined ? null : this.incomeMethodLabelFor(strategy);
  });

  /** The picked name's label, for a sentence that names it rather than saying "this name". */
  protected readonly programNameLabel = computed<string>(() => {
    const key = this.programNameKeySignal();
    if (!key) return '';
    const member = this.programNameMembers().find((m) => m.key === key);
    return member ? (this.localeIsAr ? member.labelAr : member.labelEn) : key;
  });

  /** Plain string, for the `routerLink` and the "is a name even picked" guard. */
  protected readonly programNameKeyValue = computed<string>(
    () => this.programNameKeySignal() ?? '',
  );

  /**
   * Whether the catalog states any figure at all — i.e. whether "back to the catalog's"
   * would land on something. A `declared` name has no table by design, so on one of those
   * there is nothing to offer and nothing to go back to.
   */
  protected readonly catalogHasFigures = computed<boolean>(() => {
    const rule = this.catalogEffectiveRule();
    if (!rule) return false;
    return Boolean(
      rule.keyTable?.length ||
      rule.bands?.length ||
      rule.scalar ||
      (rule.stepParams && Object.keys(rule.stepParams).length > 0),
    );
  });

  /**
   * Following the catalog, and the catalog holds no figures.
   *
   * The state every product starts in, and the one the two-branch strip could not name: the
   * grid renders empty, the wizard's own gate is off for catalog amounts by design, the save
   * succeeds, and the resolver then answers every applicant with `rule_unconfigured`.
   */
  protected readonly catalogStatesNothing = computed<boolean>(
    () => this.amountsValue() === 'catalog' && !this.catalogHasFigures(),
  );

  /** The strip's medallion: what the numbers ARE, or that there are none. */
  protected readonly sourceIcon = computed<string>(() => {
    if (this.amountsValue() === 'own') return 'edit';
    return this.catalogStatesNothing() ? 'exclamation-circle' : 'database';
  });

  /**
   * Set for the strip's one-shot sweep the moment a program stops following the catalog,
   * cleared when it starts again. Not persisted and not read by the payload — it marks
   * the transition, not the state, which `amountsValue()` already carries.
   */
  protected readonly justDetached = signal(false);

  /**
   * Which card is on. ABSENT reads as `'own'`, matching the wire contract: every
   * program saved before this field existed carries its own figures, so the absent case
   * has to be the one that changes nothing.
   */
  protected readonly amountsValue = computed<'catalog' | 'own'>(() => {
    this.formValue();
    return this.form.getRawValue().incomeAssumption.amounts === 'catalog' ? 'catalog' : 'own';
  });

  /** Which of the product's ways this program sells. `null` until the operator picks one. */
  protected readonly wayIdValue = computed<string | null>(() => {
    this.formValue();
    return this.form.getRawValue().incomeAssumption.wayId ?? null;
  });

  /**
   * The picker chose a way.
   *
   * The editor has already cleared the figures of the way being left — it is the one holding
   * them — so this only records the decision and marks the form dirty. Two writers for one
   * value would be two chances to disagree about which way is live.
   */
  protected onWayPicked(wayId: string | null): void {
    const control = this.form.controls.incomeAssumption.controls.wayId;
    if (control.value === wayId) return;
    control.setValue(wayId);
    control.markAsDirty();
    // The way change prunes the losing way's figures, so the fill's own record of what it
    // put where stops being true. The banner goes rather than offering to undo boxes that
    // are no longer there.
    this.clearFillBanner();
  }

  /** Reactive view of the bound key so the option list keeps a legacy value visible. */
  readonly programNameKeySignal = toSignal(
    this.form.controls.identity.controls.programNameKey.valueChanges,
    { initialValue: this.form.controls.identity.controls.programNameKey.value },
  );

  /**
   * The registry signal, hoisted: `membersFor()` allocates a fresh `computed()`
   * per call, and calling it inside another computed made a new reactive node on
   * every recomputation.
   */
  private readonly programNameMembers = this.enums.membersFor('program_name');

  private readonly bankNameSignal = toSignal(
    this.form.controls.identity.controls.bankName.valueChanges,
    { initialValue: this.form.controls.identity.controls.bankName.value },
  );

  /**
   * The names this bank already sells in the picked loan type, each with the program that holds
   * it. The API allows ONE program per name per loan type per bank
   * (`BANK_PROGRAM_NAME_TAKEN`), so a taken name is listed but cannot be picked — the list says
   * why instead of the save failing on the last step. The program being edited never counts
   * against its own name.
   */
  private readonly takenNames = signal<ReadonlyMap<string, string>>(new Map());
  private takenNamesRequest = 0;

  private async loadTakenNames(bankName: string, category: string): Promise<void> {
    const request = ++this.takenNamesRequest;
    if (!bankName || !isLoanCategory(category)) {
      this.takenNames.set(new Map());
      return;
    }
    try {
      const res = await this.api.list({ bankName, productCategory: category, pageSize: 100 });
      if (request !== this.takenNamesRequest) return;
      const own = this.editProgramCode();
      const taken = new Map<string, string>();
      for (const row of res.data) {
        if (row.programNameKey && row.programCode !== own) {
          taken.set(row.programNameKey, row.programCode);
        }
      }
      this.takenNames.set(taken);
    } catch {
      // The API still refuses the duplicate; the list just cannot say so in advance.
      if (request === this.takenNamesRequest) this.takenNames.set(new Map());
    }
  }

  private readonly takenSuffix = $localize`:@@bank_programs.field.name_taken: — already added for this bank`;

  private isTaken(key: string): boolean {
    return this.takenNames().has(key);
  }

  /**
   * The labels of the name picked LAST, so a re-pick can tell "still following the catalog"
   * from "the bank worded this itself".
   *
   * Not derived from the form: once the field has been overwritten there is nothing left in
   * it to compare against, which is exactly how the old unconditional assignment lost the
   * distinction it was overwriting.
   */
  /**
   * The catalog name the display fields were last seeded from — stored as a KEY and resolved
   * to labels at compare time.
   *
   * A snapshot of the LABELS was tried first and is wrong: `programNameMembers()` is a lazily
   * populated cache that returns `[]` until its fetch lands, so on a cold edit-load the
   * snapshot resolved to `null` and `followsCatalogName` then answered `false` for every
   * programme — including one whose name genuinely still equals the catalog's, which should
   * move with it. Holding the key defers the lookup to the moment it is actually needed, by
   * which time the members are there.
   */
  private lastPickedNameKey: string | null = null;

  /** The labels of that name, or `null` if it is unset or the registry has not arrived. */
  private lastPickedNameLabels(): PickedNameLabels | null {
    if (this.lastPickedNameKey === null) return null;
    const m = this.programNameMembers().find((x) => x.key === this.lastPickedNameKey);
    return m ? { labelEn: m.labelEn, labelAr: m.labelAr } : null;
  }

  /** The picked catalog name's English label — what a program with no name of its own saves. */
  private catalogLabelEn(id: { programNameKey: string | null }): string {
    const key = id.programNameKey;
    return this.programNameMembers().find((m) => m.key === key)?.labelEn ?? key ?? '';
  }

  /** Fill a display name from the catalog, unless the bank has made it its own. */
  private seedFriendlyName(control: FormControl<string | null>, label: string): void {
    if (followsCatalogName(control.value, this.lastPickedNameLabels())) {
      control.setValue(label, { emitEvent: false });
    }
  }

  /**
   * Program-name options, sourced from the live `program_name` registry
   * (Principle II — names are DATA, no hardcoded list), narrowed to the names
   * assigned to the picked product category (Program catalog → Loan
   * categories). The API enforces the same pair, so offering a name the save
   * would reject is just a slower way to show the error.
   *
   * A name assigned to NOTHING is parked and appears nowhere — there is no
   * "show all" escape hatch, or the catalog's own parked warning would be a lie.
   *
   * Options carry the catalog KEY, which is what the API stores; a bound key
   * that is not in the filtered list stays visible so saving does not silently
   * re-classify the program — that now covers three cases (a pre-catalog key, a
   * deprecated one, and a live one valid under a different category), and the
   * label is resolved from the FULL registry so a known name never renders as a
   * raw machine key.
   */
  private readonly namesForCategory = computed(() => {
    const all = this.programNameMembers().filter((m) => m.active && !m.deprecated);
    const cat = this.productCategorySignal();
    // An unrecognised product category is a registry-config problem, not a
    // reason to hand the admin an empty picker.
    return isLoanCategory(cat) ? all.filter((m) => (m.categories ?? []).includes(cat)) : all;
  });

  /**
   * Does the catalog file this name under the ANSWERED basis for this loan type?
   *
   * Only an explicit disagreement hides a name. A pair the catalog has not settled —
   * field absent (older backend), name not offered under this category, or a legacy
   * row holding both — is shown under either answer: the filter is a shortcut through
   * the list, and silence is not a statement that the name is sold the other way.
   */
  private matchesBasis(key: string, basis: IncomeBasis): boolean {
    const cat = this.productCategorySignal();
    if (!isLoanCategory(cat)) return true;
    const bases = this.programNameMembers().find((m) => m.key === key)?.incomeBases?.[cat];
    if (!bases || bases.length !== 1) return true;
    return bases[0] === basis;
  }

  /**
   * A no-payslip name with no calculation behind it is not offered here.
   *
   * The catalog's no-payslip panel lists CALCULATIONS (surrogate products), each with the names
   * that sell it, and this picker now says the same thing: under "no payslip" an operator picks
   * a name that quotes off one of those products. The older names that state a hand-wired rule
   * of their own (doctor, pharmacy, ...) are parked in the catalog's own "not linked" group and
   * are not what a new programme is built on, so they are left out of the list — including the
   * "show the rest" escape. A programme already saved under one keeps it (the current-value
   * row in programNameOptions).
   */
  private isUnlinkedNoPayslip(m: EnumerationMember): boolean {
    return m.surrogateProductKey == null && this.basisOfName(m.key) === 'no_payslip';
  }

  /** The one basis the catalog files this name under for the picked loan type, if settled. */
  private basisOfName(key: string): IncomeBasis | null {
    const cat = this.productCategorySignal();
    if (!isLoanCategory(cat)) return null;
    const bases = this.programNameMembers().find((m) => m.key === key)?.incomeBases?.[cat];
    return bases && bases.length === 1 ? (bases[0] ?? null) : null;
  }

  /** Surrogate products by key, for the group headings. */
  private readonly surrogateProductMembers = this.enums.membersFor('surrogate_product');
  private readonly surrogateProductsByKey = computed(
    () => new Map(this.surrogateProductMembers().map((p) => [p.key, p] as const)),
  );

  /** The operator asked to see past the basis filter. Reset whenever the answer changes. */
  private readonly showAllNamesSignal = signal(false);
  protected readonly showAllNames = this.showAllNamesSignal.asReadonly();

  protected toggleAllNames(): void {
    this.showAllNamesSignal.update((on) => !on);
  }

  /**
   * How many names this loan type offers that the answered basis is hiding.
   *
   * Rendered as the toggle's own count, so a list shortened by the filter can always
   * be explained — and so an operator who knows this bank sells a name the other way
   * can reach it. Zero while the basis is unanswered: nothing is hidden then, the
   * picker is simply not open for business yet.
   */
  protected readonly namesHiddenByBasis = computed(() => {
    const basis = this.basisAnswered();
    if (!basis) return 0;
    return this.offeredNames().filter((m) => !this.shownByDefault(m, basis)).length;
  });

  /** Every name this loan type can offer here — the unlinked no-payslip ones never are. */
  private readonly offeredNames = computed(() =>
    this.namesForCategory().filter((m) => !this.isUnlinkedNoPayslip(m)),
  );

  /**
   * In the list before "show the rest" is pressed: filed under the answered basis, and — under
   * no payslip — linked to the calculation it quotes from.
   */
  private shownByDefault(m: EnumerationMember, basis: IncomeBasis): boolean {
    if (!this.matchesBasis(m.key, basis)) return false;
    return basis !== 'no_payslip' || m.surrogateProductKey != null;
  }

  /**
   * Program-name options, sourced from the live `program_name` registry
   * (Principle II — names are DATA, no hardcoded list), narrowed to the names
   * assigned to the picked product category (Program catalog → Loan
   * categories) and then to the ANSWERED income basis. The API enforces the
   * category pair, so offering a name the save would reject is just a slower way
   * to show the error; the basis half it does NOT enforce, which is why that half
   * is a default view with a "show the rest" escape rather than a filter with no
   * way out (v16.4.0's finding: a stale catalog entry must never make a program
   * the bank is entitled to sell unreachable).
   *
   * A name assigned to NOTHING is parked and appears nowhere — there is no
   * "show all" escape hatch for that, or the catalog's own parked warning would be
   * a lie.
   *
   * Empty until the basis is answered: this picker is the second question on the
   * step now, and an open list would invite the operator to skip the first.
   *
   * Options carry the catalog KEY, which is what the API stores; a bound key
   * that is not in the filtered list stays visible so saving does not silently
   * re-classify the program — that now covers four cases (a pre-catalog key, a
   * deprecated one, a live one valid under a different category, and one the
   * catalog files under the other basis), and the label is resolved from the FULL
   * registry so a known name never renders as a raw machine key.
   */
  readonly programNameOptions = computed(() => {
    const basis = this.basisAnswered();
    if (!basis) return [];
    const names = this.showAllNames()
      ? this.offeredNames()
      : this.offeredNames().filter((m) => this.shownByDefault(m, basis));
    const opts = names.map((m) => {
      const taken = this.isTaken(m.key);
      const label = this.localeIsAr ? m.labelAr : m.labelEn;
      return {
        value: m.key,
        label: taken ? label + this.takenSuffix : label,
        productKey: m.surrogateProductKey ?? null,
        taken,
      };
    });

    const current = this.programNameKeySignal();
    if (current && !opts.some((o) => o.value === current)) {
      const known = this.programNameMembers().find((m) => m.key === current);
      opts.unshift({
        value: current,
        label: known ? (this.localeIsAr ? known.labelAr : known.labelEn) : current,
        productKey: known?.surrogateProductKey ?? null,
        taken: false,
      });
    }
    return opts;
  });

  /**
   * The same options, shaped as the catalog shapes them under no payslip: one group per
   * calculation, headed by the product's name, with the names that sell it inside. A name with
   * no product (a payslip one reached through "show the rest", or a legacy current value) is
   * listed ungrouped ahead of the groups. Under payslip there is nothing to group by.
   */
  protected readonly programNameGroups = computed(() => {
    const opts = this.programNameOptions();
    if (this.basisAnswered() !== 'no_payslip') return { loose: opts, groups: [] };
    const products = this.surrogateProductsByKey();
    const loose = opts.filter((o) => o.productKey === null);
    const byProduct = new Map<string, typeof opts>();
    for (const o of opts) {
      if (o.productKey === null) continue;
      byProduct.set(o.productKey, [...(byProduct.get(o.productKey) ?? []), o]);
    }
    const groups = [...byProduct].map(([key, options]) => {
      const p = products.get(key);
      const label = p ? (this.localeIsAr ? p.labelAr : p.labelEn) : key;
      const taken = options.every((o) => o.taken);
      return { key, label: taken ? label + this.takenSuffix : label, options, taken };
    });
    return { loose, groups };
  });

  /**
   * The picked name is not offered under the picked product category.
   *
   * A signal rather than a control validator: the verdict depends on the
   * registry, which arrives asynchronously, and a validator computed before it
   * lands would stay stale. Returns `null` when the registry has not shipped
   * `categories` at all (pre-rollout rows must never be blocked) and when the
   * pair is untouched on an existing program — the same grandfather rule the
   * backend applies, so the form and the API agree on what is refusable.
   */
  readonly programNameMismatch = computed<{ name: string; category: string } | null>(() => {
    const key = this.programNameKeySignal();
    const cat = this.productCategorySignal();
    if (!key || !isLoanCategory(cat)) return null;
    if (
      key === this.grandfatheredPair()?.programNameKey &&
      cat === this.grandfatheredPair()?.productCategory
    ) {
      return null;
    }
    const member = this.programNameMembers().find((m) => m.key === key);
    if (!member || member.categories === undefined) return null;
    const name = this.localeIsAr ? member.labelAr : member.labelEn;
    if (!member.categories.includes(cat)) {
      return { name, category: categoryLabel(cat) };
    }
    return null;
  });

  /**
   * The (name, category) pair this program was loaded with, on edit. Kept so an
   * operator who opened a program to change a fee is not blocked by an
   * assignment someone narrowed after the program was created — they did not
   * break it, and refusing the save would strand the row.
   */
  private readonly grandfatheredPair = signal<{
    programNameKey: string;
    productCategory: string;
  } | null>(null);

  // ── Income basis, asked first ────────────────────────────────────────────
  /**
   * The basis the operator has actually answered on THIS form. `null` on create
   * until they pick one.
   *
   * Distinct from {@link incomeBasis}, which reads `programType` — a control with a
   * default (`income_proof`), so it always has a value and can never say "nobody has
   * answered". That distinction is what lets the pills start with neither on and the
   * name picker stay shut until the question is answered.
   */
  private readonly basisPicked = signal<IncomeBasis | null>(null);

  /**
   * The answer in force: the operator's pick, or — on edit — the stored
   * `programType`, which IS an answer (a saved program states its own basis).
   */
  protected readonly basisAnswered = computed<IncomeBasis | null>(
    () => this.basisPicked() ?? (this.isEditMode() ? this.incomeBasis() : null),
  );

  /**
   * The header chip's words.
   *
   * `programType` defaults to `income_proof`, so an unanswered form would have the
   * chip asserting "Reads a payslip" — a claim about a bank nobody has described
   * yet. It reports the ANSWER, and says so only once there is one.
   */
  protected basisChipLabel(): string {
    const basis = this.basisAnswered();
    if (!basis) return $localize`:@@bank_programs.form.income.not_set:Not set yet`;
    return incomeBasisLabel(basis);
  }

  /**
   * Empty-picker copy. Deliberately does NOT tell the operator to go fix it in
   * the program catalog: this form is reachable by four roles, while
   * `/program-catalog` is super-admin only, so that instruction would be a
   * dead end for most of the people who see it.
   */
  private readonly noNamesForCategory = $localize`:@@bank_programs.field.friendly_name.none_for_category:No program names are set up for this loan type yet.`;

  /**
   * Two dead ends, two messages. "None at all" is a catalog gap; "none under this
   * income" is a filter the operator can lift on the spot, so the copy says so
   * rather than reading as the same emptiness.
   */
  protected readonly emptyPickerLabel = computed(() => {
    if (this.namesForCategory().length === 0) return this.noNamesForCategory;
    if (this.namesHiddenByBasis() > 0 && !this.showAllNames()) {
      return $localize`:@@bank_programs.field.friendly_name.none_for_basis:No name in this loan type is filed under this income — use the link below to see the rest.`;
    }
    return this.noNamesForCategory;
  });

  /**
   * The picker's placeholder doubles as the order of the step: while the income is
   * unanswered it names the question that unlocks it, instead of inviting a pick the
   * disabled control will not accept.
   */
  /**
   * The PRODUCT picker, shown in place of the name picker under no payslip.
   *
   * Its own control and not part of the form: the form stores the NAME, and this is a view of
   * which product that name belongs to. `p:<product>` for a product, `n:<name>` for a name no
   * product stands behind (a payslip name reached through "show the rest", or a legacy value),
   * which is listed on its own exactly as the grouped picker listed it ungrouped.
   */
  protected readonly productPicker = new FormControl<string | null>(null);
  protected readonly productPlaceholder = $localize`:@@bank_programs.field.product_placeholder:Select a product`;

  /** Which picker entry a name belongs to. */
  private productPickerFor(key: string | null | undefined): string | null {
    if (!key) return null;
    const group = this.programNameGroups().groups.find((g) =>
      g.options.some((o) => o.value === key),
    );
    return group ? `p:${group.key}` : `n:${key}`;
  }

  /**
   * Repaint the product picker from the stored name. Called by the effect below on every name
   * change, and by `restoreName` — a cancelled re-pick puts the name back WITHOUT emitting, so
   * the signal the effect reads never moves and the picker would go on showing the product
   * the operator backed out of.
   */
  private resyncProductPicker(key: string | null | undefined): void {
    this.productPicker.setValue(this.productPickerFor(key), { emitEvent: false });
  }

  /** The names that sell the picked product — one is filed under automatically. */
  protected readonly pickedProductNames = computed(() => {
    const key = this.programNameKeySignal();
    const entry = this.productPickerFor(key);
    if (!entry?.startsWith('p:')) return [];
    return this.programNameGroups().groups.find((g) => `p:${g.key}` === entry)?.options ?? [];
  });

  /** Required, said on the product picker: the name control it stands for is not on screen. */
  protected productPickerStatus(): 'error' | '' {
    if (this.basisAnswered() !== 'no_payslip') return '';
    const control = this.form.controls.identity.controls.programNameKey;
    return control.touched && control.invalid ? 'error' : '';
  }

  /**
   * A product was picked: file the program under one of its names. The name it is already
   * under stays when it belongs to the product; otherwise the first. Setting the name runs the
   * whole name-change flow — the confirm, the bank's own name, the re-read of the rule — so
   * nothing about a pick is decided twice.
   */
  private onProductPicked(entry: string | null): void {
    const control = this.form.controls.identity.controls.programNameKey;
    control.markAsTouched();
    if (!entry) {
      control.setValue('');
      control.markAsDirty();
      return;
    }
    if (entry.startsWith('n:')) {
      control.setValue(entry.slice(2));
      control.markAsDirty();
      return;
    }
    const names =
      this.programNameGroups().groups.find((g) => `p:${g.key}` === entry)?.options ?? [];
    if (names.some((o) => o.value === control.value)) return;
    const first = names.find((o) => !o.taken);
    if (!first) return;
    control.setValue(first.value);
    control.markAsDirty();
  }

  protected readonly namePlaceholder = computed(() =>
    this.basisAnswered()
      ? $localize`:@@bank_programs.field.friendly_name.placeholder:Select a program`
      : $localize`:@@bank_programs.field.friendly_name.awaiting_basis:Answer the income question first`,
  );

  constructor() {
    // The product picker follows the stored name (an edit load, a re-pick, the list arriving),
    // and a pick on it files the program under that product's name.
    effect(() => this.resyncProductPicker(this.programNameKeySignal()));
    effect(() => {
      const bankName = this.bankNameSignal();
      const category = this.productCategorySignal() ?? '';
      untracked(() => void this.loadTakenNames(bankName, category));
    });
    this.productPicker.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe((entry) => this.onProductPicked(entry));
    // Bank picker valueChanges → mirror into identity.bankName.
    // Guard inside onBankPicked prevents setValue recursion.
    this.bankIdControl.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe((id) => this.onBankPicked(id ?? null));

    // A single rate input drives both rate keys; which one the payload carries is
    // decided by `isVariableRate`. Clearing the unused key here keeps the payload
    // free of a stale value the backend's variable-rate consistency check rejects.
    effect(() => {
      if (this.isVariableRateSignal()) {
        this.pricingGroup.patchValue({ baseRatePercent: null }, { emitEvent: false });
      } else {
        this.pricingGroup.patchValue(
          { currentEffectiveRatePercent: null, variableRateNote: null },
          { emitEvent: false },
        );
      }
    });
    // A program that no longer estimates income must not keep surrogate settings
    // (FR-011). The two table signals are cleared with the controls — leaving them
    // would send a table the server then reports as ignored, on a program the admin
    // deliberately moved off surrogate income.
    effect(() => {
      if (!this.incomeSurrogateActive()) {
        this.incomeAssumptionGroup.patchValue(
          {
            strategy: 'declared',
            scalar: { value: null, unit: 'percent' },
            dbrCapPercentOverride: null,
            requiredDocuments: [],
            combinationRule: null,
          },
          { emitEvent: false },
        );
        if (this.incomeKeyTable().length > 0) this.incomeKeyTable.set([]);
        if (this.incomeBands().length > 0) this.incomeBands.set([]);
        // A pipeline's figures go with them: they are keyed by the steps of the rule that was
        // just replaced, so keeping them would leave the save carrying numbers for steps the
        // new rule does not have — which the server refuses as `unknown_param_key`.
        if (Object.keys(this.stepFigures()).length > 0) this.stepFigures.set({});
        // …and the markers those tables carried, which the payload would otherwise
        // still name over a rule that no longer has either table (422
        // `VALUE_SOURCE_PATH_UNKNOWN`, with no control left on screen to clear it).
      }
    });
    effect(() => {
      if (!this.toggles.tieredRates()) {
        this.rateBandsArray.clear();
      }
    });

    // Program-name picker: the catalog member SEEDS both display names, and never
    // overwrites one the bank has already made its own.
    //
    // This used to assign unconditionally, on the stated reasoning that a display name is
    // "never hand-typed (A20 / Principle II)". Both halves of that are wrong here. A20 bans
    // hardcoded user-visible strings in the bundle; `friendlyName` is DB content an operator
    // types. And Principle II argues the other way — a bank naming its own programme IS
    // banks-as-data. What the old rule actually did was destroy the only record of a
    // distinction the catalog cannot carry: one product is deliberately sold as several
    // programmes off one mechanism, so ABK files "Doctors — Clinic Owners" and
    // "Doctors — In Practice" under the one catalog name "Doctors". Touching the picker
    // replaced both with "Doctors" and the two became indistinguishable, silently, with the
    // figures still differing by half at every band.
    //
    // Seeded when blank, and re-seeded only while the field still reads as the PREVIOUS
    // pick's label — so switching names on a programme that never diverged still follows
    // the catalog, and a programme that diverged keeps its own words.
    this.form.controls.identity.controls.programNameKey.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe((key) => {
        // NOT while the form is being filled in from a stored program. `applyInitial`
        // patches `programNameKey` before it patches the rule, so on an edit load this
        // subscription fires with the form's default `declared` still in the strategy
        // control — the adopt then reads the name's real proof, sees a change, and flips a
        // live program onto CATALOG amounts, replacing the figures it quotes off with the
        // catalog's. Latent until the wizard could resolve a linked name's proof at all
        // (it read `incomeRule` alone, which is NULL on every linked name, so `proof` was
        // always `undefined` and the adopt returned early); measured in a browser the
        // moment that was fixed — FABMISR's program opened showing four of the catalog's
        // ways as its own. The baseline is still recorded, or a later operator-driven change
        // would compare against `null` and `followsCatalogName` would refuse to move a name
        // that genuinely still follows the catalog.
        if (this.hydrating) {
          this.lastPickedNameKey = key ?? null;
          return;
        }
        const previous = this.lastPickedNameKey;
        const next = key ?? null;
        if (next === previous) return;

        // THE NAME DECIDES THE PRODUCT, and two things belong to the product: the way this
        // program picked (a slot id of one product's rule — stale, the server refuses it as
        // PROGRAM_INCOME_WAY_UNKNOWN) and the maximum-by-answer rows (keyed by one product's
        // facts). Both are cleared. Warned FIRST, naming what goes, when the operator made
        // either — and silently when neither was theirs: a way recorded without asking and a
        // grid still equal to the product's seed are not decisions to lose. NOTHING moves
        // until they confirm: the friendly names, the way, the grid and the re-read all wait,
        // so a cancel has nothing to undo but the picker itself.
        const loss = nameChangeLoss({
          wayId: this.wayIdValue(),
          wayTitle: this.currentWayTitle(),
          hadChoice: picksBetweenWays(this.ruleSteps(), this.ruleWaysAre()),
          capConfig: this.maxLoanByFact(),
          capSeededSignature: this.capSeededSignature,
        });
        if (loss === null) {
          this.commitNameChange(next);
          return;
        }
        const ref = this.modal.confirm({
          nzTitle: $localize`:@@bank_programs.name_change.confirm_title:Change the program name?`,
          nzContent: this.nameChangeBody(loss, previous),
          nzOkDanger: true,
          nzOkText: $localize`:@@bank_programs.name_change.confirm_ok:Change the name and clear them`,
          nzCancelText: this.keepNameLabel(previous),
          // RETURNS TRUE, and it is load-bearing: `afterClose` emits whatever `nzOnOk` returned,
          // so a handler returning void reads as "not confirmed" below and the restore undoes
          // the very change the operator just approved. Measured in a browser — the name
          // snapped back to the old one with the dialog reporting success.
          nzOnOk: () => {
            this.commitNameChange(next);
            return true;
          },
        });
        // `afterClose`, not `nzOnCancel`: Esc, the mask and the close icon must ALL restore
        // the picker, or the form is left holding a new name with the old way — the state the
        // server refuses with no control on screen naming it.
        ref.afterClose.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((ok) => {
          if (ok !== true) this.restoreName(previous);
        });
      });
    // No category-change RESET. Changing the product category can invalidate the
    // picked name, but clearing the key would not clear `friendlyName` /
    // `friendlyNameAr` (derived above), leaving a program with no key and a
    // stale display name — worse than the problem. `programNameMismatch` warns
    // and blocks the step instead, so the operator decides which field is wrong.

    // No catalog → basis effect. The basis is asked FIRST now and narrows the name
    // list, so deriving it back from the name would be a loop: the catalog's entry
    // is intent, the bank's answer is the fact, and this form collects the fact.
  }

  ngOnInit(): void {
    // The I-Score classes on Manage values: the rows of the I-Score card and the figures a
    // program quotes until it overrides them. A failure leaves the card saying the classes are
    // missing, and a stored override is saved back untouched.
    const isAr = document.documentElement.lang.startsWith('ar');
    this.lookupsApi
      .list(I_SCORE_CLASS_TYPE)
      .then((rows) => this.iScoreClasses.set(iScoreClassRows(rows, isAr)))
      .catch(() => this.iScoreClasses.set([]));

    this.enums.preload([
      'transfer_type',
      'employment_type',
      'property_type',
      'required_document',
      // The fact registry. Preloaded HERE and not left to the income-assumption
      // section, which is the only other host that asks for it: that section renders
      // on step 5, and the max-loan cap table on step 3 reads the same registry — so
      // on the forward path its "Keyed by" list was empty and the table could not be
      // built at all, while on an edit a stored table rendered its rows with no answer
      // named. The detail page already preloads it for the same reason.
      'surrogate_fact',
    ]);
    // Re-fetched on every visit, never served from the cache: the enumeration service is a
    // root singleton, so a name created or linked on Program catalog in the same session
    // (e.g. a new name under a no-payslip product) was missing from the picker until a
    // full page reload. The calculations ride along for the picker's group headings.
    void this.enums.refresh('program_name');
    // The questions a car plan table can key on, for its "which answer" list.
    void this.loadPlanQuestions();
    void this.enums.refresh('surrogate_product');
    // Re-read as well as preloaded: a figure just created from a question (feature 012's
    // "Use in calculation") must be pickable as a table axis without a full reload.
    void this.enums.refresh('surrogate_fact');
    // The car pricing card's exception pickers (v37.0.0) — re-read, the Car list may have changed.
    void this.enums.refresh('car_category');
    void this.enums.refresh('car_brand');
    void this.enums.refresh('car_model');

    this.banksLoaded = this.loadActiveBanks();

    const copyFrom = this.route.snapshot.queryParamMap.get('copy');
    if (this.isEditMode() && this.editProgramCode()) {
      void this.loadForEdit(this.editProgramCode());
    } else if (copyFrom) {
      void this.loadForCopy(copyFrom);
    } else {
      this.preselectCategoryFromQuery();
    }
  }

  /**
   * Adopt the product category chosen on the bank-detail category section
   * (`?category=<loanCategory>`). There is no picker on this form, so an
   * unknown or absent value must NOT fall through to a default: filing the
   * program under the wrong product is worse than blocking the step, and the
   * empty value trips the `required` validator that keeps Continue shut while
   * the "start from a bank" notice explains where the choice lives.
   */
  private preselectCategoryFromQuery(): void {
    const cat = this.route.snapshot.queryParamMap.get('category');
    this.form.controls.identity.controls.productCategory.setValue(isLoanCategory(cat) ? cat : '');
  }

  /** Settles once the bank picker's list is in (a copy picks its source's bank from it). */
  private banksLoaded: Promise<void> = Promise.resolve();

  private async loadActiveBanks(): Promise<void> {
    try {
      const res = await this.banksApi.list({ pageSize: 100, active: true });
      this.activeBanks.set(res.data);
      await this.preselectBankFromQuery(res.data);
    } catch {
      // dropdown stays empty; user can retry by reloading
    }
  }

  /**
   * Preselect + lock the bank when creating from a bank's detail page.
   * Prefers `?bankId=<id>` (robust); falls back to legacy `?bank=<nameEnglish>`.
   * If the id isn't in the active list (inactive / paginated out), fetch it
   * directly so the chip still resolves.
   */
  private async preselectBankFromQuery(active: BankWithProgramCount[]): Promise<void> {
    if (this.selectedBankId()) return;
    const params = this.route.snapshot.queryParamMap;
    const preId = params.get('bankId');
    if (preId) {
      let bank = active.find((b) => b.id === preId);
      if (!bank) {
        try {
          bank = (await this.banksApi.getById(preId)).data;
          this.activeBanks.set([bank, ...active]);
        } catch {
          return;
        }
      }
      this.onBankPicked(bank.id);
      this.bankFromUrl.set(true);
      return;
    }
    const preName = params.get('bank');
    if (preName) {
      const match = active.find((b) => b.nameEnglish === preName);
      if (match) {
        this.onBankPicked(match.id);
        this.bankFromUrl.set(true);
      }
    }
  }

  protected get preselectedBank() {
    const id = this.selectedBankId();
    if (!id) return null;
    return this.activeBanks().find((b) => b.id === id) ?? null;
  }

  /**
   * The bank came from the URL, so this wizard was opened FROM a bank and the bank
   * is a given, not a field. Distinct from `preselectedBank`, which only says one is
   * selected — after the step-2 picker is used that is true too, and the picker must
   * stay on screen to be re-openable.
   */
  protected readonly bankFromUrl = signal(false);

  onBankPicked(bankId: string | null): void {
    if (this.bankIdControl.value !== (bankId ?? null)) {
      this.bankIdControl.setValue(bankId ?? null);
    }
    const bank = this.activeBanks().find((b) => b.id === bankId);
    this.identityGroup.patchValue({
      bankName: bank?.nameEnglish ?? '',
    });
  }

  retryEnums(): void {
    this.enums.clear();
    this.enums.preload([
      'transfer_type',
      'employment_type',
      'property_type',
      'required_document',
      'program_name',
      'surrogate_fact',
    ]);
  }

  setToggle(key: ToggleKey, value: boolean): void {
    this.toggles[key].set(value);
    // Switching tiering on with no rows would render an empty table with no
    // affordance, so seed the first band.
    if (key === 'tieredRates' && value && this.rateBandsArray.length === 0) {
      this.addRateBand();
    }
    // Same reasoning for the two grids: switching one on with nothing in it renders a table
    // of no rows and no affordance. Seeded only when there is nothing there, so switching
    // off and back on does not destroy what was typed — the toggle hides a table, it does
    // not delete one. What DOES delete it is a save while the toggle is off, which is the
    // operator's own statement that this program prices no such table.
    if (key === 'rateGrid' && value && this.rateByFact() === null) {
      this.rateByFact.set(emptyFactGrid());
    }
    if (key === 'vehicleGrid' && value && this.maxMonthsByFact() === null) {
      this.maxMonthsByFact.set(emptyFactGrid());
    }
    if (key === 'carInsuranceGrid' && value && this.carInsuranceRateByFact() === null) {
      this.carInsuranceRateByFact.set(emptyFactGrid());
    }
  }

  get rateBandsArray(): FormArray {
    return this.pricingGroup.get('rateByLoanAmountBands') as FormArray;
  }

  readonly bandAriaMin = $localize`:@@bank_programs.bands.aria_min:Loan amount lower bound, EGP`;
  readonly bandAriaMax = $localize`:@@bank_programs.bands.aria_max:Loan amount upper bound, EGP — the same value as the next band's lower bound`;
  readonly bandAriaRate = $localize`:@@bank_programs.bands.aria_rate:Band rate, percent`;
  readonly bandAriaRemove = $localize`:@@bank_programs.bands.aria_remove:Remove band`;

  /**
   * Ordering verdict for the band table, mirroring `rateBandsOrder` so the inline
   * message and the Continue gate read the same state. Depends on `formValue()`
   * because control errors are not signals.
   */
  readonly rateBandsError = computed<'ORDER' | 'DUPLICATE' | null>(() => {
    this.formValue();
    const errors = this.rateBandsArray.errors;
    if (errors?.['bandDuplicate']) return 'DUPLICATE';
    if (errors?.['bandOrder']) return 'ORDER';
    return null;
  });

  /**
   * A first band starting above 0 is legal — the cascade simply finds no band and
   * falls through to the flat rate — but it is invisible in a table that only
   * shows bands, so it is said out loud where it happens instead of as an
   * instruction in the section copy nobody re-reads.
   */
  readonly bandsBelowFloorNote = computed<string | null>(() => {
    this.formValue();
    if (!this.toggles.tieredRates() || this.rateBandsArray.length === 0) return null;
    const raw = this.bandEdgeValue(0).trim();
    const floor = Number(raw);
    if (raw === '' || !Number.isFinite(floor) || floor <= 0) return null;
    const amount = money(raw);
    return $localize`:@@bank_programs.bands.below_floor:Loans under ${amount}:amount: EGP fall outside every band and use the single rate above.`;
  });

  bandEdgeControl(index: number): FormControl<string> {
    return this.rateBandsArray.at(index).get('minAmountEGP') as FormControl<string>;
  }

  bandRateControl(index: number): FormControl<string> {
    return this.rateBandsArray.at(index).get('ratePercent') as FormControl<string>;
  }

  /** Raw lower edge of a band, read by the previous row's mirrored upper box. */
  bandEdgeValue(index: number): string {
    return String(this.rateBandsArray.at(index)?.get('minAmountEGP')?.value ?? '');
  }

  /**
   * Typing a band's UPPER edge is the same edit as typing the next band's LOWER
   * edge, so it writes that control rather than a value of its own. Giving the
   * boundary two owners is exactly how a gap or an overlap appears.
   */
  setBandUpperEdge(index: number, value: string): void {
    const next = this.rateBandsArray.at(index + 1)?.get('minAmountEGP');
    if (!next) return;
    next.setValue(value ?? '');
    next.markAsDirty();
  }

  /**
   * Appends a band above the current top one, pre-filled: a blank row reads as
   * disabled next to its grey placeholder, and an admin cannot tell which of the
   * two states they are looking at. The floor doubles the previous one and the
   * rate is inherited, so both numbers are edits rather than guesses.
   */
  addRateBand(): void {
    const rows = this.rateBandsArray;
    const last = rows.length > 0 ? rows.at(rows.length - 1) : null;
    if (!last) {
      // First band opens at 0 so every loan amount lands inside the table, and
      // carries the rate the program already charges — banding starts as a
      // restatement of today's pricing, which the admin then edits.
      rows.push(this.bandRow('0', this.currentFlatRate()));
      return;
    }
    const floor = Number(String(last.get('minAmountEGP')?.value ?? '').trim());
    const next = Number.isFinite(floor) && floor > 0 ? Math.round(floor * 2) : 100000;
    rows.push(this.bandRow(String(next), String(last.get('ratePercent')?.value ?? '')));
  }

  removeRateBand(index: number): void {
    this.rateBandsArray.removeAt(index);
  }

  /** Whichever single rate this program charges today — base, or the variable one. */
  private currentFlatRate(): string {
    const key = this.isVariableRateSignal() ? 'currentEffectiveRatePercent' : 'baseRatePercent';
    return String(this.pricingGroup.get(key)?.value ?? '');
  }

  /** One editable band: a lower-bound loan amount (the floor key) → a rate. */
  private bandRow(minAmountEGP = '', ratePercent = ''): FormGroup {
    return this.fb.group({
      minAmountEGP: new FormControl<string>(minAmountEGP, {
        nonNullable: true,
        validators: [Validators.required, Validators.pattern(/^\d{1,12}$/)],
      }),
      ratePercent: new FormControl<string>(ratePercent, {
        nonNullable: true,
        validators: [Validators.required, Validators.pattern(/^\d{1,3}(\.\d{1,4})?$/)],
      }),
    });
  }

  /** Rows → wire map keyed by the integer floor amount (FR-008p floor-≤ resolver). */
  private serializeRateBands(): RateBandMap {
    const out: RateBandMap = {};
    const stored = this.storedRateBands();
    for (const row of this.rateBandsArray.controls) {
      const min = String(row.get('minAmountEGP')?.value ?? '').trim();
      const rate = String(row.get('ratePercent')?.value ?? '').trim();
      if (min === '' || rate === '') continue;
      const key = String(Number(min));
      // A band's `derivation` records how its figure was arrived at ("25.5% minus 1% because
      // the car is over 4M"). The editor cannot author one, so emitting `{value}` alone
      // deleted every stored chain on any save — and the detail page renders them, so the
      // explanation vanished from a screen an operator reads.
      //
      // Carried only while the figure is UNCHANGED. A reworded rate makes its old chain a
      // false statement about a number that has moved, and the backend refuses one anyway:
      // `validateDerivationChains` holds `|source + delta − value| ≤ 0.0001`. Dropping it is
      // then the honest outcome, not a loss.
      const previous = stored[key];
      const derivation =
        previous !== undefined && trimZeros(previous.value) === trimZeros(rate)
          ? previous.derivation
          : undefined;
      out[key] = derivation === undefined ? { value: rate } : { value: rate, derivation };
    }
    return out;
  }

  setArr(
    path:
      | 'eligibility.acceptedEmploymentTypes'
      | 'eligibility.acceptedTransferTypes'
      | 'documents.documentKeys'
      | 'documents.optionalDocuments',
    values: readonly unknown[],
  ): void {
    const ctl = this.form.get(path);
    if (!ctl) return;
    const stringValues = values.map((v) => String(v));
    if (ctl instanceof FormArray) {
      ctl.clear({ emitEvent: false });
      for (const v of stringValues)
        ctl.push(new FormControl(v, { nonNullable: true }), { emitEvent: false });
      ctl.updateValueAndValidity();
      return;
    }
    // Typed FormControl<string[]>
    ctl.setValue(stringValues);
  }

  private syncArr(
    ctl: ReturnType<FormGroup['get']>,
    sig: ReturnType<typeof signal<string[]>>,
  ): void {
    if (!ctl) return;
    sig.set((ctl.value as string[]) ?? []);
    ctl.valueChanges.subscribe((v) => sig.set((v as string[]) ?? []));
  }

  cancel(): void {
    if (this.busy()) return;
    void this.router.navigate(this.backLink());
  }

  async submit(): Promise<void> {
    if (this.busy()) return;
    // A dead Create button explains nothing. Instead, land the admin on the first
    // step that still has a problem, with the field focused.
    //
    // Signal-derived verdicts are tested alongside `form.invalid`: they are
    // invisible to it, so `goTo()`-ing back to an early step and hitting Create
    // would otherwise slip past them and fail on the server.
    //
    // Asked through `isStepValid`, which reads the one `signalIssues` list, rather than by
    // re-listing the verdicts here. This was the fourth hand-kept list of them, and the one a
    // new verdict is most easily forgotten from: a missing clause here is not a wrong banner,
    // it is a Save that goes through and a server refusal pointing at a step the operator
    // left behind.
    if (this.form.invalid || this.steps().some((_, i) => !this.isStepValid(i))) {
      revealErrors(this.form);
      const blocked = this.steps().findIndex((_, i) => !this.isStepValid(i));
      if (blocked >= 0) {
        const blockedId = this.steps()[blocked]?.id ?? 'program';
        this.currentStepId.set(blockedId);
        this.reach(blockedId);
        this.showStepIssues.set(true);
        this.revealStepStart();
        this.focusFirstInvalid();
      }
      return;
    }
    this.busy.set(true);
    try {
      if (this.isEditMode()) {
        const payload = this.buildUpdatePayload();
        const res = await this.api.update(this.loadedProgramCode() ?? '', payload);
        this.message.success($localize`:@@bank_programs.form.updated:Bank program updated.`, {
          nzDuration: 4000,
        });
        // FR-035 — the save switched a LIVE program off. Said explicitly, because
        // otherwise the program simply goes dark and the admin has no way to connect
        // it to the marker they just set.
        this.notifyIfDeactivatedByEstimate(res.data.deactivatedByEstimate, 'updated');
        void this.router.navigate(['/banks/programs', res.data.programCode]);
      } else {
        const payload = this.buildCreatePayload();
        const res = await this.api.create(payload);
        this.message.success($localize`:@@bank_programs.form.created:Bank program created.`, {
          nzDuration: 4000,
        });
        // A program created WITH an estimate is born inactive (FR-033). Said out loud
        // for the same reason the update path says it.
        this.notifyIfDeactivatedByEstimate(res.data.deactivatedByEstimate, 'created');
        void this.router.navigate(['/banks/programs', res.data.programCode]);
      }
    } catch (err: unknown) {
      this.handleError(err);
    } finally {
      this.busy.set(false);
    }
  }

  private async loadForEdit(programCode: string): Promise<void> {
    try {
      const res = await this.api.getByCode(programCode);
      this.applyInitial(res.data);
      this.currentVersion = res.data.version;
      this.loadedProgramCode.set(res.data.programCode);
      this.autodetectToggles(res.data);
      this.applyDeepLink();
    } catch (err) {
      this.handleError(err);
    }
  }

  /**
   * COPY (`?copy=<programCode>`): a new program with every step filled from another one, as a
   * template — figures, tables, rules, documents. The admin changes what differs (usually the
   * name, or the bank: `?bankId=` puts the copy at another bank) and Create saves it as a new
   * program; the source is never touched. Nothing is grandfathered: the copy is a new row, so
   * its name and loan type are checked like any other create.
   */
  private async loadForCopy(programCode: string): Promise<void> {
    try {
      const res = await this.api.getByCode(programCode);
      this.applyInitial(res.data);
      this.grandfatheredPair.set(null);
      this.identityGroup.controls.programCode?.setValue('');
      // The source's basis is an answer, as it is on edit.
      this.basisPicked.set(basisOf(res.data.programType));
      // `?bankId=` puts the copy at another bank; otherwise it starts at the source's, found
      // by name — a program read carries the bank's name, not its id.
      await this.banksLoaded;
      const bankId =
        this.route.snapshot.queryParamMap.get('bankId') ??
        this.activeBanks().find((b) => b.nameEnglish === res.data.bankName)?.id ??
        null;
      if (bankId && !this.bankFromUrl()) this.onBankPicked(bankId);
      this.copiedFrom.set(res.data.friendlyName);
      this.autodetectToggles(res.data);
    } catch (err) {
      this.handleError(err);
    }
  }

  /** The program this one is being copied from — said under the title. */
  protected readonly copiedFrom = signal<string | null>(null);

  /**
   * Feature 012 — a question's "What should it affect?" tile lands here with
   * `?step=<stepId>&card=<card id>&axis=<figure key>`. Read ONCE, after the program is
   * loaded (every step is reachable on edit), straight to the step rather than through
   * `goTo`, whose forward gate would refuse a jump over a step the operator has not opened.
   * A step this program does not walk falls back to the nearest earlier one. `axis` is not
   * pre-filled here: the bank tables are keyed in place, and the figure is already pickable.
   */
  private applyDeepLink(): void {
    const params = this.route.snapshot.queryParamMap;
    const step = params.get('step');
    const card = params.get('card');
    const stepId = STEP_ORDER.find((id) => id === step);
    if (stepId === undefined) return;
    const index = indexOfOrPreceding(this.steps(), stepId);
    const target = this.steps()[index]?.id;
    if (target === undefined) return;
    this.currentStepId.set(target);
    this.revealStepStart(card !== null && /^card-[a-z-]+$/.test(card) ? card : undefined);
  }

  /**
   * On edit the program already exists, so every step is reachable immediately —
   * an admin fixing one fee should not have to walk the wizard to get to it.
   * Optional toggles turn themselves on only when they actually hold a value.
   */
  private autodetectToggles(d: BankProgramResponse): void {
    this.toggles.tieredRates.set(
      d.pricing.rateByLoanAmountBand != null &&
        Object.keys(d.pricing.rateByLoanAmountBand).length > 0,
    );
    this.furthestStepId.set('review');
  }

  private buildCreatePayload(): BankProgramCreatePayload {
    return this.payloadFromForm(this.form.getRawValue());
  }

  private buildUpdatePayload(): BankProgramUpdatePayload {
    return { ...this.payloadFromForm(this.form.getRawValue()), version: this.currentVersion };
  }

  /**
   * The canonical `incomeAssumption` (FR-014), assembled from the method select, the
   * two table signals and the policy controls.
   *
   * Shape-gated so exactly one of `keyTable` / `bands` / `scalar` is sent. An empty
   * table is sent as an empty array rather than omitted, so the backend's
   * `INCOME_RULE_EMPTY` fires instead of the request silently reading as "this
   * method has no table configured yet" — the defect this feature removes.
   */
  private incomeAssumptionPayload(
    ia: ReturnType<typeof this.form.getRawValue>['incomeAssumption'],
  ): BankProgramCreatePayload['incomeAssumption'] {
    // Through the SAME derivation the section renders with: if the payload's idea of a
    // fact's shape disagreed with the editor's, the operator would fill in a table and
    // the request would carry the other one — empty.
    const shape = incomeMethodShape(ia.strategy, this.incomeFacts());
    const scalarValue = ia.scalar.value;
    // On both branches below; `null` while the program follows the defaults.
    const iScoreTiers = this.iScoreTiersPayload();

    // A program on CATALOG amounts sends the proof, the policy, and no figures. The
    // server strips them anyway, but sending the pre-filled copy would make the request
    // say the bank typed numbers it only looked at — and the check panel reads this same
    // draft, so it would then check a table the program will not be quoted off.
    // Sent on BOTH branches, and that is the point of it being a decision rather than a
    // consequence: a program on the catalog's amounts has typed no figure anywhere, so
    // "which box did you fill in" cannot answer which way it sells — and the compound catalog
    // fills four of them.
    const way = shape === 'steps' && ia.wayId ? { wayId: ia.wayId } : {};

    if (ia.amounts === 'catalog') {
      return {
        strategy: ia.strategy,
        amounts: 'catalog',
        ...way,
        ...(shape !== 'none' && ia.dbrCapPercentOverride
          ? { dbrCapPercentOverride: ia.dbrCapPercentOverride }
          : {}),
        ...(shape !== 'none' && ia.requiredDocuments.length > 0
          ? { requiredDocuments: ia.requiredDocuments }
          : {}),
        ...(shape !== 'none' && ia.combinationRule ? { combinationRule: ia.combinationRule } : {}),
        // Carried on BOTH branches: what other money a bank counts is its own policy, not a
        // figure it inherited, so a program on the catalog's amounts still states it.
        ...(this.additionalIncome() ? { additionalIncome: this.additionalIncome()! } : {}),
        // The TIERS, on both branches for the same reason and one more: `amounts` says whose
        // TABLES the figures come from, and what a bureau score is worth is not one of those
        // tables. OMITTED when empty rather than sent as `null` or `[]` — the program PUT is
        // a full replacement, so absent already IS the clear, and absent is what makes the
        // product's tiers apply again.
        ...(iScoreTiers !== null ? { iScoreTiers } : {}),
      };
    }

    return {
      strategy: ia.strategy,
      amounts: 'own',
      ...way,
      ...(shape === 'keyTable' ? { keyTable: this.incomeKeyTable() } : {}),
      ...(shape === 'bands' ? { bands: this.incomeBands() } : {}),
      // See the `catalog` branch above. NOT gated on `shape`, unlike the three policy fields
      // there: a payslip program's shape is `none` and it is exactly the program this row was
      // built to reach.
      ...(iScoreTiers !== null ? { iScoreTiers } : {}),
      // A step pipeline sends ONLY its figures. The steps, gates and output belong to the
      // catalog name and are merged in on every read — sending a copy would make the link a
      // one-time copy, and the server strips them anyway.
      ...(shape === 'steps' ? { stepParams: this.stepFigures() } : {}),
      // A value method keeps its legacy percent while no bands are authored, so the
      // scalar rides along for `bands` too — dropping it would silently change what
      // an untouched legacy program derives (FR-015).
      ...((shape === 'scalar' || (shape === 'bands' && this.incomeBands().length === 0)) &&
      scalarValue !== null &&
      scalarValue !== ''
        ? { scalar: { value: scalarValue, unit: ia.scalar.unit } }
        : {}),
      ...(shape !== 'none' && ia.dbrCapPercentOverride
        ? { dbrCapPercentOverride: ia.dbrCapPercentOverride }
        : {}),
      ...(shape !== 'none' && ia.requiredDocuments.length > 0
        ? { requiredDocuments: ia.requiredDocuments }
        : {}),
      ...(shape !== 'none' && ia.combinationRule ? { combinationRule: ia.combinationRule } : {}),
      ...(this.additionalIncome() ? { additionalIncome: this.additionalIncome()! } : {}),
    };
  }

  private payloadFromForm(v: ReturnType<typeof this.form.getRawValue>): BankProgramCreatePayload {
    const id = v.identity;
    const tn = v.tenor;
    const ll = v.loanLimits;
    const pr = v.pricing;
    const el = v.eligibility;
    const ia = v.incomeAssumption;
    const fe = v.fees;
    const dc = v.documents;

    return {
      bankName: id.bankName,
      ...(this.selectedBankId() ? { bankId: this.selectedBankId()! } : {}),
      // Off the form: the catalog name, unless the program already carries one of its own.
      friendlyName: id.friendlyName.trim() !== '' ? id.friendlyName : this.catalogLabelEn(id),
      friendlyNameAr: id.friendlyNameAr ?? undefined,
      programNameKey: id.programNameKey,
      programType: id.programType,
      productCategory: id.productCategory,
      isShariaCompliant: id.isShariaCompliant,
      ...(id.productCategory === 'car' && id.carCondition !== null
        ? { carCondition: id.carCondition }
        : {}),
      // Stated on every save. Omitting it would read as "this bank's own" on a
      // full-replacement PUT — right for a program that states its own tables, and WRONG for
      // one the operator has just put on the product's.
      plansSource: this.plansSource(),
      // v37.8.0 — stated on every save, for the plans source's reason. 'catalog' has the
      // server write the catalog's caps into eligibility, whatever this form sends there.
      dbrSource: this.dbrFollows() ? 'catalog' : 'own',
      // Full replacement, like the plans source: always sent, `[]` clears them.
      cases: this.cases(),
      operatorNotes: dc.operatorNotes ?? undefined,
      operatorTips: dc.operatorTips,
      requiredDocuments: this.splitDocuments(dc).required,
      // Always sent: the PUT is a full replacement, and `[]` is "none optional".
      optionalDocuments: this.splitDocuments(dc).optional,
      // The carried keys go FIRST so an edited one can never be overwritten by a stale
      // stored copy of itself — the spread order is the guarantee, not the key list.
      tenor: {
        ...this.carriedTenor(),
        // OMITTED, not nulled and not zeroed, when this bank states no duration of its own:
        // absent is what the server reads as "read the surrogate product's". A `null` is
        // refused by the DTO and a `0` would be a term of no months.
        ...(tn.minMonths === null || tn.maxMonths === null
          ? {}
          : { minMonths: tn.minMonths, maxMonths: tn.maxMonths }),
        // Omitted when the switch is off, which a full-replacement PUT reads as "delete it".
        // That is the intended meaning here and only here: the operator turned it off.
        ...(!this.plansInherits() && this.toggles.vehicleGrid() && this.maxMonthsByFact() !== null
          ? { maxMonthsByFact: this.maxMonthsByFact()! }
          : {}),
        // Re-sent unchanged. No toggle and no editor: this form owns the key (it is on
        // `TENOR_KEYS_EDITED_HERE`, so it is not carried) but never authors it, so the only
        // job here is to give back what was read. Dropped while inheriting, for the reason
        // the line above is: the mapper fills it, and a stored copy stops following.
        ...(!this.plansInherits() && this.minMonthsByFact() !== null
          ? { minMonthsByFact: this.minMonthsByFact()! }
          : {}),
        ...(this.maxCarAgeAtEndYearsByFact() !== null
          ? { maxCarAgeAtEndYearsByFact: this.maxCarAgeAtEndYearsByFact()! }
          : {}),
        ...(!this.plansInherits() && this.maxVehicleAgeYearsByFact() !== null
          ? { maxVehicleAgeYearsByFact: this.maxVehicleAgeYearsByFact()! }
          : {}),
      },
      loanLimits: {
        // Carried FIRST so an edited key can never be overwritten by a stale stored copy of
        // itself — the spread order is the guarantee, not the key list.
        ...this.carriedLoanLimits(),
        // OMITTED, not nulled and not zeroed, when this bank states no size of its own:
        // absent is what the server reads as "read the surrogate product's"
        // (`effectiveLoanAmounts`). A `null` is refused by the DTO and a `0` would be a floor
        // of nothing — and a stored COPY of the product's figures would stop following it,
        // which is the opposite of what the card's verb says. Exactly the two months' own
        // spread one block up.
        ...(isBlankAmountValue(ll.minAmountEGP) || isBlankAmountValue(ll.maxAmountEGP)
          ? {}
          : {
              minAmountEGP: ll.minAmountEGP as string,
              maxAmountEGP: ll.maxAmountEGP as string,
            }),
        qualitativeReviewMaxEGP: ll.qualitativeReviewMaxEGP ?? undefined,
        // Blank means "this program states no share", which is an absent field rather than a
        // zero: a zero would be a cap of nothing, and `ltvCeilingFor` refuses it anyway.
        ...(ll.ltvCeilingPercent ? { ltvCeilingPercent: ll.ltvCeilingPercent } : {}),
        ...(ll.minDownPaymentPercent ? { minDownPaymentPercent: ll.minDownPaymentPercent } : {}),
        // Omitted rather than sent as `null` when there is no table: `forbidNonWhitelisted`
        // accepts an absent optional field and the backend reads absence as "no cap table".
        ...(this.maxLoanByFact() !== null ? { maxLoanByFact: this.maxLoanByFact()! } : {}),
        // Read and sent back unchanged. There is no editor for it: what this form does not
        // send, a full-replacement PUT deletes, so carrying it is what keeps an adjustment
        // authored by a seed or the API alive through an unrelated edit.
        ...(this.maxLoanAdjustments() !== null
          ? { maxLoanAdjustments: this.maxLoanAdjustments()! }
          : {}),
        // The two plan tables with no editor, re-sent unchanged — see the tenor block above.
        ...(!this.plansInherits() && this.ltvCeilingByFact() !== null
          ? { ltvCeilingByFact: this.ltvCeilingByFact()! }
          : {}),
        ...(!this.plansInherits() && this.minAmountByFact() !== null
          ? { minAmountByFact: this.minAmountByFact()! }
          : {}),
      },
      pricing: {
        // Carried first, for the reason `tenor` above states.
        ...this.carriedPricing(),
        isVariableRate: pr.isVariableRate,
        rateBasis: pr.rateBasis,
        baseRatePercent: pr.isVariableRate ? undefined : (pr.baseRatePercent ?? undefined),
        currentEffectiveRatePercent: pr.isVariableRate
          ? (pr.currentEffectiveRatePercent ?? undefined)
          : undefined,
        variableRateNote: pr.variableRateNote ?? undefined,
        ...(this.toggles.tieredRates() && this.rateBandsArray.length > 0
          ? { rateByLoanAmountBand: this.serializeRateBands() }
          : {}),
        // OMITTED while this program reads the product's tables — the snapshot mapper fills
        // it, and storing a copy would stop it following, which is the opposite of what the
        // operator picked.
        ...(!this.plansInherits() && this.toggles.rateGrid() && this.rateByFact() !== null
          ? { rateByFact: this.rateByFact()! }
          : {}),
        ...(!this.plansInherits() && this.interestFreeYearsByFact() !== null
          ? { interestFreeYearsByFact: this.interestFreeYearsByFact()! }
          : {}),
      },
      eligibility: {
        // Off the form; the API still wants one (ArrayMinSize 1), so an empty stored list
        // goes back as the default rather than failing a save on a field nobody can see.
        acceptedEmploymentTypes:
          el.acceptedEmploymentTypes.length > 0 ? el.acceptedEmploymentTypes : ['salaried'],
        ageMin: el.ageMin,
        ageMax: el.ageMax,
        minMonthlyIncomeEGP: el.minMonthlyIncomeEGP,
        minMonthsInJob: el.minMonthsInJob,
        dbrCapPercent: el.dbrCapPercent,
        // Omitted entirely when empty so a program that never used bands keeps
        // resolving against its flat cap exactly as before (FR-020).
        ...(this.dbrBands().length > 0 ? { dbrBands: this.dbrBands() } : {}),
        // Absent when empty, never `{}`: the DTO treats an empty map as valid and storing
        // one would say "this bank considered the question and set no caps", which is a
        // different claim from "this bank has never been asked".
        ...(Object.keys(this.dbrByEmployment()).length > 0
          ? { dbrCapPercentByEmploymentType: this.dbrByEmployment() }
          : {}),
        // Sent on every save, blank as null: the server stores `eligibility` whole, so a save
        // that left it out would quietly drop the limit a mortgage program states.
        installmentCapPercent: el.installmentCapPercent?.trim() ? el.installmentCapPercent.trim() : null,
        skipDbrCheck: el.skipDbrCheck,
        acceptedTransferTypes: el.acceptedTransferTypes,
        requiresCD: el.requiresCD,
        requiresAutoLoanAtABK: el.requiresAutoLoanAtABK,
        requiresAutoLoanAtOtherBank: el.requiresAutoLoanAtOtherBank,
        requiresCreditCardAtOtherBank: el.requiresCreditCardAtOtherBank,
        requiresCompoundProperty: el.requiresCompoundProperty,
        requiresCollateral: el.requiresCollateral,
        requiresClubMembership: el.requiresClubMembership,
        requiresExistingLoan: el.requiresExistingLoan,
        requiresFRMUVerification: el.requiresFRMUVerification,
        requiresQualitativeReview: el.requiresQualitativeReview,
        requiresNoDocuments: el.requiresNoDocuments,
        minBankStatementBalanceEGP: el.minBankStatementBalanceEGP ?? undefined,
        minAssetsValueEGP: el.minAssetsValueEGP ?? undefined,
      },
      performanceCriteria: undefined,
      // Feature 011 — the CANONICAL rule. Only the selected method's shape is sent:
      // the server strips foreign configuration anyway (FR-011), but sending it would
      // make the request disagree with what the admin is looking at.
      incomeAssumption: this.incomeAssumptionPayload(ia),
      // Always empty now that the screen has no way to mark a figure. Sent rather than
      // omitted, and sent EMPTY rather than left alone, because a program that still
      // carries a marker from before this control was removed would otherwise keep it
      // for good — with nothing on any screen able to clear it.
      valueSources: {},
      fees: {
        // CARRIED FIRST, then what this form owns — the `pricing` / `tenor` / `loanLimits`
        // order, and load-bearing for the same reason: a carried key that collided with an
        // edited one would win, and the operator's own change would be the thing discarded.
        ...this.carriedFees(),
        adminFeePercent: fe.adminFeePercent,
        stampDutyPercent: fe.stampDutyPercent,
        lifeInsurancePercent: fe.lifeInsurancePercent,
        lifeInsuranceMandatory: fe.lifeInsuranceMandatory,
        latePaymentFeePercent: fe.latePaymentFeePercent,
        payoffCashPercent: fe.payoffCashPercent,
        payoffBuyoutPercent: fe.payoffBuyoutPercent,
        // The toggle being OFF at save time is the operator's statement that this bank
        // demands no cover — the same contract the two grids above hold, and the reason the
        // key is emitted as `undefined` rather than omitted.
        ...(this.carInsuranceOn() && this.carInsuranceRateByFact()
          ? { carInsuranceRateByFact: this.carInsuranceRateByFact() ?? undefined }
          : { carInsuranceRateByFact: undefined }),
      },
    };
  }

  /**
   * True only while `applyInitial` is populating the form from a stored program.
   *
   * The picker's `valueChanges` subscription cannot tell an OPERATOR changing the name from
   * the form being filled in with the name it already has, and the two must not do the same
   * thing: adopting on a load re-points a live program at the catalog's amounts and overwrites
   * the figures it was quoting off. Synchronous, because `patchValue` emits synchronously —
   * the async work the subscription kicks off has already been declined by then.
   */
  private hydrating = false;

  private applyInitial(initial: BankProgramResponse): void {
    this.hydrating = true;
    try {
      this.applyInitialFields(initial);
    } finally {
      this.hydrating = false;
    }
  }

  private applyInitialFields(initial: BankProgramResponse): void {
    this.editBankName.set(initial.bankName);
    // Remember the pair this row arrived with, so an assignment narrowed after
    // it was created does not block an edit to an unrelated field. Mirrors the
    // backend's own grandfather rule.
    if (initial.programNameKey) {
      this.grandfatheredPair.set({
        programNameKey: initial.programNameKey,
        productCategory: initial.productCategory,
      });
    }
    this.identityGroup.patchValue({
      programCode: initial.programCode,
      bankName: initial.bankName,
      // Pre-catalog rows have no key; fall back to the label match the old form
      // used, so editing one does not silently blank its name.
      programNameKey:
        initial.programNameKey ??
        this.programNameMembers().find((m) => m.labelEn === initial.friendlyName)?.key ??
        '',
      friendlyName: initial.friendlyName,
      friendlyNameAr: initial.friendlyNameAr ?? null,
      programType: initial.programType,
      productCategory: initial.productCategory,
      isShariaCompliant: initial.isShariaCompliant === true,
      carCondition: initial.carCondition ?? 'any',
    });
    // The baseline for a later re-pick: which catalog name these display fields were last
    // seeded from. Stated here rather than left to the picker's subscription, which fires
    // mid-patch only because `programNameKey` precedes `friendlyName` in the object literal
    // above — an ordering nothing enforces.
    //
    // It is NOT what makes the edit-load itself safe. The patch writes the stored
    // `friendlyName` after the subscription has run, so the stored name wins regardless;
    // what this line decides is whether a LATER change of name may move that value.
    this.lastPickedNameKey = this.identityGroup.controls.programNameKey?.value ?? null;
    // programCode is immutable on edit — show it read-only.
    this.identityGroup.controls.programCode?.disable();
    if (initial.bankId) this.bankIdControl.setValue(initial.bankId);

    // `?? null` and not a default pair: a stored program with no months of its own is
    // reading the product's, and seeding 12/60 here would silently claim those months as
    // this bank's on the first Save of a screen the operator opened to change a fee.
    this.tenorGroup.patchValue({
      minMonths: initial.tenor.minMonths ?? null,
      maxMonths: initial.tenor.maxMonths ?? null,
    });
    this.loanLimitsGroup.patchValue({
      minAmountEGP: initial.loanLimits.minAmountEGP,
      maxAmountEGP: initial.loanLimits.maxAmountEGP,
    });
    this.loanLimitsGroup.patchValue({
      qualitativeReviewMaxEGP: initial.loanLimits.qualitativeReviewMaxEGP ?? null,
      ltvCeilingPercent: initial.loanLimits.ltvCeilingPercent ?? null,
      minDownPaymentPercent: initial.loanLimits.minDownPaymentPercent ?? null,
    });
    this.capNoMatch = initial.loanLimits.maxLoanByFact?.onNoMatch ?? null;
    this.maxLoanByFact.set(
      initial.loanLimits.maxLoanByFact === undefined
        ? null
        : {
            ...initial.loanLimits.maxLoanByFact,
            // Copied, not aliased: the editor replaces the object on every edit, and sharing
            // the row array with `initial` would make a cancelled edit look saved on the
            // review read-back.
            rows: initial.loanLimits.maxLoanByFact.rows.map((row) => ({ ...row })),
          },
    );
    this.maxLoanAdjustments.set(
      initial.loanLimits.maxLoanAdjustments === undefined
        ? null
        : initial.loanLimits.maxLoanAdjustments.map((adjustment) => ({ ...adjustment })),
    );
    this.carriedPricing.set(carriedKeysOf(initial.pricing, PRICING_KEYS_EDITED_HERE));
    this.carriedTenor.set(carriedKeysOf(initial.tenor, TENOR_KEYS_EDITED_HERE));
    this.carriedLoanLimits.set(carriedKeysOf(initial.loanLimits, LOAN_LIMIT_KEYS_EDITED_HERE));
    this.carriedFees.set(carriedKeysOf(initial.fees, FEES_KEYS_EDITED_HERE));
    this.carInsuranceRateByFact.set(initial.fees?.carInsuranceRateByFact ?? null);
    // The two grids are now EDITED here, so they are read out of the stored row into their
    // own signals rather than carried blind. The toggle follows the data: a program that
    // states a grid opens with the switch on, which is what stops a save silently deleting
    // a table the operator never saw.
    const storedRateGrid = (initial.pricing as { rateByFact?: FactGridConfig }).rateByFact;
    const storedVehicleGrid = (initial.tenor as { maxMonthsByFact?: FactGridConfig })
      .maxMonthsByFact;
    this.rateByFact.set(storedRateGrid ?? null);
    this.maxMonthsByFact.set(storedVehicleGrid ?? null);
    this.toggles.rateGrid.set(storedRateGrid !== undefined);
    // The three with no editor. Read out for the same reason and re-sent unchanged; there is
    // no toggle because there is nothing to switch — presence on the stored row IS the state.
    this.ltvCeilingByFact.set(
      (initial.loanLimits as { ltvCeilingByFact?: FactGridConfig }).ltvCeilingByFact ?? null,
    );
    this.minAmountByFact.set(
      (initial.loanLimits as { minAmountByFact?: FactGridConfig }).minAmountByFact ?? null,
    );
    this.minMonthsByFact.set(
      (initial.tenor as { minMonthsByFact?: FactGridConfig }).minMonthsByFact ?? null,
    );
    this.maxCarAgeAtEndYearsByFact.set(initial.tenor.maxCarAgeAtEndYearsByFact ?? null);
    this.interestFreeYearsByFact.set(initial.pricing.interestFreeYearsByFact ?? null);
    this.maxVehicleAgeYearsByFact.set(initial.tenor.maxVehicleAgeYearsByFact ?? null);
    // The car card starts from the stored grids (`carPricingStart`).
    this.carPricingEdited.set(null);
    // Whose plan tables this program reads. ABSENT READS AS `'own'` — every program written
    // before the field existed carries its own figures.
    this.plansSource.set(initial.plansSource === 'product' ? 'product' : 'own');
    // Whose DBR caps (v37.8.0). An absent value — an older server — reads as own.
    this.dbrSource.set(initial.dbrSource === 'catalog' ? 'catalog' : 'own');
    this.cases.set(structuredClone(initial.cases ?? []));
    this.toggles.vehicleGrid.set(storedVehicleGrid !== undefined);
    // Presence on the stored row IS the state, exactly as it is for the two above. The signal
    // itself was seeded from `initial.fees` beside `carriedFees`.
    this.toggles.carInsuranceGrid.set(this.carInsuranceRateByFact() !== null);

    // Percent strings arrive as Prisma `Decimal(_, 4)` — `24.0000` for a flat 24%.
    // Trimmed for DISPLAY only, on the string, so the value the admin reads back is
    // the one they typed and no digit is ever parsed through a float.
    this.pricingGroup.patchValue({
      isVariableRate: initial.pricing.isVariableRate,
      // Absent on every program saved before the field existed, and those were all priced
      // on the declining annuity — so the form shows the basis the engine actually used
      // rather than an empty pair of radios (`rate-basis.ts`).
      rateBasis: initial.pricing.rateBasis ?? 'reducing',
      baseRatePercent: trimZeros(initial.pricing.baseRatePercent) ?? null,
      currentEffectiveRatePercent: trimZeros(initial.pricing.currentEffectiveRatePercent) ?? null,
      variableRateNote: initial.pricing.variableRateNote ?? null,
    });

    this.rateBandsArray.clear();
    const bands = initial.pricing.rateByLoanAmountBand;
    this.storedRateBands.set(bands ?? {});
    if (bands) {
      Object.entries(bands)
        .sort(([a], [b]) => Number(a) - Number(b))
        .forEach(([key, band]) =>
          this.rateBandsArray.push(this.bandRow(key, trimZeros(band.value))),
        );
    }

    this.eligibilityGroup.patchValue({
      ageMin: initial.eligibility.ageMin,
      ageMax: initial.eligibility.ageMax,
      minMonthlyIncomeEGP: initial.eligibility.minMonthlyIncomeEGP,
      minMonthsInJob: initial.eligibility.minMonthsInJob,
      dbrCapPercent: trimZeros(initial.eligibility.dbrCapPercent),
      installmentCapPercent: initial.eligibility.installmentCapPercent
        ? trimZeros(initial.eligibility.installmentCapPercent)
        : null,
      skipDbrCheck: initial.eligibility.skipDbrCheck,
      requiresCD: initial.eligibility.requiresCD,
      requiresAutoLoanAtABK: initial.eligibility.requiresAutoLoanAtABK,
      requiresAutoLoanAtOtherBank: initial.eligibility.requiresAutoLoanAtOtherBank,
      requiresCreditCardAtOtherBank: initial.eligibility.requiresCreditCardAtOtherBank,
      requiresCompoundProperty: initial.eligibility.requiresCompoundProperty,
      requiresCollateral: initial.eligibility.requiresCollateral,
      requiresClubMembership: initial.eligibility.requiresClubMembership,
      requiresExistingLoan: initial.eligibility.requiresExistingLoan,
      requiresFRMUVerification: initial.eligibility.requiresFRMUVerification,
      requiresQualitativeReview: initial.eligibility.requiresQualitativeReview,
      requiresNoDocuments: initial.eligibility.requiresNoDocuments,
      minBankStatementBalanceEGP: initial.eligibility.minBankStatementBalanceEGP ?? null,
      minAssetsValueEGP: initial.eligibility.minAssetsValueEGP ?? null,
    });
    this.dbrBands.set(initial.eligibility.dbrBands ?? []);
    // The bank's OWN tiers, or empty — which is what makes the product's apply. Read off the
    // stored blob and written straight back out, so a save never silently wipes a table the
    // operator did not touch (the contract `dbrBands` above follows).
    //
    // NOT pre-filled from the product when empty. That was v26.2.0's unannounced bug in the
    // other direction: opening the wizard copied the product's tiers into the bank's own
    // figures and dirtied the form on page load, turning a live default into a frozen copy.
    this.iScoreTiers.set(
      (initial.incomeAssumption?.iScoreTiers?.bands ?? []).map((band) => ({ ...band })),
    );
    this.iScoreNoScorePercent.set(initial.incomeAssumption?.iScoreTiers?.noScorePercent ?? '');
    this.dbrByEmployment.set({ ...(initial.eligibility.dbrCapPercentByEmploymentType ?? {}) });
    this.setArr('eligibility.acceptedEmploymentTypes', initial.eligibility.acceptedEmploymentTypes);
    this.setArr('eligibility.acceptedTransferTypes', initial.eligibility.acceptedTransferTypes);

    // Feature 011 — the server normalizes on read, so this is always the canonical
    // shape even for a program whose rule has never been re-saved through this form.
    this.incomeAssumptionGroup.patchValue({
      strategy: initial.incomeAssumption.strategy,
      // ABSENT means `'own'`. Every program saved before this field existed carries its
      // own figures, so defaulting to `'catalog'` here would open the wizard claiming a
      // link the program does not have — and the first save would make it true.
      amounts: initial.incomeAssumption.amounts === 'catalog' ? 'catalog' : 'own',
      // ABSENT means "this program has not named a way", which is what every row saved
      // before the field existed says — and what the backfill made false for every program
      // of a product that needs one. Never defaulted to a way here: guessing one would be the
      // screen deciding which mechanism a bank publishes.
      wayId: initial.incomeAssumption.wayId ?? null,
      scalar: {
        value: trimZeros(initial.incomeAssumption.scalar?.value) ?? null,
        unit: initial.incomeAssumption.scalar?.unit ?? 'percent',
      },
      dbrCapPercentOverride: trimZeros(initial.incomeAssumption.dbrCapPercentOverride) ?? null,
      requiredDocuments: initial.incomeAssumption.requiredDocuments ?? [],
      combinationRule: initial.incomeAssumption.combinationRule ?? null,
    });
    this.incomeKeyTable.set(initial.incomeAssumption.keyTable ?? []);
    this.incomeBands.set(initial.incomeAssumption.bands ?? []);
    // Absent = this program counts no other money. `null` rather than an empty policy, so a
    // program that states none sends none rather than an object the server refuses.
    this.additionalIncome.set(initial.incomeAssumption.additionalIncome ?? null);
    // A product rule's figures. Cloned per step rather than assigned: the editor patches one
    // step at a time, and sharing the response's own objects would mutate the loaded snapshot
    // the review step reads back.
    this.stepFigures.set(cloneStepFigures(initial.incomeAssumption.stepParams));
    // Armed here, run when the rule lands: the comparison needs BOTH this program's stored
    // figures and the product's, and only the first of those is available yet.
    this.fillOnArrival = true;
    // The name's rule, so the block can render the proof and the catalog's figures. NOT
    // adopted: this program's stored strategy is what it is quoting off today, and
    // overwriting it on load would silently rewrite a legacy program the moment an
    // operator opened it to change a fee.
    void this.loadCatalogRule();
    this.feesGroup.patchValue({
      adminFeePercent: trimZeros(initial.fees.adminFeePercent),
      stampDutyPercent: trimZeros(initial.fees.stampDutyPercent),
      lifeInsurancePercent: trimZeros(initial.fees.lifeInsurancePercent),
      lifeInsuranceMandatory: initial.fees.lifeInsuranceMandatory,
      latePaymentFeePercent: trimZeros(initial.fees.latePaymentFeePercent),
      payoffCashPercent: trimZeros(initial.fees.payoffCashPercent),
      payoffBuyoutPercent: trimZeros(initial.fees.payoffBuyoutPercent),
    });
    this.documentsGroup.patchValue({ operatorNotes: initial.operatorNotes ?? null });
    // One picked list, required first then optional; the marks come from the optional list.
    this.setArr('documents.documentKeys', [
      ...initial.requiredDocuments,
      ...(initial.optionalDocuments ?? []),
    ]);
    this.setArr('documents.optionalDocuments', initial.optionalDocuments ?? []);
  }

  /**
   * FR-035 — a save that introduced a team-estimated number on a LIVE program takes it
   * off air in the same transaction. A warning, not an error: the save SUCCEEDED and
   * the admin did the right thing by marking the guess. What they need is the reason,
   * so the program going dark does not read as someone else's edit.
   */
  /**
   * FR-035 — say WHY the program is off air.
   *
   * Two wordings, because the two situations read differently to the admin: an update
   * switched a live program OFF, while a create was never on in the first place. The
   * create path used to say nothing at all, so an admin who marked an estimate landed
   * on a detail page showing an inactive program with nothing connecting it to the
   * marker they had just set — the confusion this notification exists to prevent.
   */
  private notifyIfDeactivatedByEstimate(
    deactivated: boolean | undefined,
    mode: 'created' | 'updated',
  ): void {
    if (!deactivated) return;
    if (mode === 'created') {
      this.notification.warning(
        $localize`:@@bank_programs.form.created_inactive_title:Program created switched off`,
        $localize`:@@bank_programs.form.created_inactive_body:It holds a number the team estimated. Switch it on once the bank has confirmed the figure.`,
        { nzDuration: 8000 },
      );
      return;
    }
    this.notification.warning(
      $localize`:@@bank_programs.form.deactivated_title:Program switched off`,
      $localize`:@@bank_programs.form.deactivated_body:It now holds a number the team estimated. Switch it back on once the bank has confirmed the figure.`,
      { nzDuration: 8000 },
    );
  }

  private handleError(err: unknown): void {
    const envelope = (err as { error?: { code?: string; meta?: Record<string, unknown> } }).error;
    const code = envelope?.code ?? 'INTERNAL_ERROR';
    const msg = this.errorsService.toLocalizedMessage(code as never, envelope?.meta);
    this.notification.error($localize`:@@bank_programs.form.dismiss:Dismiss`, msg);

    // ONLY while the rate boxes are on screen. Once the product states a price the card is a
    // read-back with no inputs, and flagging a control nobody can see would mark the form
    // invalid with nothing to fix — the same hazard the qualitative-review note below names,
    // and the reason this refusal cannot simply be wired to the controls any more.
    if (code === 'INVALID_VARIABLE_RATE_CONFIGURATION' && !this.rateInheritable()) {
      this.pricingGroup.get('currentEffectiveRatePercent')?.setErrors({ variableRate: true });
      this.pricingGroup.get('baseRatePercent')?.setErrors({ variableRate: true });
    }
    // The two qualitative-review ceiling codes get the toast above and nothing
    // more. Flagging the control would mark the form invalid on a field this
    // wizard no longer renders — an admin would be blocked from saving with
    // nothing on screen to fix. The rejection can still reach an existing
    // program (toggling `requiresQualitativeReview` off under a stored
    // ceiling), and the localized message names it.
    if (code === 'CONFLICT_STALE_DATA' && this.isEditMode()) {
      void this.loadForEdit(this.loadedProgramCode() ?? '');
    }
  }
}

/**
 * Marks every leaf under `control` touched + dirty AND re-runs its validity so a
 * `statusChanges` event fires. `markAllAsTouched()` alone is silent, and every
 * `nz-form-control` is OnPush — it only repaints on that event, which is why the
 * inline `[nzErrorTip]` text never appeared under the offending field.
 */
function revealErrors(control: AbstractControl): void {
  if (control instanceof FormGroup) {
    for (const child of Object.values(control.controls)) revealErrors(child);
    control.markAsTouched({ onlySelf: true });
    control.markAsDirty({ onlySelf: true });
    control.updateValueAndValidity({ onlySelf: true });
    return;
  }
  if (control instanceof FormArray) {
    for (const child of control.controls) revealErrors(child);
    control.markAsTouched({ onlySelf: true });
    control.markAsDirty({ onlySelf: true });
    control.updateValueAndValidity({ onlySelf: true });
    return;
  }
  control.markAsTouched({ onlySelf: true });
  control.markAsDirty({ onlySelf: true });
  control.updateValueAndValidity({ onlySelf: true });
}

/**
 * Invalid LEAF controls under `control`, plus the group's own cross-field errors
 * (e.g. the tenor min/max guard), so the step banner counts what a human counts.
 */
function countInvalidLeaves(control: AbstractControl): number {
  if (control instanceof FormGroup) {
    const own = control.errors ? 1 : 0;
    return own + Object.values(control.controls).reduce((sum, c) => sum + countInvalidLeaves(c), 0);
  }
  if (control instanceof FormArray) {
    const own = control.errors ? 1 : 0;
    return own + control.controls.reduce((sum, c) => sum + countInvalidLeaves(c), 0);
  }
  return control.invalid ? 1 : 0;
}

/**
 * Invalid LEAF controls only — the group's own cross-field errors are excluded,
 * so a caller can tell "three boxes are empty" from "the boxes are all filled
 * and disagree with each other".
 */
function countInvalidFields(control: AbstractControl): number {
  if (control instanceof FormGroup) {
    return Object.values(control.controls).reduce((sum, c) => sum + countInvalidFields(c), 0);
  }
  if (control instanceof FormArray) {
    return control.controls.reduce((sum, c) => sum + countInvalidFields(c), 0);
  }
  return control.invalid ? 1 : 0;
}

/**
 * `'24.0000'` → `'24.0'`, `'1.5000'` → `'1.5'`, `'1'` → `'1.0'`, `'1.2500'` → `'1.25'`.
 *
 * A percent, written the way a rate is spoken: padding out to four decimals reads
 * as precision nobody chose, and cutting to a bare `1` reads as a count rather than
 * a rate. So trailing zeros go, but ONE decimal always stays — significant digits
 * beyond it are never dropped.
 *
 * String-only, never parsed to a float, so every digit the bank typed survives
 * (Principle I).
 */
/**
 * Clone a product rule's per-step figures one level deep.
 *
 * Deep enough matters: a step's figures are themselves a table, a band list or a pair of
 * bounds, and a shallow assignment hands the editor the SOURCE's own arrays to mutate in
 * place — which on the catalog path would mean the operator's first keystroke edits the very
 * catalog copy this program is detaching from, and on the edit path would mutate the loaded
 * snapshot the review step reads back.
 */
/** Sweep length, kept in step with the `source-sweep` keyframes in this component's CSS. */
const SOURCE_SWEEP_MS = 620;

function cloneStepFigures(
  source: Record<string, StepFigures> | undefined,
): Record<string, StepFigures> {
  return Object.fromEntries(
    Object.entries(source ?? {}).map(([id, figures]) => [
      id,
      {
        ...figures,
        ...(figures.keyTable ? { keyTable: figures.keyTable.map((row) => ({ ...row })) } : {}),
        ...(figures.bands ? { bands: figures.bands.map((band) => ({ ...band })) } : {}),
      },
    ]),
  );
}

/**
 * An amount nobody has typed: `null` from a clear, `undefined` before the group is patched,
 * or the empty string a money input is left holding when its digits are deleted by hand.
 *
 * Its own function because the Loan amount card's three states all turn on it, and "blank"
 * spelled three ways at three call sites is how one of them ends up meaning something else.
 */
function isBlankAmountValue(raw: string | null | undefined): boolean {
  return raw === null || raw === undefined || raw.trim() === '';
}

function trimZeros<T extends string | null | undefined>(raw: T): T {
  if (raw == null || raw === '') return raw;
  if (!raw.includes('.')) return `${raw}.0` as T;
  const trimmed = raw.replace(/0+$/, '');
  return (trimmed.endsWith('.') ? `${trimmed}0` : trimmed) as T;
}

/** `'24.0000'` → `'24%'`, `'1.5000'` → `'1.5%'`. String-only — never parsed to a float. */
function pct(raw: string | null | undefined): string {
  if (raw == null || raw === '') return '';
  return `${trimZeros(raw)}%`;
}

/** `'1500000'` → `'1,500,000'`. Digit grouping on the string, so no precision loss. */
function money(raw: string | null | undefined): string {
  if (raw == null || raw === '') return '';
  const [int = '', frac] = raw.split('.');
  const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return frac ? `${grouped}.${frac}` : grouped;
}

/**
 * The underwriting buckets, in the operator's words.
 *
 * Thunks: `$localize` resolves at call time, so a map built at module load would freeze the
 * first locale the bundle saw.
 */
/** The flat DBR cap a new program opens on when its product states none of its own. */
const DEFAULT_DBR_CAP_PERCENT = '50.0';

const EMPLOYMENT_BUCKET_LABELS: Readonly<Record<string, () => string>> = {
  salaried: () => $localize`:@@bank_programs.employment.salaried:Salaried`,
  self_employed: () => $localize`:@@bank_programs.employment.self_employed:Self-employed`,
  retired: () => $localize`:@@bank_programs.employment.retired:Retired`,
};

/** Two bands are the same range when both edges match — trimmed, since the boxes are text. */
function bandEdgeKey(band: IncomeBand): string {
  return `${(band.fromInclusive ?? '').trim()}→${(band.toExclusive ?? '').trim()}`;
}

/**
 * A product's I-Score tiers as rows of the I-Score card. A tier starting where a Manage values
 * class starts carries that class's name; any other is named by its place.
 */
function tierRowsFor(
  bands: readonly IncomeBand[],
  noScorePercent: string | null,
  classes: readonly IScoreClassRow[],
): IScoreClassRow[] {
  const classAt = new Map(
    classes.flatMap((cls) => (cls.band === null ? [] : [[cls.band.fromInclusive, cls.label]])),
  );
  const rows: IScoreClassRow[] = bands.map((band, index) => {
    const from = band.fromInclusive;
    const to = band.toExclusive;
    const top = to === null ? null : Number(to) - 1;
    return {
      key: `tier-${from}`,
      label:
        classAt.get(from) ??
        $localize`:@@bank_programs.eligibility.iscore.tier:Tier ${index + 1}:n:`,
      range: top === null || !Number.isFinite(top) ? `${from}+` : `${from}–${top}`,
      band: { ...band },
      percent: band.incomeEGP,
    };
  });
  if (noScorePercent === null || noScorePercent.trim() === '') return rows;
  const noScore = classes.find((cls) => cls.band === null);
  return [
    {
      key: 'no_score',
      label: noScore?.label ?? $localize`:@@bank_programs.eligibility.iscore.no_score:No I-Score`,
      range: null,
      band: null,
      percent: noScorePercent,
    },
    ...rows,
  ];
}
