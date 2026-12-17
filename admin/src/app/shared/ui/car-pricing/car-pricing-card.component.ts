import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzIconModule, provideNzIconsPatch } from 'ng-zorro-antd/icon';
import {
  CloseOutline,
  DeleteOutline,
  DownOutline,
  EditOutline,
  PlusOutline,
} from '@ant-design/icons-angular/icons';
import { SearchSelectComponent } from '@shared/ui/search-select.component';
import {
  CAR_FIGURES,
  carPricingIssues,
  type CarBand,
  type CarException,
  type CarExceptionKind,
  type CarFigure,
  type CarFuel,
  type CarPricing,
  needsValue,
} from './car-pricing.rules';
import {
  CAR_FIGURE_LABEL,
  CAR_FIGURE_UNIT,
  CAR_FUEL_LABEL,
  CAR_KIND_LABEL,
  carBandText,
  carDownText,
  carExceptionSentence,
  carFigureValue,
  carLineText,
  type CarListOption,
} from './car-pricing.text';

/** One row of the tree: every car, a category, a brand under it, a model under that. */
interface TreeNode {
  id: string;
  depth: 0 | 1 | 2;
  kind: CarExceptionKind | 'other' | 'new';
  value: string | null;
  label: string;
  /** "Brand" / "Model" beside the name; `null` on every car, a category and the holders. */
  tag: string | null;
  canAddRule: boolean;
  lines: Array<{ i: number; ex: CarException }>;
}

/** Guide lines a row draws: one per ancestor level (depth is at most 3 with a rule's own). */
const GUIDES: readonly (readonly number[])[] = [[], [0], [0, 1], [0, 1, 2]];

let nextId = 0;

const ADD_LABEL: Record<CarFigure, string> = {
  rate: '',
  maxYears: $localize`:@@carPricing.add.maxYears:Longest term`,
  insurance: $localize`:@@carPricing.add.insurance:Insurance`,
  interestFreeYears: $localize`:@@carPricing.add.interestFree:Interest-free years`,
  oldestCar: $localize`:@@carPricing.add.oldestCar:Oldest car`,
};

/**
 * The car pricing card (v37.0.0): rows by down payment and the exceptions on them.
 *
 * Controlled — the host owns the `CarPricing`; every edit emits a new one. The rate column is
 * always there; the other four figures are columns the operator adds with one click and removes
 * with the × on their heading. An exception is one sentence ("Brand BMW · all bands → Rate 9%",
 * "Category German · Electric · 50% and above → Rate 0%") that opens into a small editor in place:
 * which cars (a category, a brand or every car) and which fuel. Problems show under the line.
 *
 * Rules by car is one ledger: a car is a group row, its rules sit under it in the band table's
 * columns, a brand and a model step in along a guide line. Each car has ONE "Add rule"; the
 * rule itself asks whether it is for all of that car or for one brand / model inside it. A car
 * with no rule is not a row — it waits in the "Add a rule for" tray, and a click there adds one.
 */
