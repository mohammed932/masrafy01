import { ChangeDetectionStrategy, Component, EventEmitter, Output, input } from '@angular/core';
import { NzTagModule } from 'ng-zorro-antd/tag';

/** The mortgage applicant's answer to "What best describes your situation?" (v37.10.0). */
export type MortgageSituation = 'have' | 'need';

export const MORTGAGE_SITUATIONS: readonly MortgageSituation[] = ['have', 'need'];

/** The chip that is on, or `null` for "no filter". */
export type MortgageSituationFilter = MortgageSituation | null;

/** How many loaded mortgage leads gave each answer. Absent keys read as 0. */
export type MortgageSituationCounts = Partial<Record<MortgageSituation, number>>;

/** The label of an answer, the same words the applicant picked. */
export function mortgageSituationLabel(situation: MortgageSituation): string {
  return situation === 'have'
    ? $localize`:@@apps.mortgage.situation.have:I have a unit`
    : $localize`:@@apps.mortgage.situation.need:I need a unit`;
}

/**
 * Mortgage leads split by what the applicant said (v37.10.0): they own a unit and want finance
 * against it, or they want finance to buy one. The answer moves no figure — it is how the sales
 * team sorts the leads. Same shape as `app-lead-status-chips`: single-select, and clicking the
 * live chip clears the filter.
 */
@Component({
  selector: 'app-mortgage-situation-chips',
  standalone: true,
  imports: [NzTagModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="chip-set" role="listbox" [attr.aria-label]="ariaLabel">
      <span class="lead" aria-hidden="true" i18n="@@apps.mortgage.situation.lead"
        >Mortgage leads</span
      >
      @for (situation of situations; track situation) {
        <nz-tag
          class="chip"
          [class.selected]="selected() === situation"
          nzMode="checkable"
          [nzChecked]="selected() === situation"
          (nzCheckedChange)="toggle(situation)"
          role="option"
          [attr.aria-selected]="selected() === situation"
          tabindex="0"
        >
          @if (selected() === situation) {
            <span class="dot" aria-hidden="true">●</span>
          }
          <span>{{ label(situation) }}</span>
          <span class="count">· {{ counts()?.[situation] ?? 0 }}</span>
        </nz-tag>
      }
    </div>
  `,
  styles: [
    `
      :host {
        display: block;
      }
      .chip-set {
        display: inline-flex;
        flex-wrap: wrap;
        align-items: center;
        gap: var(--space-2);
      }
      .lead {
        font-size: var(--text-sm);
        color: var(--color-text-tertiary);
        margin-inline-end: var(--space-1);
      }
      .chip {
        cursor: pointer;
        transition:
          background-color 120ms cubic-bezier(0.4, 0, 0.2, 1),
          color 120ms cubic-bezier(0.4, 0, 0.2, 1);
      }
      .chip.selected {
        background: var(--color-tonal-accent-bg);
        color: var(--color-tonal-accent);
        font-weight: var(--font-weight-semibold);
      }
      .dot {
        margin-inline-end: 6px;
      }
      .count {
        margin-inline-start: 4px;
        font-variant-numeric: tabular-nums lining-nums;
        color: var(--color-text-tertiary);
      }
      .chip.selected .count {
        color: inherit;
      }
      @media (prefers-reduced-motion: reduce) {
        .chip {
          transition: none;
        }
      }
    `,
  ],
})
export class MortgageSituationChipsComponent {
  readonly selected = input<MortgageSituationFilter>(null);
  readonly counts = input<MortgageSituationCounts | null>(null);

  protected readonly situations = MORTGAGE_SITUATIONS;
  protected readonly ariaLabel = $localize`:@@apps.mortgage.situation.aria:Filter mortgage leads by situation`;

  @Output() readonly filterChange = new EventEmitter<MortgageSituationFilter>();

  protected label(situation: MortgageSituation): string {
    return mortgageSituationLabel(situation);
  }

  protected toggle(next: MortgageSituation): void {
    this.filterChange.emit(this.selected() === next ? null : next);
  }
}
