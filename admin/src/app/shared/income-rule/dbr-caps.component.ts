import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { FigureFieldComponent } from './figure-field.component';

/** The bank's underwriting buckets, in the order every Debt burden card lists them. */
export const DBR_EMPLOYMENT_BUCKETS = ['salaried', 'self_employed', 'retired'] as const;
export type DbrEmploymentBucket = (typeof DBR_EMPLOYMENT_BUCKETS)[number];

export function dbrEmploymentLabel(bucket: string): string {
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

/**
 * The program catalog's debt-burden caps (v37.8.0): the flat cap, then one cap per kind of
 * applicant that beats it — the body of the Debt burden card, drawn the way the product page
 * draws it.
 *
 * Two uses. EDITABLE on a program name's page, where the catalog states them. READ-ONLY on a
 * bank program that follows the catalog, where the figures are the catalog's and the only
 * action is the card's own "Override for this bank". One component, so the figures a bank
 * mirrors read exactly as they read where they are set.
 *
 * Presentational: holds no state. A blank row means "no cap of its own" — the cap above.
 */
@Component({
  selector: 'app-dbr-caps',
  standalone: true,
  imports: [FigureFieldComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="dc-cap">
      @if (readonly()) {
        <span class="dc-label" [id]="idPrefix() + 'CapLabel'" i18n="@@bank_programs.field.dbr_cap"
          >DBR cap</span
        >
        <span class="dc-figure" [attr.aria-labelledby]="idPrefix() + 'CapLabel'">
          <span class="dc-value">{{ cap() || dash }}</span>
          <span class="dc-unit" aria-hidden="true">%</span>
        </span>
      } @else {
        <label class="dc-label" [for]="idPrefix() + 'Cap'">
          <span class="dc-req" aria-hidden="true">*</span>
          <span i18n="@@bank_programs.field.dbr_cap">DBR cap</span>
          <span class="dc-sr" i18n="@@ps.required_sr">(required)</span>
        </label>
        <app-figure-field
          [fieldId]="idPrefix() + 'Cap'"
          unit="%"
          [value]="cap()"
          (valueChange)="capChange.emit($event)"
          [placeholder]="dash"
        />
      }
      @if (!readonly() && cap() === '') {
        <p class="dc-need">{{ needText() }}</p>
      } @else {
        <p class="dc-hint" i18n="@@bank_programs.field.dbr_cap.hint">
          Counts every instalment the customer already carries.
        </p>
      }
    </div>

    <div class="dc-part">
      <h3
        class="dc-eyebrow"
        [id]="idPrefix() + 'EmpTitle'"
        i18n="@@bank_programs.eligibility.dbr_by_employment"
      >
        Caps by kind of applicant
      </h3>
      <p class="dc-hint" i18n="@@bank_programs.eligibility.dbr_by_employment.note_flat">
        A figure here wins for that kind of applicant whatever they earn. Leave a row blank and the
        cap above applies.
      </p>
      <ul class="dc-emp" [attr.aria-labelledby]="idPrefix() + 'EmpTitle'">
        @for (bucket of buckets; track bucket) {
          <li class="dc-row" [class.is-static]="readonly()">
            @if (readonly()) {
              <span class="dc-row-label" [id]="idPrefix() + 'Emp-' + bucket">{{
                label(bucket)
              }}</span>
              @if (byEmployment()[bucket]; as figure) {
                <span class="dc-figure" [attr.aria-labelledby]="idPrefix() + 'Emp-' + bucket">
                  <span class="dc-value">{{ figure }}</span>
                  <span class="dc-unit" aria-hidden="true">%</span>
                </span>
              } @else {
                <!-- Blank in the catalog: the flat cap applies, said in grey as the editable
                     field says it with its placeholder. -->
                <span
                  class="dc-figure is-fallback"
                  [attr.aria-labelledby]="idPrefix() + 'Emp-' + bucket"
                >
                  <span class="dc-value">{{ cap() || dash }}</span>
                  <span class="dc-unit" aria-hidden="true">%</span>
                  <span
                    class="dc-sr"
                    i18n="@@bank_programs.eligibility.dbr_by_employment.default_flat"
                    >Blank — the cap above applies.</span
                  >
                </span>
              }
            } @else {
              <label class="dc-row-label" [for]="idPrefix() + 'Emp-' + bucket">{{
                label(bucket)
              }}</label>
              <app-figure-field
                [fieldId]="idPrefix() + 'Emp-' + bucket"
                unit="%"
                [value]="byEmployment()[bucket] ?? ''"
                (valueChange)="rowChange.emit({ bucket, value: $event })"
                [placeholder]="cap() || dash"
                [placeholderNote]="rowBlankNote"
              />
            }
          </li>
        }
      </ul>
    </div>
  `,
  styles: [
    `
      :host {
        display: flex;
        flex-direction: column;
        gap: var(--space-5);
        min-inline-size: 0;
      }
      .dc-cap {
        display: flex;
        flex-direction: column;
        align-items: flex-start;
        gap: var(--space-2);
      }
      .dc-label {
        font-size: var(--text-sm);
        font-weight: var(--font-weight-semibold);
        color: var(--color-text-primary);
      }
      label.dc-label,
      label.dc-row-label {
        cursor: pointer;
      }
      .dc-req {
        color: var(--color-error);
        margin-inline-end: var(--space-1);
      }
      .dc-sr {
        position: absolute;
        inline-size: 1px;
        block-size: 1px;
        overflow: hidden;
        clip-path: inset(50%);
        white-space: nowrap;
      }
      .dc-hint,
      .dc-need {
        margin: 0;
        max-inline-size: 60ch;
        font-size: var(--text-xs);
        line-height: var(--line-height-base);
        color: var(--color-text-secondary);
      }
      .dc-need {
        color: var(--color-error);
      }
      .dc-part {
        display: flex;
        flex-direction: column;
        gap: var(--space-2);
        padding-block-start: var(--space-5);
        border-block-start: 1px solid var(--color-border-default);
      }
      .dc-eyebrow {
        margin: 0;
        font-size: var(--text-xs);
        font-weight: var(--font-weight-semibold);
        letter-spacing: var(--tracking-wide);
        text-transform: uppercase;
        color: var(--color-text-secondary);
      }
      .dc-emp {
        list-style: none;
        display: flex;
        flex-direction: column;
        gap: var(--space-2);
        margin: var(--space-1) 0 0;
        padding: 0;
        max-inline-size: 34rem;
      }
      .dc-row {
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
      .dc-row:not(.is-static):hover {
        border-color: var(--color-border-strong);
      }
      .dc-row:focus-within {
        border-color: var(--color-border-focus);
      }
      .dc-row.is-static {
        padding-inline: var(--space-4);
        min-block-size: var(--size-field);
      }
      .dc-row-label {
        font-size: var(--text-sm);
        font-weight: var(--font-weight-semibold);
        color: var(--color-text-primary);
      }
      /* A figure that is not this screen's to change: the value and its unit as text, set
         where the field's value would sit, so the column reads the same either way. */
      .dc-figure {
        display: inline-flex;
        align-items: baseline;
        gap: var(--space-1);
        font-size: var(--text-md);
        font-weight: var(--font-weight-semibold);
        font-variant-numeric: tabular-nums;
        color: var(--color-text-primary);
      }
      .dc-figure.is-fallback {
        font-weight: var(--font-weight-regular);
        color: var(--color-text-tertiary);
      }
      .dc-unit {
        font-size: var(--text-sm);
        font-weight: var(--font-weight-regular);
        color: var(--color-text-secondary);
      }
      @media (prefers-reduced-motion: reduce) {
        .dc-row {
          transition: none;
        }
      }
    `,
  ],
})
export class DbrCapsComponent {
  /** Unique per page: every id in the card hangs off it. */
  readonly idPrefix = input.required<string>();
  /** The flat cap, as a decimal string; `''` = not stated yet. */
  readonly cap = input<string>('');
  /** A cap per kind of applicant; an absent key = no cap of its own. */
  readonly byEmployment = input<Readonly<Record<string, string>>>({});
  /** The catalog's figures on a program that follows them: shown, never typed into. */
  readonly readonly = input<boolean>(false);
  /** What a blank flat cap is told, when editable — it is required. */
  readonly needText = input<string>(
    $localize`:@@dbr_caps.need:Required. Every bank program that follows the catalog takes it.`,
  );

  readonly capChange = output<string>();
  readonly rowChange = output<{ bucket: string; value: string }>();

  protected readonly buckets = DBR_EMPLOYMENT_BUCKETS;
  protected readonly dash = '—';
  protected readonly rowBlankNote = $localize`:@@bank_programs.eligibility.dbr_by_employment.default_flat:Blank — the cap above applies.`;

  protected readonly label = dbrEmploymentLabel;
}