@Component({
  selector: 'app-car-pricing-card',
  standalone: true,
  imports: [NzButtonModule, NzIconModule, SearchSelectComponent],
  providers: [
    provideNzIconsPatch([PlusOutline, DeleteOutline, CloseOutline, EditOutline, DownOutline]),
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="cp">
      <div class="cp__scroll">
        <table class="cp__table">
          <thead>
            <tr>
              <th scope="col" i18n="@@carPricing.col.downPayment">Down payment</th>
              @for (f of columns(); track f) {
                <th scope="col">
                  <span class="cp__th">
                    {{ label[f] }}
                    @if (f !== 'rate') {
                      <button
                        type="button"
                        class="cp__thRemove"
                        [attr.aria-label]="removeColumnLabel + ' ' + label[f]"
                        (click)="removeColumn(f)"
                      >
                        <span nz-icon nzType="close" nzTheme="outline" aria-hidden="true"></span>
                      </button>
                    }
                  </span>
                </th>
              }
              <th scope="col"><span class="cp__sr" i18n="@@carPricing.col.remove">Remove</span></th>
            </tr>
          </thead>
          <tbody>
            @for (band of pricing().bands; track $index; let i = $index; let last = $last) {
              <tr [class.cp__row--bad]="bandIssue(i)">
                <td [attr.data-label]="downPaymentLabel">
                  <span class="cp__band">
                    <label class="cp__cell">
                      <input
                        class="cp__num"
                        inputmode="decimal"
                        [attr.aria-label]="fromLabel"
                        [value]="band.from"
                        (input)="setBand(i, 'from', $any($event.target).value)"
                      />
                      <span class="cp__unit">%</span>
                    </label>
                    <span class="cp__to" i18n="@@carPricing.to">to</span>
                    <label class="cp__cell">
                      <input
                        class="cp__num cp__num--edge"
                        inputmode="decimal"
                        [attr.aria-label]="toLabel"
                        [placeholder]="last ? andAbove : ''"
                        [value]="band.to ?? ''"
                        (input)="setBand(i, 'to', $any($event.target).value)"
                      />
                      <span class="cp__unit">%</span>
                    </label>
                  </span>
                </td>
                @for (f of columns(); track f) {
                  <td [attr.data-label]="label[f]">
                    <label class="cp__cell">
                      <input
                        class="cp__num"
                        inputmode="decimal"
                        [attr.aria-label]="label[f]"
                        [value]="pricing().rows[i]?.[f] ?? ''"
                        (input)="setRow(i, f, $any($event.target).value)"
                      />
                      <span class="cp__unit">{{ unit[f] }}</span>
                    </label>
                  </td>
                }
                <td class="cp__end">
                  @if (pricing().bands.length > 1) {
                    <button
                      nz-button
                      nzType="text"
                      type="button"
                      class="cp__icon"
                      [attr.aria-label]="removeBandLabel"
                      (click)="removeBand(i)"
                    >
                      <span nz-icon nzType="delete" nzTheme="outline" aria-hidden="true"></span>
                    </button>
                  }
                </td>
              </tr>
              @if (bandIssue(i); as msg) {
                <tr class="cp__issueRow">
                  <td [attr.colspan]="columns().length + 2">
                    <p class="cp__issue" role="alert">{{ msg }}</p>
                  </td>
                </tr>
              }
            }
          </tbody>
        </table>
      </div>

      <div class="cp__actions">
        <button type="button" class="cp__addBand" (click)="addBand()">
          <span nz-icon nzType="plus" nzTheme="outline" aria-hidden="true"></span>
          <span i18n="@@carPricing.addBand">Add a band</span>
        </button>
        @for (f of addable(); track f) {
          <button nz-button nzType="text" type="button" class="cp__chip" (click)="addColumn(f)">
            <span nz-icon nzType="plus" nzTheme="outline" aria-hidden="true"></span>
            <span>{{ addLabel[f] }}</span>
          </button>
        }
      </div>

      <!-- Rules by car: ONE ledger. The band table's columns run down it; a car is a group row,
           its rules sit under it, a brand and a model step in along a guide line, so what
           overrides what is read off the indent. Cars with no rule are not rows at all: they
           wait in the "Add rules for" tray until the operator reaches for one. -->
      <section class="cp__ex" [attr.aria-labelledby]="uid + '-rules'">
        <div class="cp__titleRow">
          <h4 class="cp__title" [id]="uid + '-rules'" i18n="@@carPricing.tree.title">
            Rules by car
          </h4>
          @if (groups().length > 1) {
            <button type="button" class="cpt__all" (click)="toggleAll()">
              @if (allCollapsed()) {
                <span i18n="@@carPricing.tree.expandAll">Expand all</span>
              } @else {
                <span i18n="@@carPricing.tree.collapseAll">Collapse all</span>
              }
            </button>
          }
        </div>
        <p class="cp__hint" i18n="@@carPricing.tree.hint">
          If two rules fit the same car, the more specific one wins: Mercedes beats European, and
          Mercedes electric beats Mercedes. Cars with no rule use the table above.
        </p>

        @if (tree().length === 0) {
          <p class="cpt__empty" i18n="@@carPricing.tree.empty">
            No rules yet. Every car is priced by the table above.
          </p>
        } @else {
          <ul class="cpt" [style.--cpl-n]="columns().length">
            <li class="cpt__cols" aria-hidden="true">
              <span class="cpl">
                <span class="cpl__when">{{ fuelHead }}</span>
                <span>{{ downPaymentLabel }}</span>
                @for (f of columns(); track f) {
                  <span>{{ label[f] }}</span>
                }
                <span></span>
              </span>
              <span class="cp__itemActions"></span>
            </li>
            @for (node of rows(); track node.id) {
              <li
                class="cpt__node"
                [class.cpt__node--top]="node.depth === 0"
                [style.--d]="node.depth"
                [attr.data-node]="node.id"
              >
                <div class="cpt__head">
                  @for (k of guides(node.depth); track k) {
                    <span class="cpt__guide" [style.--k]="k" aria-hidden="true"></span>
                  }
                  <!-- A car category (and every car) is an accordion head: the whole name is
                       the toggle; folded, it says how many rules it holds and whether one of
                       them needs fixing. Brands and models stay open under it. -->
                  @if (node.depth === 0) {
                    <button
                      type="button"
                      class="cpt__toggle"
                      [attr.aria-expanded]="!isCollapsed(node.id)"
                      (click)="toggle(node.id)"
                    >
                      <span
                        class="cpt__chev"
                        [class.cpt__chev--closed]="isCollapsed(node.id)"
                        nz-icon
                        nzType="down"
                        nzTheme="outline"
                        aria-hidden="true"
                      ></span>
                      <span class="cpt__name">{{ node.label }}</span>
                      @if (isCollapsed(node.id)) {
                        @if (groupOf(node.id); as g) {
                          <span class="cpt__count" i18n="@@carPricing.tree.count">{g.count, plural,
                            =1 {1 rule}
                            other {{{ g.count }} rules}
                          }</span>
                          @if (g.bad) {
                            <span class="cpt__bad" i18n="@@carPricing.tree.bad">Needs a fix</span>
                          }
                        }
                      }
                    </button>
                  } @else {
                    <span class="cpt__name">{{ node.label }}</span>
                    @if (node.tag !== null) {
                      <span class="cpt__tag">{{ node.tag }}</span>
                    }
                  }
                  <!-- ONE add per car. Whether the rule is for all of it or for one brand /
                       model inside it is asked in the rule itself, in words. -->
                  @if (node.canAddRule) {
                    <button
                      type="button"
                      class="cpt__add"
                      [attr.aria-label]="addRuleAria(node.label)"
                      (click)="addRule(node)"
                    >
                      <span nz-icon nzType="plus" nzTheme="outline" aria-hidden="true"></span>
                      <span i18n="@@carPricing.tree.addRule">Add rule</span>
                    </button>
                  }
                </div>

                @if (node.lines.length > 0 && !isCollapsed(node.id)) {
                  <ul class="cp__list">
                    @for (line of node.lines; track line.i) {
                      <li
                        class="cp__item"
                        [class.cp__item--open]="editing() === line.i"
                        [attr.data-line]="line.i"
                      >
                        @for (k of guides(node.depth + 1); track k) {
                          <span class="cpt__guide" [style.--k]="k" aria-hidden="true"></span>
                        }
                        @if (editing() === line.i) {
                          <div class="cpx" tabindex="-1" (keydown)="editorKey($event)">
                            <!-- What the rule says, kept in step with every click below. -->
                            <p class="cpx__summary" dir="auto">{{ summary(line.ex) }}</p>

                            <div class="cpx__form">
                              <!-- Which cars, asked only as far as the car it opened under leaves
                                   open (carPick): all of it, or one brand / model inside it. -->
                              @switch (carPick(line.ex)) {
                                @case ('full') {
                                  <span
                                    class="cpx__legend"
                                    [id]="uid + '-cars-' + line.i"
                                    i18n="@@carPricing.ex.cars"
                                    >Cars</span
                                  >
                                  <div class="cpx__ctl">
                                    <div
                                      class="cpx__segs"
                                      role="group"
                                      [attr.aria-labelledby]="uid + '-cars-' + line.i"
                                    >
                                      @for (k of kinds; track k.kind) {
                                        <button
                                          type="button"
                                          class="cpx__seg"
                                          [attr.aria-pressed]="line.ex.kind === k.kind"
                                          (click)="setKind(line.i, k.kind)"
                                        >
                                          {{ k.label }}
                                        </button>
                                      }
                                    </div>
                                    @if (needsValue(line.ex.kind)) {
                                      <app-search-select
                                        class="cpx__value"
                                        [options]="pickOptions(line.ex)"
                                        [value]="line.ex.value ?? ''"
                                        [placeholder]="pickText(line.ex)"
                                        [ariaLabel]="pickText(line.ex)"
                                        (changed)="setValue(line.i, $event)"
                                      />
                                    }
                                  </div>
                                }
                                @case ('scope') {
                                  <span
                                    class="cpx__legend"
                                    [id]="uid + '-cars-' + line.i"
                                    i18n="@@carPricing.ex.cars"
                                    >Cars</span
                                  >
                                  <div class="cpx__ctl">
                                    <div
                                      class="cpx__segs"
                                      role="group"
                                      [attr.aria-labelledby]="uid + '-cars-' + line.i"
                                    >
                                      <button
                                        type="button"
                                        class="cpx__seg"
                                        [attr.aria-pressed]="!isOne(line.ex)"
                                        (click)="setScope(line.i, false)"
                                      >
                                        {{ scopeAllLabel() }}
                                      </button>
                                      <button
                                        type="button"
                                        class="cpx__seg"
                                        [attr.aria-pressed]="isOne(line.ex)"
                                        (click)="setScope(line.i, true)"
                                      >
                                        {{ scopeOneLabel() }}
                                      </button>
                                    </div>
                                    @if (isOne(line.ex)) {
                                      <app-search-select
                                        class="cpx__value"
                                        [options]="pickOptions(line.ex)"
                                        [value]="line.ex.value ?? ''"
                                        [placeholder]="pickText(line.ex)"
                                        [ariaLabel]="pickText(line.ex)"
                                        (changed)="setValue(line.i, $event)"
                                      />
                                    }
                                  </div>
                                }
                              }

                              <span
                                class="cpx__legend"
                                [id]="uid + '-fuel-' + line.i"
                                i18n="@@carPricing.ex.fuel"
                                >Fuel</span
                              >
                              <div
                                class="cpx__ctl cpx__segs"
                                role="group"
                                [attr.aria-labelledby]="uid + '-fuel-' + line.i"
                              >
                                @for (f of fuels; track $index) {
                                  <button
                                    type="button"
                                    class="cpx__seg"
                                    [attr.aria-pressed]="line.ex.fuel === f.fuel"
                                    (click)="setFuel(line.i, f.fuel)"
                                  >
                                    {{ f.label }}
                                  </button>
                                }
                              </div>

                              <!-- Down payments are chips: "Any", or any set of bands. -->
                              <span class="cpx__legend" [id]="uid + '-on-' + line.i">{{
                                downPaymentLabel
                              }}</span>
                              <div
                                class="cpx__ctl cpx__segs"
                                role="group"
                                [attr.aria-labelledby]="uid + '-on-' + line.i"
                              >
                                <button
                                  type="button"
                                  class="cpx__seg"
                                  [attr.aria-pressed]="line.ex.bands === 'all'"
                                  (click)="pickAnyBand(line.i)"
                                >
                                  {{ anyDown }}
                                </button>
                                @for (band of pricing().bands; track $index; let b = $index) {
                                  <button
                                    type="button"
                                    class="cpx__seg"
                                    dir="auto"
                                    [attr.aria-pressed]="bandOn(line.ex, b)"
                                    (click)="pickBand(line.i, b)"
                                  >
                                    {{ bandText(band) }}
                                  </button>
                                }
                              </div>

                              <span
                                class="cpx__legend cpx__legend--top"
                                i18n="@@carPricing.ex.figures"
                                >Figures</span
                              >
                              <div class="cpx__ctl cpx__ctl--stack">
                                <div class="cpx__figs">
                                  @for (f of editorFigures(line.ex.figures); track f) {
                                    <label class="cpx__fig">
                                      <span class="cpx__figLabel">{{ label[f] }}</span>
                                      <span class="cp__cell">
                                        <input
                                          class="cp__num"
                                          inputmode="decimal"
                                          [value]="line.ex.figures[f] ?? ''"
                                          (input)="setFigure(line.i, f, $any($event.target).value)"
                                          (keydown.enter)="done()"
                                        />
                                        <span class="cp__unit">{{ unit[f] }}</span>
                                      </span>
                                    </label>
                                  }
                                </div>
                                <p class="cp__hint" i18n="@@carPricing.ex.blank">
                                  Leave a figure empty to keep the band's.
                                </p>
                              </div>
                            </div>

                            <div class="cpx__foot">
                              <button
                                type="button"
                                class="cpx__remove"
                                (click)="removeException(line.i)"
                              >
                                <span
                                  nz-icon
                                  nzType="delete"
                                  nzTheme="outline"
                                  aria-hidden="true"
                                ></span>
                                <span i18n="@@carPricing.ex.remove">Remove rule</span>
                              </button>
                              <button
                                nz-button
                                nzType="primary"
                                type="button"
                                (click)="done()"
                                i18n="@@carPricing.ex.done"
                              >
                                Done
                              </button>
                            </div>
                          </div>
                        } @else {
                          <!-- The row IS its Edit: one target the width of the rule. Heard as
                               "Edit: " and ONE sentence; seen as parts: which fuel, which down
                               payments, then each figure it sets, in the heading row's columns. -->
                          <button
                            type="button"
                            class="cpl cpl--row"
                            [attr.aria-label]="editLineAria(line.ex)"
                            [title]="editLabel"
                            (click)="edit(line.i, node.id)"
                          >
                            <span class="cp__sr">{{ lineText(line.ex) }}</span>
                            <!-- Fuel and down payment are two columns, and "any" is SAID in
                                 both: an empty fuel slot did not read as "any fuel", and the
                                 down payments did not line up under each other. -->
                            <span class="cpl__when" [attr.data-label]="fuelHead" aria-hidden="true">
                              @if (line.ex.fuel !== null) {
                                <span
                                  class="cpl__fuel"
                                  [class.cpl__fuel--ev]="line.ex.fuel === 'electric'"
                                  >{{ fuelLabel[line.ex.fuel] }}</span
                                >
                              } @else {
                                <span class="cpl__any">{{ anyFuel }}</span>
                              }
                            </span>
                            <span
                              class="cpl__down"
                              [attr.data-label]="downPaymentLabel"
                              aria-hidden="true"
                              dir="auto"
                              >{{ downText(line.ex) }}</span
                            >
                            @for (f of columns(); track f) {
                              <span
                                class="cpl__cell"
                                [class.cpl__cell--blank]="(line.ex.figures[f] ?? '') === ''"
                                [attr.data-label]="label[f]"
                                aria-hidden="true"
                                dir="auto"
                                >{{ figureValue(f, line.ex.figures[f] ?? '') }}</span
                              >
                            }
                            <span
                              class="cpl__pen"
                              nz-icon
                              nzType="edit"
                              nzTheme="outline"
                              aria-hidden="true"
                            ></span>
                          </button>
                          <span class="cp__itemActions">
                            <button
                              nz-button
                              nzType="text"
                              type="button"
                              class="cp__icon"
                              [attr.aria-label]="removeExceptionLabel"
                              (click)="removeException(line.i)"
                            >
                              <span
                                nz-icon
                                nzType="delete"
                                nzTheme="outline"
                                aria-hidden="true"
                              ></span>
                            </button>
                          </span>
                        }
                        @if (exceptionIssue(line.i); as msg) {
                          <p class="cp__issue cp__issue--item" role="alert">{{ msg }}</p>
                        }
                      </li>
                    }
                  </ul>
                }
              </li>
            }
          </ul>
        }

        @if (tray().length > 0) {
          <div class="cpt__tray" role="group" [attr.aria-labelledby]="uid + '-tray'">
            <span class="cpt__trayLabel" [id]="uid + '-tray'" i18n="@@carPricing.tree.addFor"
              >Add a rule for</span
            >
            @for (t of tray(); track t.id) {
              <button type="button" class="cpt__chip" (click)="addFromTray(t.id)">
                <span nz-icon nzType="plus" nzTheme="outline" aria-hidden="true"></span>
                <span>{{ t.label }}</span>
              </button>
            }
          </div>
        }
      </section>
    </div>
  `,
  styles: [
    `
      :host {
        display: block;
      }
      .cp__scroll {
        overflow-x: auto;
      }
      .cp__table {
        inline-size: 100%;
        border-collapse: collapse;
        font-variant-numeric: tabular-nums;
      }
      .cp__table th {
        padding: var(--space-2) var(--space-2);
        font-size: var(--text-xs);
        font-weight: var(--font-weight-semibold);
        color: var(--color-text-secondary);
        text-align: start;
        white-space: nowrap;
        border-block-end: 1px solid var(--color-border-strong);
      }
      .cp__table td {
        padding: var(--space-2);
        vertical-align: middle;
        border-block-end: 1px solid var(--color-border-default);
      }
      .cp__row--bad td {
        border-block-end-color: transparent;
      }
      .cp__th {
        display: inline-flex;
        align-items: center;
        gap: var(--space-1);
      }
      .cp__thRemove {
        display: inline-grid;
        place-items: center;
        inline-size: 1.5rem;
        block-size: 1.5rem;
        padding: 0;
        border: 0;
        border-radius: var(--radius-sm);
        background: transparent;
        color: var(--color-text-tertiary);
        cursor: pointer;
      }
      .cp__thRemove:hover {
        color: var(--color-error);
        background: var(--color-surface-muted);
      }
      .cp__thRemove:focus-visible {
        outline: 2px solid var(--focus-ring-color);
        outline-offset: 1px;
      }
      .cp__band {
        display: inline-flex;
        align-items: center;
        gap: var(--space-2);
        white-space: nowrap;
      }
      /* One box per figure with its unit INSIDE, as every other figure field here
         (figure-field.component.ts): the shell owns edge, hover and focus ring; the input
         inside is bare. The whole box is a label, so a click on the unit still lands. */
      .cp__cell {
        display: inline-flex;
        align-items: center;
        gap: var(--space-2);
        min-block-size: var(--size-field);
        padding-inline: var(--space-3);
        border: 1px solid var(--color-border-default);
        border-radius: var(--radius-field);
        background: var(--color-surface-elevated);
        white-space: nowrap;
        cursor: text;
        transition:
          border-color var(--motion-duration-base) var(--motion-easing-standard),
          box-shadow var(--motion-duration-base) var(--motion-easing-standard);
      }
      .cp__cell:hover {
        border-color: var(--color-border-strong);
      }
      .cp__cell:focus-within {
        border-color: var(--color-brand-primary);
        box-shadow: var(--focus-halo);
      }
      .cp__num {
        inline-size: 3rem;
        min-inline-size: 0;
        margin: 0;
        padding: 0;
        border: 0;
        background: none;
        color: var(--color-text-primary);
        font: inherit;
        font-size: var(--text-sm);
        font-weight: var(--font-weight-semibold);
        font-variant-numeric: tabular-nums;
        text-align: start;
        caret-color: var(--color-brand-primary);
        /* Replaced, not removed: the ring is on the shell. */
        outline: none;
      }
      .cp__num::placeholder {
        color: var(--color-text-secondary);
        font-weight: var(--font-weight-regular);
        opacity: 1;
      }
      /* Room for "and above" on the open band. */
      .cp__num--edge {
        inline-size: 4.75rem;
      }
      .cp__to,
      .cp__unit {
        font-size: var(--text-xs);
        color: var(--color-text-secondary);
      }
      .cp__unit {
        flex: none;
        font-weight: var(--font-weight-semibold);
      }
      .cp__end {
        inline-size: 1%;
        text-align: end;
      }
      /* Remove is quiet until it is pointed at: a red bin on every row shouted over the
         figures it sits beside. */
      .cp__icon {
        min-block-size: 2.75rem;
        min-inline-size: 2.75rem;
        color: var(--color-text-tertiary);
      }
      .cp__icon:hover,
      .cp__icon:focus-visible {
        color: var(--color-error);
        background: var(--color-error-bg);
      }
      .cp__issueRow td {
        padding-block: 0 var(--space-2);
      }
      .cp__issue {
        margin: 0;
        font-size: var(--text-xs);
        color: var(--color-error);
      }
      .cp__issue--item {
        flex-basis: 100%;
      }
      .cp__actions {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: var(--space-2);
        margin-block-start: var(--space-3);
      }
      /* Token-styled: ng-zorro's dashed button keeps a white ground in dark mode. */
      .cp__addBand {
        display: inline-flex;
        align-items: center;
        gap: var(--space-2);
        min-block-size: 2.75rem;
        padding-inline: var(--space-4);
        border: 1px dashed var(--color-border-strong);
        border-radius: var(--radius-md);
        background: transparent;
        color: var(--color-text-primary);
        font: inherit;
        font-size: var(--text-sm);
        cursor: pointer;
        transition: border-color var(--motion-duration-base) var(--motion-easing-standard);
      }
      .cp__addBand:hover {
        border-color: var(--color-brand-primary);
        color: var(--color-text-link);
      }
      .cp__addBand:focus-visible {
        outline: 2px solid var(--focus-ring-color);
        outline-offset: 1px;
      }
      .cp__chip {
        color: var(--color-text-link);
      }
      /* ── Rules by car ───────────────────────────────────────────────────────────────────
         One ledger, not a stack of boxes. Geometry is two numbers: --pad (the ledger's own
         inset) and --indent (one step of the tree). A row at depth --d starts its text at
         --pad + --d steps; a guide line at level --k runs under the first letters of the
         car at that level, so a rule is read as belonging to the car above it. */
      .cp__ex {
        margin-block-start: var(--space-6);
        padding-block-start: var(--space-5);
        border-block-start: 1px solid var(--color-border-default);
      }
      .cp__titleRow {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: var(--space-3);
      }
      .cpt__all {
        min-block-size: 2.25rem;
        padding-inline: var(--space-2);
        border: 0;
        border-radius: var(--radius-sm);
        background: transparent;
        color: var(--color-text-link);
        font: inherit;
        font-size: var(--text-sm);
        cursor: pointer;
      }
      .cpt__all:hover {
        background: var(--color-surface-row-hover);
      }
      .cpt__all:focus-visible {
        outline: 2px solid var(--focus-ring-color);
        outline-offset: 1px;
      }
      .cp__title {
        margin: 0;
        font-size: var(--text-sm);
        font-weight: var(--font-weight-semibold);
        color: var(--color-text-primary);
      }
      .cp__hint {
        margin: var(--space-1) 0 0;
        font-size: var(--text-xs);
        line-height: var(--line-height-base);
        color: var(--color-text-secondary);
        max-inline-size: 65ch;
      }
      .cpt {
        --pad: var(--space-3);
        --indent: var(--space-5);
        list-style: none;
        margin: var(--space-4) 0 0;
        padding: 0;
      }
      .cpt__empty {
        margin: var(--space-4) 0 0;
        font-size: var(--text-sm);
        color: var(--color-text-secondary);
      }

      /* The heading row: the band table's own column names, over the rules' figures. */
      .cpt__cols {
        display: flex;
        align-items: center;
        border-block-end: 1px solid var(--color-border-strong);
      }
      .cpt__cols .cpl {
        padding-block: var(--space-2);
      }
      .cpt__cols .cpl > * {
        font-size: var(--text-xs);
        font-weight: var(--font-weight-semibold);
        color: var(--color-text-secondary);
        white-space: nowrap;
      }
      .cpt__cols .cpl__when {
        padding-inline-start: calc(var(--pad) + var(--indent));
      }

      /* A car: a category (and every car) is a band across the ledger; a brand or a model
         under it is a plain heading on the guide, never a box in a box. */
      .cpt__node {
        --d: 0;
      }
      .cpt__node--top {
        margin-block-start: var(--space-2);
      }
      .cpt__cols + .cpt__node {
        margin-block-start: 0;
      }
      .cpt__head {
        position: relative;
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 0 var(--space-2);
        min-block-size: 2.75rem;
        padding-inline: calc(var(--pad) + var(--d) * var(--indent)) var(--space-1);
      }
      .cpt__node--top > .cpt__head {
        border-radius: var(--radius-sm);
        background: var(--color-surface-muted);
      }
      /* A brand or model heading: a hairline from its own indent, as its rules have. */
      .cpt__node:not(.cpt__node--top) > .cpt__head::before {
        content: '';
        position: absolute;
        inset-block-start: 0;
        inset-inline: calc(var(--pad) + var(--d) * var(--indent)) 0;
        border-block-start: 1px solid var(--color-border-default);
      }
      /* The accordion head: chevron + name + (folded) its count, one target. */
      .cpt__toggle {
        flex: 1 1 auto;
        display: inline-flex;
        align-items: center;
        gap: var(--space-2);
        min-inline-size: 0;
        min-block-size: 2.75rem;
        margin: 0;
        padding: 0;
        border: 0;
        border-radius: var(--radius-sm);
        background: transparent;
        color: inherit;
        font: inherit;
        text-align: start;
        cursor: pointer;
      }
      .cpt__toggle:focus-visible {
        outline: 2px solid var(--focus-ring-color);
        outline-offset: 2px;
      }
      .cpt__chev {
        flex: none;
        font-size: var(--text-xs);
        color: var(--color-text-secondary);
        transition:
          transform var(--motion-duration-base) var(--motion-easing-standard),
          color var(--motion-duration-base) var(--motion-easing-standard);
      }
      .cpt__toggle:hover .cpt__chev {
        color: var(--color-text-primary);
      }
      /* Folded, the chevron points along the line (inline-end): right in LTR, left in RTL. */
      .cpt__chev--closed {
        transform: rotate(-90deg);
      }
      :host-context([dir='rtl']) .cpt__chev--closed {
        transform: rotate(90deg);
      }
      .cpt__count {
        font-size: var(--text-xs);
        color: var(--color-text-secondary);
        font-variant-numeric: tabular-nums;
      }
      .cpt__bad {
        padding: var(--space-0-5) var(--space-2);
        border-radius: var(--radius-pill);
        background: var(--color-error-bg);
        color: var(--color-error);
        font-size: var(--text-xs);
        font-weight: var(--font-weight-semibold);
      }
      .cpt__name {
        font-size: var(--text-sm);
        font-weight: var(--font-weight-semibold);
        color: var(--color-text-primary);
      }
      .cpt__tag {
        font-size: var(--text-xs);
        color: var(--color-text-tertiary);
      }
      .cpt__add {
        margin-inline-start: auto;
        display: inline-flex;
        align-items: center;
        gap: var(--space-1);
        min-block-size: 2.75rem;
        padding-inline: var(--space-2);
        border: 0;
        border-radius: var(--radius-sm);
        background: transparent;
        color: var(--color-text-secondary);
        font: inherit;
        font-size: var(--text-sm);
        cursor: pointer;
        transition:
          color var(--motion-duration-base) var(--motion-easing-standard),
          background-color var(--motion-duration-base) var(--motion-easing-standard);
      }
      /* Quiet until the operator reaches for it: seven link-blue adds were the loudest thing
         on the card. */
      .cpt__add:hover,
      .cpt__add:focus-visible {
        color: var(--color-text-link);
        background: var(--color-surface-row-hover);
      }
      .cpt__add:focus-visible {
        outline: 2px solid var(--focus-ring-color);
        outline-offset: -2px;
      }
      .cpt__guide {
        position: absolute;
        inset-block: 0;
        inset-inline-start: calc(var(--pad) + var(--k) * var(--indent) + var(--space-2));
        border-inline-start: 1px solid var(--color-border-strong);
        pointer-events: none;
      }

      /* A rule: one row, its figures in the heading row's columns at any depth (only its
         first cell steps in), a hairline from its own indent. */
      .cp__list {
        list-style: none;
        margin: 0;
        padding: 0;
      }
      .cp__item {
        position: relative;
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        border-radius: var(--radius-sm);
        transition: background-color var(--motion-duration-fast) var(--motion-easing-standard);
      }
      .cp__item::before {
        content: '';
        position: absolute;
        inset-block-start: 0;
        inset-inline: calc(var(--pad) + (var(--d) + 1) * var(--indent)) 0;
        border-block-start: 1px solid var(--color-border-default);
      }
      .cp__item:first-child::before,
      .cp__item--open::before,
      .cp__item--open + .cp__item::before {
        display: none;
      }
      .cp__item:not(.cp__item--open):hover {
        background: var(--color-surface-row-hover);
      }
      .cpl {
        flex: 1 1 0;
        display: grid;
        grid-template-columns:
          minmax(10.75rem, 1fr) minmax(7rem, 1fr) repeat(var(--cpl-n, 1), minmax(5.5rem, 1fr))
          1.25rem;
        align-items: center;
        column-gap: var(--space-3);
        min-inline-size: 0;
        padding-block: var(--space-2);
      }
      /* The row is the button that opens it: bare, the row's hover is its hover. */
      .cpl--row {
        min-block-size: 2.75rem;
        margin: 0;
        padding-inline: 0 var(--space-2);
        border: 0;
        border-radius: var(--radius-sm);
        background: transparent;
        color: inherit;
        font: inherit;
        text-align: start;
        cursor: pointer;
      }
      .cpl--row:focus-visible {
        outline: 2px solid var(--focus-ring-color);
        outline-offset: -2px;
      }
      .cpl__when {
        display: inline-flex;
        flex-wrap: nowrap;
        align-items: center;
        gap: var(--space-1) var(--space-2);
        min-inline-size: 0;
        padding-inline-start: calc(var(--pad) + (var(--d) + 1) * var(--indent));
      }
      .cpl__any {
        font-size: var(--text-sm);
        color: var(--color-text-tertiary);
      }
      .cpl__down {
        min-inline-size: 0;
        font-size: var(--text-sm);
        color: var(--color-text-secondary);
        font-variant-numeric: tabular-nums;
      }
      .cpl__fuel {
        flex: none;
        padding: var(--space-0-5) var(--space-2);
        border-radius: var(--radius-pill);
        background: var(--color-surface-muted);
        color: var(--color-text-primary);
        font-size: var(--text-xs);
        font-weight: var(--font-weight-semibold);
        white-space: nowrap;
      }
      .cpl__fuel--ev {
        background: var(--color-success-bg);
        color: var(--color-success);
      }
      .cpl__cell {
        font-size: var(--text-sm);
        font-weight: var(--font-weight-semibold);
        color: var(--color-text-primary);
        font-variant-numeric: tabular-nums;
        white-space: nowrap;
      }
      /* Left to the band: a quiet dash keeps the eye on what the rule changes. */
      .cpl__cell--blank::before {
        content: '—';
        font-weight: var(--font-weight-regular);
        color: var(--color-text-tertiary);
      }
      .cpl__pen {
        justify-self: end;
        color: var(--color-text-tertiary);
        opacity: 0;
        transition:
          opacity var(--motion-duration-base) var(--motion-easing-standard),
          color var(--motion-duration-base) var(--motion-easing-standard);
      }
      .cpl--row:hover .cpl__pen,
      .cpl--row:focus-visible .cpl__pen {
        opacity: 1;
        color: var(--color-text-link);
      }
      /* One width on every row and on the heading row, so the columns before it agree. */
      .cp__itemActions {
        flex: none;
        display: inline-flex;
        align-items: center;
        justify-content: flex-end;
        inline-size: 2.75rem;
      }
      .cp__issue--item {
        flex-basis: 100%;
        padding-inline-start: calc(var(--pad) + (var(--d) + 1) * var(--indent));
        padding-block-end: var(--space-2);
      }

      /* The open rule: the row opens in place into a small form on the same guide. */
      .cp__item--open {
        padding-block: var(--space-2);
      }
      .cpx {
        flex: 1 1 100%;
        display: flex;
        flex-direction: column;
        gap: var(--space-4);
        min-inline-size: 0;
        margin-inline-start: calc(var(--pad) + var(--d) * var(--indent) + var(--space-4));
        padding: var(--space-4) var(--space-5);
        border: 1px solid var(--color-border-focus);
        border-radius: var(--radius-md);
        background: var(--color-surface-default);
        animation: cpx-open var(--motion-duration-base) var(--motion-easing-standard);
      }
      @keyframes cpx-open {
        from {
          opacity: 0;
          transform: translateY(calc(var(--space-1) * -1));
        }
      }
      .cpx__summary {
        margin: 0;
        font-size: var(--text-sm);
        font-weight: var(--font-weight-semibold);
        color: var(--color-text-primary);
        font-variant-numeric: tabular-nums;
      }
      /* Legends in one column, controls in the next: the form reads down its left edge. */
      .cpx__form {
        display: grid;
        grid-template-columns: max-content minmax(0, 1fr);
        align-items: center;
        gap: var(--space-3) var(--space-6);
      }
      .cpx__legend {
        font-size: var(--text-xs);
        font-weight: var(--font-weight-semibold);
        color: var(--color-text-secondary);
      }
      .cpx__legend--top {
        align-self: start;
        padding-block-start: var(--space-1);
      }
      .cpx__ctl {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: var(--space-3);
        min-inline-size: 0;
      }
      /* A grid, not a wrapping column: a column flexbox that wraps stretched the figure rows
         to the form's height. */
      .cpx__ctl--stack {
        display: grid;
        gap: var(--space-2);
      }
      .cpx__ctl--stack .cp__hint {
        margin: 0;
      }
      .cpx__segs {
        display: inline-flex;
        flex-wrap: wrap;
        gap: var(--space-1-5);
      }
      /* Token-styled toggles (a default nz-button stays white in dark mode); a pressed one is
         filled, so "which" is seen before it is read. */
      .cpx__seg {
        min-block-size: 2.25rem;
        padding-inline: var(--space-3);
        border: 1px solid var(--color-border-default);
        border-radius: var(--radius-pill);
        background: var(--color-surface-default);
        color: var(--color-text-primary);
        font: inherit;
        font-size: var(--text-sm);
        font-variant-numeric: tabular-nums;
        white-space: nowrap;
        cursor: pointer;
        transition:
          background-color var(--motion-duration-fast) var(--motion-easing-standard),
          border-color var(--motion-duration-fast) var(--motion-easing-standard);
      }
      .cpx__seg:hover {
        border-color: var(--color-border-strong);
        background: var(--color-surface-row-hover);
      }
      .cpx__seg[aria-pressed='true'] {
        border-color: var(--color-brand-primary);
        background: var(--color-brand-primary);
        color: var(--color-text-on-brand);
      }
      .cpx__seg:focus-visible {
        outline: 2px solid var(--focus-ring-color);
        outline-offset: 1px;
      }
      .cpx__value {
        flex: 1 1 16rem;
        min-inline-size: 0;
        max-inline-size: 24rem;
      }
      .cpx__figs {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(8rem, 1fr));
        gap: var(--space-3);
      }
      .cpx__fig {
        display: flex;
        flex-direction: column;
        gap: var(--space-1);
      }
      .cpx__fig .cp__cell {
        display: flex;
      }
      .cpx__fig .cp__num {
        flex: 1 1 0;
      }
      .cpx__figLabel {
        font-size: var(--text-xs);
        color: var(--color-text-secondary);
      }
      .cpx__foot {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: var(--space-3);
        padding-block-start: var(--space-3);
        border-block-start: 1px solid var(--color-border-default);
      }
      .cpx__remove {
        display: inline-flex;
        align-items: center;
        gap: var(--space-2);
        min-block-size: 2.75rem;
        padding-inline: var(--space-2);
        border: 0;
        border-radius: var(--radius-sm);
        background: transparent;
        color: var(--color-text-secondary);
        font: inherit;
        font-size: var(--text-sm);
        cursor: pointer;
      }
      .cpx__remove:hover,
      .cpx__remove:focus-visible {
        color: var(--color-error);
        background: var(--color-error-bg);
      }
      .cpx__remove:focus-visible {
        outline: 2px solid var(--focus-ring-color);
        outline-offset: 1px;
      }

      /* Cars with no rule yet: one tray of "+ name" slots, dashed like "Add a band". */
      .cpt__tray {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: var(--space-2);
        margin-block-start: var(--space-4);
      }
      .cpt__trayLabel {
        margin-inline-end: var(--space-1);
        font-size: var(--text-xs);
        font-weight: var(--font-weight-semibold);
        color: var(--color-text-secondary);
      }
      .cpt__chip {
        display: inline-flex;
        align-items: center;
        gap: var(--space-1-5);
        min-block-size: 2.25rem;
        padding-inline: var(--space-3);
        border: 1px dashed var(--color-border-strong);
        border-radius: var(--radius-pill);
        background: transparent;
        color: var(--color-text-primary);
        font: inherit;
        font-size: var(--text-sm);
        cursor: pointer;
        transition:
          border-color var(--motion-duration-base) var(--motion-easing-standard),
          color var(--motion-duration-base) var(--motion-easing-standard);
      }
      .cpt__chip:hover {
        border-color: var(--color-brand-primary);
        color: var(--color-text-link);
      }
      .cpt__chip:focus-visible {
        outline: 2px solid var(--focus-ring-color);
        outline-offset: 1px;
      }

      @media (prefers-reduced-motion: reduce) {
        .cp__addBand,
        .cp__cell,
        .cp__item,
        .cpl__pen,
        .cpt__add,
        .cpt__chev,
        .cpt__chip,
        .cpx__seg {
          transition: none;
        }
        .cpx {
          animation: none;
        }
      }
      /* Touch: the pencil has no hover to wait for. */
      @media (hover: none) {
        .cpl__pen {
          opacity: 1;
        }
      }
      @media (max-width: 640px) {
        /* A phone: no heading row; each figure carries its own label, blanks drop out, and a
           step of the tree is narrower. */
        .cpt {
          --pad: var(--space-1);
          --indent: var(--space-3);
        }
        .cpt__cols {
          display: none;
        }
        .cpl {
          flex-basis: 100%;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          row-gap: var(--space-2);
          padding-inline-start: calc(var(--pad) + (var(--d) + 1) * var(--indent));
        }
        .cpl__when {
          flex-wrap: wrap;
          padding-inline-start: 0;
        }
        .cpl__when::before {
          content: attr(data-label);
          flex-basis: 100%;
          font-size: var(--text-xs);
          color: var(--color-text-secondary);
        }
        .cpl__down::before {
          content: attr(data-label);
          display: block;
          font-size: var(--text-xs);
          color: var(--color-text-secondary);
        }
        .cpl__pen,
        .cpl__cell--blank {
          display: none;
        }
        .cpl__cell::before {
          content: attr(data-label);
          display: block;
          font-size: var(--text-xs);
          font-weight: var(--font-weight-regular);
          color: var(--color-text-secondary);
        }
        .cp__itemActions {
          align-self: flex-start;
          inline-size: auto;
          margin-inline-start: auto;
        }
        .cpx {
          margin-inline-start: calc(var(--pad) + var(--d) * var(--indent) + var(--space-3));
          padding: var(--space-3);
        }
        .cpx__form {
          grid-template-columns: minmax(0, 1fr);
          gap: var(--space-2);
        }
        .cpx__legend:not(:first-child) {
          margin-block-start: var(--space-2);
        }
        .cpx__value {
          max-inline-size: none;
        }
        .cpx__seg,
        .cpt__chip {
          min-block-size: 2.75rem;
        }

        /* The band table: each band is a small block of labelled fields, never a sideways
           scroll. */
        .cp__table thead {
          display: none;
        }
        .cp__table,
        .cp__table tbody,
        .cp__table tr,
        .cp__table td {
          display: block;
        }
        .cp__table tr:not(.cp__issueRow) {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: var(--space-2) var(--space-3);
          padding-block: var(--space-3);
          border-block-end: 1px solid var(--color-border-default);
        }
        .cp__table td {
          padding: 0;
          border: 0;
        }
        .cp__table td[data-label]::before {
          content: attr(data-label);
          display: block;
          margin-block-end: var(--space-1);
          font-size: var(--text-xs);
          color: var(--color-text-secondary);
        }
        .cp__table td:first-child {
          grid-column: 1 / -1;
        }
        .cp__end {
          grid-column: 1 / -1;
          inline-size: auto;
        }
        .cp__cell,
        .cp__band {
          display: flex;
        }
        .cp__band .cp__cell {
          flex: 1 1 0;
          min-inline-size: 0;
        }
        .cp__num,
        .cp__num--edge {
          flex: 1 1 0;
          inline-size: auto;
        }
      }
      .cp__sr {
        position: absolute;
        inline-size: 1px;
        block-size: 1px;
        overflow: hidden;
        clip: rect(0 0 0 0);
        white-space: nowrap;
      }
    `,
  ],
})
export class CarPricingCardComponent {
  readonly pricing = input.required<CarPricing>();
  readonly categories = input<readonly CarListOption[]>([]);
  /** Each brand with the category it is filed under (`parent`). */
  readonly brands = input<readonly CarListOption[]>([]);
  /** Each model with its brand (`parent`), labelled "Toyota Corolla". */
  readonly models = input<readonly CarListOption[]>([]);
  /**
   * The program finances new cars only. A new car's age is never asked, so "Oldest car" is
   * not offered here (a figure already typed stays on screen, so it can be cleared).
   */
  readonly newCarsOnly = input(false);
  readonly pricingChange = output<CarPricing>();

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  protected readonly label = CAR_FIGURE_LABEL;
  protected readonly unit = CAR_FIGURE_UNIT;
  protected readonly addLabel = ADD_LABEL;
  protected readonly fuelLabel = CAR_FUEL_LABEL;
  protected readonly kinds: ReadonlyArray<{ kind: CarExceptionKind; label: string }> = [
    { kind: 'category', label: CAR_KIND_LABEL.category },
    { kind: 'brand', label: CAR_KIND_LABEL.brand },
    { kind: 'model', label: CAR_KIND_LABEL.model },
    { kind: 'all', label: CAR_KIND_LABEL.all },
  ];
  protected readonly fuels: ReadonlyArray<{ fuel: CarFuel | null; label: string }> = [
    { fuel: null, label: $localize`:@@carPricing.fuel.any:Any fuel` },
    { fuel: 'gas', label: CAR_FUEL_LABEL.gas },
    { fuel: 'electric', label: CAR_FUEL_LABEL.electric },
  ];

  protected readonly needsValue = needsValue;
  protected readonly downPaymentLabel = $localize`:@@carPricing.col.downPayment:Down payment`;
  protected readonly fromLabel = $localize`:@@carPricing.aria.from:Down payment from`;
  protected readonly toLabel = $localize`:@@carPricing.aria.to:Down payment up to`;
  protected readonly andAbove = $localize`:@@carPricing.andAbove:and above`;
  protected readonly removeBandLabel = $localize`:@@carPricing.aria.removeBand:Remove this band`;
  protected readonly removeColumnLabel = $localize`:@@carPricing.aria.removeColumn:Remove the column`;
  protected readonly removeExceptionLabel = $localize`:@@carPricing.aria.removeException:Remove this exception`;
  protected readonly editLabel = $localize`:@@carPricing.ex.edit:Edit`;
  protected readonly anyDown = $localize`:@@carPricing.anyDown:Any`;
  protected readonly fuelHead = $localize`:@@carPricing.ex.fuel:Fuel`;
  protected readonly anyFuel = $localize`:@@carPricing.anyFuelShort:Any`;
  /** Prefix for this card's element ids: the product page and the bank form each hold one. */
  protected readonly uid = `cp${++nextId}`;
  private readonly pickBrand = $localize`:@@carPricing.pickBrand:Pick a brand`;
  private readonly pickCategory = $localize`:@@carPricing.pickCategory:Pick a category`;
  private readonly pickModel = $localize`:@@carPricing.pickModel:Pick a model`;

  /** Columns the operator added that nothing fills yet. */
  private readonly added = signal<ReadonlySet<CarFigure>>(new Set());
  protected readonly editing = signal<number | null>(null);
  /** The tree row the line being edited stays under until Done, so it does not jump away
   *  while its car is being picked. */
  private readonly editOrigin = signal<string | null>(null);
  /** Car categories (and every car) folded shut by the operator. */
  /** The cars the operator opened or closed; `null` until they touch one — then only the
   *  first car is open (and the holders of lines the tree cannot place). */
  private readonly opened = signal<ReadonlySet<string> | null>(null);
  /** Cars opened from the tray: their group shows though no rule sits on it yet. */
  private readonly shown = signal<ReadonlySet<string>>(new Set());

  /**
   * The tree: every car, then each category with the brands under it that carry a rule (or a
   * model that does), each with its models. A rule sits under the car it names; a brand or model
   * the lists do not know sits under "Other".
   */
  protected readonly tree = computed<TreeNode[]>(() => {
    const p = this.pricing();
    const brandOf = new Map(this.brands().map((b) => [b.value, b]));
    const modelOf = new Map(this.models().map((m) => [m.value, m]));
    const cats = this.categories();
    const catKeys = new Set(cats.map((c) => c.value));
    const editing = this.editing();
    const origin = this.editOrigin();
    const shown = this.shown();

    const placeOf = (ex: CarException, i: number): string => {
      if (editing === i && origin !== null) return origin;
      if (ex.kind === 'all') return 'all';
      if (ex.value === null || ex.value === '') return 'new';
      return `${ex.kind}:${ex.value}`;
    };
    const lines = new Map<string, TreeNode['lines']>();
    p.exceptions.forEach((ex, i) => {
      const at = placeOf(ex, i);
      lines.set(at, [...(lines.get(at) ?? []), { i, ex }]);
    });

    // Which brands and models have a row: those a rule (or a row being edited) sits on.
    const brandRows = new Set<string>();
    const modelRows = new Set<string>();
    for (const id of lines.keys()) {
      const [kind, value] = id.split(/:(.*)/s) as [string, string | undefined];
      if (value === undefined) continue;
      if (kind === 'model') {
        modelRows.add(value);
        const brand = modelOf.get(value)?.parent;
        if (brand) brandRows.add(brand);
      }
      if (kind === 'brand') brandRows.add(value);
    }
    const byLabel = (a: string, b: string, of: Map<string, CarListOption>): number =>
      (of.get(a)?.label ?? a).localeCompare(of.get(b)?.label ?? b);

    const out: TreeNode[] = [];
    const node = (n: Omit<TreeNode, 'lines'>): void => {
      out.push({ ...n, lines: lines.get(n.id) ?? [] });
    };
    const brandAndModels = (b: string, depth: 0 | 1): void => {
      node({
        id: `brand:${b}`,
        depth,
        kind: 'brand',
        value: b,
        label: brandOf.get(b)?.label ?? b,
        tag: CAR_KIND_LABEL.brand,
        canAddRule: true,
      });
      for (const m of [...modelRows]
        .filter((x) => modelOf.get(x)?.parent === b)
        .sort((x, y) => byLabel(x, y, modelOf))) {
        node({
          id: `model:${m}`,
          depth: depth === 0 ? 1 : 2,
          kind: 'model',
          value: m,
          label: modelOf.get(m)?.label ?? m,
          tag: CAR_KIND_LABEL.model,
          canAddRule: true,
        });
      }
    };

    // A car with nothing under it is left to the tray, unless the operator opened it there.
    if (lines.has('all') || shown.has('all')) {
      node({
        id: 'all',
        depth: 0,
        kind: 'all',
        value: null,
        label: CAR_KIND_LABEL.all,
        tag: null,
        canAddRule: true,
      });
    }
    for (const c of cats) {
      const brandsHere = [...brandRows]
        .filter((x) => brandOf.get(x)?.parent === c.value)
        .sort((x, y) => byLabel(x, y, brandOf));
      const id = `category:${c.value}`;
      if (!lines.has(id) && brandsHere.length === 0 && !shown.has(id)) continue;
      node({
        id,
        depth: 0,
        kind: 'category',
        value: c.value,
        label: c.label,
        // Every top-level group but "Every car" is a category; saying so on each was noise.
        tag: null,
        canAddRule: true,
      });
      for (const b of brandsHere) brandAndModels(b, 1);
    }
    // A brand filed under no known category, or one the list does not hold; a model whose brand
    // the list does not hold.
    const strayBrands = [...brandRows].filter((b) => !catKeys.has(brandOf.get(b)?.parent ?? ''));
    const strayModels = [...modelRows].filter((m) => !brandOf.has(modelOf.get(m)?.parent ?? ''));
    if (strayBrands.length > 0 || strayModels.length > 0) {
      node({
        id: 'other',
        depth: 0,
        kind: 'other',
        value: null,
        label: this.otherLabel,
        tag: null,
        canAddRule: false,
      });
      for (const b of strayBrands) brandAndModels(b, 1);
      for (const m of strayModels) {
        node({
          id: `model:${m}`,
          depth: 1,
          kind: 'model',
          value: m,
          label: modelOf.get(m)?.label ?? m,
          tag: CAR_KIND_LABEL.model,
          canAddRule: true,
        });
      }
    }
    if (lines.has('new')) {
      node({
        id: 'new',
        depth: 0,
        kind: 'new',
        value: null,
        label: this.newLabel,
        tag: null,
        canAddRule: false,
      });
    }
    return out;
  });

  /** Each top-level car (every car, a category) with how many rules sit anywhere under it and
   *  whether one of them has a problem — what its folded head says. */
  protected readonly groups = computed(() => {
    const out: Array<{ id: string; count: number; bad: boolean }> = [];
    const issues = new Set(
      this.issues()
        .filter((x) => x.where === 'exception')
        .map((x) => x.index),
    );
    for (const n of this.tree()) {
      if (n.depth === 0) out.push({ id: n.id, count: 0, bad: false });
      const g = out[out.length - 1];
      if (g === undefined) continue;
      g.count += n.lines.length;
      g.bad ||= n.lines.some((l) => issues.has(l.i));
    }
    return out;
  });

  /** Which cars are open now: the operator's choice, or by default the first one only. */
  private readonly openNow = computed<ReadonlySet<string>>(() => {
    const chosen = this.opened();
    if (chosen !== null) return chosen;
    const first = this.groups()[0]?.id;
    return new Set([...(first === undefined ? [] : [first]), 'new', 'other']);
  });

  /** The tree as shown: a folded category keeps its head, its brands and models drop out. */
  protected readonly rows = computed<TreeNode[]>(() => {
    const open = this.openNow();
    let hide = false;
    return this.tree().filter((n) => {
      if (n.depth === 0) {
        hide = !open.has(n.id);
        return true;
      }
      return !hide;
    });
  });

  protected readonly allCollapsed = computed(() => {
    const open = this.openNow();
    return this.groups().every((g) => !open.has(g.id));
  });

  /** Folded top-level cars. Only every car and a category fold — a brand or a model never. */
  private readonly folded = computed<ReadonlySet<string>>(() => {
    const open = this.openNow();
    return new Set(
      this.groups()
        .map((g) => g.id)
        .filter((id) => !open.has(id)),
    );
  });

  protected isCollapsed(id: string): boolean {
    return this.folded().has(id);
  }

  private setOpen(id: string, open: boolean): void {
    const next = new Set(this.openNow());
    if (open) next.add(id);
    else next.delete(id);
    this.opened.set(next);
  }

  protected groupOf(id: string): { count: number; bad: boolean } | undefined {
    return this.groups().find((g) => g.id === id);
  }

  /** Folding a category closes a rule open inside it (its edits are already kept). */
  protected toggle(id: string): void {
    const folding = this.openNow().has(id);
    if (folding && this.editing() !== null && this.groupOfLine(this.editing()!) === id) {
      this.editing.set(null);
      this.editOrigin.set(null);
    }
    this.setOpen(id, !folding);
  }

  protected toggleAll(): void {
    if (this.allCollapsed()) {
      this.opened.set(new Set(this.groups().map((g) => g.id)));
      return;
    }
    this.editing.set(null);
    this.editOrigin.set(null);
    this.opened.set(new Set());
  }

  /** The top-level car a line sits under in the tree. */
  private groupOfLine(i: number): string | null {
    let top: string | null = null;
    for (const n of this.tree()) {
      if (n.depth === 0) top = n.id;
      if (n.lines.some((l) => l.i === i)) return top;
    }
    return null;
  }

  /** Unfolds the top-level car a tree row sits under, so a rule added there is seen. */
  private unfoldFor(nodeId: string): void {
    let top: string | null = null;
    for (const n of this.tree()) {
      if (n.depth === 0) top = n.id;
      if (n.id === nodeId) break;
    }
    if (top !== null && !this.openNow().has(top)) this.setOpen(top, true);
  }

  /** The cars the ledger leaves out (no rule yet), in list order, every car first. */
  protected readonly tray = computed<Array<{ id: string; label: string }>>(() => {
    const inTree = new Set(this.tree().map((n) => n.id));
    return [
      { id: 'all', label: CAR_KIND_LABEL.all },
      ...this.categories().map((c) => ({ id: `category:${c.value}`, label: c.label })),
    ].filter((t) => !inTree.has(t.id));
  });

  protected readonly columns = computed<CarFigure[]>(() => {
    const p = this.pricing();
    const added = this.added();
    return CAR_FIGURES.filter(
      (f) =>
        f === 'rate' ||
        added.has(f) ||
        p.rows.some((r) => (r[f] ?? '') !== '') ||
        p.exceptions.some((e) => (e.figures[f] ?? '') !== ''),
    );
  });
  protected readonly addable = computed(() =>
    CAR_FIGURES.filter((f) => !this.columns().includes(f) && this.offered(f)),
  );

  /** A figure this program can use: "Oldest car" means nothing on a new-cars-only program. */
  private offered(f: CarFigure): boolean {
    return !(f === 'oldestCar' && this.newCarsOnly());
  }

  /** The figures a rule's editor lists: the ones offered, plus any this rule already holds. */
  protected editorFigures(held: Partial<Record<CarFigure, string>>): CarFigure[] {
    return CAR_FIGURES.filter((f) => this.offered(f) || (held[f] ?? '') !== '');
  }

  private readonly issues = computed(() => carPricingIssues(this.pricing()));

  protected bandIssue(i: number): string | null {
    return this.issues().find((x) => x.where === 'band' && x.index === i)?.message ?? null;
  }

  /** A line's problem. On the line being edited, "not finished yet" waits for Done: a red
   *  "Pick the brand." the moment the editor opens scolds before anything was done. */
  protected exceptionIssue(i: number): string | null {
    const issue = this.issues().find((x) => x.where === 'exception' && x.index === i);
    if (!issue || (issue.unfinished && this.editing() === i)) return null;
    return issue.message;
  }

  protected bandText(band: CarBand): string {
    return carBandText(band);
  }

  protected lineText(ex: CarException): string {
    return carLineText(ex, this.pricing().bands);
  }

  /** A rule's row is its Edit button: "Edit: Electric · all bands → Rate 0%". */
  protected editLineAria(ex: CarException): string {
    return $localize`:@@carPricing.ex.editAria:Edit: ${this.lineText(ex)}:RULE:`;
  }

  /** Word joiners round each dash, so "30–50%" wraps whole, only after a comma. */
  protected downText(ex: CarException): string {
    return carDownText(ex, this.pricing().bands).replace(/–/g, '\u2060–\u2060');
  }

  /** The open editor's heading: the whole rule, car included, kept in step with every click. */
  protected summary(ex: CarException): string {
    return carExceptionSentence(ex, this.pricing().bands, (e) => this.carName(e));
  }

  private carName(ex: CarException): string {
    const list =
      ex.kind === 'category'
        ? this.categories()
        : ex.kind === 'brand'
          ? this.brands()
          : this.models();
    return list.find((o) => o.value === ex.value)?.label ?? ex.value ?? '…';
  }

  protected guides(depth: number): readonly number[] {
    return GUIDES[depth] ?? [];
  }

  protected bandOn(ex: CarException, b: number): boolean {
    return ex.bands !== 'all' && ex.bands.includes(b);
  }

  /** A rule's figure with its unit; blank when the rule leaves it to the band. */
  protected figureValue(f: CarFigure, value: string): string {
    return value === '' ? '' : carFigureValue(f, value);
  }

  protected readonly otherLabel = $localize`:@@carPricing.tree.other:Other cars`;
  protected readonly newLabel = $localize`:@@carPricing.tree.new:New rule`;

  protected addRuleAria(name: string): string {
    return $localize`:@@carPricing.tree.ruleAria:Add rule for ${name}:NAME:`;
  }

  /** The car the open rule was added under, when it is a category or a brand: the rule is for
   *  all of it, or for one brand / model inside it. */
  private readonly scopeOrigin = computed<{
    kind: 'category' | 'brand';
    value: string;
    child: 'brand' | 'model';
  } | null>(() => {
    const origin = this.editOrigin() ?? '';
    const [kind, value] = origin.split(/:(.*)/s) as [string, string | undefined];
    if (value === undefined) return null;
    if (kind === 'category') return { kind, value, child: 'brand' };
    if (kind === 'brand') return { kind, value, child: 'model' };
    return null;
  });

  /** "All European cars", "All Mercedes-Benz cars". */
  protected readonly scopeAllLabel = computed(() => {
    const name = this.tree().find((n) => n.id === this.editOrigin())?.label ?? '';
    return $localize`:@@carPricing.ex.allOf:All ${name}:NAME: cars`;
  });

  protected readonly scopeOneLabel = computed(() =>
    this.scopeOrigin()?.child === 'model'
      ? $localize`:@@carPricing.ex.oneModel:One model`
      : $localize`:@@carPricing.ex.oneBrand:One brand`,
  );

  protected isOne(ex: CarException): boolean {
    return ex.kind === this.scopeOrigin()?.child;
  }

  /** The list a line picks from: a brand from the category it was added under, a model from its
   *  brand; anything else from the whole list. */
  protected pickOptions(ex: CarException): readonly CarListOption[] {
    const origin = this.editOrigin() ?? '';
    if (ex.kind === 'category') return this.categories();
    if (ex.kind === 'brand') {
      const under = origin.startsWith('category:') ? origin.slice('category:'.length) : null;
      return under === null ? this.brands() : this.brands().filter((b) => b.parent === under);
    }
    if (ex.kind === 'model') {
      const brand = origin.startsWith('brand:')
        ? origin.slice('brand:'.length)
        : origin.startsWith('model:')
          ? (this.models().find((m) => m.value === origin.slice('model:'.length))?.parent ?? null)
          : null;
      return brand === null ? this.models() : this.models().filter((m) => m.parent === brand);
    }
    return [];
  }

  /**
   * How much of "which cars" the open editor asks. Under a category or a brand: "All European
   * cars" or "One brand" (then which, from that category's brands) — 'scope'. Under every car or
   * a model the row already names the car: nothing is asked ('none'). A line the tree cannot
   * place ("New rule", "Other cars") gets the whole chooser ('full').
   */
  protected carPick(ex: CarException): 'none' | 'scope' | 'full' {
    const origin = this.editOrigin();
    if (origin === null || origin === 'new' || origin === 'other') return 'full';
    if (origin === 'all') return ex.kind === 'all' ? 'none' : 'full';
    if (origin.startsWith('model:')) return origin === `model:${ex.value}` ? 'none' : 'full';
    const o = this.scopeOrigin();
    if (o === null) return 'full';
    return (ex.kind === o.kind && ex.value === o.value) || ex.kind === o.child ? 'scope' : 'full';
  }

  /** "All European cars" makes the rule the category's own; "One brand" opens the picker. */
  protected setScope(i: number, one: boolean): void {
    const o = this.scopeOrigin();
    const ex = this.pricing().exceptions[i];
    if (o === null || ex === undefined) return;
    if (one) {
      if (ex.kind === o.child) return;
      this.patchException(i, { kind: o.child, value: null });
      this.focusAfterRender('.cp__item--open .cpx__value input');
    } else {
      this.patchException(i, { kind: o.kind, value: o.value });
    }
  }

  protected pickText(ex: CarException): string {
    return ex.kind === 'model'
      ? this.pickModel
      : ex.kind === 'brand'
        ? this.pickBrand
        : this.pickCategory;
  }

  // ── Edits ──────────────────────────────────────────────────────────────────────────────────

  private emit(next: CarPricing): void {
    this.pricingChange.emit(next);
  }

  protected setBand(i: number, edge: 'from' | 'to', raw: string): void {
    const value = raw.trim();
    const bands = this.pricing().bands.map((b, j) =>
      j === i ? { ...b, [edge]: edge === 'to' && value === '' ? null : value } : b,
    );
    this.emit({ ...this.pricing(), bands });
  }

  protected setRow(i: number, f: CarFigure, raw: string): void {
    const p = this.pricing();
    const rows = p.bands.map((_, j) => {
      const row = { ...(p.rows[j] ?? {}) };
      if (j === i) {
        if (raw.trim() === '') delete row[f];
        else row[f] = raw.trim();
      }
      return row;
    });
    this.emit({ ...p, rows });
  }

  protected addBand(): void {
    const p = this.pricing();
    const last = p.bands[p.bands.length - 1];
    const from = last?.to ?? '';
    this.emit({ ...p, bands: [...p.bands, { from, to: null }], rows: [...p.rows, {}] });
  }

  /** Removing a band takes it out of every exception's list, and renumbers the rest. */
  protected removeBand(i: number): void {
    const p = this.pricing();
    const exceptions = p.exceptions.map((ex) =>
      ex.bands === 'all'
        ? ex
        : { ...ex, bands: ex.bands.filter((b) => b !== i).map((b) => (b > i ? b - 1 : b)) },
    );
    this.emit({
      bands: p.bands.filter((_, j) => j !== i),
      rows: p.rows.filter((_, j) => j !== i),
      exceptions,
    });
  }

  protected addColumn(f: CarFigure): void {
    this.added.update((s) => new Set([...s, f]));
  }

  /** The × on a heading clears that figure from every row and every exception. */
  protected removeColumn(f: CarFigure): void {
    const p = this.pricing();
    this.added.update((s) => new Set([...s].filter((x) => x !== f)));
    const strip = <T extends Partial<Record<CarFigure, string>>>(o: T): T => {
      const copy = { ...o };
      delete copy[f];
      return copy;
    };
    this.emit({
      ...p,
      rows: p.rows.map(strip),
      exceptions: p.exceptions.map((ex) => ({ ...ex, figures: strip(ex.figures) })),
    });
  }

  private patchException(i: number, patch: Partial<CarException>): void {
    const p = this.pricing();
    this.emit({
      ...p,
      exceptions: p.exceptions.map((ex, j) => (j === i ? { ...ex, ...patch } : ex)),
    });
  }

  /** A new line, open, under the row it was added from. */
  private addLine(line: CarException, origin: string): void {
    const p = this.pricing();
    this.emit({ ...p, exceptions: [...p.exceptions, line] });
    this.editing.set(p.exceptions.length);
    this.editOrigin.set(origin);
    this.focusEditor();
  }

  /** "Add rule" on a car: a line for all of it, open (every car starts on electric — any fuel
   *  there is the band row itself). The editor offers one brand / model inside it instead. */
  protected addRule(node: TreeNode): void {
    if (node.kind === 'other' || node.kind === 'new') return;
    this.unfoldFor(node.id);
    this.addLine(
      {
        kind: node.kind,
        value: node.value,
        fuel: node.kind === 'all' ? 'electric' : null,
        bands: 'all',
        figures: {},
      },
      node.id,
    );
  }

  /** A tray chip IS "Add rule" for a car not in the ledger yet: its group joins and the rule
   *  opens under it. */
  protected addFromTray(id: string): void {
    this.shown.update((s) => new Set([...s, id]));
    this.setOpen(id, true);
    const value = id.startsWith('category:') ? id.slice('category:'.length) : null;
    this.addLine(
      {
        kind: value === null ? 'all' : 'category',
        value,
        fuel: value === null ? 'electric' : null,
        bands: 'all',
        figures: {},
      },
      id,
    );
  }

  /** Escape closes the editor, unless it is closing a picker's list. */
  protected editorKey(e: KeyboardEvent): void {
    if (e.key !== 'Escape') return;
    if (e.target instanceof Element && e.target.closest('app-search-select')) return;
    e.preventDefault();
    this.done();
  }

  protected edit(i: number, nodeId: string): void {
    this.editing.set(i);
    this.editOrigin.set(nodeId);
    this.focusEditor();
  }

  /** Closes the editor and hands the keyboard back to the line's Edit, wherever it moved. */
  protected done(): void {
    const i = this.editing();
    this.editing.set(null);
    this.editOrigin.set(null);
    if (i !== null) this.focusAfterRender(`li[data-line="${i}"] .cpl--row`);
  }

  /** The open editor takes the keyboard: its car picker when it asks one, else the first figure. */
  private focusEditor(): void {
    this.focusAfterRender('.cp__item--open .cpx__value input', '.cp__item--open .cpx__fig input');
  }

  private focusAfterRender(...selectors: string[]): void {
    afterNextRender(
      () => {
        const root = this.host.nativeElement;
        for (const sel of selectors) {
          const el = root.querySelector<HTMLElement>(sel);
          if (el) {
            el.focus();
            return;
          }
        }
      },
      { injector: this.injector },
    );
  }

  protected removeException(i: number): void {
    const p = this.pricing();
    this.editing.set(null);
    this.editOrigin.set(null);
    this.emit({ ...p, exceptions: p.exceptions.filter((_, j) => j !== i) });
  }

  protected setKind(i: number, kind: CarExceptionKind): void {
    const current = this.pricing().exceptions[i];
    if (!current || current.kind === kind) return;
    this.patchException(i, { kind, value: null });
  }

  protected setFuel(i: number, fuel: CarFuel | null): void {
    this.patchException(i, { fuel });
  }

  protected setValue(i: number, value: string): void {
    this.patchException(i, { value: value === '' ? null : value });
  }

  protected pickAnyBand(i: number): void {
    this.patchException(i, { bands: 'all' });
  }

  /** A band chip: from "Any" it picks that band alone; otherwise it toggles. Every band picked
   *  is "Any" again. */
  protected pickBand(i: number, b: number): void {
    const ex = this.pricing().exceptions[i];
    if (!ex) return;
    const bands =
      ex.bands === 'all'
        ? [b]
        : ex.bands.includes(b)
          ? ex.bands.filter((x) => x !== b)
          : [...ex.bands, b].sort((x, y) => x - y);
    this.patchException(i, { bands: bands.length === this.pricing().bands.length ? 'all' : bands });
  }

  protected setFigure(i: number, f: CarFigure, raw: string): void {
    const ex = this.pricing().exceptions[i];
    if (!ex) return;
    const figures = { ...ex.figures };
    if (raw.trim() === '') delete figures[f];
    else figures[f] = raw.trim();
    this.patchException(i, { figures });
  }
}
