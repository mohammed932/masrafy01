import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  type TemplateRef,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { DragDropModule, type CdkDragDrop } from '@angular/cdk/drag-drop';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzIconModule, provideNzIconsPatch } from 'ng-zorro-antd/icon';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalService } from 'ng-zorro-antd/modal';
import {
  ArrowDownOutline,
  ArrowUpOutline,
  BranchesOutline,
  CalculatorOutline,
  CloseOutline,
  DownOutline,
  HolderOutline,
  LinkOutline,
  LockOutline,
} from '@ant-design/icons-angular/icons';
import { ruleCodes } from '@shared/questions/enabled-when';
import { FOLD_FOLLOW_UPS_AT } from '@features/questionnaire/question-pool-view';
import type {
  ServedPage,
  ServedQuestion,
  ServerLockReader,
} from '@shared/questions/asked-questions.rules';
import type { PageMove } from '@shared/questions/question-order';
import { questionTypeLabel } from './question-type-label';

/**
 * Why a served question is on the list, and so whether this program may drop it.
 *
 *   - `fixed`: a fixed question — asked on every program, shown as is, never removed here.
 *   - `engine`: every quote reads it, so every program asks it.
 *   - `program`: a bank program under this name reads it.
 *   - `gate`: another question on the list appears only after an answer to this one.
 *   - `added`: ticked for this program — removable (v32.0.0: the only removable kind; there is
 *     no loan-type list to skip a question from any more).
 *
 * `engine`, `program` and `gate` rows carry a Remove too (v37.13.0), but it removes nothing: it
 * opens a note saying what holds the question here — the bank programs that read it, with links,
 * or the questions that follow it — because dropping one a bank reads would quote that bank
 * without the answer (a financed-share cap with no unit value is no cap at all).
 *   - `name`: on a product's page, the program it is sold as asks it (the car questions on a car
 *     product) — changed on that program's page, never here.
 */
export type ServedRowState = 'fixed' | 'engine' | 'program' | 'gate' | 'added' | 'calc' | 'name';

/** Which programs ask a question: payslip ones, no-payslip ones, or both. */
export type QuestionBasis = 'both' | 'income_proof' | 'surrogate';

/** Which rows the list draws: every one, only the fixed ones, or only the rest. */
export type ServedFilter = 'all' | 'fixed' | 'other';

/** A question at its place in the app's order. */
interface Placed {
  readonly q: ServedQuestion;
  /** Its number in the whole list, 1-based — kept while a filter hides its neighbours. */
  readonly pos: number;
  /** The app screen (question group) it is asked on. A move never takes it to another. */
  readonly page: string;
  /** Its index among that screen's questions, 0-based — what a `PageMove` counts in. */
  readonly inPage: number;
}

/** One question, as the list draws it. */
interface Row extends Placed {
  readonly label: string;
  /**
   * Hangs on the question right above it (or on the same question as the follow-ups between
   * them): drawn indented under it, so its rule needs only the answer.
   */
  readonly follow: boolean;
  /** The question it is drawn indented under (`follow`), by code; null at the top level. */
  readonly parent: string | null;
  /** The rule as drawn — the answer alone on a follow-up — or null when everyone sees it. */
  readonly gate: string | null;
  /** The whole rule, "Asked only when …", for the tooltip. */
  readonly gateFull: string | null;
  /** Why it is here; null when the page did not say (an older server). */
  readonly state: ServedRowState | null;
  /** The admin may take it off this program. */
  readonly removable: boolean;
  /** Its Remove explains what holds it here instead of removing it. */
  readonly explains: boolean;
}

/** A row's states whose Remove explains instead of removing. */
const EXPLAINED: ReadonlySet<ServedRowState> = new Set<ServedRowState>([
  'engine',
  'program',
  'gate',
]);

/** What the "why it stays" note draws. */
interface WhyNote {
  readonly state: ServedRowState;
  readonly readers: readonly ServerLockReader[];
  readonly followers: readonly string[];
}

/**
 * What the mobile app asks someone applying for one program name, in one loan type: every
 * question, in order, as ONE numbered list — and, when `editable`, a Remove on each question
 * this program may drop. A fixed question is drawn as is, with a lock: it is asked on every
 * program and only Questionnaire changes it.
 *
 * Flat on purpose (operator's call, 2026-12-17). The app still asks the questions screen by
 * screen, one per question group (`questionnaire_state.dart`), but the admin never picks a
 * question's group — a new one lands in the first — so the group titles read as headings over
 * questions that do not belong under them. The order is the app's: screen by screen, then
 * within each.
 *
 * `ordering` turns the list into the program's ORDER editor (v32.0.0): a drag handle on every
 * row and up / down arrows as the keyboard path. A move is emitted (`move`) as a move inside the
 * question's screen; one that would cross into another screen is refused here with a line saying
 * why. The host checks the rest, saves it and hands the pages back in the new order.
 *
 * Read off the server's served snapshot — the customer read itself — so it is what the app
 * asks, not a second opinion. A gated question is listed with the answer that shows it.
 */
