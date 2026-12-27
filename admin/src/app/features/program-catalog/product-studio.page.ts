/**
 * A no-payslip product, on ONE page (v37.0.0).
 *
 * Four steps — Name · Questions · Amount · Who can't get it — and a "Try it as a customer"
 * panel beside every one of them that re-prices on each edit, unsaved edits included (the
 * server compiles the form exactly as a preview does and runs it; nothing is stored).
 *
 * WHAT IT WRITES is what the page it replaced wrote, through the same endpoints: the names,
 * what the product asks, the calculation (`ProductTemplatePage`, mounted once), the duration,
 * the loan size and the plan tables. One Save, in dependency order: a question is asked before
 * the calculation reads it, and stops being asked only after the calculation stops reading it.
 */
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  HostListener,
  LOCALE_ID,
  computed,
  inject,
  signal,
  viewChild,
  type WritableSignal,
  type TemplateRef,
} from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { NzModalService } from 'ng-zorro-antd/modal';
import { NzDrawerService } from 'ng-zorro-antd/drawer';
import { NzMessageService } from 'ng-zorro-antd/message';
import {
  FormDrawerComponent,
  RailTabsComponent,
  WizardStepsComponent,
  openFormDrawer,
  type RailTabItem,
  type WizardStepItem,
  type WizardStepStatus,
} from '@shared/ui';
import { FigureFieldComponent } from '@shared/income-rule/figure-field.component';
import { CarPricingCardComponent } from '@shared/ui/car-pricing/car-pricing-card.component';
import { carListOptions } from '@shared/ui/car-pricing/car-pricing.text';
import {
  CAR_PRICING_SLOTS,
  carPricingFromGrids,
  carPricingProblem,
  carPricingToGrids,
  hasCarPricingGrids,
  type CarPricing,
} from '@shared/ui/car-pricing/car-pricing.rules';
import { LoanTypePickerComponent } from './loan-type-picker.component';
import type { LoanCategory } from '@core/loan-category';
import { PlatformEnumerationsService } from '@core/platform-enumerations/platform-enumerations.service';
import { ErrorCodeService } from '@core/errors/error-code.service';
import type { ErrorCode } from '@core/auth/auth.types';
import { BankProgramsApiService } from '@features/bank-programs/bank-programs.api.service';
import {
  type MethodTemplate,
  type PlanDefaults,
  type ProductAsksBoard,
  type RateBasis,
  type SurrogateProductDetail,
} from '@features/bank-programs/bank-programs.types';
import { EngineRulesApiService } from '../questionnaire/engine-rules/engine-rules.api.service';
import { QuestionnaireApiService } from '../questionnaire/questionnaire.api.service';
import { CATALOG_BASE, surrogateBoardLink } from './program-catalog.paths';
import { PRODUCT_FLOW_STYLES } from './product-flow.styles';
import { askSections, type AskCard } from './product-asks';
import {
  ServedPagesComponent,
  type QuestionBasis,
  type ServedRowState,
} from './served-pages.component';
import { AddableQuestionsComponent, type AddableRow } from './addable-questions.component';
import type { ServedPage, ServedQuestion } from '@shared/questions/asked-questions.rules';
import type { FixedServedOn } from '@core/income-basis';
import { ProductTemplatePage } from './product-template.page';
import {
  DeleteProductDialogComponent,
  type DeleteProductDialogData,
} from './delete-product.dialog';
import {
  SellAsProgramDrawerComponent,
  type SellAsProgramDrawerData,
  type SellAsProgramDrawerResult,
} from './sell-as-program.drawer';

type StepKey = 'name' | 'questions' | 'amount' | 'defaults' | 'rules';
type DefPart = 'amounts' | 'tenor' | 'rate' | 'plans';
interface DefIssue {
  text: string;
  /** An error (red), or a hint while a range is half typed. */
  hard: boolean;
}

