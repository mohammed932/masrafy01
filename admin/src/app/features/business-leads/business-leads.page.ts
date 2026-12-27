import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  LOCALE_ID,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDropDownModule } from 'ng-zorro-antd/dropdown';
import { NzIconModule, provideNzIconsPatch } from 'ng-zorro-antd/icon';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalService } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { NzToolTipModule } from 'ng-zorro-antd/tooltip';
import {
  CopyOutline,
  DeleteOutline,
  DownOutline,
  SettingOutline,
  WhatsAppOutline,
} from '@ant-design/icons-angular/icons';
import { AuthService } from '@core/auth/auth.service';
import {
  PageHeaderComponent,
  SkeletonRowsComponent,
  StatusPillComponent,
  type StatusTone,
} from '@shared/ui';
import {
  BUSINESS_LEAD_STATUSES,
  BusinessLeadsApiService,
  type BusinessLeadCount,
  type BusinessLeadRow,
  type BusinessLeadStatus,
  type BusinessLeadSummary,
} from './business-leads.api.service';
import {
  BusinessSizeCardsComponent,
  type BusinessSizeCard,
} from './components/business-size-cards.component';

const PAGE_SIZE = 25;
/** The server's page ceiling — "Copy for Excel" walks the filtered list in pages this big. */
const EXPORT_PAGE_SIZE = 100;

/**
 * Business leads (v37.11.0) — the companies that asked for a business loan in the app. A
 * business loan is arranged by the team, not matched: the company said what it does and what
 * it earns a year, and left a number. Filters by company size (cards), activity and where the
 * team is with it; each row can be called on WhatsApp, moved New → Contacted → Closed, or
 * deleted (spam). The answers the form offers are edited on Manage values.
 */
