/**
 * Surrogate methods (v37.0.0) — the list a product's Amount step picks a method from.
 *
 * One table: the method and the question it reads, how it works the amount out, its second
 * question, and the products linked to it. The row opens the method; its menu edits or
 * deletes it. A method a product is linked to cannot be deleted; each product name opens that
 * product's Amount step. Narrow panels stack each row instead (container query).
 */
import {
  ChangeDetectionStrategy,
  Component,
  LOCALE_ID,
  computed,
  inject,
  signal,
} from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { toSignal } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDropDownModule } from 'ng-zorro-antd/dropdown';
import { NzIconModule, provideNzIconsPatch } from 'ng-zorro-antd/icon';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzModalService } from 'ng-zorro-antd/modal';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzToolTipModule } from 'ng-zorro-antd/tooltip';
import {
  AppstoreOutline,
  BarChartOutline,
  DeleteOutline,
  EditOutline,
  EllipsisOutline,
  PlusOutline,
  QuestionCircleOutline,
  SearchOutline,
  UnorderedListOutline,
} from '@ant-design/icons-angular/icons';
import { PageHeaderComponent } from '@shared/ui';
import { EmptyStateComponent } from '@shared/empty-state.component';
import { PlatformEnumerationsService } from '@core/platform-enumerations/platform-enumerations.service';
import { derivedFactByKey } from '@core/surrogate-facts';
import { BankProgramsApiService } from '@features/bank-programs/bank-programs.api.service';
import {
  registryFacts,
  type MethodTemplate,
  type TemplateMechanismKind,
} from '@features/bank-programs/bank-programs.types';
import { howLabel, methodFacts, methodName, newestFirst } from './method-facts';

/**
 * What sits in a row's "how" mark: an icon for the tables, the operator for the arithmetic,
 * in a soft tone per family (a table of amounts, ranges, arithmetic) so the eye groups them.
 */
interface KindMark {
  icon?: string;
  glyph?: string;
  /** × and ÷ sit small in the text face: drawn a size up to match the icons. */
  op?: boolean;
  tone: 'table' | 'range' | 'math';
}

const KIND_MARK: Record<TemplateMechanismKind, KindMark> = {
  choiceTable: { icon: 'unordered-list', tone: 'table' },
  classTable: { icon: 'appstore', tone: 'table' },
  numberBand: { icon: 'bar-chart', tone: 'range' },
  shareOf: { glyph: '%', tone: 'math' },
  multipleOf: { glyph: '×', op: true, tone: 'math' },
  dividedBy: { glyph: '÷', op: true, tone: 'math' },
  flatAmount: { glyph: '=', tone: 'math' },
};

/** A method as the table draws it: every label worked out once. */
interface MethodRow {
  m: MethodTemplate;
  name: string;
  question: string;
  how: string;
  mark: KindMark;
  second: string | null;
  used: Array<{ key: string; label: string }>;
}

