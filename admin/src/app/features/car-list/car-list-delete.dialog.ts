import {
  ChangeDetectionStrategy,
  Component,
  LOCALE_ID,
  computed,
  inject,
  signal,
} from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzModalRef, NZ_MODAL_DATA } from 'ng-zorro-antd/modal';
import { ErrorCodeService } from '@core/errors/error-code.service';
import type { ErrorCode } from '@core/auth/auth.types';
import {
  LookupsApiService,
  type DeleteBlocker,
  type LevelDeleteImpact,
  type NestedDeleteImpact,
} from '../lookups/lookups.api.service';

/**
 * Delete a value with everything filed under it, or a whole level with the levels below it
 * (v37.7.0). The dialog reads what would go — and the first reason the server would refuse —
 * BEFORE the admin confirms, so a refusal is explained in place instead of after a click.
 */
export interface CarListDeleteData {
  kind: 'value' | 'level';
  /** The value's id (`value`) or the level's list key (`level`). */
  target: string;
  /** What the admin sees it called. */
  name: string;
  /** Level key → its name on screen, for the counts. */
  levelNames: Record<string, string>;
}

interface Line {
  key: string;
  name: string;
  count: number;
}

@Component({
  selector: 'app-car-list-delete-dialog',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, NzButtonModule, NzInputModule],
  template: `
    <div class="dd" [attr.aria-busy]="loading()">
      <header class="dd__head">
        <span class="dd__mark" [class.dd__mark--warn]="blocker() !== null" aria-hidden="true">
          @if (blocker() !== null) {
            <svg viewBox="0 0 16 16">
              <path
                d="M8 2.2 14.6 13.5H1.4z"
                fill="none"
                stroke="currentColor"
                stroke-width="1.4"
                stroke-linejoin="round"
              />
              <path
                d="M8 6.5v3.2"
                stroke="currentColor"
                stroke-width="1.5"
                stroke-linecap="round"
              />
              <circle cx="8" cy="11.6" r="0.8" fill="currentColor" />
            </svg>
          } @else {
            <svg viewBox="0 0 16 16">
              <path
                d="M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.6 8.5h5.8l.6-8.5"
                fill="none"
                stroke="currentColor"
                stroke-width="1.4"
                stroke-linecap="round"
                stroke-linejoin="round"
              />
            </svg>
          }
        </span>
        <h2 class="dd__title" id="ddTitle">{{ title }}</h2>
      </header>

      <div class="dd__body">
        @if (loading()) {
          <div class="dd__skel" aria-hidden="true"><span></span><span></span><span></span></div>
          <p class="dd__sr">{{ checkingText }}</p>
        } @else if (blockReason() !== null) {
          <div class="dd__block" role="alert">
            <p class="dd__block-head">{{ blockedHeadText }}</p>
            <p class="dd__block-why">{{ blockReason() }}</p>
            @if (refs().length > 0) {
              <ul class="dd__refs" role="list">
                @for (r of refs(); track r) {
                  <li>{{ r }}</li>
                }
              </ul>
            }
          </div>
        } @else {
          @if (lines().length > 0) {
            <p class="dd__lead">{{ leadText }}</p>
            <ul class="dd__lines" role="list">
              @for (l of lines(); track l.key) {
                <li class="dd__line">
                  <span class="dd__line-name">{{ l.name }}</span>
                  <span class="dd__line-n">{{ fmt(l.count) }}</span>
                </li>
              }
            </ul>
          }
          @if (questions().length > 0) {
            <p class="dd__note">{{ questionsLeadText }}</p>
            <ul class="dd__qs" role="list">
              @for (q of questions(); track q) {
                <li>“{{ q }}”</li>
              }
            </ul>
          }
          <p class="dd__note">{{ consequenceText() }}</p>
          @if (needsTyping()) {
            <div class="dd__type">
              <label class="dd__type-label" for="ddConfirm">{{ typeLabel }}</label>
              <input
                nz-input
                id="ddConfirm"
                autocomplete="off"
                [formControl]="typed"
                [attr.aria-describedby]="'ddTitle'"
              />
            </div>
          }
        }
      </div>

      <footer class="dd__foot">
        <button nz-button type="button" [disabled]="busy()" (click)="close(false)">
          {{ blocker() !== null ? closeText : cancelText }}
        </button>
        @if (!loading() && blocker() === null) {
          <button
            nz-button
            nzType="primary"
            nzDanger
            type="button"
            [disabled]="!canDelete()"
            [nzLoading]="busy()"
            (click)="confirm()"
          >
            {{ ctaText() }}
          </button>
        }
      </footer>
    </div>
  `,
  styles: [
    `
      .dd {
        display: flex;
        flex-direction: column;
      }
      .dd__head {
        display: flex;
        align-items: center;
        gap: var(--space-3);
        padding: var(--space-5) var(--space-5) 0;
      }
      .dd__mark {
        flex: none;
        display: inline-grid;
        place-items: center;
        inline-size: 2.25rem;
        block-size: 2.25rem;
        border-radius: var(--radius-pill);
        background: var(--color-error-bg);
        color: var(--color-error);
      }
      .dd__mark--warn {
        background: var(--color-warning-bg);
        color: var(--color-warning);
      }
      .dd__mark svg {
        inline-size: 1.125rem;
        block-size: 1.125rem;
      }
      .dd__title {
        margin: 0;
        min-inline-size: 0;
        font-size: var(--text-lg);
        font-weight: var(--font-weight-semibold);
        line-height: var(--line-height-tight);
        color: var(--color-text-primary);
        overflow-wrap: anywhere;
      }
      .dd__body {
        display: flex;
        flex-direction: column;
        gap: var(--space-3);
        padding: var(--space-4) var(--space-5) var(--space-5);
        padding-inline-start: calc(var(--space-5) + 2.25rem + var(--space-3));
        color: var(--color-text-secondary);
        font-size: var(--text-sm);
        line-height: var(--line-height-base);
      }
      .dd__body p {
        margin: 0;
      }
      .dd__lead {
        color: var(--color-text-primary);
      }
      .dd__lines,
      .dd__qs,
      .dd__refs {
        list-style: none;
        margin: 0;
        padding: 0;
      }
      .dd__lines {
        border: 1px solid var(--color-border-default);
        border-radius: var(--radius-md);
        overflow: hidden;
      }
      .dd__line {
        display: flex;
        align-items: baseline;
        justify-content: space-between;
        gap: var(--space-3);
        padding: var(--space-2) var(--space-3);
      }
      .dd__line + .dd__line {
        border-block-start: 1px solid var(--color-border-default);
      }
      .dd__line-name {
        color: var(--color-text-primary);
        font-weight: var(--font-weight-medium);
      }
      .dd__line-n {
        font-variant-numeric: tabular-nums;
        color: var(--color-text-primary);
      }
      .dd__qs li {
        color: var(--color-text-primary);
      }
      .dd__type {
        display: flex;
        flex-direction: column;
        gap: var(--space-1-5);
        margin-block-start: var(--space-1);
      }
      .dd__type-label {
        color: var(--color-text-primary);
        font-weight: var(--font-weight-medium);
      }
      .dd__block {
        display: flex;
        flex-direction: column;
        gap: var(--space-2);
        padding: var(--space-3);
        border-radius: var(--radius-md);
        background: var(--color-warning-bg);
      }
      .dd__block-head {
        color: var(--color-text-primary);
        font-weight: var(--font-weight-semibold);
      }
      .dd__block-why {
        color: var(--color-text-primary);
      }
      .dd__refs {
        display: flex;
        flex-wrap: wrap;
        gap: var(--space-1);
      }
      .dd__refs li {
        padding: var(--space-0-5) var(--space-2);
        border-radius: var(--radius-sm);
        background: var(--color-surface-default);
        color: var(--color-text-primary);
        font-family: var(--font-mono);
        font-size: var(--text-xs);
      }
      .dd__skel {
        display: flex;
        flex-direction: column;
        gap: var(--space-2);
      }
      .dd__skel span {
        display: block;
        block-size: var(--space-3);
        border-radius: var(--radius-sm);
        background: var(--color-surface-muted);
      }
      .dd__skel span:nth-child(2) {
        inline-size: 80%;
      }
      .dd__skel span:nth-child(3) {
        inline-size: 55%;
      }
      .dd__sr {
        position: absolute;
        inline-size: 1px;
        block-size: 1px;
        overflow: hidden;
        clip-path: inset(50%);
        white-space: nowrap;
      }
      .dd__foot {
        display: flex;
        justify-content: flex-end;
        gap: var(--space-2);
        padding: var(--space-3) var(--space-5);
        border-block-start: 1px solid var(--color-border-default);
      }
      @media (max-width: 480px) {
        .dd__body {
          padding-inline-start: var(--space-5);
        }
      }
    `,
  ],
})
export class CarListDeleteDialogComponent {
  private readonly ref = inject(NzModalRef<CarListDeleteDialogComponent, boolean>);
  private readonly api = inject(LookupsApiService);
  private readonly errors = inject(ErrorCodeService);
  private readonly locale = inject(LOCALE_ID);
  private readonly isAr = this.locale.startsWith('ar');
  protected readonly data = inject<CarListDeleteData>(NZ_MODAL_DATA);

