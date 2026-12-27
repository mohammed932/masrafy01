import { ChangeDetectionStrategy, Component, EventEmitter, Output, input } from '@angular/core';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { leadSourceLabel } from '../../shared/lead-source';

/** One campaign source seen on the loaded leads, with how many came from it. */
export interface LeadSourceCount {
  source: string;
  count: number;
}

/**
 * Leads split by the campaign they came from (v37.14.0, the client's lead record: "source").
 * Same shape as `app-mortgage-situation-chips`: single-select, and clicking the live chip clears
 * the filter. The list is the sources the loaded leads carry, most leads first.
 */
@Component({
  selector: 'app-lead-source-chips',
  standalone: true,
  imports: [NzTagModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="chip-set" role="listbox" [attr.aria-label]="ariaLabel">
      <span class="lead" aria-hidden="true" i18n="@@apps.source.lead">Came from</span>
      @for (s of sources(); track s.source) {
        <nz-tag
          class="chip"
          [class.selected]="selected() === s.source"
          nzMode="checkable"
          [nzChecked]="selected() === s.source"
          (nzCheckedChange)="toggle(s.source)"
          role="option"
          [attr.aria-selected]="selected() === s.source"
          tabindex="0"
        >
          @if (selected() === s.source) {
            <span class="dot" aria-hidden="true">●</span>
          }
          <span>{{ label(s.source) }}</span>
          <span class="count">· {{ s.count }}</span>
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
export class LeadSourceChipsComponent {
  readonly selected = input<string | null>(null);
  readonly sources = input<readonly LeadSourceCount[]>([]);

  protected readonly ariaLabel = $localize`:@@apps.source.aria:Filter leads by the campaign they came from`;

  @Output() readonly filterChange = new EventEmitter<string | null>();

  protected label(source: string): string {
    return leadSourceLabel(source);
  }

  protected toggle(next: string): void {
    this.filterChange.emit(this.selected() === next ? null : next);
  }
}