@Component({
  selector: 'app-ready-methods-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    ReactiveFormsModule,
    NzButtonModule,
    NzDropDownModule,
    NzIconModule,
    NzInputModule,
    NzToolTipModule,
    PageHeaderComponent,
    EmptyStateComponent,
  ],
  providers: [
    provideNzIconsPatch([
      AppstoreOutline,
      BarChartOutline,
      DeleteOutline,
      EditOutline,
      EllipsisOutline,
      PlusOutline,
      QuestionCircleOutline,
      SearchOutline,
      UnorderedListOutline,
    ]),
  ],
  template: `
    <section class="page">
      <app-page-header
        title="Surrogate methods"
        i18n-title="@@rm.title"
        subtitle="Reusable ways to work out a no-payslip product's amount. A linked product takes its questions, calculation and groups from the method, and keeps its own amounts."
        i18n-subtitle="@@rm.lede4"
      >
        <a nz-button nzType="primary" routerLink="new">
          <span nz-icon nzType="plus" nzTheme="outline" aria-hidden="true"></span>
          <span i18n="@@rm.new2">New method</span>
        </a>
      </app-page-header>

      @if (loading()) {
        <div class="table" aria-busy="true">
          @for (k of [1, 2, 3, 4, 5]; track k) {
            <div class="row skel">
              <span class="cell"><span class="bar w60"></span><span class="bar w80"></span></span>
              <span class="cell"><span class="bar w70"></span></span>
              <span class="cell"><span class="bar w60"></span></span>
              <span class="cell"><span class="bar w50"></span></span>
              <span class="cell"></span>
            </div>
          }
        </div>
      } @else if (methods().length === 0) {
        <app-empty-state
          icon="inbox"
          title="No surrogate methods yet."
          i18n-title="@@rm.empty"
          subtitle="Add one, then pick it on a product's Amount step."
          i18n-subtitle="@@rm.empty_sub"
        >
          <a nz-button nzType="primary" routerLink="new">
            <span nz-icon nzType="plus" nzTheme="outline" aria-hidden="true"></span>
            <span i18n="@@rm.new2">New method</span>
          </a>
        </app-empty-state>
      } @else {
        <div class="toolbar">
          <nz-input-group [nzPrefix]="searchIcon" class="search">
            <input
              nz-input
              type="search"
              [formControl]="search"
              placeholder="Search methods or products…"
              i18n-placeholder="@@rm.search"
            />
          </nz-input-group>
          <ng-template #searchIcon>
            <span nz-icon nzType="search" nzTheme="outline" aria-hidden="true"></span>
          </ng-template>
          @if (term().trim() !== '') {
            <span class="count" role="status" i18n="@@rm.count"
              >{{ shown().length }} of {{ methods().length }}</span
            >
          }
        </div>

        @if (shown().length === 0) {
          <div class="none" role="status">
            <p i18n="@@rm.no_match">No method matches your search.</p>
            <button nz-button nzType="default" type="button" (click)="search.setValue('')">
              <span i18n="@@rm.clear_search">Clear search</span>
            </button>
          </div>
        } @else {
          <div class="table" role="table" [attr.aria-label]="tableAria">
            <div class="row head" role="row">
              <span class="cell" role="columnheader" i18n="@@rm.col_method">Method</span>
              <span class="cell" role="columnheader" i18n="@@rm.col_calc">Calculation</span>
              <span class="cell" role="columnheader" i18n="@@rm.q2_label">Second question</span>
              <span class="cell" role="columnheader" i18n="@@rm.col_used">Used by</span>
              <span class="cell" role="columnheader"
                ><span class="sr-only" i18n="@@rm.col_actions">Actions</span></span
              >
            </div>
            @for (r of shown(); track r.m.key) {
              <div class="row" role="row">
                <div class="cell method" role="cell">
                  <div class="name-line">
                    <a class="name" [routerLink]="[r.m.key]">{{ r.name }}</a>
                    @if (r.m.source !== 'seed') {
                      <span class="tag" i18n="@@rm.added">Added</span>
                    }
                  </div>
                  @if (r.question !== '') {
                    <span class="question">
                      <span
                        class="q-icon"
                        nz-icon
                        nzType="question-circle"
                        nzTheme="outline"
                        aria-hidden="true"
                      ></span>
                      <span class="sr-only" i18n="@@rm.q1">Question</span>
                      <span>{{ r.question }}</span>
                    </span>
                  }
                </div>

                <div class="cell" role="cell">
                  <span class="how">
                    <span
                      class="mark"
                      [class.op]="r.mark.op"
                      [attr.data-tone]="r.mark.tone"
                      aria-hidden="true"
                    >
                      @if (r.mark.icon; as icon) {
                        <span nz-icon [nzType]="icon" nzTheme="outline"></span>
                      } @else {
                        {{ r.mark.glyph }}
                      }
                    </span>
                    <span>{{ r.how }}</span>
                  </span>
                </div>

                <div class="cell second" role="cell" [class.empty]="r.second === null">
                  <span class="lbl" i18n="@@rm.q2_label">Second question</span>
                  @if (r.second !== null) {
                    <span>{{ r.second }}</span>
                  } @else {
                    <span aria-hidden="true">—</span>
                  }
                </div>

                <div class="cell used" role="cell" [class.none-used]="r.used.length === 0">
                  <span class="lbl" i18n="@@rm.col_used">Used by</span>
                  @if (r.used.length > 0) {
                    <ul class="products" role="list">
                      @for (p of r.used; track p.key) {
                        <li>
                          <a
                            [routerLink]="['/program-catalog/products', p.key]"
                            [queryParams]="{ step: 3 }"
                            >{{ p.label }}</a
                          >
                        </li>
                      }
                    </ul>
                  } @else {
                    <span class="unused" i18n="@@rm.used_none">Not used by any product</span>
                  }
                </div>

                <div class="cell acts" role="cell">
                  <button
                    type="button"
                    class="kebab"
                    nz-button
                    nzType="text"
                    nzShape="circle"
                    nz-dropdown
                    [nzDropdownMenu]="menu"
                    nzTrigger="click"
                    nzPlacement="bottomRight"
                    [attr.aria-label]="actionsAria(r.name)"
                  >
                    <span nz-icon nzType="ellipsis" nzTheme="outline" aria-hidden="true"></span>
                  </button>
                  <nz-dropdown-menu #menu="nzDropdownMenu">
                    <ul nz-menu>
                      <li nz-menu-item tabindex="0" (click)="open(r.m)" (keydown.enter)="open(r.m)">
                        <span nz-icon nzType="edit" nzTheme="outline" aria-hidden="true"></span>
                        <span>{{ editLabel }}</span>
                      </li>
                      @if (r.used.length === 0) {
                        <li
                          nz-menu-item
                          nzDanger
                          tabindex="0"
                          (click)="confirmDelete(r)"
                          (keydown.enter)="confirmDelete(r)"
                        >
                          <span nz-icon nzType="delete" nzTheme="outline" aria-hidden="true"></span>
                          <span>{{ deleteLabel }}</span>
                        </li>
                      } @else {
                        <li
                          nz-menu-item
                          nzDisabled
                          nz-tooltip
                          [nzTooltipTitle]="inUse"
                          nzTooltipPlacement="left"
                        >
                          <span nz-icon nzType="delete" nzTheme="outline" aria-hidden="true"></span>
                          <span>{{ deleteLabel }}</span>
                        </li>
                      }
                    </ul>
                  </nz-dropdown-menu>
                </div>
              </div>
            }
          </div>
        }
      }
    </section>
  `,
  styles: [
    `
      :host {
        display: block;
        container-type: inline-size;
      }
      .page {
        display: flex;
        flex-direction: column;
        gap: var(--space-4);
        padding-block: var(--space-4) var(--space-8);
      }
      .sr-only {
        position: absolute;
        inline-size: 1px;
        block-size: 1px;
        overflow: hidden;
        clip-path: inset(50%);
        white-space: nowrap;
      }

      /* Toolbar */
      .toolbar {
        display: flex;
        align-items: center;
        gap: var(--space-3);
        flex-wrap: wrap;
      }
      .search {
        flex: 0 1 24rem;
        min-inline-size: 0;
      }
      .count {
        color: var(--color-text-secondary);
        font-size: var(--text-sm);
        font-variant-numeric: tabular-nums;
      }
      .none {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: var(--space-3);
        padding: var(--space-8) var(--space-5);
        text-align: center;
        color: var(--color-text-secondary);
        border: 1px dashed var(--color-border-default);
        border-radius: var(--radius-lg);
      }
      .none p {
        margin: 0;
      }

      /* The table: one grid, every row a subgrid, so columns sized to their content still line up. */
      .table {
        display: grid;
        grid-template-columns:
          minmax(16rem, 2fr) max-content minmax(10rem, 1fr) minmax(10rem, 1fr)
          auto;
        border: 1px solid var(--color-border-default);
        border-radius: var(--radius-lg);
        background: var(--color-surface-default);
        overflow: hidden;
      }
      .row {
        position: relative;
        grid-column: 1 / -1;
        display: grid;
        grid-template-columns: subgrid;
        align-items: start;
        column-gap: var(--space-5);
        padding: var(--space-4) var(--space-5);
        transition: background-color var(--motion-duration-fast) var(--motion-easing-standard);
      }
      .row + .row {
        border-block-start: 1px solid var(--color-border-default);
      }
      .row:not(.head):not(.skel):hover {
        background: var(--color-surface-row-hover);
      }
      .row.head {
        padding-block: var(--space-2-5);
        background: var(--color-surface-muted);
        color: var(--color-text-tertiary);
        font-size: var(--text-xs);
        font-weight: var(--font-weight-semibold);
        letter-spacing: var(--tracking-wide);
        text-transform: uppercase;
      }
      .cell {
        min-inline-size: 0;
        font-size: var(--text-sm);
        line-height: var(--leading-normal);
        color: var(--color-text-secondary);
        overflow-wrap: anywhere;
      }
      .head .cell {
        font-size: inherit;
        color: inherit;
      }
      .lbl {
        display: none;
      }

      /* Method */
      .method {
        display: flex;
        flex-direction: column;
        gap: var(--space-1);
      }
      .name-line {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: var(--space-2);
      }
      .name {
        font-size: var(--text-base);
        font-weight: var(--font-weight-medium);
        line-height: var(--leading-snug);
        color: var(--color-text-primary);
        text-decoration: none;
      }
      .row:hover .name,
      .name:hover {
        color: var(--color-text-link);
      }
      /* The name is the row's link: its box covers the row, so a click anywhere opens the
         method; the product links and the menu sit above it. */
      .name::after {
        content: '';
        position: absolute;
        inset: 0;
      }
      .name:focus-visible {
        outline: none;
      }
      .name:focus-visible::after {
        outline: var(--focus-ring-width) solid var(--focus-ring-color);
        outline-offset: calc(-1 * var(--focus-ring-width));
      }
      .products a,
      .acts {
        position: relative;
        z-index: 1;
      }
      .tag {
        padding: 0 var(--space-2);
        border-radius: var(--radius-pill);
        background: var(--color-tonal-accent-bg);
        color: var(--color-tonal-accent-ink);
        font-size: var(--text-xs);
        font-weight: var(--font-weight-semibold);
        line-height: var(--leading-loose);
      }
      .question {
        display: flex;
        align-items: baseline;
        gap: var(--space-1-5);
        color: var(--color-text-secondary);
      }
      .q-icon {
        flex: none;
        font-size: var(--text-xs);
        color: var(--color-text-tertiary);
      }

      /* Calculation */
      .how {
        display: inline-flex;
        align-items: center;
        gap: var(--space-2);
        white-space: nowrap;
      }
      .mark {
        flex: none;
        display: inline-grid;
        place-items: center;
        inline-size: 1.75rem;
        block-size: 1.75rem;
        --tone: var(--color-brand-primary);
        border-radius: var(--radius-md);
        background: color-mix(in srgb, var(--tone) 12%, var(--color-surface-default));
        color: var(--tone);
        font-size: var(--text-lg);
        font-weight: var(--font-weight-semibold);
        line-height: var(--leading-none);
      }
      .mark [nz-icon] {
        font-size: var(--text-base);
      }
      .mark.op {
        font-size: var(--text-2xl);
        font-weight: var(--font-weight-regular);
      }
      .mark[data-tone='range'] {
        --tone: var(--color-success);
      }
      .mark[data-tone='math'] {
        --tone: var(--color-tonal-accent-ink);
      }

      /* Second question, used by */
      .second {
        padding-block-start: var(--space-0-5);
      }
      .second.empty {
        color: var(--color-text-tertiary);
      }
      .used {
        padding-block-start: var(--space-0-5);
      }
      .unused {
        color: var(--color-text-tertiary);
      }
      .products {
        list-style: none;
        margin: 0;
        padding: 0;
        display: flex;
        flex-direction: column;
        gap: var(--space-1);
      }
      .products a {
        color: var(--color-text-secondary);
        text-decoration: underline;
        text-decoration-thickness: 1px;
        text-decoration-color: var(--color-border-default);
        text-underline-offset: 0.25em;
        transition:
          color var(--motion-duration-fast) var(--motion-easing-standard),
          text-decoration-color var(--motion-duration-fast) var(--motion-easing-standard);
      }
      .products a:hover {
        color: var(--color-text-link);
        text-decoration-color: currentColor;
      }

      /* Actions */
      .acts {
        display: flex;
        justify-content: flex-end;
        margin-block-start: calc(-1 * var(--space-1));
      }
      .kebab {
        color: var(--color-text-secondary);
      }
      .kebab span[nz-icon] {
        transform: rotate(90deg);
      }
      .kebab:hover,
      .kebab:focus-visible {
        color: var(--color-brand-primary);
      }
      li[nz-menu-item] span[nz-icon] {
        margin-inline-end: var(--space-2);
      }

      /* Loading */
      .skel .cell {
        display: flex;
        flex-direction: column;
        gap: var(--space-2);
      }
      .skel .bar {
        display: block;
        block-size: var(--space-3);
        border-radius: var(--radius-sm);
        background: var(--color-surface-muted);
      }
      .w50 {
        inline-size: 50%;
      }
      .w60 {
        inline-size: 60%;
      }
      .w70 {
        inline-size: 7rem;
      }
      .w80 {
        inline-size: 80%;
      }

      a:focus-visible,
      button:focus-visible {
        outline: var(--focus-ring-width) solid var(--focus-ring-color);
        outline-offset: var(--focus-ring-offset);
      }

      /* A narrow panel: each row stacks, its labels say what each line is. */
      @container (max-width: 52rem) {
        .table {
          display: block;
        }
        .row {
          display: grid;
          grid-template-columns: minmax(0, 1fr) auto;
          grid-template-areas:
            'method acts'
            'how how'
            'second second'
            'used used';
          row-gap: var(--space-2-5);
          padding: var(--space-4);
        }
        .row.head {
          display: none;
        }
        .row.head + .row {
          border-block-start: 0;
        }
        .method {
          grid-area: method;
        }
        .cell:nth-child(2) {
          grid-area: how;
        }
        .second {
          grid-area: second;
          padding-block-start: 0;
        }
        .second.empty {
          display: none;
        }
        .used {
          grid-area: used;
          padding-block-start: 0;
        }
        .acts {
          grid-area: acts;
        }
        .second,
        .used {
          display: flex;
          flex-wrap: wrap;
          align-items: baseline;
          gap: var(--space-1) var(--space-2);
        }
        .none-used .lbl {
          display: none;
        }
        .products {
          flex-direction: row;
          flex-wrap: wrap;
          column-gap: var(--space-3);
        }
        .lbl {
          display: inline;
          color: var(--color-text-tertiary);
          font-size: var(--text-xs);
          font-weight: var(--font-weight-semibold);
        }
        .how {
          white-space: normal;
        }
        .skel .cell:nth-child(n + 3) {
          display: none;
        }
      }

      @media (prefers-reduced-motion: reduce) {
        .row,
        .products a {
          transition: none;
        }
      }
    `,
  ],
})
export class ReadyMethodsPage {
  private readonly api = inject(BankProgramsApiService);
  private readonly enums = inject(PlatformEnumerationsService);
  private readonly modal = inject(NzModalService);
  private readonly message = inject(NzMessageService);
  private readonly router = inject(Router);
  protected readonly isAr = inject(LOCALE_ID).startsWith('ar');