  protected readonly loading = signal(true);
  protected readonly busy = signal(false);
  private readonly value = signal<NestedDeleteImpact | null>(null);
  private readonly level = signal<LevelDeleteImpact | null>(null);
  protected readonly typed = new FormControl('', { nonNullable: true });
  private readonly typedValue = signal('');

  protected readonly title =
    this.data.kind === 'level'
      ? $localize`:@@cars.del.level_title:Delete the ${this.data.name}:NAME: level?`
      : $localize`:@@cars.del.value_title:Delete ${this.data.name}:NAME:?`;
  protected readonly checkingText = $localize`:@@cars.del.checking:Checking what goes with it…`;
  protected readonly blockedHeadText = $localize`:@@cars.del.blocked:It can't be deleted yet.`;
  protected readonly leadText =
    this.data.kind === 'level'
      ? $localize`:@@cars.del.level_lead:These lists go, with every value in them:`
      : $localize`:@@cars.del.value_lead:Everything filed under it goes too:`;
  protected readonly questionsLeadText = $localize`:@@cars.del.questions_lead:Customers stop being asked:`;
  protected readonly consequenceText = computed(() =>
    this.data.kind === 'value' && this.lines().length === 0
      ? $localize`:@@cars.del.consequence_one:Customers can no longer pick it, and a bank case that names it stops matching. This can't be undone.`
      : $localize`:@@cars.del.consequence:Customers can no longer pick them, and a bank case that names one stops matching. This can't be undone.`,
  );
  protected readonly typeLabel = $localize`:@@cars.del.type:Type ${this.data.name}:NAME: to confirm`;
  protected readonly cancelText = $localize`:@@cars.cancel:Cancel`;
  protected readonly closeText = $localize`:@@cars.del.close:Close`;