@Component({
  selector: 'app-served-pages',
  standalone: true,
  imports: [NzButtonModule, NzIconModule, DragDropModule],
  providers: [
    provideNzIconsPatch([
      ArrowDownOutline,
      ArrowUpOutline,
      BranchesOutline,
      CalculatorOutline,
      CloseOutline,
      DownOutline,
      HolderOutline,
      LinkOutline,
      LockOutline,
    ]),
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (rows().length === 0) {
      <p class="empty" i18n="@@srvp.empty">The app asks nothing on this loan type.</p>
    } @else {
      <ol
        class="rows"
        cdkDropList
        [cdkDropListDisabled]="!ordering() || orderBusy()"
        (cdkDropListDropped)="dropped($event)"
      >
        @for (row of rows(); track row.q.code; let i = $index, first = $first, last = $last) {
          @if (!hidden().has(row.q.code)) {
            <li
              class="row"
              [class.is-follow]="row.follow"
              [class.is-ordering]="ordering()"
              cdkDrag
              cdkDragLockAxis="y"
              [cdkDragDisabled]="!ordering() || orderBusy()"
            >
              @if (ordering()) {
                <button
                  type="button"
                  class="handle"
                  cdkDragHandle
                  [disabled]="orderBusy()"
                  aria-label="Drag to reorder"
                  i18n-aria-label="@@qedit.reorder_aria"
                >
                  <span nz-icon nzType="holder" nzTheme="outline" aria-hidden="true"></span>
                </button>
              }
              <span class="num" aria-hidden="true">{{ row.pos }}</span>
              <span class="text">
                <span class="label">{{ row.label }}</span>
                @if (row.gate) {
                  <span class="gate" [attr.title]="row.gateFull"
                    ><span nz-icon nzType="branches" nzTheme="outline" aria-hidden="true"></span
                    >{{ row.gate }}</span
                  >
                }
              </span>
              <span class="tail">
                @if (ordering()) {
                  <span class="moves">
                    <button
                      nz-button
                      nzType="text"
                      nzSize="small"
                      type="button"
                      class="move-btn"
                      [id]="'srvp-up-' + row.q.code"
                      [disabled]="first"
                      [attr.aria-disabled]="orderBusy() ? 'true' : null"
                      [attr.aria-label]="upLabel(row.label)"
                      [attr.title]="upLabel(row.label)"
                      (click)="step(i, -1, row.q.code)"
                    >
                      <span nz-icon nzType="arrow-up" nzTheme="outline" aria-hidden="true"></span>
                    </button>
                    <button
                      nz-button
                      nzType="text"
                      nzSize="small"
                      type="button"
                      class="move-btn"
                      [id]="'srvp-down-' + row.q.code"
                      [disabled]="last"
                      [attr.aria-disabled]="orderBusy() ? 'true' : null"
                      [attr.aria-label]="downLabel(row.label)"
                      [attr.title]="downLabel(row.label)"
                      (click)="step(i, 1, row.q.code)"
                    >
                      <span nz-icon nzType="arrow-down" nzTheme="outline" aria-hidden="true"></span>
                    </button>
                  </span>
                } @else {
                  @if (typeLabel(row.q.type); as kind) {
                    <span class="tag is-type">{{ kind }}</span>
                  }
                  @switch (basis()?.get(row.q.code)) {
                    @case ('both') {
                      <span
                        class="tag is-both"
                        title="Asked on income-proof and no-payslip programs"
                        i18n-title="@@srvp.basis_both_hint"
                        i18n="@@srvp.basis_both"
                        >Both</span
                      >
                    }
                    @case ('income_proof') {
                      <span
                        class="tag is-proof"
                        title="Asked on income-proof programs"
                        i18n-title="@@srvp.basis_proof_hint"
                        i18n="@@srvp.basis_proof"
                        >Income proof</span
                      >
                    }
                    @case ('surrogate') {
                      <span
                        class="tag is-surrogate"
                        title="Asked on no-payslip programs"
                        i18n-title="@@srvp.basis_sur_hint"
                        i18n="@@srvp.basis_sur"
                        >Surrogate</span
                      >
                    }
                  }
                  @if (!row.q.isRequired) {
                    <span class="tag" i18n="@@srvp.tag_optional">Optional</span>
                  }
                  @switch (row.state) {
                    @case ('fixed') {
                      @if (filter() !== 'fixed') {
                        <span
                          class="tag is-fixed"
                          title="Asked on every program. Change it on Questionnaire."
                          i18n-title="@@srvp.fixed_hint"
                        >
                          <span i18n="@@srvp.tag_fixed">Fixed</span>
                        </span>
                      }
                    }
                    @case ('engine') {
                      <span class="tag is-priced">
                        <span
                          nz-icon
                          nzType="calculator"
                          nzTheme="outline"
                          aria-hidden="true"
                        ></span>
                        <span i18n="@@srvp.tag_engine">Every quote reads it</span>
                      </span>
                    }
                    @case ('calc') {
                      <!-- A no-payslip product's own calculation reads it (v36.1.0). -->
                      <span class="tag is-priced">
                        <span
                          nz-icon
                          nzType="calculator"
                          nzTheme="outline"
                          aria-hidden="true"
                        ></span>
                        <span i18n="@@srvp.tag_calc">The calculation reads it</span>
                      </span>
                    }
                    @case ('program') {
                      <span class="tag is-priced">
                        <span
                          nz-icon
                          nzType="calculator"
                          nzTheme="outline"
                          aria-hidden="true"
                        ></span>
                        <span i18n="@@srvp.tag_bank">A bank here needs it</span>
                      </span>
                    }
                    @case ('gate') {
                      @if (editable()) {
                        <span class="tag is-lock">
                          <span nz-icon nzType="lock" nzTheme="outline" aria-hidden="true"></span>
                          <span i18n="@@srvp.tag_gate">A question below follows it</span>
                        </span>
                      }
                    }
                    @case ('name') {
                      <span
                        class="tag is-priced"
                        title="Asked by the program this product is sold as. Change it on that program's page."
                        i18n-title="@@srvp.name_hint"
                      >
                        <span nz-icon nzType="link" nzTheme="outline" aria-hidden="true"></span>
                        <span i18n="@@srvp.tag_name">Asked by the program</span>
                      </span>
                    }
                    @case ('added') {
                      @if (scope() === 'product') {
                        <span class="tag is-added" i18n="@@srvp.tag_added_product"
                          >Added for this product</span
                        >
                      } @else {
                        <span class="tag is-added" i18n="@@srvp.tag_added"
                          >Added for this program</span
                        >
                      }
                    }
                  }
                  @if (editable() && (row.removable || row.explains)) {
                    <button
                      nz-button
                      nzType="text"
                      nzSize="small"
                      type="button"
                      class="remove"
                      [nzLoading]="busy().has(row.q.code)"
                      [disabled]="busy().size > 0"
                      [attr.aria-label]="removeLabel(row.label)"
                      [attr.aria-haspopup]="row.explains ? 'dialog' : null"
                      (click)="onRemove(row)"
                    >
                      @if (!busy().has(row.q.code)) {
                        <span nz-icon nzType="close" nzTheme="outline" aria-hidden="true"></span>
                      }
                      <span i18n="@@srvp.remove">Remove</span>
                    </button>
                  }
                }
              </span>
              <div class="drag-ghost" *cdkDragPlaceholder></div>
            </li>
            <!-- A question with many follow-ups (FOLD_FOLLOW_UPS_AT, at every depth) is an
               accordion, as in the Questions library: they start folded behind this toggle,
               which says how many there are and, folded, which answers open them. -->
            @if (canFold(row.q.code)) {
              <li class="fold-row">
                <button
                  type="button"
                  class="fold"
                  [attr.aria-expanded]="followUpsShown(row.q.code)"
                  (click)="toggleFollowUps(row.q.code)"
                >
                  <span
                    class="fold-chev"
                    [class.closed]="!followUpsShown(row.q.code)"
                    nz-icon
                    nzType="down"
                    nzTheme="outline"
                    aria-hidden="true"
                  ></span>
                  <span
                    class="fold-count"
                    i18n="@@qedit.fold_count"
                    >{followUpsUnder(row.q.code), plural,
                      =1 {1 follow-up}
                      other {{{ followUpsUnder(row.q.code) }} follow-ups}
                    }</span
                  >
                  @if (!followUpsShown(row.q.code)) {
                    <span class="fold-answers">{{ foldAnswers(row.q.code) }}</span>
                  }
                </button>
              </li>
            }
          }
        }
      </ol>
    }

    <!-- What holds a question here: opened by Remove on a row the engine or a bank reads, or
       one a question below follows. It removes nothing. -->
    <ng-template #whyTpl let-why>
      <div class="why">
        @switch (why.state) {
          @case ('program') {
            @if (why.readers.length > 0) {
              <p i18n="@@srvp.why_program_short">
                The banks here need this answer to make their offers.
              </p>
              <p class="why-banks">{{ readerBanks(why.readers) }}</p>
            } @else {
              <p i18n="@@srvp.why_product">
                The no-payslip product sold under this program asks it. Change it on that product's
                page.
              </p>
            }
          }
          @case ('engine') {
            <p i18n="@@srvp.why_engine">
              The loan engine reads this answer on every quote (the money and the debts), so every
              program asks it. It can't be removed from one program.
            </p>
          }
          @case ('gate') {
            <p i18n="@@srvp.why_gate">
              The app asks these questions only after an answer to this one. Remove them first:
            </p>
            <ul class="why-list">
              @for (f of why.followers; track f) {
                <li class="why-follower">{{ f }}</li>
              }
            </ul>
          }
        }
      </div>
    </ng-template>
  `,
  styles: [
    `
      :host {
        display: block;
      }
      .empty {
        margin: 0;
        font-size: var(--text-sm);
        color: var(--text-secondary);
      }
      .rows {
        margin: 0;
        padding: 0;
        list-style: none;
        overflow: hidden;
        border: 1px solid var(--border-subtle);
        border-radius: var(--radius-md);
        background: var(--bg-surface);
      }
      .row {
        display: grid;
        grid-template-columns: 1.75rem minmax(0, 1fr) auto;
        align-items: center;
        column-gap: var(--space-3);
        min-block-size: 44px;
        padding: var(--space-2) var(--space-4);
        font-size: var(--text-sm);
        transition: background var(--motion-duration-fast) var(--motion-easing-standard);
      }
      .row + .row {
        border-block-start: 1px solid var(--border-subtle);
      }
      .row:hover {
        background: var(--color-surface-row-hover);
      }
      .num {
        color: var(--text-tertiary);
        font-size: var(--text-xs);
        font-variant-numeric: tabular-nums;
      }
      .fold-row + .row {
        border-block-start: 1px solid var(--border-subtle);
      }
      /* A follow-up sits under the question it hangs on: the text steps in, and a short rule
         ties it to the row above. */
      .row.is-follow .text {
        padding-inline-start: var(--space-4);
        border-inline-start: 2px solid var(--border-default);
      }
      /* The label and a follow-up's answer on ONE line, so every row is one height. */
      .text {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: var(--space-1) var(--space-2);
        min-inline-size: 0;
      }
      .label {
        color: var(--text-primary);
        overflow-wrap: anywhere;
      }
      /* The question's type, in the Questions library's words: outlined, so it reads as a
         fact about the question beside the status tags. */
      .tag.is-type {
        background: transparent;
        border-color: var(--border-default);
      }
      .gate {
        display: inline-flex;
        align-items: center;
        gap: var(--space-1);
        padding: 1px var(--space-2);
        border-radius: var(--radius-pill);
        background: var(--bg-muted);
        color: var(--text-secondary);
        font-size: var(--text-xs);
        font-weight: var(--font-semibold);
        line-height: 1.4;
        white-space: nowrap;
      }
      .tail {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: flex-end;
        gap: var(--space-2);
      }
      .tag {
        display: inline-flex;
        align-items: center;
        gap: var(--space-1);
        padding: 1px var(--space-2);
        border: 1px solid transparent;
        border-radius: var(--radius-pill);
        background: var(--bg-muted);
        color: var(--text-secondary);
        font-size: var(--text-xs);
        font-weight: var(--font-weight-medium);
        line-height: 1.4;
        white-space: nowrap;
      }
      .tag [nz-icon] {
        font-size: 0.85em;
      }
      /* The same three looks as the Questions page: Fixed (tonal), what the quote reads
         (outlined, calculator), added here (green). */
      .tag.is-fixed {
        background: var(--color-tonal-accent-bg);
        color: var(--color-tonal-accent-ink);
        font-weight: var(--font-semibold);
        cursor: help;
      }
      .tag.is-priced {
        border-color: var(--border-default);
        background: var(--bg-surface);
      }
      .tag.is-added {
        background: var(--color-success-bg);
        color: var(--color-success);
      }
      /* Where the question is asked: the income-basis colours the catalog already uses. */
      .tag.is-both {
        color: var(--text-primary);
        font-weight: var(--font-semibold);
      }
      .tag.is-proof {
        background: var(--color-info-bg);
        color: var(--primary);
        font-weight: var(--font-semibold);
      }
      .tag.is-surrogate {
        background: var(--color-income-surrogate-bg);
        color: var(--color-income-surrogate);
        font-weight: var(--font-semibold);
      }
      .remove {
        color: var(--text-secondary);
      }
      .remove:not([disabled]):hover {
        color: var(--ant-error-color);
      }
      /* ---- Order mode: a handle in front, arrows at the end ---- */
      .row.is-ordering {
        grid-template-columns: 1.75rem 1.75rem minmax(0, 1fr) auto;
        padding-inline-start: var(--space-2);
      }
      .handle {
        display: grid;
        place-items: center;
        inline-size: 1.75rem;
        block-size: var(--size-field);
        padding: 0;
        border: 0;
        border-radius: var(--radius-sm);
        background: none;
        color: var(--text-tertiary);
        cursor: grab;
      }
      .handle:hover:not(:disabled) {
        color: var(--text-secondary);
      }
      .handle:disabled {
        cursor: default;
        opacity: 0.4;
      }
      .handle:focus-visible,
      .move-btn:focus-visible {
        outline: var(--focus-ring-width) solid var(--focus-ring-color);
        outline-offset: var(--focus-ring-offset);
      }
      .moves {
        display: inline-flex;
        gap: var(--space-1);
      }
      .move-btn {
        min-inline-size: 2.25rem;
        color: var(--text-secondary);
      }
      /* The colour above outranks ng-zorro's disabled one, so the top row's up arrow would
         look pressable. */
      .move-btn:disabled {
        opacity: 0.4;
      }
      /* A save in flight: still focusable (a disabled button drops the keyboard user's place),
         but inert — step() ignores the press. */
      .move-btn[aria-disabled='true'] {
        cursor: progress;
        opacity: 0.5;
      }
      .cdk-drag-preview {
        border-radius: var(--radius-md);
        background: var(--bg-surface);
        box-shadow: var(--shadow-lg);
      }
      .drag-ghost {
        block-size: var(--size-field);
        border: 1px dashed var(--primary-visible);
        border-radius: var(--radius-md);
        background: var(--primary-subtle);
      }
      .cdk-drop-list-dragging .row {
        transition: transform var(--motion-duration-base) var(--motion-easing-standard);
      }
      @media (hover: none) {
        .handle,
        .move-btn {
          min-inline-size: var(--size-field);
          min-block-size: var(--size-field);
        }
        .row.is-ordering {
          grid-template-columns: var(--size-field) 1.75rem minmax(0, 1fr) auto;
        }
      }
      @media (max-width: 560px) {
        .row {
          grid-template-columns: 1.75rem minmax(0, 1fr);
          row-gap: var(--space-2);
        }
        .tail {
          grid-column: 2;
          justify-content: flex-start;
        }
        .row.is-ordering {
          grid-template-columns: 1.75rem 1.75rem minmax(0, 1fr);
        }
        .row.is-ordering .tail {
          grid-column: 3;
        }
      }
      /* The accordion toggle under a question with many follow-ups: on the follow-ups' guide,
         where they start — chevron, how many, and (folded) which answers open them. Part of the
         question above it, so no rule between them. */
      .fold-row {
        padding-block: 0 var(--space-1);
        padding-inline: calc(var(--space-4) + 1.75rem + var(--space-3)) var(--space-4);
      }
      .fold {
        display: flex;
        align-items: center;
        gap: var(--space-2);
        inline-size: 100%;
        min-block-size: 2.25rem;
        margin: 0;
        padding-block: var(--space-1);
        padding-inline: var(--space-4) var(--space-2);
        border: 0;
        border-inline-start: 2px solid var(--border-default);
        border-start-end-radius: var(--radius-sm);
        border-end-end-radius: var(--radius-sm);
        background: transparent;
        color: var(--text-secondary);
        font: inherit;
        font-size: var(--text-sm);
        text-align: start;
        cursor: pointer;
        transition: background-color var(--motion-duration-fast) var(--motion-easing-standard);
      }
      .fold:hover {
        background: var(--color-surface-row-hover);
        color: var(--text-primary);
      }
      .fold:focus-visible {
        outline: 2px solid var(--focus-ring-color);
        outline-offset: -2px;
      }
      .fold-chev {
        flex: none;
        font-size: var(--text-xs);
        transition: transform var(--motion-duration-base) var(--motion-easing-standard);
      }
      /* Folded, the chevron points along the line (inline-end): right in LTR, left in RTL. */
      .fold-chev.closed {
        transform: rotate(-90deg);
      }
      :host-context([dir='rtl']) .fold-chev.closed {
        transform: rotate(90deg);
      }
      .fold-count {
        flex: none;
        font-weight: var(--font-semibold);
        font-variant-numeric: tabular-nums;
      }
      .fold-answers {
        min-inline-size: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        color: var(--text-tertiary);
      }
      @media (prefers-reduced-motion: reduce) {
        .row,
        .cdk-drop-list-dragging .row,
        .fold,
        .fold-chev {
          transition: none;
        }
      }
      /* ---- The "why it stays" note (in a modal) ---- */
      .why {
        display: grid;
        gap: var(--space-3);
        color: var(--text-secondary);
      }
      .why p {
        margin: 0;
      }
      .why-list {
        display: grid;
        gap: var(--space-2);
        margin: 0;
        padding: 0;
        list-style: none;
      }
      .why-banks {
        color: var(--text-primary);
        font-weight: var(--font-semibold);
      }
      .why-follower {
        padding-inline-start: var(--space-3);
        border-inline-start: 2px solid var(--border-default);
        color: var(--text-primary);
      }
    `,
  ],
})
export class ServedPagesComponent {
  readonly pages = input.required<readonly ServedPage[]>();
  readonly isAr = input(false);

  protected readonly typeLabel = questionTypeLabel;
  /** Why each served question is here, by code. Null on an older server: no chip, no action. */
  readonly states = input<ReadonlyMap<string, ServedRowState> | null>(null);
  /** Draws the Remove buttons and the gate locks. Off while no bank sells the name. */
  readonly editable = input(false);
  /** Codes with a write in flight. */
  readonly busy = input<ReadonlySet<string>>(new Set<string>());
  /** Where each question is asked, by code — a tag on the row. Null: no tag. */
  readonly basis = input<ReadonlyMap<string, QuestionBasis> | null>(null);
  /** Which rows to draw. Numbers and page order stay the app's, so a filtered row keeps its place. */
  readonly filter = input<ServedFilter>('all');
  /** The order editor: handles and arrows instead of tags and Remove. The host forces `all`. */
  readonly ordering = input(false);
  /** Whose list this is: a program name's (default) or a no-payslip product's — the words only. */
  readonly scope = input<'program' | 'product'>('program');
  /** A move is being saved: every handle and arrow waits. */
  readonly orderBusy = input(false);

  /**
   * The bank programs behind each `program` row, by code — named, with links, when the admin
   * presses its Remove. Null: the note says only that a bank program reads it.
   */
  readonly readers = input<ReadonlyMap<string, readonly ServerLockReader[]> | null>(null);

  /** A question's code: take it off this program. */
  readonly remove = output<string>();
  /** A question moved within its page — `from` / `to` in the page's own order, 0-based. */
  readonly move = output<PageMove>();

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  private readonly message = inject(NzMessageService);
  private readonly modal = inject(NzModalService);
  private readonly whyTpl = viewChild.required<TemplateRef<unknown>>('whyTpl');

  /** Every served question by code — a gate's source may sit on an earlier page. */
  private readonly byCode = computed(() => {
    const map = new Map<string, ServedQuestion>();
    for (const page of this.pages()) for (const q of page.questions) map.set(q.code, q);
    return map;
  });

  /** Every question in the app's order — screen by screen, then within each — numbered 1..n. */
  private readonly ordered = computed<Placed[]>(() => {
    const out: Placed[] = [];
    for (const page of [...this.pages()].sort((a, b) => a.displayOrder - b.displayOrder)) {
      const sorted = [...page.questions].sort((a, b) => a.displayOrder - b.displayOrder);
      sorted.forEach((q, inPage) => out.push({ q, pos: out.length + 1, page: page.code, inPage }));
    }
    return out;
  });

  protected readonly rows = computed<Row[]>(() => {
    const filter = this.filter();
    const states = this.states();
    const keep = (q: ServedQuestion): boolean => {
      if (filter === 'all') return true;
      const fixed = states?.get(q.code) === 'fixed';
      return filter === 'fixed' ? fixed : !fixed;
    };
    // Filtered BEFORE the rows are built: a follow-up is indented only under a parent that is
    // actually drawn above it.
    return this.toRows(this.ordered().filter((p) => keep(p.q)));
  });

  protected removeLabel(label: string): string {
    return this.scope() === 'product'
      ? $localize`:@@srvp.remove_aria_product:Remove “${label}:QUESTION:” from this product`
      : $localize`:@@srvp.remove_aria:Remove “${label}:QUESTION:” from this program`;
  }

  /** Remove: off this program when it is ticked here, else a note on what holds it. */
  protected onRemove(row: Row): void {
    if (row.removable) {
      this.remove.emit(row.q.code);
      return;
    }
    if (!row.explains || row.state === null) return;
    const ar = this.isAr();
    const followers = this.ordered()
      .filter((p) => p.q.enabledWhen?.questionCode === row.q.code)
      .map((p) => (ar ? p.q.questionAr : p.q.questionEn));
    const why: WhyNote = {
      state: row.state,
      readers: this.readers()?.get(row.q.code) ?? [],
      followers,
    };
    this.modal.info({
      nzTitle: $localize`:@@srvp.why_title:“${row.label}:QUESTION:” can't be removed here`,
      nzContent: this.whyTpl(),
      nzData: why,
      nzOkText: $localize`:@@program_catalog.delete.blocked.ok:Got it`,
      nzWidth: 'min(560px, calc(100vw - 48px))',
    });
  }

  /** The banks behind the readers, once each, in a sentence: "ABK Egypt, CIB, …". */
  protected readerBanks(readers: readonly ServerLockReader[]): string {
    const ar = this.isAr();
    const names = readers.map((r) => (ar ? (r.bankNameAr ?? r.bankNameEn) : r.bankNameEn));
    return [...new Set(names)].join(ar ? '، ' : ', ');
  }

  protected upLabel(label: string): string {
    return $localize`:@@srvp.up_aria:Move “${label}:QUESTION:” up`;
  }

  protected downLabel(label: string): string {
    return $localize`:@@srvp.down_aria:Move “${label}:QUESTION:” down`;
  }

  // ---- Folded follow-ups ----------------------------------------------------
  //
  // The Questions library's fold rule (constitution v36.0.1): a question with many follow-ups
  // (`FOLD_FOLLOW_UPS_AT`, counted at every depth) starts folded behind one toggle; fewer stay
  // open with no toggle. A filtered list and the order editor draw every row — a hidden row
  // could not be dragged past, and a filter already says which rows are drawn.

  private readonly folds = computed(() => this.filter() === 'all' && !this.ordering());

  /** The question each drawn follow-up hangs under, by code. Always an earlier row. */
  private readonly parentOf = computed(() => {
    const out = new Map<string, string>();
    for (const r of this.rows()) if (r.parent !== null) out.set(r.q.code, r.parent);
    return out;
  });

  /** How many follow-ups hang under each question, at every depth. None → no entry. */
  private readonly followUpTotals = computed(() => {
    const totals = new Map<string, number>();
    const parentOf = this.parentOf();
    for (const code of parentOf.keys())
      for (let p = parentOf.get(code); p !== undefined; p = parentOf.get(p))
        totals.set(p, (totals.get(p) ?? 0) + 1);
    return totals;
  });

  /**
   * Follow-ups the admin opened (true) or folded (false) by hand, by question code, over the
   * default — folded where there are many. For this visit only: never stored.
   */
  private readonly foldState = signal<ReadonlyMap<string, boolean>>(new Map());

  /** Follow-ups inside a shut fold: not drawn. */
  protected readonly hidden = computed(() => {
    const out = new Set<string>();
    if (!this.folds()) return out;
    const parentOf = this.parentOf();
    for (const code of parentOf.keys())
      for (let p = parentOf.get(code); p !== undefined; p = parentOf.get(p))
        if (!this.followUpsShown(p)) {
          out.add(code);
          break;
        }
    return out;
  });

  /**
   * A question that appears inside a shut fold — just added from the side sheet — opens the
   * folds around it, so the admin sees what they added. Only a pure ADDITION to the served list
   * counts: the first draw, another loan type's list and a filter only record (a filter is read
   * off `ordered`, which it does not change).
   */
  private drawn: ReadonlySet<string> | null = null;
  private readonly openAroundNew = effect(
    () => {
      const codes = new Set(this.ordered().map((p) => p.q.code));
      const before = this.drawn;
      this.drawn = codes;
      if (before === null || before.size === 0) return;
      for (const code of before) if (!codes.has(code)) return;
      const parentOf = untracked(() => this.parentOf());
      const open: string[] = [];
      for (const code of codes) {
        if (before.has(code)) continue;
        for (let p = parentOf.get(code); p !== undefined; p = parentOf.get(p)) open.push(p);
      }
      if (open.length === 0) return;
      untracked(() =>
        this.foldState.update((state) => {
          const next = new Map(state);
          for (const p of open) next.set(p, true);
          return next;
        }),
      );
    },
    { allowSignalWrites: true },
  );

  /** How many follow-ups hang under `code`, at every depth. */
  protected followUpsUnder(code: string): number {
    return this.followUpTotals().get(code) ?? 0;
  }

  /** A question with many follow-ups is an accordion; with fewer, they are always drawn. */
  protected canFold(code: string): boolean {
    return this.folds() && this.followUpsUnder(code) >= FOLD_FOLLOW_UPS_AT;
  }

  /** Whether `code`'s follow-ups are drawn: folded until opened, where there are many. */
  protected followUpsShown(code: string): boolean {
    return !this.canFold(code) || (this.foldState().get(code) ?? false);
  }

  protected toggleFollowUps(code: string): void {
    const shown = this.followUpsShown(code);
    this.foldState.update((state) => new Map(state).set(code, !shown));
  }

  /**
   * What a folded toggle says after its count: the answers that open the follow-ups right
   * under it, each once, in the order they are asked — "Car loan · Credit cards".
   */
  protected foldAnswers(code: string): string {
    const answers = new Set<string>();
    for (const r of this.rows()) if (r.parent === code && r.gate !== null) answers.add(r.gate);
    return [...answers].join(' · ');
  }

  protected dropped(event: CdkDragDrop<unknown>): void {
    if (event.previousIndex === event.currentIndex) return;
    this.request(event.previousIndex, event.currentIndex);
  }

  /**
   * One arrow press: the keyboard path, one place at a time. The row's element moves with it, which
   * drops focus, so the same arrow is focused again once the new order is drawn — or the other
   * arrow, when the row has reached the end this one points at.
   */
  protected step(index: number, delta: -1 | 1, code: string): void {
    // Not `disabled` while a save is in flight — focus would fall to the page — so refused here.
    if (this.orderBusy()) return;
    if (!this.request(index, index + delta)) return;
    afterNextRender(
      () => {
        const id = (dir: 'up' | 'down'): HTMLButtonElement | null =>
          this.host.nativeElement.querySelector<HTMLButtonElement>(
            `#${CSS.escape(`srvp-${dir}-${code}`)}`,
          );
        const same = id(delta < 0 ? 'up' : 'down');
        const other = id(delta < 0 ? 'down' : 'up');
        (same !== null && !same.disabled ? same : other)?.focus();
      },
      { injector: this.injector },
    );
  }

  /**
   * A move in the drawn list, from one row's index to another's, sent on as a move inside the
   * moved question's screen. The app still asks the questions screen by screen and a question
   * never changes screen, so a move past the end of its screen is refused with a line saying so.
   * Ordering draws every row (`filter` is `all`), so a screen's rows are one unbroken run here.
   */
  private request(from: number, to: number): boolean {
    const rows = this.rows();
    const row = rows[from];
    const target = rows[to];
    if (row === undefined || target === undefined) return false;
    if (target.page !== row.page) {
      this.message.warning(
        $localize`:@@srvp.move_other_screen:“${row.label}:QUESTION:” can't move past “${target.label}:OTHER:”: the app asks them on different screens.`,
      );
      return false;
    }
    this.move.emit({ page: row.page, from: row.inPage, to: target.inPage });
    return true;
  }

  /**
   * A gated question is a follow-up when the question it hangs on is right above it, or above
   * an unbroken run of other follow-ups of that same question. Anywhere else the indent would
   * point at the wrong parent, so the whole sentence is drawn.
   */
  private toRows(placed: readonly Placed[]): Row[] {
    const states = this.states();
    const questions = placed.map((p) => p.q);
    return placed.map(({ q, pos, page, inPage }, i) => {
      const gateFull = this.gateText(q);
      const source = q.enabledWhen?.questionCode;
      let k = i - 1;
      while (k >= 0 && questions[k]?.enabledWhen?.questionCode === source) k--;
      const follow = gateFull !== null && !!source && questions[k]?.code === source;
      const state = states?.get(q.code) ?? null;
      return {
        q,
        pos,
        page,
        inPage,
        parent: follow && source ? source : null,
        label: this.isAr() ? q.questionAr : q.questionEn,
        follow,
        gate: follow ? this.gateShort(q) : gateFull,
        gateFull,
        state,
        removable: state === 'added',
        explains: state !== null && EXPLAINED.has(state),
      };
    });
  }

  /** The answers a rule names, in words; a code its source no longer offers stays a code. */
  private gateAnswers(q: ServedQuestion, source: ServedQuestion): string {
    const ar = this.isAr();
    const codes = ruleCodes(q.enabledWhen);
    return codes
      .map((code) => source.options.find((o) => o.code === code))
      .map((o, i) => (o ? (ar ? o.labelAr : o.labelEn) : codes[i]))
      .join(' / ');
  }

  /** A follow-up's rule: the answer alone, because the question it follows is right above. */
  private gateShort(q: ServedQuestion): string | null {
    const code = q.enabledWhen?.questionCode;
    const source = code ? this.byCode().get(code) : undefined;
    if (source === undefined) return null;
    const answers = this.gateAnswers(q, source);
    return q.enabledWhen?.operator === 'not_equals'
      ? $localize`:@@srvp.gate_unless:Not ${answers}:ANSWERS:`
      : $localize`:@@srvp.gate_if:${answers}:ANSWERS:`;
  }

  /**
   * The show-when rule in words. A rule whose source is not served, or that names no answer,
   * never hides its question in the app (`gateOpen`), so it reads as no rule here too.
   */
  private gateText(q: ServedQuestion): string | null {
    const rule = q.enabledWhen;
    const source = rule?.questionCode ? this.byCode().get(rule.questionCode) : undefined;
    if (!rule || source === undefined || ruleCodes(rule).length === 0) return null;
    const answers = this.gateAnswers(q, source);
    const asked = this.isAr() ? source.questionAr : source.questionEn;
    return rule.operator === 'not_equals'
      ? $localize`:@@srvp.gate_not:Asked unless “${asked}:SOURCE:” is ${answers}:ANSWERS:`
      : $localize`:@@srvp.gate_is:Asked only when “${asked}:SOURCE:” is ${answers}:ANSWERS:`;
  }
}