  protected readonly loading = signal(true);
  private readonly list = signal<MethodTemplate[]>([]);
  protected readonly search = new FormControl('', { nonNullable: true });
  protected readonly term = toSignal(this.search.valueChanges, { initialValue: '' });

  protected readonly editLabel = $localize`:@@rm.edit:Edit`;
  protected readonly deleteLabel = $localize`:@@rm.delete:Delete`;
  protected readonly inUse = $localize`:@@rm.delete_blocked:A product uses it. Pick another method on that product first.`;
  protected readonly tableAria = $localize`:@@rm.title:Surrogate methods`;

  private readonly facts = computed(() =>
    methodFacts(registryFacts(this.enums.membersFor('surrogate_fact')(), this.isAr), this.isAr),
  );

  /** Every method with its labels worked out, newest first. */
  protected readonly methods = computed<MethodRow[]>(() => {
    const facts = this.facts();
    const label = (key: string) =>
      facts.find((f) => f.key === key)?.label ?? derivedFactByKey(key)?.label ?? key;
    return this.list().map((m) => {
      const mech = m.mechanism;
      return {
        m,
        name: methodName(m, this.isAr),
        question: mech.kind === 'flatAmount' ? '' : label(mech.fact),
        how: howLabel(mech.kind),
        mark: KIND_MARK[mech.kind],
        second: mech.column ? label(mech.column.fact) : null,
        used: m.usedBy.map((p) => ({
          key: p.key,
          label: (this.isAr ? p.labelAr : p.labelEn).trim() || p.labelEn,
        })),
      };
    });
  });

