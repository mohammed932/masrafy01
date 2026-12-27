import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { FigureFieldComponent } from './figure-field.component';

/** One row as the table draws it: a class, the scores it covers, the default and this bank's. */
export interface IScoreTableRow {
  readonly key: string;
  readonly label: string;
  /** The scores the class covers, as text — `null` on the "No I-Score" row. */
  readonly range: string | null;
  /** What the row counts when this bank states nothing: the Manage values (or product) figure. */
  readonly base: string;
  /** This bank's own figure; `''` while it states none. Ignored while `inherited`. */
  readonly value: string;
}

/** One figure typed. */
export interface IScoreTableChange {
  readonly key: string;
  readonly value: string;
}

/** A percentage the I-Score classes accept: a plain decimal from 0 to 300, as Manage values. */
export function isIScorePercent(raw: string): boolean {
  const text = raw.trim();
  if (!/^\d+(\.\d+)?$/.test(text)) return false;
  const n = Number(text);
  return Number.isFinite(n) && n >= 0 && n <= 300;
}

/**
 * WHAT EACH I-SCORE IS WORTH, as a fixed list of classes.
 *
 * The rows are the I-Score classes (or a product's tiers) and never this bank's: no row is
 * added, removed or re-cut here, because which score ranges exist is a platform fact owned
 * on Manage values. A bank only says what share of the income each class counts, so the one
 * control per row is that percentage.
 *
 * Two states, and the host decides which. INHERITED, every figure is the default and is shown
 * as the fact it is — text, not boxes, because a box holding somebody else's number reads as
 * this bank's and the first keystroke would freeze a live default into a copy. OVERRIDDEN,
 * every figure is a box, the default rides in it as the placeholder, and a row this bank
 * prices differently says what the default was.
 *
 * Presentational only: the host owns the table and writes the change back.
 */
@Component({
  selector: 'app-iscore-table',
  standalone: true,
  imports: [FigureFieldComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <table class="ist" [class.is-inherited]="inherited()">
      <thead>
        <tr>
          <th scope="col" i18n="@@iscore_table.col_class">I-Score class</th>
          <th scope="col" i18n="@@iscore_table.col_range">Scores</th>
          <th scope="col" i18n="@@iscore_table.col_percent">Income counted</th>
        </tr>
      </thead>
      <tbody>
        @for (row of rows(); track row.key) {
          <tr>
            <th scope="row" class="ist__label">{{ row.label }}</th>
            <td class="ist__range">
              @if (row.range === null) {
                <span i18n="@@iscore_table.no_score_range">No score reported</span>
              } @else {
                <!-- Isolated left-to-right: "300–399" in a right-to-left row otherwise
                     draws as "399–300". -->
                <span dir="ltr">{{ row.range }}</span>
              }
            </td>
            <td class="ist__value">
              @if (inherited()) {
                <span class="ist__fixed">{{ row.base }}%</span>
              } @else {
                <app-figure-field
                  [fieldId]="'iscore-' + row.key"
                  [value]="row.value"
                  (valueChange)="valueChange.emit({ key: row.key, value: $event })"
                  unit="%"
                  [ariaLabel]="row.label"
                  [placeholder]="row.base"
                  [placeholderNote]="defaultNote(row)"
                ></app-figure-field>
                @if (changed(row)) {
                  <span class="ist__was" i18n="@@iscore_table.default_was"
                    >Default {{ row.base }}%</span
                  >
                }
              }
            </td>
          </tr>
        }
      </tbody>
    </table>
    @if (invalid()) {
      <p class="ist__error" role="alert" i18n="@@iscore_table.percent_invalid">
        Enter a percentage from 0 to 300.
      </p>
    }
  `,
  styles: [
    `
      :host {
        display: block;
        max-inline-size: 40rem;
      }

      .ist {
        inline-size: 100%;
        border-collapse: separate;
        border-spacing: 0;
        font-size: var(--text-sm);
      }

      thead th {
        padding: 0 var(--space-3) var(--space-2);
        font-size: var(--text-xs);
        font-weight: var(--font-semibold);
        text-align: start;
        text-transform: uppercase;
        letter-spacing: 0.04em;
        color: var(--color-text-secondary);
      }

      tbody th,
      tbody td {
        padding: var(--space-2) var(--space-3);
        border-block-start: 1px solid var(--color-border-default);
        text-align: start;
        vertical-align: middle;
      }

      .ist__label {
        font-weight: var(--font-semibold);
        color: var(--color-text-primary);
      }

      .ist__range {
        color: var(--color-text-secondary);
        font-variant-numeric: tabular-nums;
        font-feature-settings: var(--font-feature-tabular);
        white-space: nowrap;
      }

      .ist__value {
        inline-size: 12rem;
      }

      /* A default shown as the fact it is: set on the field's own line, so the column still
         reads as one, with no border and no ground. */
      .ist__fixed {
        display: inline-block;
        min-block-size: var(--size-field);
        padding-block: calc((var(--size-field) - 1.5rem) / 2);
        line-height: 1.5rem;
        color: var(--color-text-primary);
        font-variant-numeric: tabular-nums;
        font-feature-settings: var(--font-feature-tabular);
      }

      /* A row this bank prices differently from the default says what the default was, in
         the accent ink, so a scan down the column finds the overrides. */
      .ist__was {
        display: block;
        margin-block-start: var(--space-1);
        font-size: var(--text-xs);
        color: var(--color-tonal-accent-ink);
      }

      .ist__error {
        margin: var(--space-2) 0 0;
        font-size: var(--text-xs);
        color: var(--color-error);
      }

      @media (max-width: 599px) {
        .ist__value {
          inline-size: auto;
        }
      }
    `,
  ],
})
export class IScoreTableComponent {
  readonly rows = input.required<readonly IScoreTableRow[]>();
  /** Every figure is the default and none is this bank's. */
  readonly inherited = input<boolean>(false);
  readonly valueChange = output<IScoreTableChange>();

  /** Is any box blank or out of range? Only while this bank states its own. */
  protected readonly invalid = computed<boolean>(
    () => !this.inherited() && this.rows().some((row) => !isIScorePercent(row.value)),
  );

  /** Does this bank count the class differently from the default? */
  protected changed(row: IScoreTableRow): boolean {
    if (this.inherited() || !isIScorePercent(row.value)) return false;
    return Number(row.value) !== Number(row.base);
  }

  protected defaultNote(row: IScoreTableRow): string {
    return $localize`:@@iscore_table.default_note:Default: ${row.base}:pct:%`;
  }
}