  protected readonly blocker = computed<DeleteBlocker | null>(
    () => this.value()?.blocker ?? this.level()?.blocker ?? null,
  );

  /** The refusal in words, or `null` when it may go. */
  protected readonly blockReason = computed(() => {
    const b = this.blocker();
    return b === null ? null : this.reason(b);
  });

  /** The bank programmes a refusal names (`meta.refs`), when it names any. */
  protected readonly refs = computed<string[]>(() => {
    const refs = this.blocker()?.meta?.['refs'];
    return Array.isArray(refs) ? refs.filter((r): r is string => typeof r === 'string') : [];
  });

  protected readonly lines = computed<Line[]>(() => {
    const lv = this.level();
    if (lv) {
      return lv.levels.map((l) => ({
        key: l.key,
        name: this.data.levelNames[l.key] ?? ((this.isAr ? l.labelAr : l.labelEn) || l.labelEn),
        count: l.values,
      }));
    }
    return (this.value()?.nested ?? []).map((n) => ({
      key: n.type,
      name: this.data.levelNames[n.type] ?? n.type,
      count: n.count,
    }));
  });

  protected readonly questions = computed<string[]>(() =>
    (this.level()?.questions ?? []).map((q) => (this.isAr ? q.labelAr : q.labelEn) || q.labelEn),
  );