@Component({
  selector: 'app-business-leads-page',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    RouterLink,
    NzButtonModule,
    NzDropDownModule,
    NzIconModule,
    NzSelectModule,
    NzTableModule,
    NzTagModule,
    NzToolTipModule,
    PageHeaderComponent,
    SkeletonRowsComponent,
    StatusPillComponent,
    BusinessSizeCardsComponent,
  ],
  providers: [
    provideNzIconsPatch([CopyOutline, DeleteOutline, DownOutline, SettingOutline, WhatsAppOutline]),
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="page">
      <app-page-header [title]="titleText" [subtitle]="subtitleText">
        <div class="header-actions">
          @if (canEditLists()) {
            <a
              nz-button
              nzType="default"
              routerLink="/lookups"
              [queryParams]="{ type: 'business_revenue' }"
            >
              <span nz-icon nzType="setting" nzTheme="outline"></span>
              <span i18n="@@bizleads.edit_lists">Edit the answers</span>
            </a>
          }
          <button
            nz-button
            nzType="primary"
            type="button"
            [disabled]="total() === 0 || copying()"
            [nzLoading]="copying()"
            (click)="copyForExcel()"
          >
            <span nz-icon nzType="copy" nzTheme="outline"></span>
            <span i18n="@@bizleads.copy">Copy list for Excel</span>
          </button>
        </div>
      </app-page-header>

      @if (summary(); as s) {
        <app-business-size-cards
          [cards]="sizeCards()"
          [selected]="sizeKey()"
          (sizeChange)="setSize($event)"
        />

        <div class="filters">
          <nz-select
            class="activity"
            [formControl]="activityControl"
            [nzPlaceHolder]="allActivitiesText"
            nzAllowClear
            [attr.aria-label]="activityAria"
          >
            @for (a of s.activities; track a.key) {
              <nz-option [nzValue]="a.key" [nzLabel]="countLabel(a)" />
            }
          </nz-select>

          <div class="chip-set" role="group" [attr.aria-label]="statusAria">
            @for (st of statuses; track st) {
              <nz-tag
                class="chip"
                nzMode="checkable"
                [nzChecked]="status() === st"
                (nzCheckedChange)="setStatus(st)"
                role="button"
                tabindex="0"
                [attr.aria-pressed]="status() === st"
                (keydown.enter)="setStatus(st)"
                (keydown.space)="setStatus(st, $event)"
              >
                {{ statusLabel(st) }} <span class="count">· {{ s.statuses[st] }}</span>
              </nz-tag>
            }
          </div>
        </div>
      }

      @if (loading()) {
        <app-skeleton-rows [rows]="6" [cols]="[2, 2, 1, 1, 1]" />
      } @else if (rows().length === 0) {
        <div class="empty">
          @if (filtered()) {
            <p i18n="@@bizleads.empty.filtered">No business leads match these filters.</p>
          } @else {
            <p i18n="@@bizleads.empty.title">No business leads yet.</p>
            <p class="muted" i18n="@@bizleads.empty.subtitle">
              They appear here when a company sends the business loan form in the app.
            </p>
          }
        </div>
      } @else {
        <div class="table-wrap">
          <nz-table
            [nzData]="rows()"
            [nzFrontPagination]="false"
            [nzTotal]="total()"
            [nzPageIndex]="pageIndex()"
            [nzPageSize]="pageSize"
            [nzShowPagination]="total() > pageSize"
            (nzPageIndexChange)="setPage($event)"
            nzSize="middle"
            class="leads-table"
          >
            <thead>
              <tr>
                <th i18n="@@bizleads.col.company">Company</th>
                <th i18n="@@bizleads.col.business">Business</th>
                <th i18n="@@bizleads.col.size">Size</th>
                <th i18n="@@bizleads.col.received">Received</th>
                <th i18n="@@bizleads.col.status">Status</th>
                <th class="actions-th">
                  <span class="sr-only" i18n="@@bizleads.col.actions">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              @for (row of rows(); track row.id) {
                <tr>
                  <td>
                    <div class="stack">
                      @if (row.contactName) {
                        <span class="name">{{ row.contactName }}</span>
                      } @else {
                        <span class="name muted" i18n="@@bizleads.no_name">No name given</span>
                      }
                      <bdi class="phone tabular" dir="ltr">+{{ row.phone }}</bdi>
                    </div>
                  </td>
                  <td>
                    <div class="stack">
                      <span>{{ activityOf(row) }}</span>
                      <span class="sub">{{ revenueOf(row) }}</span>
                    </div>
                  </td>
                  <td>
                    <app-status-pill [label]="sizeLabel(row.sizeKey)" tone="tonal" />
                  </td>
                  <td>
                    <div class="stack">
                      <span class="tabular">{{ received(row.createdAt) }}</span>
                      <span class="sub">{{ sourceLabel(row.source) }}</span>
                    </div>
                  </td>
                  <td>
                    <button
                      type="button"
                      class="status-trigger"
                      nz-dropdown
                      nzTrigger="click"
                      [nzDropdownMenu]="statusMenu"
                      [disabled]="!canChangeStatus() || savingId() === row.id"
                      [attr.aria-label]="statusChangeAria(row)"
                    >
                      <app-status-pill
                        [label]="statusLabel(row.status)"
                        [tone]="statusTone(row.status)"
                      />
                      @if (canChangeStatus()) {
                        <span
                          nz-icon
                          nzType="down"
                          nzTheme="outline"
                          class="chev"
                          aria-hidden="true"
                        ></span>
                      }
                    </button>
                    <nz-dropdown-menu #statusMenu="nzDropdownMenu">
                      <ul nz-menu>
                        @for (st of statuses; track st) {
                          <li
                            nz-menu-item
                            tabindex="0"
                            [nzSelected]="row.status === st"
                            (click)="changeStatus(row, st)"
                            (keydown.enter)="changeStatus(row, st)"
                          >
                            {{ statusLabel(st) }}
                          </li>
                        }
                      </ul>
                    </nz-dropdown-menu>
                  </td>
                  <td class="actions-cell">
                    <a
                      nz-button
                      nzType="text"
                      nzShape="circle"
                      [href]="whatsappHref(row)"
                      target="_blank"
                      rel="noopener"
                      nz-tooltip
                      [nzTooltipTitle]="whatsappText"
                      [attr.aria-label]="whatsappAria(row)"
                    >
                      <span nz-icon nzType="whats-app" nzTheme="outline"></span>
                    </a>
                    @if (canDelete()) {
                      <button
                        nz-button
                        nzType="text"
                        nzShape="circle"
                        nzDanger
                        type="button"
                        (click)="confirmRemove(row)"
                        nz-tooltip
                        [nzTooltipTitle]="deleteText"
                        [attr.aria-label]="deleteAria(row)"
                      >
                        <span nz-icon nzType="delete" nzTheme="outline"></span>
                      </button>
                    }
                  </td>
                </tr>
              }
            </tbody>
          </nz-table>
        </div>
      }
    </section>
  `,
  styles: [
    `
      .page {
        display: flex;
        flex-direction: column;
        gap: var(--space-5);
        max-width: var(--content-max-width);
        margin-inline: auto;
        padding: var(--space-5) var(--space-6);
      }
      .header-actions {
        display: flex;
        flex-wrap: wrap;
        gap: var(--space-2);
      }
      .header-actions [nz-icon] {
        margin-inline-end: var(--space-1-5);
      }
      /* ng-zorro's default button ships a literal white fill, which stays white on the dark
         canvas; the palette tokens follow the theme. */
      .header-actions a.ant-btn-default {
        background: var(--bg-surface);
        border-color: var(--border-default);
        color: var(--text-primary);
      }
      .header-actions a.ant-btn-default:hover {
        background: var(--bg-subtle);
        border-color: var(--border-strong);
        color: var(--text-primary);
      }

      .filters {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: var(--space-3) var(--space-4);
      }
      .activity {
        flex: 0 1 260px;
        min-inline-size: 200px;
      }
      .chip-set {
        display: inline-flex;
        flex-wrap: wrap;
        gap: var(--space-2);
      }
      .chip {
        cursor: pointer;
        margin-inline-end: 0;
      }
      .chip:focus-visible {
        outline: var(--focus-ring-width) solid var(--focus-ring-color);
        outline-offset: var(--focus-ring-offset);
      }
      .count {
        font-variant-numeric: tabular-nums lining-nums;
        opacity: 0.75;
      }

      .table-wrap {
        background: var(--bg-surface);
        border-radius: var(--radius-lg);
        border: 1px solid var(--border-default);
        overflow-x: auto;
      }
      .leads-table :where(th) {
        font-size: var(--text-xxs);
        font-weight: var(--font-weight-bold);
        text-transform: uppercase;
        letter-spacing: 0.1em;
        color: var(--text-tertiary);
      }
      .stack {
        display: flex;
        flex-direction: column;
        gap: var(--space-0-5);
        min-inline-size: 0;
      }
      .name {
        font-size: var(--text-sm);
        font-weight: var(--font-weight-semibold);
        color: var(--text-primary);
        overflow-wrap: anywhere;
      }
      .phone,
      .sub {
        font-size: var(--text-xs);
        color: var(--text-tertiary);
      }
      .muted {
        color: var(--text-tertiary);
        font-weight: var(--font-weight-regular);
      }
      .tabular {
        font-variant-numeric: tabular-nums lining-nums;
        font-feature-settings: var(--font-feature-tabular);
      }
      .status-trigger {
        display: inline-flex;
        align-items: center;
        gap: var(--space-1);
        padding: 0;
        border: 0;
        background: none;
        cursor: pointer;
        font: inherit;
        color: var(--text-tertiary);
        border-radius: var(--radius-pill);
      }
      .status-trigger:disabled {
        cursor: default;
      }
      .status-trigger:focus-visible {
        outline: var(--focus-ring-width) solid var(--focus-ring-color);
        outline-offset: var(--focus-ring-offset);
      }
      .chev {
        font-size: var(--text-xxs);
      }
      .actions-th {
        inline-size: 96px;
      }
      .actions-cell {
        text-align: end;
        white-space: nowrap;
      }
      .sr-only {
        position: absolute;
        inline-size: 1px;
        block-size: 1px;
        overflow: hidden;
        clip: rect(0 0 0 0);
        white-space: nowrap;
      }

      .empty {
        padding: var(--space-8) var(--space-6);
        text-align: center;
        background: var(--bg-surface);
        border-radius: var(--radius-lg);
        border: 1px dashed var(--border-default);
      }
      .empty p {
        margin: 0 0 var(--space-2);
        color: var(--text-primary);
      }
      .empty .muted {
        margin: 0;
        font-size: var(--text-sm);
      }

      @media (max-width: 640px) {
        .page {
          padding: var(--space-4);
        }
      }
    `,
  ],
})
export class BusinessLeadsPageComponent implements OnInit {
  private readonly api = inject(BusinessLeadsApiService);
  private readonly auth = inject(AuthService);
  private readonly message = inject(NzMessageService);
  private readonly modal = inject(NzModalService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly arabic = !inject(LOCALE_ID).startsWith('en');
  private readonly dateFormat = new Intl.DateTimeFormat(inject(LOCALE_ID), {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  protected readonly statuses = BUSINESS_LEAD_STATUSES;
  protected readonly pageSize = PAGE_SIZE;

  protected readonly summary = signal<BusinessLeadSummary | null>(null);
  protected readonly rows = signal<readonly BusinessLeadRow[]>([]);
  protected readonly total = signal(0);
  protected readonly loading = signal(true);
  protected readonly copying = signal(false);
  protected readonly savingId = signal<string | null>(null);

  // The filters, mirrored into the URL so a filtered list can be shared and survives a reload.
  protected readonly sizeKey = signal<string | null>(null);
  protected readonly activityKey = signal<string | null>(null);
  protected readonly status = signal<BusinessLeadStatus | null>(null);
  protected readonly pageIndex = signal(1);
  protected readonly activityControl = new FormControl<string | null>(null);

  protected readonly filtered = computed(
    () => this.sizeKey() !== null || this.activityKey() !== null || this.status() !== null,
  );

  protected readonly sizeCards = computed<BusinessSizeCard[]>(() => {
    const s = this.summary();
    if (!s) return [];
    return [
      { key: null, label: this.allSizesText, count: s.total },
      ...s.sizes.map((size) => ({ key: size.key, label: this.labelOf(size), count: size.count })),
    ];
  });

  protected readonly canChangeStatus = computed(() => {
    const role = this.auth.role();
    return role === 'super_admin' || role === 'sales_manager' || role === 'sales_agent';
  });
  protected readonly canDelete = computed(() => {
    const role = this.auth.role();
    return role === 'super_admin' || role === 'sales_manager';
  });
  /** Manage values is super_admin's (its route guard), so the link is too. */
  protected readonly canEditLists = computed(() => this.auth.role() === 'super_admin');

  protected readonly titleText = $localize`:@@bizleads.title:Business leads`;
  protected readonly subtitleText = $localize`:@@bizleads.subtitle:Companies that asked for a business loan in the app. The team calls them back.`;
  protected readonly allSizesText = $localize`:@@bizleads.sizes.all:All sizes`;
  protected readonly allActivitiesText = $localize`:@@bizleads.activity.all:All activities`;
  protected readonly activityAria = $localize`:@@bizleads.activity.aria:Filter by business activity`;
  protected readonly statusAria = $localize`:@@bizleads.status.aria:Filter by status`;
  protected readonly whatsappText = $localize`:@@bizleads.whatsapp:Message on WhatsApp`;
  protected readonly deleteText = $localize`:@@bizleads.delete:Delete`;

  ngOnInit(): void {
    const q = this.route.snapshot.queryParamMap;
    this.sizeKey.set(q.get('size'));
    this.activityKey.set(q.get('activity'));
    const st = q.get('status');
    this.status.set(isStatus(st) ? st : null);
    const page = Number(q.get('page'));
    this.pageIndex.set(Number.isInteger(page) && page > 1 ? page : 1);
    this.activityControl.setValue(this.activityKey(), { emitEvent: false });
    this.activityControl.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((key) => {
      this.activityKey.set(key ?? null);
      this.pageIndex.set(1);
      void this.reload(false);
    });
    void this.reload(true);
  }

  protected setSize(key: string | null): void {
    this.sizeKey.set(key);
    this.pageIndex.set(1);
    void this.reload(false);
  }

  protected setStatus(st: BusinessLeadStatus, event?: Event): void {
    event?.preventDefault();
    this.status.set(this.status() === st ? null : st);
    this.pageIndex.set(1);
    void this.reload(false);
  }

  protected setPage(page: number): void {
    this.pageIndex.set(page);
    void this.reload(false);
  }

  protected async changeStatus(row: BusinessLeadRow, next: BusinessLeadStatus): Promise<void> {
    if (row.status === next || !this.canChangeStatus()) return;
    this.savingId.set(row.id);
    try {
      const saved = await this.api.setStatus(row.id, next);
      this.rows.update((list) => list.map((r) => (r.id === saved.id ? saved : r)));
      this.summary.set(await this.api.summary());
      // Filtered by the status it just left: it no longer belongs on this page.
      if (this.status() !== null && this.status() !== next) await this.reload(false);
    } catch {
      // The error interceptor has shown the reason; the row keeps the status it had.
    } finally {
      this.savingId.set(null);
    }
  }

  /** Deleting is for spam and duplicates, and cannot be undone — so it asks first. */
  protected confirmRemove(row: BusinessLeadRow): void {
    this.modal.confirm({
      nzTitle: $localize`:@@bizleads.delete.confirm:Delete this lead for good?`,
      nzContent: $localize`:@@bizleads.delete.body:The team will no longer see the request from ${this.nameOf(row)}:NAME:. This cannot be undone.`,
      nzOkText: $localize`:@@bizleads.delete.ok:Delete lead`,
      nzOkDanger: true,
      nzOnOk: () => this.remove(row),
    });
  }

  private async remove(row: BusinessLeadRow): Promise<void> {
    try {
      await this.api.remove(row.id);
      this.message.success($localize`:@@bizleads.deleted:Lead deleted.`);
      // The last row of a later page: step back so the page is not empty.
      if (this.rows().length === 1 && this.pageIndex() > 1) this.pageIndex.update((p) => p - 1);
      await this.reload(true);
    } catch {
      // Shown by the error interceptor.
    }
  }

  /**
   * Every lead under the current filters as tab-separated rows — paste into Excel. A cell that
   * starts with `=`, `+`, `-` or `@` is prefixed with `'` so a spreadsheet cannot run it.
   */
  protected async copyForExcel(): Promise<void> {
    this.copying.set(true);
    try {
      const all: BusinessLeadRow[] = [];
      for (let page = 0; ; page++) {
        const res = await this.api.list({
          sizeKey: this.sizeKey(),
          activityKey: this.activityKey(),
          status: this.status(),
          pageIndex: page,
          pageSize: EXPORT_PAGE_SIZE,
        });
        all.push(...res.data);
        if (res.data.length < EXPORT_PAGE_SIZE || all.length >= res.pagination.total) break;
      }
      const header = [
        $localize`:@@bizleads.export.date:Date`,
        $localize`:@@bizleads.col.size:Size`,
        $localize`:@@bizleads.export.activity:Activity`,
        $localize`:@@bizleads.export.revenue:Revenues per year`,
        $localize`:@@bizleads.export.mobile:Mobile`,
        $localize`:@@bizleads.export.name:Name`,
        $localize`:@@bizleads.export.source:Source`,
        $localize`:@@bizleads.col.status:Status`,
      ];
      const lines = all.map((r) => [
        this.received(r.createdAt),
        this.sizeLabel(r.sizeKey),
        this.activityOf(r),
        this.revenueOf(r),
        `+${r.phone}`,
        r.contactName ?? '',
        r.source,
        this.statusLabel(r.status),
      ]);
      const tsv = [header, ...lines].map((cells) => cells.map(excelCell).join('\t')).join('\n');
      await navigator.clipboard.writeText(tsv);
      this.message.success(
        $localize`:@@bizleads.copied:Copied ${all.length}:COUNT: leads. Paste them into Excel.`,
      );
    } catch {
      this.message.error($localize`:@@bizleads.copy_failed:The list could not be copied.`);
    } finally {
      this.copying.set(false);
    }
  }

  protected countLabel(c: BusinessLeadCount): string {
    return `${this.labelOf(c)} · ${c.count}`;
  }

  protected activityOf(row: BusinessLeadRow): string {
    return this.arabic ? row.activityLabelAr : row.activityLabelEn;
  }

  protected revenueOf(row: BusinessLeadRow): string {
    return this.arabic ? row.revenueLabelAr : row.revenueLabelEn;
  }

  protected sizeLabel(key: string): string {
    const size = this.summary()?.sizes.find((s) => s.key === key);
    return size ? this.labelOf(size) : key;
  }

  protected statusLabel(st: BusinessLeadStatus): string {
    switch (st) {
      case 'new':
        return $localize`:@@bizleads.status.new:New`;
      case 'contacted':
        return $localize`:@@bizleads.status.contacted:Contacted`;
      case 'closed':
        return $localize`:@@bizleads.status.closed:Closed`;
    }
  }

  protected statusTone(st: BusinessLeadStatus): StatusTone {
    switch (st) {
      case 'new':
        return 'info';
      case 'contacted':
        return 'warning';
      case 'closed':
        return 'neutral';
    }
  }

  protected sourceLabel(source: string): string {
    return source === 'app' ? $localize`:@@bizleads.source.app:From the app` : source;
  }

  protected received(iso: string): string {
    return this.dateFormat.format(new Date(iso));
  }

  protected whatsappHref(row: BusinessLeadRow): string {
    return `https://wa.me/${row.phone}`;
  }

  protected whatsappAria(row: BusinessLeadRow): string {
    return $localize`:@@bizleads.whatsapp.aria:Message ${this.nameOf(row)}:NAME: on WhatsApp`;
  }

  protected deleteAria(row: BusinessLeadRow): string {
    return $localize`:@@bizleads.delete.aria:Delete the lead from ${this.nameOf(row)}:NAME:`;
  }

  protected statusChangeAria(row: BusinessLeadRow): string {
    return $localize`:@@bizleads.status.change_aria:Status of ${this.nameOf(row)}:NAME:: ${this.statusLabel(row.status)}:STATUS:`;
  }

  private nameOf(row: BusinessLeadRow): string {
    return row.contactName ?? `+${row.phone}`;
  }

  private labelOf(c: { labelEn: string; labelAr: string }): string {
    return this.arabic ? c.labelAr : c.labelEn;
  }

  private async reload(withSummary: boolean): Promise<void> {
    this.loading.set(true);
    this.syncUrl();
    try {
      const [page, summary] = await Promise.all([
        this.api.list({
          sizeKey: this.sizeKey(),
          activityKey: this.activityKey(),
          status: this.status(),
          pageIndex: this.pageIndex() - 1,
          pageSize: PAGE_SIZE,
        }),
        withSummary || this.summary() === null ? this.api.summary() : Promise.resolve(null),
      ]);
      this.rows.set(page.data);
      this.total.set(page.pagination.total);
      if (summary) this.summary.set(summary);
    } catch {
      this.rows.set([]);
      this.total.set(0);
    } finally {
      this.loading.set(false);
    }
  }

  private syncUrl(): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      replaceUrl: true,
      queryParams: {
        size: this.sizeKey(),
        activity: this.activityKey(),
        status: this.status(),
        page: this.pageIndex() > 1 ? this.pageIndex() : null,
      },
    });
  }
}

function isStatus(value: string | null): value is BusinessLeadStatus {
  return value !== null && (BUSINESS_LEAD_STATUSES as readonly string[]).includes(value);
}

/** One spreadsheet cell: no tab or line break inside, and no formula at the front. */
function excelCell(value: string): string {
  const flat = value.replace(/[\t\r\n]+/g, ' ');
  return /^[=+\-@]/.test(flat) ? `'${flat}` : flat;
}