  protected readonly shown = computed(() => {
    const t = this.term().trim().toLowerCase();
    if (t === '') return this.methods();
    return this.methods().filter((r) =>
      [
        r.m.labelEn,
        r.m.labelAr,
        r.question,
        r.how,
        r.second ?? '',
        ...r.m.usedBy.flatMap((p) => [p.labelEn, p.labelAr]),
      ]
        .join(' ')
        .toLowerCase()
        .includes(t),
    );
  });

  constructor() {
    void this.enums.load('surrogate_fact');
    void this.load();
  }

  protected actionsAria(name: string): string {
    return $localize`:@@rm.actions_aria:Actions for ${name}:NAME:`;
  }

  protected open(m: MethodTemplate): void {
    void this.router.navigate(['/surrogate-methods', m.key]);
  }

  protected confirmDelete(r: MethodRow): void {
    const name = r.name;
    this.modal.confirm({
      nzTitle: $localize`:@@rm.delete_title:Delete “${name}:NAME:”?`,
      nzContent: $localize`:@@rm.delete_body2:It leaves the list. No product uses it.`,
      nzOkText: $localize`:@@rm.delete:Delete`,
      nzOkDanger: true,
      nzOnOk: async () => {
        await this.api.deleteMethodTemplate(r.m.key);
        this.message.success($localize`:@@rm.deleted:Method deleted.`);
        await this.load();
      },
    });
  }

  private async load(): Promise<void> {
    this.loading.set(true);
    try {
      this.list.set(newestFirst((await this.api.listMethodTemplates()).data));
    } finally {
      this.loading.set(false);
    }
  }
}