@Component({
  selector: 'app-product-studio-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    ReactiveFormsModule,
    ProductTemplatePage,
    FigureFieldComponent,
    RailTabsComponent,
    WizardStepsComponent,
    ServedPagesComponent,
    FormDrawerComponent,
    AddableQuestionsComponent,
    CarPricingCardComponent,
    LoanTypePickerComponent,
  ],
  template: `
    <section class="studio-page">
      <a class="back" [routerLink]="backLink.commands" [queryParams]="backLink.queryParams">
        <svg class="back-i" viewBox="64 64 896 896" fill="currentColor" aria-hidden="true">
          <path
            d="M872 474H286.9l350.2-304c5.6-4.9 2.2-14-5.2-14h-88.5c-3.9 0-7.6 1.4-10.5 3.9L155 487.8a31.96 31.96 0 000 48.3L535.1 866c1.5 1.3 3.3 2 5.2 2h91.5c7.4 0 10.8-9.2 5.2-14L286.9 550H872c4.4 0 8-3.6 8-8v-60c0-4.4-3.6-8-8-8z"
          />
        </svg>
        <span i18n="@@spd.back">All surrogate products</span>
      </a>

      @if (loading()) {
        <p class="muted" i18n="@@ps.loading">Loading…</p>
      } @else if (product()) {
        @let p = product()!;
        <header class="ph">
          <div class="ph-names">
            <h1>{{ nameForm.controls.labelEn.value || p.labelEn }}</h1>
            <span class="ar" dir="rtl">{{ nameForm.controls.labelAr.value || p.labelAr }}</span>
          </div>
          <div class="ph-act">
            @if (p.active) {
              <span class="pill live" i18n="@@ps.live">Live</span>
            } @else {
              <span class="pill" i18n="@@ps.draft">Draft</span>
            }
            @if (changeCount() > 0) {
              <button
                type="button"
                class="btn"
                (click)="discardAll()"
                [disabled]="saving()"
                i18n="@@ps.discard"
              >
                Discard
              </button>
            }
            <!-- Going live or off is a separate act: it waits until the edits are saved. -->
            @if (p.active) {
              <button
                type="button"
                class="btn"
                (click)="confirmOff()"
                [disabled]="changeCount() > 0"
                [attr.title]="changeCount() > 0 ? saveFirst : null"
                i18n="@@ps.switch_off"
              >
                Switch off
              </button>
            } @else {
              <button
                type="button"
                class="btn"
                (click)="setActive(true)"
                [disabled]="changeCount() > 0"
                [attr.title]="changeCount() > 0 ? saveFirst : null"
                i18n="@@ps.go_live"
              >
                Go live
              </button>
            }
            <button
              type="button"
              class="btn primary"
              (click)="requestSave()"
              [disabled]="saving() || changeCount() === 0 || saveBlock() !== null"
              [attr.title]="changeCount() === 0 ? nothingToSave : saveBlock()"
            >
              @if (saving()) {
                <span i18n="@@ps.saving">Saving…</span>
              } @else {
                <span i18n="@@ps.save">Save changes</span>
              }
            </button>
            <div class="menu">
              <button
                type="button"
                class="btn icon"
                [attr.aria-expanded]="menuOpen()"
                (click)="menuOpen.set(!menuOpen())"
                [attr.aria-label]="moreAria"
              >
                ⋯
              </button>
              @if (menuOpen()) {
                <div class="menu-pop" role="menu">
                  @if (!p.capOnly) {
                    <button type="button" role="menuitem" (click)="openSell()" i18n="@@ps.sell">
                      Sell it as a program
                    </button>
                  }
                  <button
                    type="button"
                    role="menuitem"
                    class="danger"
                    (click)="openDelete()"
                    i18n="@@ps.delete"
                  >
                    Delete product
                  </button>
                </div>
              }
            </div>
          </div>
        </header>
        @if (saveError(); as err) {
          <p class="err" role="alert">{{ err }}</p>
        } @else if (saveBlock()) {
          <p class="warn">{{ saveBlock() }}</p>
        }

        <div class="studio">
          <div class="main">
            <app-wizard-steps
              [steps]="wizardSteps()"
              [activeIndex]="stepIndex()"
              [ariaLabel]="stepsAria"
              (stepSelect)="goTo($event)"
            />

            @switch (step()) {
              @case ('name') {
                <section class="blk">
                  <h2 i18n="@@ps.called">What is it called?</h2>
                  <div class="names" [formGroup]="nameForm">
                    <label class="fl"
                      ><span i18n="@@ps.name_en">Name in English</span
                      ><input formControlName="labelEn" />
                    </label>
                    <label class="fl"
                      ><span i18n="@@ps.name_ar">Name in Arabic</span
                      ><input formControlName="labelAr" dir="rtl" />
                    </label>
                  </div>
                </section>
                <section class="blk">
                  <h2 id="psLoanType" i18n="@@np.loan_type_title">What loan is it for?</h2>
                  <app-loan-type-picker
                    name="ps-loan-type"
                    labelledBy="psLoanType"
                    [value]="loanType()"
                    (valueChange)="loanType.set($event)"
                  />
                  <p class="hint" i18n="@@np.loan_type_hint">
                    Where the catalog lists it. Auto products also set the money most banks lend on.
                  </p>
                </section>
              }
              @case ('questions') {
                <section class="blk">
                  <div class="blk-h">
                    <h2 i18n="@@ps.asked_title">What applicants are asked</h2>
                    <button
                      type="button"
                      class="btn"
                      (click)="openAddSheet()"
                      i18n="@@ps.add_questions"
                    >
                      + Add questions
                    </button>
                  </div>
                  <app-rail-tabs
                    class="asktabs"
                    appearance="segmented"
                    [uniform]="true"
                    idPrefix="ps-asktab"
                    [items]="askTabs()"
                    [activeId]="askTab()"
                    [ariaLabel]="askTabsAria"
                    (select)="pickAskTab($event)"
                  />
                  <p class="hint">
                    @if (askTab() === 'fixed') {
                      <span i18n="@@spd.asktab_fixed_hint"
                        >Asked on every program. Change them on Questionnaire.</span
                      >
                    } @else if (askTab() === 'all') {
                      @if (programRows().length > 0) {
                        <span i18n="@@ps.asktab_all_hint_program"
                          >Everything this product's customers are asked: the fixed questions, the
                          program's, then the ones added here.</span
                        >
                      } @else {
                        <span i18n="@@ps.asktab_all_hint"
                          >Everything this product's customers are asked: the fixed questions, then
                          the ones added here.</span
                        >
                      }
                    } @else if (askTab() === 'program') {
                      <span i18n="@@ps.asktab_program_hint"
                        >Asked by the program this product is sold as. Change them on its page:
                      </span>
                      @for (n of programNames(); track n.key; let last = $last) {
                        <a
                          class="link"
                          [routerLink]="[catalogBase, n.key]"
                          [queryParams]="{ step: 2 }"
                          >{{ n.label }}</a
                        >{{ last ? '' : ', ' }}
                      }
                    } @else {
                      <span i18n="@@ps.asktab_added_hint"
                        >Asked only on this product. Removing one also takes it out of the amount
                        and the rules.</span
                      >
                    }
                  </p>
                  @if (askTab() === 'other' && ownCards().length === 0) {
                    <p class="hint">
                      <span i18n="@@spd.asktab_added_empty">No questions added yet.</span>
                      <button
                        type="button"
                        class="link"
                        (click)="openAddSheet()"
                        i18n="@@ps.add_questions"
                      >
                        + Add questions
                      </button>
                    </p>
                  } @else {
                    <div class="served">
                      <app-served-pages
                        [pages]="askedPages()"
                        [isAr]="isAr"
                        [states]="askedStates()"
                        [basis]="askedBasis()"
                        [editable]="!saving()"
                        scope="product"
                        (remove)="removeByCode($event)"
                      />
                    </div>
                  }
                </section>
              }
              @case ('amount') {
                @if (!p.capOnly) {
                  <section class="blk">
                    <h2 i18n="@@ps.means">What does this product work out?</h2>
                    @if (calc()) {
                      @let c = calc()!;
                      <div class="seg" role="radiogroup" [attr.aria-label]="meansAria">
                        <button
                          type="button"
                          role="radio"
                          [attr.aria-checked]="c.form.controls.outputKind.value === 'monthlyIncome'"
                          (click)="setOutput('monthlyIncome')"
                          i18n="@@ps.means_income"
                        >
                          Monthly income
                        </button>
                        <button
                          type="button"
                          role="radio"
                          [attr.aria-checked]="c.form.controls.outputKind.value === 'maxAmount'"
                          (click)="setOutput('maxAmount')"
                          i18n="@@ps.means_limit"
                        >
                          Maximum loan
                        </button>
                      </div>
                      @if (c.form.controls.outputKind.value === 'maxAmount') {
                        <p class="hint" i18n="@@ps.means_limit_eg">
                          The loan itself: e.g. a Mivida owner can borrow up to EGP 6,000,000.
                        </p>
                      } @else {
                        <p class="hint" i18n="@@ps.means_income_eg">
                          Like a payslip: e.g. a Colonel counts as earning EGP 45,000 a month. Each
                          bank then works out the loan from it.
                        </p>
                      }
                    }
                  </section>
                }
                @if (p.capOnly) {
                  <section class="blk">
                    <h2 i18n="@@ps.cap_title">Which answer sets the cap?</h2>
                    <p class="hint" i18n="@@ps.cap_body">
                      Each bank sets the biggest payslip loan for each answer of the questions this
                      product asks, on its own program.
                    </p>
                  </section>
                }
              }
            }

            <!-- The calculation: mounted ONCE, so an edit survives moving between steps. -->
            @if (!p.capOnly) {
              <div class="calc-host" [class.hide]="step() !== 'amount' && step() !== 'rules'">
                <app-product-template-page
                  [embeddedKey]="p.key"
                  [part]="step() === 'rules' ? 'rules' : 'amount'"
                  [askedCodes]="askedCodes()"
                  [fixedCodes]="fixedCodeList()"
                  [methods]="methods()"
                  (asksNeeded)="askFor($event)"
                  (goQuestions)="goTo(1)"
                />
              </div>
            }

            @if (step() === 'amount' && !p.capOnly) {
              <!-- One card, read top to bottom like the bank program's own Debt burden card:
                   the flat cap (required), then a cap per kind of applicant that beats it. -->
              <section class="blk dbr" aria-labelledby="psDbrTitle">
                <header class="dbr-head">
                  <h2 id="psDbrTitle" i18n="@@bank_programs.form.dbr.title">Debt burden</h2>
                  <p class="dbr-sub" i18n="@@bank_programs.form.dbr.sub">
                    Share of monthly income that may go to instalments.
                  </p>
                  <p class="dbr-sub" i18n="@@ps.dbr_follows">
                    Every bank program selling this product follows these figures unless the bank
                    overrides them on its own program. An override never changes them here.
                  </p>
                </header>

                <div class="dbr-cap">
                  <label class="dbr-label" for="psDbrCap">
                    <span class="req" aria-hidden="true">*</span>
                    <span i18n="@@bank_programs.field.dbr_cap">DBR cap</span>
                    <span class="sr-only" i18n="@@ps.required_sr">(required)</span>
                  </label>
                  <app-figure-field
                    fieldId="psDbrCap"
                    unit="%"
                    [value]="dbrCap()"
                    (valueChange)="setDbrCap($event)"
                    [placeholder]="dbrDash"
                  />
                  @if (dbrCap() === '') {
                    <p class="dbr-need" i18n="@@dbr_caps.need">
                      Required. Every bank program that follows the catalog takes it.
                    </p>
                  } @else {
                    <p class="dbr-hint" i18n="@@bank_programs.field.dbr_cap.hint">
                      Counts every instalment the customer already carries.
                    </p>
                  }
                </div>

                <div class="dbr-part">
                  <h3
                    class="dbr-eyebrow"
                    id="psDbrEmpTitle"
                    i18n="@@bank_programs.eligibility.dbr_by_employment"
                  >
                    Caps by kind of applicant
                  </h3>
                  <p
                    class="dbr-hint"
                    i18n="@@bank_programs.eligibility.dbr_by_employment.note_flat"
                  >
                    A figure here wins for that kind of applicant whatever they earn. Leave a row
                    blank and the cap above applies.
                  </p>
                  <ul class="dbr-emp" aria-labelledby="psDbrEmpTitle">
                    @for (bucket of employmentBuckets; track bucket) {
                      <li class="dbr-emp-row">
                        <label class="dbr-emp-label" [attr.for]="'psDbrEmp-' + bucket">{{
                          employmentLabel(bucket)
                        }}</label>
                        <app-figure-field
                          [fieldId]="'psDbrEmp-' + bucket"
                          unit="%"
                          [value]="dbrByEmployment()[bucket] ?? ''"
                          (valueChange)="setDbrFor(bucket, $event)"
                          [placeholder]="dbrRowFallback()"
                          [placeholderNote]="dbrRowBlankNote"
                        />
                      </li>
                    }
                  </ul>
                </div>

                <!-- A maximum-loan product turns its ceiling into an income at one DBR. It is
                       the calculation's own figure (saved with it), shown here because it is
                       the same kind of number as the two above. -->
                @if (calc(); as c) {
                  @if (c.form.controls.outputKind.value === 'maxAmount') {
                    <div class="dbr-part">
                      <h3 class="dbr-eyebrow" i18n="@@ps.dbr_ceiling_title">
                        For the maximum loan
                      </h3>
                      <p class="dbr-hint" i18n="@@ps.dbr_ceiling_note">
                        The DBR this product's maximum loan is worked out at. Leave it blank and
                        each bank's own cap is used.
                      </p>
                      <div class="dbr-emp-row dbr-solo">
                        <label
                          class="dbr-emp-label"
                          for="psDbrCeiling"
                          i18n="@@ps.dbr_ceiling_label"
                          >Worked out at</label
                        >
                        <app-figure-field
                          fieldId="psDbrCeiling"
                          unit="%"
                          [value]="c.form.controls.baselineDbrPercent.value"
                          (valueChange)="c.form.controls.baselineDbrPercent.setValue(clean($event))"
                          [placeholder]="dbrDash"
                          [placeholderNote]="dbrCeilingBlankNote"
                        />
                      </div>
                    </div>
                  }
                }

                @if (dbrError(); as e) {
                  <p class="warn" role="alert">{{ e }}</p>
                }
              </section>
            }

            @if (step() === 'defaults') {
              <!-- What most banks selling this car product lend on. A new bank program starts
                   from a COPY of it (the bank form), so the bank edits its own figures. -->
              <section class="blk dbr" aria-labelledby="psDefTitle">
                <header class="dbr-head">
                  <h2 id="psDefTitle" i18n="@@ps.def.title">Starting values for a new bank</h2>
                  <p class="dbr-sub" i18n="@@ps.def.sub">
                    A new bank program for this product starts with a copy of these values, so you
                    do not type them again. After that each bank uses its own copy: changing these
                    does not change any bank's offers.
                  </p>
                </header>

                <div class="dbr-part">
                  <h3 class="def-h" id="psDefLoanTitle" i18n="@@ps.def.loan">The loan</h3>
                  <!-- Three rows that read as the bank's own sentence: lends 150,000 to
                       3,000,000 over 12 to 72 months at 16%. -->
                  <div class="def-grid" role="group" aria-labelledby="psDefLoanTitle">
                    <span class="def-label" i18n="@@bank_programs.form.amount.title"
                      >Loan amount</span
                    >
                    <div class="def-range">
                      <app-figure-field
                        class="def-field"
                        [fill]="true"
                        fieldId="psDefMinAmount"
                        unit="EGP"
                        [money]="true"
                        [ariaLabel]="minAmountAria"
                        [placeholder]="minText"
                        [value]="defMinAmount()"
                        (valueChange)="setDef(defMinAmount, 'amounts', $event)"
                      />
                      <span class="def-to" i18n="@@ps.def.to">to</span>
                      <app-figure-field
                        class="def-field"
                        [fill]="true"
                        fieldId="psDefMaxAmount"
                        unit="EGP"
                        [money]="true"
                        [ariaLabel]="maxAmountAria"
                        [placeholder]="maxText"
                        [value]="defMaxAmount()"
                        (valueChange)="setDef(defMaxAmount, 'amounts', $event)"
                      />
                    </div>
                    @if (amountsIssue(); as issue) {
                      <p
                        class="def-issue"
                        [class.is-hard]="issue.hard"
                        [attr.role]="issue.hard ? 'alert' : null"
                      >
                        {{ issue.text }}
                      </p>
                    }
                    <span class="def-label" i18n="@@ps.def.duration">Loan duration</span>
                    <div class="def-range">
                      <app-figure-field
                        class="def-field"
                        [fill]="true"
                        fieldId="psDefMinMonths"
                        [unit]="monthsUnit"
                        [ariaLabel]="minMonthsAria"
                        [placeholder]="minText"
                        [value]="defMinMonths()"
                        (valueChange)="setDef(defMinMonths, 'tenor', $event)"
                      />
                      <span class="def-to" i18n="@@ps.def.to">to</span>
                      <app-figure-field
                        class="def-field"
                        [fill]="true"
                        fieldId="psDefMaxMonths"
                        [unit]="monthsUnit"
                        [ariaLabel]="maxMonthsAria"
                        [placeholder]="maxText"
                        [value]="defMaxMonths()"
                        (valueChange)="setDef(defMaxMonths, 'tenor', $event)"
                      />
                    </div>
                    @if (monthsIssue(); as issue) {
                      <p
                        class="def-issue"
                        [class.is-hard]="issue.hard"
                        [attr.role]="issue.hard ? 'alert' : null"
                      >
                        {{ issue.text }}
                      </p>
                    }
                    <label class="def-label" for="psDefRate" i18n="@@bank_programs.field.base_rate"
                      >Base rate</label
                    >
                    <div class="def-range">
                      <app-figure-field
                        class="def-field"
                        [fill]="true"
                        fieldId="psDefRate"
                        unit="%"
                        [placeholder]="dbrDash"
                        [value]="defRate()"
                        (valueChange)="setDef(defRate, 'rate', $event)"
                      />
                    </div>
                    @if (rateIssue(); as issue) {
                      <p
                        class="def-issue"
                        [class.is-hard]="issue.hard"
                        [attr.role]="issue.hard ? 'alert' : null"
                      >
                        {{ issue.text }}
                      </p>
                    }
                  </div>
                </div>

                <div class="dbr-part">
                  <h3 class="def-h" i18n="@@bank_programs.car_pricing.title">Pricing by down payment</h3>
                  <p class="dbr-hint" i18n="@@ps.def.car_pricing_hint">Leave it empty and each bank starts from a blank card.</p>
                  @if (defCarUnreadable()) {
                    <p class="dbr-hint" i18n="@@ps.def.plans_not_drawn">
                      These plans cannot be shown as one table here. They are kept as they are.
                    </p>
                  } @else {
                    <app-car-pricing-card
                      [pricing]="defCarPricing()"
                      [categories]="carLists().categories"
                      [brands]="carLists().brands"
                      [models]="carLists().models"
                      (pricingChange)="setDefCar($event)"
                    />
                  }
                  @if (plansIssue(); as issue) {
                    <p class="def-issue is-hard" role="alert">{{ issue.text }}</p>
                  }
                </div>
              </section>
            }

            <div class="foot">
              @if (stepIndex() > 0) {
                <button type="button" class="btn" (click)="goTo(stepIndex() - 1)" i18n="@@ps.back">
                  Back
                </button>
              } @else {
                <span></span>
              }
              @if (stepIndex() < steps().length - 1) {
                <button type="button" class="btn primary" (click)="goTo(stepIndex() + 1)">
                  {{ nextLabel() }}
                </button>
              }
            </div>
          </div>
        </div>
      } @else {
        <p class="err" i18n="@@ps.not_found">This product could not be found.</p>
      }
    </section>

    <ng-template #addSheet>
      <app-form-drawer
        [title]="addSheetTitle"
        [subtitle]="addSheetSub"
        [submitLabel]="doneLabel"
        [showCancel]="false"
        (cancelled)="closeAddSheet()"
        (submitted)="closeAddSheet()"
      >
        <app-addable-questions [rows]="addableRows()" (add)="addByCode($event.code)" />
      </app-form-drawer>
    </ng-template>
  `,
  styles: [
    PRODUCT_FLOW_STYLES,
    `
      :host {
        display: block;
      }
      .studio-page {
        display: flex;
        flex-direction: column;
        gap: var(--space-4);
        padding-block: var(--space-4) var(--space-8);
      }
      .muted,
      .hint {
        margin: 0;
        color: var(--color-text-secondary);
        font-size: var(--text-sm);
      }
      .pad {
        padding: var(--space-2);
      }
      .err {
        margin: 0;
        color: var(--color-error);
      }
      .warn {
        margin: 0;
        color: var(--color-warning);
        font-size: var(--text-sm);
      }
      .menu {
        position: relative;
      }
      .menu-pop {
        position: absolute;
        inset-inline-end: 0;
        inset-block-start: calc(100% + var(--space-1));
        z-index: 30;
        min-inline-size: 13rem;
        background: var(--color-surface-elevated);
        border: 1px solid var(--color-border-default);
        border-radius: var(--radius-md);
        box-shadow: var(--shadow-lg);
        padding: var(--space-1);
        display: flex;
        flex-direction: column;
      }
      .menu-pop button {
        border: 0;
        background: none;
        text-align: start;
        padding: var(--space-2) var(--space-3);
        border-radius: var(--radius-sm);
        font: inherit;
        color: var(--color-text-primary);
        cursor: pointer;
      }
      .menu-pop button:hover {
        background: var(--color-surface-row-hover);
      }
      .menu-pop .danger {
        color: var(--color-error);
      }
      .studio {
        display: grid;
        grid-template-columns: minmax(0, 1fr);
      }
      .main {
        display: flex;
        flex-direction: column;
        gap: var(--space-4);
        min-width: 0;
      }
      .served {
        inline-size: 100%;
      }
      .asktabs {
        --rail-seg-min: 11rem;
      }
      .names {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(14rem, 1fr));
        gap: var(--space-3);
        inline-size: 100%;
      }
      .fl {
        display: flex;
        flex-direction: column;
        gap: var(--space-1);
        font-size: var(--text-sm);
        font-weight: var(--font-weight-semibold);
        color: var(--color-text-primary);
      }
      input,
      select {
        border: 1px solid var(--color-border-default);
        border-radius: var(--radius-sm);
        padding: var(--space-2) var(--space-2-5);
        background: var(--color-surface-default);
        color: var(--color-text-primary);
        font: inherit;
        font-weight: var(--font-weight-regular);
        max-inline-size: 100%;
        inline-size: auto;
      }
      input:focus-visible,
      select:focus-visible,
      button:focus-visible,
      a:focus-visible {
        outline: var(--focus-ring-width) solid var(--focus-ring-color);
        outline-offset: var(--focus-ring-offset);
      }
      .seg {
        display: inline-flex;
        flex-wrap: wrap;
        border: 1px solid var(--color-border-default);
        border-radius: var(--radius-md);
        overflow: hidden;
      }
      .seg button {
        border: 0;
        background: var(--color-surface-default);
        padding: var(--space-2) var(--space-3);
        cursor: pointer;
        font: inherit;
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
      .link {
        border: 0;
        background: none;
        color: var(--color-text-link);
        font: inherit;
        font-weight: var(--font-weight-semibold);
        cursor: pointer;
        padding: var(--space-0-5) 0;
        align-self: flex-start;
        text-align: start;
      }
      .x {
        border: 0;
        background: none;
        color: var(--color-text-secondary);
        cursor: pointer;
        border-radius: var(--radius-sm);
        padding: var(--space-0-5) var(--space-1-5);
        font: inherit;
      }
      .x:hover {
        color: var(--color-error);
        background: var(--color-error-bg);
      }
      .asked {
        margin: 0;
        padding-inline-start: var(--space-5);
        display: flex;
        flex-direction: column;
        gap: var(--space-1);
        inline-size: 100%;
        max-inline-size: 44rem;
      }
      .asked li {
        padding-inline-start: var(--space-1);
      }
      .asked li > * {
        vertical-align: middle;
      }
      .asked .q {
        margin-inline-end: var(--space-2);
      }
      .tag {
        font-size: var(--text-xxs);
        padding: 0 var(--space-2);
        border-radius: var(--radius-pill);
        background: var(--color-tonal-accent-bg);
        color: var(--color-tonal-accent-ink);
        margin-inline-start: var(--space-1-5);
      }
      .tag.pend {
        background: var(--color-warning-bg);
        color: var(--color-warning);
      }
      .picker {
        position: relative;
      }
      .add-q {
        border: 1px dashed var(--color-border-strong);
        background: var(--color-surface-default);
        border-radius: var(--radius-pill);
        padding: var(--space-1-5) var(--space-3);
        cursor: pointer;
        font: inherit;
        font-weight: var(--font-weight-semibold);
        color: var(--color-text-link);
      }
      .pop {
        position: absolute;
        z-index: 20;
        inset-inline-start: 0;
        inset-block-start: calc(100% + var(--space-1-5));
        inline-size: min(28rem, 82vw);
        background: var(--color-surface-elevated);
        border: 1px solid var(--color-border-default);
        border-radius: var(--radius-lg);
        box-shadow: var(--shadow-lg);
        padding: var(--space-2);
      }
      .pop-q {
        inline-size: 100%;
      }
      .opts {
        max-block-size: 20rem;
        overflow-y: auto;
        margin-block-start: var(--space-1-5);
      }
      .opt {
        inline-size: 100%;
        text-align: start;
        border: 0;
        background: none;
        padding: var(--space-1-5) var(--space-2);
        border-radius: var(--radius-sm);
        cursor: pointer;
        display: flex;
        align-items: center;
        gap: var(--space-2-5);
        font: inherit;
        color: var(--color-text-primary);
      }
      .opt:hover {
        background: var(--color-surface-row-hover);
      }
      .opt small {
        color: var(--color-text-secondary);
        white-space: nowrap;
      }
      .opt-t {
        flex: 1;
        display: flex;
        flex-direction: column;
      }
      .opt-t em {
        font-style: normal;
        font-size: var(--text-xxs);
        color: var(--color-text-secondary);
      }
      .box {
        flex: none;
        inline-size: 1.125rem;
        block-size: 1.125rem;
        border: 1.5px solid var(--color-border-strong);
        border-radius: var(--radius-sm);
        display: grid;
        place-items: center;
        font-size: var(--text-xs);
        color: var(--color-text-on-brand);
      }
      .opt[aria-checked='true'] .box {
        background: var(--color-brand-primary);
        border-color: var(--color-brand-primary);
      }
      .pop-f {
        display: flex;
        justify-content: space-between;
        align-items: center;
        border-block-start: 1px solid var(--color-border-default);
        margin-block-start: var(--space-1-5);
        padding: var(--space-2) var(--space-1) 0;
        font-size: var(--text-sm);
      }
      .btn-sm {
        border: 0;
        border-radius: var(--radius-md);
        background: var(--color-brand-primary);
        color: var(--color-text-on-brand);
        padding: var(--space-1) var(--space-3);
        font: inherit;
        font-weight: var(--font-weight-semibold);
        cursor: pointer;
      }
      .calc-host.hide {
        display: none;
      }
      /* The required mark, as the bank program form draws it, and the words a screen
         reader hears instead of the star. */
      .req {
        color: var(--color-error);
        margin-inline-end: var(--space-1);
      }
      .sr-only {
        position: absolute;
        inline-size: 1px;
        block-size: 1px;
        overflow: hidden;
        clip-path: inset(50%);
        white-space: nowrap;
      }
      .dbr-need {
        margin: 0;
        font-size: var(--text-xs);
        color: var(--color-error);
      }

      /* ── Debt burden card ────────────────────────────────────────────────────
         The bank program's own card, learned once: a heading and one line of why, the
         flat cap as a hand-sized field, then each refinement under a rule and an eyebrow
         rather than a card of its own. */
      .dbr {
        gap: var(--space-5);
        align-items: stretch;
      }
      .dbr-head {
        display: flex;
        flex-direction: column;
        gap: var(--space-1);
      }
      .dbr-head h2 {
        align-items: center;
        margin-block-end: var(--space-1);
      }
      .dbr-sub,
      .dbr-hint {
        margin: 0;
        max-inline-size: 60ch;
        color: var(--color-text-secondary);
        font-size: var(--text-sm);
        line-height: var(--line-height-base);
      }
      .dbr-hint {
        font-size: var(--text-xs);
      }
      .dbr-cap {
        display: flex;
        flex-direction: column;
        align-items: flex-start;
        gap: var(--space-2);
      }
      .dbr-label {
        font-size: var(--text-sm);
        font-weight: var(--font-weight-semibold);
        color: var(--color-text-primary);
        cursor: pointer;
      }
      .dbr-part {
        display: flex;
        flex-direction: column;
        gap: var(--space-2);
        padding-block-start: var(--space-5);
        border-block-start: 1px solid var(--color-border-default);
      }
      .dbr-eyebrow {
        margin: 0;
        font-size: var(--text-xs);
        font-weight: var(--font-weight-semibold);
        letter-spacing: var(--tracking-wide);
        text-transform: uppercase;
        color: var(--color-text-secondary);
      }
      .dbr-emp {
        list-style: none;
        display: flex;
        flex-direction: column;
        gap: var(--space-2);
        margin: var(--space-1) 0 0;
        padding: 0;
        max-inline-size: 34rem;
      }
      .dbr-emp-row {
        display: grid;
        grid-template-columns: minmax(0, 1fr) auto;
        align-items: center;
        gap: var(--space-3);
        padding-block: var(--space-2);
        padding-inline: var(--space-4) var(--space-2);
        border: 1px solid var(--color-border-default);
        border-radius: var(--radius-md);
        background: var(--color-surface-default);
        transition: border-color var(--motion-duration-base) var(--motion-easing-standard);
      }
      .dbr-emp-row:hover {
        border-color: var(--color-border-strong);
      }
      .dbr-emp-row:focus-within {
        border-color: var(--color-border-focus);
      }
      /* Bank defaults: one row per figure, a range reads "min to max unit". */
      .def-h {
        margin: 0;
        font-size: var(--text-sm);
        font-weight: var(--font-weight-semibold);
        color: var(--color-text-primary);
      }
      .def-grid {
        display: grid;
        grid-template-columns: minmax(8rem, max-content) minmax(0, 1fr);
        align-items: center;
        column-gap: var(--space-6);
        row-gap: var(--space-3);
        margin-block-start: var(--space-1);
      }
      .def-label {
        font-size: var(--text-sm);
        font-weight: var(--font-weight-medium);
        color: var(--color-text-secondary);
      }
      .def-range {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: var(--space-2) var(--space-3);
        min-inline-size: 0;
      }
      .def-issue {
        grid-column: 2;
        margin: calc(-1 * var(--space-2)) 0 0;
        font-size: var(--text-xs);
        color: var(--color-text-secondary);
      }
      .def-issue.is-hard {
        color: var(--color-error);
      }
      /* One width for every figure in the rows, so the columns line up. */
      .def-field {
        display: block;
        inline-size: 12rem;
        max-inline-size: 100%;
      }
      .def-to {
        font-size: var(--text-sm);
        color: var(--color-text-secondary);
      }
      @media (max-width: 640px) {
        .def-grid {
          grid-template-columns: minmax(0, 1fr);
          row-gap: var(--space-2);
        }
        .def-range {
          margin-block-end: var(--space-2);
        }
        .def-issue {
          grid-column: 1;
        }
      }
      .dbr-solo {
        max-inline-size: 34rem;
        margin-block-start: var(--space-1);
      }
      .dbr-emp-label {
        font-size: var(--text-sm);
        font-weight: var(--font-weight-semibold);
        color: var(--color-text-primary);
        cursor: pointer;
      }
      @media (prefers-reduced-motion: reduce) {
        .dbr-emp-row {
          transition: none;
        }
      }
    `,
  ],
})
export class ProductStudioPage {
  private readonly api = inject(BankProgramsApiService);
  private readonly engineRules = inject(EngineRulesApiService);
  private readonly questionnaire = inject(QuestionnaireApiService);
  private readonly modal = inject(NzModalService);
  private readonly drawer = inject(NzDrawerService);
  private readonly message = inject(NzMessageService);
  private readonly enums = inject(PlatformEnumerationsService);
  private readonly errors = inject(ErrorCodeService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly fb = inject(FormBuilder);
  private readonly host = inject(ElementRef<HTMLElement>);
  protected readonly isAr = inject(LOCALE_ID).startsWith('ar');

  protected readonly backLink = surrogateBoardLink();
  protected readonly key = this.route.snapshot.paramMap.get('key') ?? '';

  protected readonly loading = signal(true);
  protected readonly product = signal<SurrogateProductDetail | null>(null);
  protected readonly calc = viewChild(ProductTemplatePage);

  protected readonly removeAria = $localize`:@@ps.remove:Remove`;
  protected readonly searchAria = $localize`:@@ps.search_q:Search questions…`;
  protected readonly moreAria = $localize`:@@ps.more:More actions`;
  protected readonly saveFirst = $localize`:@@ps.save_first:Save your changes first.`;
  protected readonly nothingToSave = $localize`:@@ps.nothing_to_save:Nothing changed yet.`;
  protected readonly meansAria = $localize`:@@ps.means:What does this product work out?`;

  // --- steps -----------------------------------------------------------------

  protected readonly steps = computed<ReadonlyArray<{ key: StepKey; label: string }>>(() => {
    const all: Array<{ key: StepKey; label: string }> = [
      { key: 'name', label: $localize`:@@ps.step_name:Name` },
      { key: 'questions', label: $localize`:@@ps.step_questions:Questions` },
      { key: 'amount', label: $localize`:@@ps.step_amount:Amount` },
      // Car products only: what most banks selling it lend on, copied into each new program.
      ...(this.isCarProduct()
        ? [{ key: 'defaults' as const, label: $localize`:@@ps.step_defaults:Starting values` }]
        : []),
      // "Who can't get it" is hidden for now (operator's call). Its rules stay stored and are
      // saved back unchanged; the step returns by adding it here again:
      // { key: 'rules', label: $localize`:@@ps.step_rules:Who can't get it` },
    ];
    return all;
  });
  protected readonly stepsAria = $localize`:@@spd.steps_aria:Surrogate product setup`;

  /**
   * The shared rail's items. A step's mark says what it HOLDS, not where the operator has
   * been — the same rule every other wizard here follows: names typed in both languages,
   * a question asked, and on the Amount step a calculation plus the required DBR cap.
   */
  protected readonly wizardSteps = computed<WizardStepItem[]>(() =>
    this.steps().map((s) => ({
      id: s.key,
      label: s.label,
      status: this.stepStatus(s.key),
      ...(s.key === 'defaults' ? { optional: true } : {}),
    })),
  );

  private stepStatus(key: StepKey): WizardStepStatus {
    const p = this.product();
    if (!p) return 'todo';
    switch (key) {
      case 'name': {
        this.nameRev();
        const v = this.nameForm.getRawValue();
        return v.labelEn.trim() !== '' && v.labelAr.trim() !== '' ? 'done' : 'invalid';
      }
      case 'questions':
        return p.notReady?.includes('asks_nothing') ? 'todo' : 'done';
      case 'amount':
        if (!p.capOnly && (this.dbrCap() === '' || this.dbrError() !== null)) return 'invalid';
        return p.notReady?.includes('no_calculation') ? 'todo' : 'done';
      case 'defaults':
        if (this.defError() !== null) return 'invalid';
        return this.defAnything() ? 'done' : 'todo';
      case 'rules':
        return 'todo';
    }
  }

  /**
   * The step asked for (0-based): the URL's on arrival, then each `goTo`. Read through
   * `stepIndex`, which clamps it to the steps this product HAS — a car product's fourth step
   * exists only once the product is known to be a car one, so `?step=4` waits for that instead
   * of being cut to step 3 on arrival.
   */
  private readonly requestedStep = signal(this.initialStep());
  protected readonly stepIndex = computed(() =>
    Math.max(0, Math.min(this.requestedStep(), this.steps().length - 1)),
  );
  protected readonly step = computed<StepKey>(() => this.steps()[this.stepIndex()]?.key ?? 'name');
  protected readonly nextLabel = computed(() => {
    const next = this.steps()[this.stepIndex() + 1]?.label ?? '';
    return $localize`:@@ps.next:Next: ${next}:STEP:`;
  });

  private initialStep(): number {
    const raw = Number(this.route.snapshot.queryParamMap.get('step'));
    // 1-based. The create page sends ?step=2, "the questions". Too high is clamped by
    // `stepIndex` against the product's own steps once it has loaded.
    return Number.isFinite(raw) && raw >= 1 ? Math.floor(raw) - 1 : 0;
  }

  protected goTo(i: number): void {
    this.requestedStep.set(Math.max(0, Math.min(i, this.steps().length - 1)));
    void this.router.navigate([], {
      queryParams: { step: this.stepIndex() + 1 },
      replaceUrl: true,
    });
    const top = (this.host.nativeElement as HTMLElement).getBoundingClientRect().top;
    if (top < 0) window.scrollBy({ top });
  }

  // --- name --------------------------------------------------------------------

  protected readonly nameForm = this.fb.nonNullable.group({ labelEn: '', labelAr: '' });
  private readonly nameRev = signal(0);
  /** The loan type it is for (v36.5.0), held with the names until Save. */
  protected readonly loanType = signal<LoanCategory | null>(null);

  protected readonly nameDirty = computed(() => {
    this.nameRev();
    const p = this.product();
    const v = this.nameForm.getRawValue();
    return (
      !!p &&
      (v.labelEn.trim() !== p.labelEn ||
        v.labelAr.trim() !== p.labelAr ||
        this.loanType() !== (p.loanCategory ?? null))
    );
  });

  protected setOutput(kind: 'monthlyIncome' | 'maxAmount'): void {
    const c = this.calc();
    if (!c) return;
    c.form.controls.outputKind.setValue(kind);
    if (kind === 'monthlyIncome') c.form.controls.baselineDbrPercent.setValue('');
  }

  // --- questions ---------------------------------------------------------------

  protected readonly asksBoard = signal<ProductAsksBoard | null>(null);
  protected readonly fixedAsks = signal<
    ReadonlyArray<{
      code: string;
      label: string;
      type: string;
      isRequired: boolean;
      servedOn: FixedServedOn | null;
    }>
  >([]);
  protected readonly stagedAttach = signal<ReadonlySet<string>>(new Set());
  protected readonly stagedDetach = signal<ReadonlySet<string>>(new Set());

  protected readonly fixedSet = computed(() => new Set(this.fixedAsks().map((q) => q.code)));
  protected readonly fixedCodeList = computed(() => this.fixedAsks().map((q) => q.code));

  private readonly sections = computed(() =>
    askSections({
      board: this.asksBoard(),
      search: '',
      isAr: this.isAr,
      attaching: new Set(),
      detaching: new Set(),
      stagedAttach: this.stagedAttach(),
      stagedDetach: this.stagedDetach(),
    }),
  );

  /** What this product asks of its own — the fixed questions are asked anyway. */
  protected readonly ownCards = computed(() =>
    (this.sections().find((s) => s.key === 'asked')?.cards ?? []).filter(
      (c) => c.code !== '' && !this.fixedSet().has(c.code),
    ),
  );

  /**
   * What the program(s) selling this product ask in its loan type, as the app serves it — the
   * car questions on a car product (ticked on every car program since v35.0.0). Read live from
   * the same served projection the program page and the simulator draw; shown here read-only.
   */
  private readonly programServed = signal<readonly ServedQuestion[]>([]);
  protected readonly catalogBase = CATALOG_BASE;

  /** The names this product is sold as, for the Program tab's links. */
  protected readonly programNames = computed(() =>
    (this.product()?.names ?? []).map((n) => ({
      key: n.key,
      label: this.isAr ? n.labelAr : n.labelEn,
    })),
  );

  /** The program's questions that are neither fixed nor this product's own. */
  protected readonly programRows = computed(() => {
    const own = new Set(this.ownCards().map((c) => c.code));
    return this.programServed().filter((q) => !this.fixedSet().has(q.code) && !own.has(q.code));
  });

  /** Which questions the list shows: all, the fixed ones, the program's, or the ones added here. */
  protected readonly askTab = signal<'all' | 'fixed' | 'program' | 'other'>('all');
  protected readonly askTabsAria = $localize`:@@spd.asktabs_aria:Which questions`;
  protected pickAskTab(id: string): void {
    this.askTab.set(id === 'fixed' || id === 'program' || id === 'other' ? id : 'all');
  }
  protected readonly askTabs = computed<RailTabItem[]>(() => [
    {
      id: 'all',
      label: $localize`:@@spd.asktab_all:All`,
      note: String(this.fixedAsks().length + this.programRows().length + this.ownCards().length),
    },
    {
      id: 'fixed',
      label: $localize`:@@spd.asktab_fixed:Fixed`,
      note: String(this.fixedAsks().length),
    },
    // Only while a program selling it asks something of its own.
    ...(this.programRows().length > 0
      ? [
          {
            id: 'program',
            label: $localize`:@@spd.asktab_program:Program`,
            note: String(this.programRows().length),
          },
        ]
      : []),
    {
      id: 'other',
      label: $localize`:@@spd.asktab_added:Added`,
      note: String(this.ownCards().length),
    },
  ]);

  /** One page: the fixed questions first, then this product's own. */
  protected readonly askedPages = computed<readonly ServedPage[]>(() => {
    const row = (code: string, label: string, type: string, i: number, isRequired: boolean) => ({
      code,
      type,
      questionAr: label,
      questionEn: label,
      isRequired,
      displayOrder: i,
      enabledWhen: null,
      options: [],
    });
    const fixed = this.fixedAsks().map((q, i) => row(q.code, q.label, q.type, i, q.isRequired));
    // Served rows as served: their show-when rules and answers draw "If: New" under the source.
    const program = this.programRows().map((q, i) => ({ ...q, displayOrder: i }));
    const own = this.ownCards().map((c, i) => row(c.code, c.label, c.type ?? '', i, true));
    const tab = this.askTab();
    const shown =
      tab === 'fixed'
        ? fixed
        : tab === 'program'
          ? program
          : tab === 'other'
            ? own
            : [...fixed, ...program, ...own].map((q, i) => ({ ...q, displayOrder: i }));
    const title =
      tab === 'fixed'
        ? $localize`:@@spd.asktab_fixed_title:Fixed questions`
        : tab === 'program'
          ? $localize`:@@spd.asktab_program_title:Asked by the program`
          : tab === 'other'
            ? $localize`:@@spd.asktab_added_title:Added for this product`
            : $localize`:@@spd.asktab_all_title:All questions`;
    return [{ code: 'asked', titleAr: title, titleEn: title, displayOrder: 0, questions: shown }];
  });

  /** Fixed → locked; this product's own → removable (it leaves the calculation too). */
  protected readonly askedStates = computed<ReadonlyMap<string, ServedRowState>>(() => {
    const out = new Map<string, ServedRowState>();
    for (const q of this.fixedAsks()) out.set(q.code, 'fixed');
    for (const q of this.programRows()) out.set(q.code, 'name');
    for (const c of this.ownCards()) if (!out.has(c.code)) out.set(c.code, 'added');
    return out;
  });

  /** A fixed question says where it is asked; one added here is asked without a payslip. */
  protected readonly askedBasis = computed<ReadonlyMap<string, QuestionBasis>>(() => {
    const out = new Map<string, QuestionBasis>();
    for (const q of this.fixedAsks()) {
      out.set(
        q.code,
        q.servedOn === 'income_proof'
          ? 'income_proof'
          : q.servedOn === 'income_surrogate'
            ? 'surrogate'
            : 'both',
      );
    }
    for (const c of this.ownCards()) if (!out.has(c.code)) out.set(c.code, 'surrogate');
    return out;
  });

  /** The pool this product does not ask yet — never a fixed one, never one already asked. */
  protected readonly addableRows = computed<readonly AddableRow[]>(() => {
    const group = $localize`:@@spd.add_group:Questions`;
    const asked = new Set(this.ownCards().map((c) => c.code));
    return (this.sections().find((sec) => sec.key === 'rest')?.cards ?? [])
      .filter(
        (c) =>
          c.code !== '' &&
          !c.blocked &&
          !c.questionInactive &&
          !this.fixedSet().has(c.code) &&
          !asked.has(c.code),
      )
      .map((c) => ({
        id: c.code,
        code: c.code,
        label: c.label,
        groupKey: 'pool',
        group,
        isRequired: false,
        alsoAdds: [],
        chainIds: [],
        haystack: `${c.label} ${c.code}`.toLowerCase(),
      }));
  });

  private readonly addSheet = viewChild.required<TemplateRef<unknown>>('addSheet');
  private addSheetRef: {
    close(): void;
    afterClose: { subscribe(fn: () => void): unknown };
  } | null = null;
  protected readonly addSheetTitle = $localize`:@@ps.add_questions_title:Add questions`;
  protected readonly addSheetSub = $localize`:@@ps.add_sheet_sub:Asked of this product's applicants.`;
  protected readonly doneLabel = $localize`:@@pnd.add_sheet_done:Done`;

  protected openAddSheet(): void {
    if (this.addSheetRef !== null) return;
    const ref = openFormDrawer<object, object, void>(this.drawer, {
      content: this.addSheet(),
      data: {},
    });
    this.addSheetRef = ref;
    ref.afterClose.subscribe(() => {
      if (this.addSheetRef === ref) this.addSheetRef = null;
    });
  }

  protected closeAddSheet(): void {
    this.addSheetRef?.close();
  }

  /** The ready methods an empty method can start from. */
  protected readonly methods = signal<readonly MethodTemplate[]>([]);

  /** A picked ready method reads these questions: ask the ones not asked yet. */
  protected askFor(codes: readonly string[]): void {
    const asked = new Set([...this.fixedCodeList(), ...this.ownCards().map((c) => c.code)]);
    for (const code of codes) if (!asked.has(code)) this.addByCode(code);
  }

  protected addByCode(code: string): void {
    const card = (this.sections().find((sec) => sec.key === 'rest')?.cards ?? []).find(
      (c) => c.code === code,
    );
    if (card) void this.addQuestion(card);
  }

  protected removeByCode(code: string): void {
    const card = this.ownCards().find((c) => c.code === code);
    if (card) this.removeQuestion(card);
  }

  /** What the calculation may pick from: the fixed questions and this product's own. */
  protected readonly askedCodes = computed(() => [
    ...this.fixedCodeList(),
    ...this.ownCards().map((c) => c.code),
  ]);

  /**
   * A draft product takes a new question at once, so the Amount step can pick it straight away;
   * a live one holds it until Save, like every other change customers would see.
   */
  private async addQuestion(card: AskCard): Promise<void> {
    if (card.pending) {
      this.unstage(card);
      return;
    }
    if (this.product()?.active) {
      this.stagedAttach.update((s) => new Set(s).add(card.code));
      return;
    }
    try {
      const res = await this.api.attachProductAsk(this.key, card.code);
      this.asksBoard.set(res.data.state);
      await this.enums.refresh('surrogate_fact');
    } catch {
      // The interceptor's toast says why.
    }
  }

  /** Stop asking it — and take it out of the amount and the rules first. */
  protected removeQuestion(card: AskCard): void {
    if (card.pending) {
      this.unstage(card);
      return;
    }
    if (card.factKey === '') return;
    this.calc()?.dropFact(card.factKey);
    this.stagedDetach.update((s) => new Set(s).add(card.factKey));
  }

  private unstage(card: AskCard): void {
    this.stagedAttach.update((s) => {
      const next = new Set(s);
      next.delete(card.code);
      return next;
    });
    this.stagedDetach.update((s) => {
      const next = new Set(s);
      next.delete(card.factKey);
      return next;
    });
  }

  @HostListener('document:click', ['$event'])
  protected onDocumentClick(event: MouseEvent): void {
    if (!this.menuOpen()) return;
    const inMenu = event
      .composedPath()
      .some((el) => el instanceof HTMLElement && el.classList.contains('menu'));
    if (!inMenu) this.menuOpen.set(false);
  }

  // --- debt burden ---------------------------------------------------------------
  //
  // REQUIRED (operator's call): a product with a calculation does not save without a flat cap.
  // The program catalog's DBR caps for every name selling this product
  // (`surrogateProduct.dbrDefaults`): the flat cap and one per kind of applicant, under the
  // bank program's own field names. MIRRORED (v37.8.0): saving here rewrites every bank
  // program under those names that follows the catalog, so it moves their live quotes; a
  // program the bank has overridden is never written.

  /** The bank's underwriting buckets — the same three the bank program's card lists. */
  protected readonly employmentBuckets = ['salaried', 'self_employed', 'retired'] as const;
  protected readonly dbrCap = signal('');
  protected readonly dbrByEmployment = signal<Record<string, string>>({});
  private readonly dbrDirty = signal(false);

  protected readonly dbrDash = '—';
  protected readonly dbrRowBlankNote = $localize`:@@bank_programs.eligibility.dbr_by_employment.default_flat:Blank — the cap above applies.`;
  protected readonly dbrCeilingBlankNote = $localize`:@@ps.dbr_ceiling_blank:Blank — each bank's own cap is used.`;

  /** A blank row falls to the cap above, so it shows that figure in grey. */
  protected readonly dbrRowFallback = computed(() => this.dbrCap() || this.dbrDash);

  protected employmentLabel(bucket: string): string {
    switch (bucket) {
      case 'salaried':
        return $localize`:@@bank_programs.employment.salaried:Salaried`;
      case 'self_employed':
        return $localize`:@@bank_programs.employment.self_employed:Self-employed`;
      case 'retired':
        return $localize`:@@bank_programs.employment.retired:Retired`;
      default:
        return bucket;
    }
  }

  protected clean(raw: string): string {
    return raw.replace(/,/g, '').trim();
  }

  protected setDbrCap(raw: string): void {
    this.dbrCap.set(this.clean(raw));
    this.dbrDirty.set(true);
  }

  /** Blank REMOVES the row — "no cap of its own", so the cap above applies. */
  protected setDbrFor(bucket: string, raw: string): void {
    const value = this.clean(raw);
    this.dbrByEmployment.update((current) => {
      const next = { ...current };
      if (value === '') delete next[bucket];
      else next[bucket] = value;
      return next;
    });
    this.dbrDirty.set(true);
  }

  /** The server's own bounds, said before Save: a percentage above 0 and at most 100. */
  protected readonly dbrError = computed<string | null>(() => {
    const bad = (v: string) => {
      if (v === '') return false;
      const n = Number(v);
      return !/^\d+(\.\d{1,4})?$/.test(v) || !(n > 0 && n <= 100);
    };
    if (bad(this.dbrCap()) || Object.values(this.dbrByEmployment()).some(bad)) {
      return $localize`:@@ps.dbr_range:A DBR cap is a percentage above 0 and up to 100.`;
    }
    return null;
  });

  // --- bank defaults (car products) ------------------------------------------------
  //
  // The loan size, the term, the rate and the plans by down payment most banks selling this
  // product lend on. Stored on the product (`loanAmountDefaults`, `tenorDefaults`,
  // `rateDefaults`, `planDefaults`); a NEW bank program copies them into its own fields, so
  // the bank edits its own figures. Held until Save like everything else on this page.

  /**
   * An Auto product: its loan type says so (v36.5.0). A product made before the loan type
   * existed and not given one yet falls back to what it asks — the car's price or deposit.
   */
  protected readonly isCarProduct = computed(() => {
    const type = this.loanType();
    if (type !== null) return type === 'car';
    const codes = this.askedCodes();
    return (
      codes.includes('car_price') ||
      codes.includes('car_down_payment') ||
      this.product()?.planDefaults != null
    );
  });

  protected readonly monthsUnit = $localize`:@@ps.def.months_unit:months`;
  protected readonly minText = $localize`:@@ps.def.min:Minimum`;
  protected readonly maxText = $localize`:@@ps.def.max:Maximum`;
  protected readonly minAmountAria = $localize`:@@bank_programs.field.min_amount:Minimum amount`;
  protected readonly maxAmountAria = $localize`:@@bank_programs.field.max_amount:Maximum amount`;
  protected readonly minMonthsAria = $localize`:@@bank_programs.field.min_months:Minimum months`;
  protected readonly maxMonthsAria = $localize`:@@bank_programs.field.max_months:Maximum months`;

  protected readonly defMinAmount = signal('');
  protected readonly defMaxAmount = signal('');
  protected readonly defMinMonths = signal('');
  protected readonly defMaxMonths = signal('');
  protected readonly defRate = signal('');
  protected readonly defBasis = signal<RateBasis>('reducing');
  protected readonly defPlans = signal<PlanDefaults | null>(null);
  /** Which of the four stored statements changed: each is saved by its own call. */
  private readonly defDirty = signal<ReadonlySet<DefPart>>(new Set());

  private markDef(part: DefPart): void {
    this.defDirty.update((s) => new Set([...s, part]));
  }

  protected setDef(target: WritableSignal<string>, part: DefPart, raw: string): void {
    target.set(this.clean(raw));
    this.markDef(part);
  }

  protected setDefPlans(next: PlanDefaults | null): void {
    this.defPlans.set(next === null ? null : structuredClone(next));
    this.markDef('plans');
  }

  /**
   * The car pricing card (v37.0.0) on the product's plans: held while the operator types (a
   * half-typed band must not vanish on a round trip), written into `defPlans` on every edit.
   * Plan slots the card does not own are kept as they were.
   */
  private readonly defCarEdited = signal<CarPricing | null>(null);
  private readonly defCarStart = computed<{ pricing: CarPricing; unreadable: boolean }>(() => {
    const plans = this.defPlans();
    const empty: CarPricing = { bands: [], rows: [], exceptions: [] };
    if (plans === null || !hasCarPricingGrids(plans)) return { pricing: empty, unreadable: false };
    const read = carPricingFromGrids(plans);
    return read === null ? { pricing: empty, unreadable: true } : { pricing: read, unreadable: false };
  });
  protected readonly defCarPricing = computed(() => this.defCarEdited() ?? this.defCarStart().pricing);
  protected readonly defCarUnreadable = computed(
    () => this.defCarEdited() === null && this.defCarStart().unreadable,
  );
  /** The card's car lists — categories, brands under them, models under those (v37.2.0). */
  protected readonly carLists = computed(() =>
    carListOptions(
      {
        categories: this.enums.membersFor('car_category')(),
        brands: this.enums.membersFor('car_brand')(),
        models: this.enums.membersFor('car_model')(),
      },
      this.isAr,
    ),
  );

  protected setDefCar(next: CarPricing): void {
    this.defCarEdited.set(next);
    const kept: Record<string, unknown> = { ...(this.defPlans() ?? {}) };
    for (const slot of CAR_PRICING_SLOTS) delete kept[slot];
    const merged = { ...kept, ...carPricingToGrids(next) } as PlanDefaults;
    this.setDefPlans(Object.keys(merged).length === 0 ? null : merged);
  }



  protected readonly defAnything = computed(
    () =>
      this.defMinAmount() !== '' ||
      this.defMaxAmount() !== '' ||
      this.defMinMonths() !== '' ||
      this.defMaxMonths() !== '' ||
      this.defRate() !== '' ||
      this.defPlans() !== null,
  );

  // Said under the row it is about. A half-typed range is a HINT (the operator is still
  // typing); a wrong figure is an error. Both hold the step and the Save.
  private rangeIssue(
    lo: string,
    hi: string,
    ok: (v: string) => boolean,
    badText: string,
  ): DefIssue | null {
    if (lo === '' && hi === '') return null;
    if ((lo !== '' && !ok(lo)) || (hi !== '' && !ok(hi))) return { text: badText, hard: true };
    if (lo === '')
      return { text: $localize`:@@ps.def.need_min:Type the minimum too.`, hard: false };
    if (hi === '')
      return { text: $localize`:@@ps.def.need_max:Type the maximum too.`, hard: false };
    if (+lo > +hi) {
      return {
        text: $localize`:@@ps.def.min_over_max:The minimum is bigger than the maximum.`,
        hard: true,
      };
    }
    return null;
  }

  protected readonly amountsIssue = computed(() =>
    this.rangeIssue(
      this.defMinAmount(),
      this.defMaxAmount(),
      (v) => /^\d+(\.\d{1,2})?$/.test(v) && +v > 0,
      $localize`:@@ps.def.bad_amount:An amount is a number above 0.`,
    ),
  );

  protected readonly monthsIssue = computed(() =>
    this.rangeIssue(
      this.defMinMonths(),
      this.defMaxMonths(),
      (v) => /^\d+$/.test(v) && +v >= 1,
      $localize`:@@ps.def.bad_months:Months are whole numbers from 1.`,
    ),
  );

  protected readonly rateIssue = computed<DefIssue | null>(() => {
    const r = this.defRate();
    return r !== '' && (!/^\d+(\.\d{1,4})?$/.test(r) || +r > 100)
      ? {
          text: $localize`:@@ps.def.err_rate:The base rate is a percentage from 0 to 100.`,
          hard: true,
        }
      : null;
  });

  protected readonly plansIssue = computed<DefIssue | null>(() =>
    !this.defCarUnreadable() && carPricingProblem(this.defCarPricing()) !== null
      ? {
          text: $localize`:@@ps.def.err_car_pricing:The pricing by down payment is not finished — see the message under the line.`,
          hard: true,
        }
      : null,
  );

  /** Anything on the step still to fix — the rail's mark and the Save's reason. */
  protected readonly defError = computed<string | null>(() =>
    this.amountsIssue() || this.monthsIssue() || this.rateIssue() || this.plansIssue()
      ? $localize`:@@ps.def.fix_step:Finish the figures on the Starting values step.`
      : null,
  );

  private seedDefaults(p: SurrogateProductDetail): void {
    if (this.defDirty().size > 0) return;
    this.defMinAmount.set(p.loanAmountDefaults?.minAmountEGP ?? '');
    this.defMaxAmount.set(p.loanAmountDefaults?.maxAmountEGP ?? '');
    this.defMinMonths.set(p.tenorDefaults ? String(p.tenorDefaults.minMonths) : '');
    this.defMaxMonths.set(p.tenorDefaults ? String(p.tenorDefaults.maxMonths) : '');
    this.defRate.set(p.rateDefaults?.baseRatePercent ?? '');
    this.defBasis.set(p.rateDefaults?.rateBasis ?? 'reducing');
    this.defPlans.set(p.planDefaults ? structuredClone(p.planDefaults) : null);
    this.defCarEdited.set(null);
  }

  private async saveDefaults(): Promise<void> {
    const dirty = this.defDirty();
    const done = (part: DefPart) =>
      this.defDirty.update((s) => new Set([...s].filter((x) => x !== part)));
    if (dirty.has('amounts')) {
      const [min, max] = [this.defMinAmount(), this.defMaxAmount()];
      await this.api.setSurrogateProductLoanAmountDefaults(this.key, {
        loanAmounts: min === '' ? null : { minAmountEGP: min, maxAmountEGP: max },
      });
      done('amounts');
    }
    if (dirty.has('tenor')) {
      const [min, max] = [this.defMinMonths(), this.defMaxMonths()];
      await this.api.setSurrogateProductTenorDefaults(this.key, {
        tenor: min === '' ? null : { minMonths: Number(min), maxMonths: Number(max) },
      });
      done('tenor');
    }
    if (dirty.has('rate')) {
      const rate = this.defRate();
      await this.api.setSurrogateProductRateDefaults(this.key, {
        rate:
          rate === ''
            ? null
            : { isVariableRate: false, baseRatePercent: rate, rateBasis: this.defBasis() },
      });
      done('rate');
    }
    if (dirty.has('plans')) {
      await this.api.setSurrogateProductPlanDefaults(this.key, { plans: this.defPlans() });
      done('plans');
    }
  }

  // --- save --------------------------------------------------------------------

  protected readonly saving = signal(false);
  protected readonly saveError = signal<string | null>(null);

  protected readonly changeCount = computed(() => {
    const calcDirty = this.calc()?.dirty() ?? false;
    return (
      (this.nameDirty() ? 1 : 0) +
      this.stagedAttach().size +
      this.stagedDetach().size +
      (calcDirty ? 1 : 0) +
      (this.dbrDirty() ? 1 : 0) +
      this.defDirty().size
    );
  });

  protected readonly saveBlock = computed<string | null>(() => {
    if (this.changeCount() === 0) return null;
    const v = this.nameForm.getRawValue();
    if (v.labelEn.trim() === '' || v.labelAr.trim() === '') {
      return $localize`:@@ps.need_names:Give the product a name in English and Arabic.`;
    }
    if (this.product()?.capOnly === false && this.dbrCap() === '') {
      return $localize`:@@ps.dbr_required:Type the DBR cap on the Amount step.`;
    }
    if (this.dbrDirty() && this.dbrError()) return this.dbrError();
    if (this.defDirty().size > 0 && this.defError()) return this.defError();
    const c = this.calc();
    if (c?.dirty()) return c.saveBlockReason();
    return null;
  });

  hasUnsavedChanges(): boolean {
    return this.changeCount() > 0;
  }

  confirmLeave(): Promise<boolean> {
    if (!this.hasUnsavedChanges()) return Promise.resolve(true);
    return new Promise((resolve) => {
      this.modal.confirm({
        nzTitle: $localize`:@@spd.leave.title:Leave without saving?`,
        nzContent: $localize`:@@spd.leave.body:${this.changeCount()}:N: change(s) on this product are not saved and will be lost.`,
        nzOkText: $localize`:@@spd.leave.ok:Leave`,
        nzCancelText: $localize`:@@spd.leave.stay:Stay`,
        nzOkDanger: true,
        nzOnOk: () => resolve(true),
        nzOnCancel: () => resolve(false),
      });
    });
  }

  @HostListener('window:beforeunload', ['$event'])
  protected onBeforeUnload(event: BeforeUnloadEvent): void {
    if (this.hasUnsavedChanges()) event.preventDefault();
  }

  protected requestSave(): void {
    const p = this.product();
    if (!p || this.saveBlock() !== null) return;
    if (!p.active || p.names.length === 0) {
      void this.saveAll();
      return;
    }
    const programs = p.names.reduce((n, name) => n + name.programs.length, 0);
    this.modal.confirm({
      nzTitle: $localize`:@@spd.confirm.title:Save changes to a live product?`,
      nzContent: $localize`:@@spd.confirm.body:${p.names.length}:NAMES: program name(s) and ${programs}:PROGRAMS: bank program(s) quote from this product. They use the change from the next quote. Offers already issued keep their own figures.`,
      nzOkText: $localize`:@@spd.confirm.ok:Save changes`,
      nzCancelText: $localize`:@@spd.confirm.cancel:Not yet`,
      nzOnOk: () => this.saveAll(),
    });
  }

  /**
   * In dependency order: the names; the questions it starts asking (the calculation may read
   * them); the calculation; the questions it stops asking (only once nothing reads them); then
   * the loan limits. Stops at the first refusal and keeps what did not land.
   */
  private async saveAll(): Promise<void> {
    if (this.saving()) return;
    this.saving.set(true);
    this.saveError.set(null);
    try {
      if (this.nameDirty()) {
        const v = this.nameForm.getRawValue();
        const loanType = this.loanType();
        await this.api.renameSurrogateProduct(this.key, {
          labelEn: v.labelEn.trim(),
          labelAr: v.labelAr.trim(),
          ...(loanType !== null ? { loanCategory: loanType } : {}),
        });
      }
      for (const code of this.stagedAttach()) {
        await this.api.attachProductAsk(this.key, code);
        this.stagedAttach.update((s) => {
          const next = new Set(s);
          next.delete(code);
          return next;
        });
      }
      if (this.stagedAttach().size === 0) await this.enums.refresh('surrogate_fact');
      const c = this.calc();
      if (c && c.dirty() && !(await c.saveNow())) {
        this.saveError.set(
          c.saveBlockReason() ??
            $localize`:@@ps.calc_failed:The amount was not saved — see the Amount step.`,
        );
        return;
      }
      for (const factKey of this.stagedDetach()) {
        await this.api.detachProductAsk(this.key, factKey);
        this.stagedDetach.update((s) => {
          const next = new Set(s);
          next.delete(factKey);
          return next;
        });
      }
      if (this.dbrDirty()) {
        const byType = this.dbrByEmployment();
        const cap = this.dbrCap();
        await this.api.setSurrogateProductDbrDefaults(this.key, {
          dbr: {
            dbrCapPercent: cap,
            ...(Object.keys(byType).length > 0 ? { dbrCapPercentByEmploymentType: byType } : {}),
          },
        });
        this.dbrDirty.set(false);
      }
      await this.saveDefaults();
      this.message.success($localize`:@@spd.bar.saved:Changes saved.`);
    } catch (err) {
      this.saveError.set(this.localizedError(err));
    } finally {
      this.saving.set(false);
      await Promise.all([this.load({ silent: true }), this.loadAsks()]);
    }
  }

  protected async discardAll(): Promise<void> {
    this.stagedAttach.set(new Set());
    this.stagedDetach.set(new Set());
    this.dbrDirty.set(false);
    this.defDirty.set(new Set());
    this.saveError.set(null);
    await Promise.all([this.load({ silent: true }), this.calc()?.discard()]);
  }

  // --- status and the menu -------------------------------------------------------

  protected readonly menuOpen = signal(false);

  protected setActive(active: boolean): void {
    void this.doSetActive(active);
  }

  private async doSetActive(active: boolean): Promise<void> {
    try {
      await this.api.setSurrogateProductActive(this.key, active);
      await this.load({ silent: true });
      this.message.success(
        active
          ? $localize`:@@ps.now_live:The product is live.`
          : $localize`:@@ps.now_off:The product is switched off.`,
      );
    } catch {
      // The interceptor's toast says why (SURROGATE_PRODUCT_NOT_READY names what is missing).
    }
  }

  protected confirmOff(): void {
    const p = this.product();
    if (!p) return;
    const programs = p.names.reduce((n, name) => n + name.programs.length, 0);
    this.modal.confirm({
      nzTitle: $localize`:@@ps.off_title:Switch this product off?`,
      nzContent: $localize`:@@ps.off_body:${programs}:N: bank program(s) stop quoting it from the next quote. Nothing is deleted, and you can switch it back on.`,
      nzOkText: $localize`:@@ps.switch_off:Switch off`,
      nzOkDanger: true,
      nzOnOk: () => this.doSetActive(false),
    });
  }

  protected openSell(): void {
    const p = this.product();
    this.menuOpen.set(false);
    if (!p) return;
    const ref = openFormDrawer<
      SellAsProgramDrawerComponent,
      SellAsProgramDrawerData,
      SellAsProgramDrawerResult | undefined
    >(this.drawer, {
      content: SellAsProgramDrawerComponent,
      data: { productKey: p.key, labelEn: p.labelEn, labelAr: p.labelAr },
    });
    ref.afterClose.subscribe((res) => {
      if (res) void this.load({ silent: true });
    });
  }

  protected openDelete(): void {
    const p = this.product();
    this.menuOpen.set(false);
    if (!p) return;
    const ref = this.modal.create<
      DeleteProductDialogComponent,
      DeleteProductDialogData,
      boolean | undefined
    >({
      nzContent: DeleteProductDialogComponent,
      nzData: { key: p.key, label: this.isAr ? p.labelAr : p.labelEn },
      nzWidth: 520,
      nzFooter: null,
    });
    ref.afterClose.subscribe((deleted) => {
      if (deleted) {
        void this.router.navigate(this.backLink.commands, {
          queryParams: this.backLink.queryParams,
        });
      }
    });
  }

  // --- load ------------------------------------------------------------------------

  constructor() {
    void this.enums.load('surrogate_fact');
    void this.enums.refresh('car_category');
    void this.enums.refresh('car_brand');
    void this.enums.refresh('car_model');
    this.nameForm.valueChanges.subscribe(() => this.nameRev.update((n) => n + 1));
    void this.load();
    void this.loadAsks();
    void this.loadFixedAsks();
    void this.api
      .listMethodTemplates()
      .then((res) => this.methods.set(res.data))
      .catch(() => this.methods.set([]));
  }

  private async load(opts: { silent?: boolean } = {}): Promise<void> {
    if (!opts.silent) this.loading.set(true);
    try {
      const res = await this.api.getSurrogateProduct(this.key);
      const p = res.data;
      this.product.set(p);
      void this.loadProgramServed(p);
      this.nameForm.reset({ labelEn: p.labelEn, labelAr: p.labelAr });
      this.loanType.set(p.loanCategory ?? null);
      if (!this.dbrDirty()) {
        this.dbrCap.set(p.dbrDefaults?.dbrCapPercent ?? '');
        this.dbrByEmployment.set({ ...(p.dbrDefaults?.dbrCapPercentByEmploymentType ?? {}) });
      }
      this.seedDefaults(p);
    } catch {
      this.product.set(null);
    } finally {
      if (!opts.silent) this.loading.set(false);
    }
  }

  private async loadAsks(): Promise<void> {
    try {
      const res = await this.api.getProductAsks(this.key);
      this.asksBoard.set(res.data);
    } catch {
      this.asksBoard.set(null);
    }
  }

  /**
   * What each name selling this product serves in its loan type (every loan type it is served
   * on while the product names none), merged in the first name's order. A failed read shows
   * nothing extra — never a wrong question.
   */
  private async loadProgramServed(p: SurrogateProductDetail): Promise<void> {
    try {
      const counts = await Promise.all(p.names.map((n) => this.questionnaire.servedForName(n.key)));
      const seen = new Set<string>();
      const out: ServedQuestion[] = [];
      for (const perName of counts) {
        for (const c of perName) {
          if (p.loanCategory && c.category !== p.loanCategory) continue;
          for (const page of [...(c.pages ?? [])].sort((a, b) => a.displayOrder - b.displayOrder)) {
            const qs = [...page.questions].sort((a, b) => a.displayOrder - b.displayOrder);
            for (const q of qs) {
              if (seen.has(q.code)) continue;
              seen.add(q.code);
              out.push(q);
            }
          }
        }
      }
      this.programServed.set(out);
    } catch {
      this.programServed.set([]);
    }
  }

  private async loadFixedAsks(): Promise<void> {
    try {
      const view = await this.engineRules.rules();
      this.fixedAsks.set(
        view.questions
          .filter((q) => q.noPayslip !== 'never')
          .map((q) => ({
            code: q.code,
            label: this.isAr ? q.questionAr : q.questionEn,
            type: q.type,
            isRequired: q.isRequired,
            servedOn: q.fixedServedOn ?? null,
          })),
      );
    } catch {
      this.fixedAsks.set([]);
    }
  }

  private localizedError(err: unknown): string {
    const envelope = (err as { error?: { code?: string; meta?: Record<string, unknown> } })?.error;
    return this.errors.toLocalizedMessage(
      (envelope?.code ?? 'INTERNAL_ERROR') as ErrorCode,
      envelope?.meta,
    );
  }
}
