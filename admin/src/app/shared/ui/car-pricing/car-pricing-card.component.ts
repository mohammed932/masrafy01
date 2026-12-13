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
import { CloseOutline, DeleteOutline, PlusOutline } from '@ant-design/icons-angular/icons';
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
  /** "Category" / "Brand" / "Model" beside the name; `null` on every car and the holders. */
  tag: string | null;
  canAddRule: boolean;
  child: 'brand' | 'model' | null;
  lines: Array<{ i: number; ex: CarException }>;
}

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
 */
@Component({
  selector: 'app-car-pricing-card',
  standalone: true,
  imports: [NzButtonModule, NzIconModule, SearchSelectComponent],
  providers: [provideNzIconsPatch([PlusOutline, DeleteOutline, CloseOutline])],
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
                      nzDanger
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

      <div class="cp__ex">
        <h4 class="cp__title" i18n="@@carPricing.tree.title">Rules by car</h4>
        <p class="cp__hint" i18n="@@carPricing.tree.hint">
          If two rules fit the same car, the more specific one wins: Mercedes beats European, and
          Mercedes electric beats Mercedes. Cars with no rule use the table above.
        </p>

        <ul class="cpt">
          @for (node of tree(); track node.id) {
            <li
              class="cpt__node"
              [class.cpt__node--d1]="node.depth === 1"
              [class.cpt__node--d2]="node.depth === 2"
            >
              <div class="cpt__head">
                <span class="cpt__name">{{ node.label }}</span>
                @if (node.tag !== null) {
                  <span class="cpt__tag">{{ node.tag }}</span>
                }
                <span class="cpt__actions">
                  @if (node.canAddRule) {
                    <button
                      type="button"
                      class="cpt__add"
                      [attr.aria-label]="addRuleAria(node.label)"
                      (click)="addRule(node)"
                    >
                      <span nz-icon nzType="plus" nzTheme="outline" aria-hidden="true"></span>
                      <span i18n="@@carPricing.tree.rule">Rule</span>
                    </button>
                  }
                  @if (node.child === 'brand') {
                    <button
                      type="button"
                      class="cpt__add"
                      [attr.aria-label]="addBrandAria(node.label)"
                      (click)="addChild(node)"
                    >
                      <span nz-icon nzType="plus" nzTheme="outline" aria-hidden="true"></span>
                      <span i18n="@@carPricing.tree.brand">Brand</span>
                    </button>
                  }
                  @if (node.child === 'model') {
                    <button
                      type="button"
                      class="cpt__add"
                      [attr.aria-label]="addModelAria(node.label)"
                      (click)="addChild(node)"
                    >
                      <span nz-icon nzType="plus" nzTheme="outline" aria-hidden="true"></span>
                      <span i18n="@@carPricing.tree.model">Model</span>
                    </button>
                  }
                </span>
              </div>

              @if (node.lines.length > 0) {
                <ul class="cp__list cpt__lines">
                  @for (line of node.lines; track line.i) {
                    <li
                      class="cp__item"
                      [class.cp__item--open]="editing() === line.i"
                      [attr.data-line]="line.i"
                    >
                      @if (editing() === line.i) {
                        <div class="cpx">
                          <!-- Which cars: asked only as far as the tree row it opened from
                               leaves open (carPick). -->
                          @switch (carPick(line.ex)) {
                            @case ('full') {
                              <div class="cpx__line">
                                <span
                                  class="cpx__legend"
                                  [id]="'cpx-cars-' + line.i"
                                  i18n="@@carPricing.ex.cars"
                                  >Cars</span
                                >
                                <div
                                  class="cpx__kinds"
                                  role="group"
                                  [attr.aria-labelledby]="'cpx-cars-' + line.i"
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
                            @case ('value') {
                              <div class="cpx__line">
                                <span class="cpx__legend" aria-hidden="true">{{
                                  kindLabel[line.ex.kind]
                                }}</span>
                                <app-search-select
                                  class="cpx__value"
                                  [options]="pickOptions(line.ex)"
                                  [value]="line.ex.value ?? ''"
                                  [placeholder]="pickText(line.ex)"
                                  [ariaLabel]="pickText(line.ex)"
                                  (changed)="setValue(line.i, $event)"
                                />
                              </div>
                            }
                          }
                          <div class="cpx__line">
                            <span
                              class="cpx__legend"
                              [id]="'cpx-fuel-' + line.i"
                              i18n="@@carPricing.ex.fuel"
                              >Fuel</span
                            >
                            <div
                              class="cpx__kinds"
                              role="group"
                              [attr.aria-labelledby]="'cpx-fuel-' + line.i"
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
                          </div>
                          <div
                            class="cpx__bands"
                            role="group"
                            [attr.aria-labelledby]="'cpx-on-' + line.i"
                          >
                            <span
                              class="cpx__legend"
                              [id]="'cpx-on-' + line.i"
                              i18n="@@carPricing.ex.on"
                              >On</span
                            >
                            <label class="cpx__check">
                              <input
                                type="checkbox"
                                [checked]="line.ex.bands === 'all'"
                                (change)="setAll(line.i, $any($event.target).checked)"
                              />
                              <span i18n="@@carPricing.ex.allBands">All bands</span>
                            </label>
                            @if (line.ex.bands !== 'all') {
                              @for (band of pricing().bands; track $index; let b = $index) {
                                <label class="cpx__check">
                                  <input
                                    type="checkbox"
                                    [checked]="line.ex.bands.includes(b)"
                                    (change)="toggleBand(line.i, b, $any($event.target).checked)"
                                  />
                                  <span>{{ bandText(band) }}</span>
                                </label>
                              }
                            }
                          </div>

                          <div class="cpx__figs">
                            @for (f of figures; track f) {
                              <label class="cpx__fig">
                                <span class="cpx__figLabel">{{ label[f] }}</span>
                                <span class="cp__cell">
                                  <input
                                    class="cp__num"
                                    inputmode="decimal"
                                    [value]="line.ex.figures[f] ?? ''"
                                    (input)="setFigure(line.i, f, $any($event.target).value)"
                                  />
                                  <span class="cp__unit">{{ unit[f] }}</span>
                                </span>
                              </label>
                            }
                          </div>
                          <p class="cp__hint" i18n="@@carPricing.ex.blank">
                            Leave a figure empty to keep the band's.
                          </p>

                          <div class="cpx__done">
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
                        <span class="cp__sentence" dir="auto">{{ lineText(line.ex) }}</span>
                        <span class="cp__itemActions">
                          <button
                            nz-button
                            nzType="link"
                            type="button"
                            (click)="edit(line.i, node.id)"
                            i18n="@@carPricing.ex.edit"
                          >
                            Edit
                          </button>
                          <button
                            nz-button
                            nzType="text"
                            nzDanger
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
      </div>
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
      .cp__icon {
        min-block-size: 2.75rem;
        min-inline-size: 2.75rem;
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
      .cp__ex {
        margin-block-start: var(--space-6);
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
      .cp__list {
        list-style: none;
        margin: var(--space-3) 0 0;
        padding: 0;
        display: flex;
        flex-direction: column;
      }
      /* A rule is a ROW under its car — a hairline between rows, no box of its own: a card
         per line inside the section's card was a card in a card. The open editor is a form,
         so it alone keeps a frame. */
      .cp__item {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 0 var(--space-3);
        padding-inline: var(--space-3) 0;
        border-block-start: 1px solid var(--color-border-default);
        border-radius: 0;
      }
      .cp__item:first-child {
        border-block-start-color: transparent;
      }
      .cp__item:not(.cp__item--open):hover {
        background: var(--color-surface-row-hover);
      }
      .cp__item--open {
        margin-block: var(--space-2);
        padding: var(--space-4);
        border: 1px solid var(--color-border-focus);
        border-radius: var(--radius-md);
        background: var(--color-surface-default);
      }
      .cp__item--open + .cp__item {
        border-block-start-color: transparent;
      }
      .cp__sentence {
        font-size: var(--text-sm);
        color: var(--color-text-primary);
        min-inline-size: 0;
      }
      .cp__itemActions {
        display: inline-flex;
        align-items: center;
      }
      .cp__addEx {
        margin-block-start: var(--space-3);
      }
      .cpx {
        display: flex;
        flex-direction: column;
        gap: var(--space-4);
        inline-size: 100%;
      }
      .cpx__line {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: var(--space-3);
      }
      .cpx__kinds {
        display: inline-flex;
        flex-wrap: wrap;
        gap: var(--space-1);
      }
      /* Token-styled toggles: a default nz-button stays white in dark mode. */
      .cpx__seg {
        min-block-size: 2.75rem;
        padding-inline: var(--space-3);
        border: 1px solid var(--color-border-default);
        border-radius: var(--radius-md);
        background: var(--color-surface-default);
        color: var(--color-text-primary);
        font: inherit;
        font-size: var(--text-sm);
        cursor: pointer;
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
      }
      .cpx__bands {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: var(--space-2) var(--space-4);
      }
      .cpx__legend {
        font-size: var(--text-xs);
        font-weight: var(--font-weight-semibold);
        color: var(--color-text-secondary);
      }
      .cpx__check {
        display: inline-flex;
        align-items: center;
        gap: var(--space-2);
        min-block-size: 2.75rem;
        font-size: var(--text-sm);
        color: var(--color-text-primary);
        cursor: pointer;
      }
      .cpx__check input {
        inline-size: 1rem;
        block-size: 1rem;
        accent-color: var(--color-brand-primary);
      }
      .cpx__figs {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(11rem, 1fr));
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
      .cpx__done {
        display: flex;
        justify-content: flex-end;
      }
      /* The tree: a row per car, its rules under it, a brand and a model stepped in. */
      .cpt {
        list-style: none;
        margin: var(--space-3) 0 0;
        padding: 0;
        display: flex;
        flex-direction: column;
        gap: var(--space-2);
      }
      .cpt__node--d1 {
        margin-inline-start: var(--space-6);
      }
      .cpt__node--d2 {
        margin-inline-start: calc(var(--space-6) * 2);
      }
      .cpt__node--d1 .cpt__head,
      .cpt__node--d2 .cpt__head {
        border-inline-start: 2px solid var(--color-border-strong);
      }
      .cpt__head {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: var(--space-1) var(--space-2);
        min-block-size: 2.75rem;
        padding: var(--space-1) var(--space-1) var(--space-1) var(--space-3);
        border-radius: var(--radius-md);
        background: var(--color-surface-muted);
      }
      .cpt__name {
        font-size: var(--text-sm);
        font-weight: var(--font-weight-semibold);
        color: var(--color-text-primary);
      }
      .cpt__tag {
        font-size: var(--text-xs);
        color: var(--color-text-secondary);
      }
      .cpt__actions {
        display: inline-flex;
        flex-wrap: wrap;
        margin-inline-start: auto;
      }
      .cpt__add {
        display: inline-flex;
        align-items: center;
        gap: var(--space-1);
        min-block-size: 2.75rem;
        padding-inline: var(--space-2);
        border: 0;
        border-radius: var(--radius-sm);
        background: transparent;
        color: var(--color-text-link);
        font: inherit;
        font-size: var(--text-sm);
        cursor: pointer;
      }
      .cpt__add:hover {
        background: var(--color-surface-row-hover);
      }
      .cpt__add:focus-visible {
        outline: 2px solid var(--focus-ring-color);
        outline-offset: 1px;
      }
      .cpt__lines {
        margin: var(--space-1) 0 var(--space-2);
        padding-inline-start: var(--space-4);
      }
      /* A phone: each band is a small block of labelled fields, never a sideways scroll. */
      @media (prefers-reduced-motion: reduce) {
        .cp__addBand,
        .cp__cell {
          transition: none;
        }
      }
      @media (max-width: 640px) {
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
  readonly pricingChange = output<CarPricing>();

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  protected readonly label = CAR_FIGURE_LABEL;
  protected readonly unit = CAR_FIGURE_UNIT;
  protected readonly addLabel = ADD_LABEL;
  protected readonly kindLabel = CAR_KIND_LABEL;
  protected readonly figures = CAR_FIGURES;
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
  private readonly pickBrand = $localize`:@@carPricing.pickBrand:Pick a brand`;
  private readonly pickCategory = $localize`:@@carPricing.pickCategory:Pick a category`;
  private readonly pickModel = $localize`:@@carPricing.pickModel:Pick a model`;

  /** Columns the operator added that nothing fills yet. */
  private readonly added = signal<ReadonlySet<CarFigure>>(new Set());
  protected readonly editing = signal<number | null>(null);
  /** The tree row the line being edited stays under until Done, so it does not jump away
   *  while its car is being picked. */
  private readonly editOrigin = signal<string | null>(null);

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
        child: 'model',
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
          child: null,
        });
      }
    };

    node({
      id: 'all',
      depth: 0,
      kind: 'all',
      value: null,
      label: CAR_KIND_LABEL.all,
      tag: null,
      canAddRule: true,
      child: null,
    });
    for (const c of cats) {
      node({
        id: `category:${c.value}`,
        depth: 0,
        kind: 'category',
        value: c.value,
        label: c.label,
        tag: CAR_KIND_LABEL.category,
        canAddRule: true,
        child: 'brand',
      });
      for (const b of [...brandRows]
        .filter((x) => brandOf.get(x)?.parent === c.value)
        .sort((x, y) => byLabel(x, y, brandOf))) {
        brandAndModels(b, 1);
      }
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
        child: null,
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
          child: null,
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
        child: null,
      });
    }
    return out;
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
    CAR_FIGURES.filter((f) => !this.columns().includes(f)),
  );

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

  protected readonly otherLabel = $localize`:@@carPricing.tree.other:Other cars`;
  protected readonly newLabel = $localize`:@@carPricing.tree.new:New rule`;

  protected addRuleAria(name: string): string {
    return $localize`:@@carPricing.tree.ruleAria:Add a rule for ${name}:NAME:`;
  }

  protected addBrandAria(name: string): string {
    return $localize`:@@carPricing.tree.brandAria:Add a brand rule under ${name}:NAME:`;
  }

  protected addModelAria(name: string): string {
    return $localize`:@@carPricing.tree.modelAria:Add a model rule under ${name}:NAME:`;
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
   * How much of "which cars" the open editor asks. A rule added on a tree row, or opened from
   * under one, is FOR that row's car, and the row already names it: nothing is asked ('none').
   * "+ Brand" / "+ Model" asks only which one, from that category's brands or that brand's
   * models ('value'). A line the tree cannot place ("New rule", "Other cars") gets the whole
   * chooser ('full').
   */
  protected carPick(ex: CarException): 'none' | 'value' | 'full' {
    const origin = this.editOrigin();
    if (origin === null || origin === 'new' || origin === 'other') return 'full';
    if (ex.kind === 'all') return origin === 'all' ? 'none' : 'full';
    if ((ex.value ?? '') !== '' && origin === `${ex.kind}:${ex.value}`) return 'none';
    if (ex.kind === 'brand' && origin.startsWith('category:')) return 'value';
    if (ex.kind === 'model' && origin.startsWith('brand:')) return 'value';
    return 'full';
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

  /** "+ Rule" on a row: a line for that car (every car starts on electric — any fuel there is
   *  the band row itself). */
  protected addRule(node: TreeNode): void {
    if (node.kind === 'other' || node.kind === 'new') return;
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

  /** "+ Brand" on a category, "+ Model" on a brand: a line whose car is picked in the editor,
   *  from that category's brands or that brand's models. */
  protected addChild(node: TreeNode): void {
    if (node.child === null) return;
    this.addLine({ kind: node.child, value: null, fuel: null, bands: 'all', figures: {} }, node.id);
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
    if (i !== null) this.focusAfterRender(`li[data-line="${i}"] .cp__itemActions button`);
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

  protected setAll(i: number, all: boolean): void {
    this.patchException(i, { bands: all ? 'all' : this.pricing().bands.map((_, b) => b) });
  }

  protected toggleBand(i: number, b: number, on: boolean): void {
    const ex = this.pricing().exceptions[i];
    if (!ex || ex.bands === 'all') return;
    const bands = on
      ? [...new Set([...ex.bands, b])].sort((x, y) => x - y)
      : ex.bands.filter((x) => x !== b);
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