  private readonly total = computed(() => this.lines().reduce((sum, l) => sum + l.count, 0));

  /** A level holding values is typed out; a single value, or an empty level, is one click. */
  protected readonly needsTyping = computed(() => this.data.kind === 'level' && this.total() > 0);

  protected readonly canDelete = computed(
    () =>
      !this.busy() && (!this.needsTyping() || this.typedValue().trim() === this.data.name.trim()),
  );

  protected readonly ctaText = computed(() => {
    const n = this.total();
    if (this.data.kind === 'level') return $localize`:@@cars.del.cta_level:Delete level`;
    return n > 0
      ? $localize`:@@cars.del.cta_value_n:Delete with ${this.fmt(n)}:N: under it`
      : $localize`:@@cars.del.cta_value:Delete`;
  });

  constructor() {
    this.typed.valueChanges.subscribe((v) => this.typedValue.set(v));
    void this.load();
  }

  private async load(): Promise<void> {
    try {
      if (this.data.kind === 'level')
        this.level.set(await this.api.levelDeleteImpact(this.data.target));
      else this.value.set(await this.api.nestedDeleteImpact(this.data.target));
    } catch {
      // The interceptor's toast says why; nothing to show here.
      this.ref.close(false);
    } finally {
      this.loading.set(false);
    }
  }

  protected fmt(n: number): string {
    return n.toLocaleString(this.locale);
  }

  /** The refusal in this screen's words; anything unforeseen in the shared catalogue's. */
  protected reason(b: DeleteBlocker): string {
    const meta = b.meta ?? {};
    const level = typeof meta['type'] === 'string' ? this.data.levelNames[meta['type']] : undefined;
    switch (b.code) {
      case 'ENUMERATION_IN_USE':
        if (meta['type'] === 'surrogate_fact') {
          const n = this.fmt(Number(meta['references'] ?? 0));
          return $localize`:@@cars.del.why_banks:Banks price on its answer — ${n}:N: rule(s) on the programs below read it. Take those rules off first, then delete it.`;
        }
        break;
      case 'ENUMERATION_DELETE_NOT_SUPPORTED':
        return $localize`:@@cars.del.why_root:This is the first level of the car list: bank tables key on it, so it stays. You can rename it.`;
      case 'MIRRORED_LIST_MIN_VALUES': {
        const name = level ?? String(meta['type'] ?? '');
        const left = this.fmt(Number(meta['remaining'] ?? 0));
        return $localize`:@@cars.del.why_min:${name}:LEVEL: would be left with ${left}:N: value(s), and customers need at least two to choose from. Add more there first, or delete that level.`;
      }
      case 'QUESTION_IN_USE':
        return $localize`:@@cars.del.why_gated:Another question is shown depending on this answer. Change when that question is asked first.`;
      case 'QUESTION_ENGINE_LOCKED':
      case 'ENGINE_INPUT_WOULD_BREAK':
        return $localize`:@@cars.del.why_engine:The loan engine reads this answer to price offers, so its question can't be switched off.`;
    }
    return this.errors.toLocalizedMessage(b.code as ErrorCode, meta);
  }

  protected async confirm(): Promise<void> {
    if (!this.canDelete()) return;
    this.busy.set(true);
    try {
      if (this.data.kind === 'level') await this.api.removeLevel(this.data.target);
      else await this.api.removeWithNested(this.data.target);
      this.ref.close(true);
    } catch {
      // The interceptor's toast says why; the dialog stays for another try or Cancel.
    } finally {
      this.busy.set(false);
    }
  }

  protected close(result: boolean): void {
    if (this.busy()) return;
    this.ref.close(result);
  }
}
