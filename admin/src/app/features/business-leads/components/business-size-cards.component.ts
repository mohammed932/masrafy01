import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

/** One card: a company size (or "All") and how many leads are in it. */
export interface BusinessSizeCard {
  /** `null` = every size. */
  key: string | null;
  label: string;
  count: number;
}

/**
 * The business leads by company size (v37.11.0) — Micro, Small, Medium, Corporate, from the
 * `business_size` list. Each card is a filter: pressing one shows only its leads, pressing it
 * again (or "All") shows them all. The size is the team's, worked out from the revenue band the
 * company picked; the company never sees it.
 */
@Component({
  selector: 'app-business-size-cards',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="cards" role="group" [attr.aria-label]="ariaLabel">
      @for (card of cards(); track card.key) {
        <button
          type="button"
          class="card"
          [attr.aria-pressed]="selected() === card.key"
          (click)="pick(card.key)"
        >
          <span class="count">{{ card.count }}</span>
          <span class="label">{{ card.label }}</span>
        </button>
      }
    </div>
  `,
  styles: [
    `
      :host {
        display: block;
      }
      .cards {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
        gap: var(--space-3);
      }
      .card {
        display: flex;
        flex-direction: column;
        align-items: flex-start;
        gap: var(--space-1);
        padding: var(--space-3) var(--space-4);
        border: 1px solid var(--border-default);
        border-radius: var(--radius-lg);
        background: var(--bg-surface);
        color: var(--text-primary);
        text-align: start;
        cursor: pointer;
        font: inherit;
        transition:
          border-color var(--motion-duration-fast) var(--motion-easing-standard),
          background-color var(--motion-duration-fast) var(--motion-easing-standard);
      }
      .card:hover {
        background: var(--bg-subtle);
      }
      .card:focus-visible {
        outline: var(--focus-ring-width) solid var(--focus-ring-color);
        outline-offset: var(--focus-ring-offset);
      }
      .card[aria-pressed='true'] {
        border-color: var(--color-tonal-accent);
        background: var(--color-tonal-accent-bg);
      }
      .count {
        font-size: var(--text-2xl);
        font-weight: var(--font-weight-bold);
        line-height: 1.15;
        font-variant-numeric: tabular-nums lining-nums;
        font-feature-settings: var(--font-feature-tabular);
      }
      .label {
        font-size: var(--text-sm);
        color: var(--text-secondary);
      }
      .card[aria-pressed='true'] .label {
        color: var(--color-tonal-accent-ink);
        font-weight: var(--font-weight-semibold);
      }
      @media (prefers-reduced-motion: reduce) {
        .card {
          transition: none;
        }
      }
    `,
  ],
})
export class BusinessSizeCardsComponent {
  readonly cards = input.required<readonly BusinessSizeCard[]>();
  readonly selected = input<string | null>(null);

  protected readonly ariaLabel = $localize`:@@bizleads.sizes.aria:Filter business leads by company size`;

  readonly sizeChange = output<string | null>();

  protected pick(key: string | null): void {
    this.sizeChange.emit(this.selected() === key ? null : key);
  }
}
