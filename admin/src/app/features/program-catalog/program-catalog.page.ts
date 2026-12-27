import {
  ChangeDetectionStrategy,
  Component,
  LOCALE_ID,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { CommonModule, NgTemplateOutlet } from '@angular/common';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { toSignal } from '@angular/core/rxjs-interop';
import { NzIconModule, provideNzIconsPatch } from 'ng-zorro-antd/icon';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzToolTipModule } from 'ng-zorro-antd/tooltip';
import { NzModalService } from 'ng-zorro-antd/modal';
import { NzDrawerService } from 'ng-zorro-antd/drawer';
import { NzMessageService } from 'ng-zorro-antd/message';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import {
  PlusOutline,
  EditOutline,
  DeleteOutline,
  SearchOutline,
  HistoryOutline,
  InboxOutline,
  AppstoreOutline,
  CheckCircleOutline,
  PoweroffOutline,
  FunctionOutline,
  ArrowRightOutline,
  ExclamationCircleOutline,
} from '@ant-design/icons-angular/icons';
import {
  PageHeaderComponent,
  RailTabsComponent,
  StatStripComponent,
  openFormDrawer,
  type RailTabItem,
  type StatStripItem,
} from '@shared/ui';
import {
  LOAN_CATEGORIES,
  canonicalCategories,
  categoryLabel,
  isLoanCategory,
  type LoanCategory,
} from '@core/loan-category';
import { incomeBasisLabel } from '@core/income-basis';
import { LookupsApiService, type EnumerationRow } from '../lookups/lookups.api.service';
import {
  EnumerationEditDrawerComponent,
  type EnumerationEditDrawerData,
} from '@shared/lookups/enumeration-edit.drawer';
import { BankProgramsApiService } from '@features/bank-programs/bank-programs.api.service';
import {
  incomeMethodLabel,
  registryFacts,
  type IncomeAssumptionStrategy,
  type SurrogateProductSummary,
} from '@features/bank-programs/bank-programs.types';
import { PlatformEnumerationsService } from '@core/platform-enumerations/platform-enumerations.service';
import {
  buildBoard,
  soldWith,
  isNoPayslip as isNoPayslipName,
  type BasisFilter,
  type CategoryFilter,
  type ProductCard,
} from './catalog-board';
import { CATALOG_BASE, CATALOG_NEW, PRODUCT_BASE } from './program-catalog.paths';
import {
  DeleteProductDialogComponent,
  type DeleteProductDialogData,
} from './delete-product.dialog';

const ENUM_TYPE = 'program_name';

/**
 * Program catalog — the predefined loan program names that feed the bank-program
 * builder's "Program name" picker. A name is JUST A NAME: it carries no lending
 * values of its own — every bank program authors its own specs. Names are DATA
 * (Principle II).
 *
 * One flat list, not per-category lanes: a name can be offered under several loan
 * types, so it has no single lane to sit in. Each card OPENS the name, where the
 * per-category assignment is configured — which loan types may offer it. The card
 * shows that summary, so the list answers "what is left to set up?" without opening
 * anything.
 *
 * SURROGATE PRODUCTS ARE ON THIS BOARD, behind the Surrogate chip — they were their own
 * top-level section, two clicks from the names they are sold under. A product is the
 * CALCULATION a no-payslip name quotes off, so it is not a peer of a name and cannot share
 * a grid with one: a name and its product frequently share a key (`compound_owner` is
 * both), and one merged list prints that key twice. Products are containers here — a
 * product card lists the names taking their calculation from it, each one a link.
 *
 * WHICH LEAVES A HOLE, and the third group closes it: a name may be sold surrogate and
 * link to NO product. Rendered only inside product cards, those names would be reachable
 * from nowhere. See `catalog-board.ts`, which owns every join on this screen and is where
 * the cases that only fail silently are tested.
 *
 * Super-admin only (route-guarded).
 */
@Component({
  selector: 'app-program-catalog-page',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    RouterLink,
    NzIconModule,
    NzButtonModule,
    NzInputModule,
    NzToolTipModule,
    NgTemplateOutlet,
    PageHeaderComponent,
    RailTabsComponent,
    StatStripComponent,
  ],
  providers: [
    provideNzIconsPatch([
      PlusOutline,
      EditOutline,
      DeleteOutline,
      SearchOutline,
      HistoryOutline,
      InboxOutline,
      AppstoreOutline,
      CheckCircleOutline,
      PoweroffOutline,
      FunctionOutline,
      ArrowRightOutline,
      ExclamationCircleOutline,
    ]),
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="page">
      <app-page-header
        eyebrow="Reference data"
        i18n-eyebrow="@@program_catalog.eyebrow"
        title="Program catalog"
        i18n-title="@@program_catalog.title"
        subtitle="Curated loan program names — Doctor, Military, New Car. Pick these in the bank-program builder instead of free-typing. Open a name to set how its income is worked out and which loan types offer it."
        i18n-subtitle="@@program_catalog.subtitle"
      />

      @if (!loading()) {
        <app-stat-strip
          [items]="stats()"
          ariaLabel="Program catalog statistics"
          i18n-ariaLabel="@@program_catalog.stats.aria"
        />
      }

      <div class="toolbar">
        <nz-input-group [nzPrefix]="searchIcon" class="search">
          <input
            nz-input
            [formControl]="searchControl"
            placeholder="Search program names…"
            i18n-placeholder="@@program_catalog.search"
            aria-label="Search program names"
            i18n-aria-label="@@program_catalog.search"
          />
        </nz-input-group>
        <ng-template #searchIcon>
          <span nz-icon nzType="search" nzTheme="outline" aria-hidden="true"></span>
        </ng-template>
        <span class="toolbar-spacer"></span>
        <!-- ONE action, and it names the errand rather than the object. It used to change
             WHICH KIND OF OBJECT it made depending on the filter — a name on two chips, a
             surrogate product on the third — so the same button in the same place did two
             different things and neither was discoverable from the other.

             Income proof side ONLY. A program added here is always sold against a payslip:
             a surrogate program comes with its own questions and its own equation for the
             income, written in code and put in by the seeds, so the Surrogate side has
             nothing an operator can add. A button there would open a form for the OTHER
             side's kind of program. Shown on an empty board too, whatever the tab, because
             the empty state below says to add the first one. -->
        @if (canAdd()) {
          <a nz-button nzType="primary" class="add-btn" [routerLink]="newNameLink">
            <span nz-icon nzType="plus" nzTheme="outline"></span>
            <span i18n="@@program_catalog.dialog.add">Add program</span>
          </a>
        }
        <!-- The no-payslip side's own errand: a new PRODUCT, as the first step of the
             product wizard on a full page (v33.3.0) — no side sheet in between. -->
        @if (showSurrogate() && !loading()) {
          <a nz-button nzType="primary" class="add-btn" [routerLink]="[productBase, 'new']">
            <span nz-icon nzType="plus" nzTheme="outline"></span>
            <span i18n="@@program_catalog.product.new">New product</span>
          </a>
        }
      </div>

      @if (loading()) {
        <div class="cards" aria-hidden="true">
          @for (c of skeletonCards; track c) {
            <span class="sk sk-card"></span>
          }
        </div>
      } @else if (isEmpty()) {
        @if (search().trim()) {
          <div class="board-empty">
            <span nz-icon nzType="search" nzTheme="outline" aria-hidden="true"></span>
            <p i18n="@@program_catalog.no_matches">No programs match “{{ search() }}”.</p>
          </div>
        } @else {
          <div class="board-empty">
            <span nz-icon nzType="inbox" nzTheme="outline" aria-hidden="true"></span>
            <p i18n="@@program_catalog.empty">No programs here yet — add the first one.</p>
          </div>
        }
      } @else {
        <!-- TWO states, and they are a real tablist. Income basis is a facet of a NAME —
             the same "Doctors — Practice" is sold against a payslip by one bank and against
             a years-in-practice table by another, so a lane split printed it twice and each
             copy told half the truth. But the two sides hold different OBJECTS (names on one,
             the calculations a no-payslip name quotes off on the other), so what the control
             switches is the panel, not a filter over one grid — which is what the deleted
             "All" chip could never be: one unheaded run of mixed cards that changed shape
             halfway down and needed its own pair of headings to be readable.

             The shared segmented rail, not three bespoke chips: one inset track, one raised
             segment, one kind of card on stage — and the keyboard contract (roving tabindex,
             arrows mirrored in RTL) comes with it rather than being copied wrong here. -->
        <app-rail-tabs
          appearance="segmented"
          [uniform]="true"
          class="basis-rail"
          idPrefix="basis"
          [items]="basisChips()"
          [activeId]="basisFilter()"
          [ariaLabel]="basisFilterAria"
          (select)="setBasis(asBasis($event))"
        />

        <!-- The live segment IS the heading: it carries the label, the note that says what
             the panel holds, and the count. A second heading repeating it inside the panel
             is the same words twice, one gap apart. -->
        @if (showProof()) {
          <section
            class="basis-panel lane-group"
            role="tabpanel"
            id="basis-panel-payslip"
            aria-labelledby="basis-tab-payslip"
          >
            <!-- Same ?cat= facet as the no-payslip panel: a name is offered under one or
                 more loan types, so this narrows the list without changing what is on stage. -->
            <app-rail-tabs
              appearance="pill"
              idPrefix="cat-proof"
              [items]="proofCategoryChips()"
              [activeId]="categoryFilter()"
              [ariaLabel]="categoryFilterAria"
              (select)="setCategory(asCategory($event))"
            />

            @if (proofNames().length > 0) {
              <ul class="cards" role="list">
                @for (r of proofNames(); track r.id) {
                  <ng-container
                    [ngTemplateOutlet]="nameCard"
                    [ngTemplateOutletContext]="{ r: r }"
                  />
                }
              </ul>
            } @else {
              <div class="board-empty">
                <span nz-icon nzType="inbox" nzTheme="outline" aria-hidden="true"></span>
                @if (surrogateFilterActive()) {
                  <p i18n="@@program_catalog.proof.no_match">
                    No payslip program name matches this filter.
                  </p>
                } @else {
                  <p i18n="@@program_catalog.proof.empty">
                    No name is sold against a payslip yet. Add a program name and it starts here.
                  </p>
                }
              </div>
            }
          </section>
        }

        @if (showSurrogate()) {
          <div
            class="basis-panel"
            role="tabpanel"
            id="basis-panel-no_payslip"
            aria-labelledby="basis-tab-no_payslip"
          >
            <!-- A calculation is sold under whichever loan types the names selling it are
                 offered under — several at once, routinely (the compound guarantee sells
                 under Personal, Car AND Mortgage from one product). So this is a facet over
                 the panel, not a second tablist: picking one narrows both lanes below
                 (product cards and the names taking no product's calculation) without
                 changing which OBJECT is on screen, unlike the basis rail above it. -->
            <app-rail-tabs
              appearance="pill"
              idPrefix="cat"
              [items]="categoryChips()"
              [activeId]="categoryFilter()"
              [ariaLabel]="categoryFilterAria"
              (select)="setCategory(asCategory($event))"
            />

            <section class="lane-group">
              @if (products().length > 0) {
                <ul class="cards" role="list">
                  @for (c of products(); track c.product.key) {
                    <ng-container
                      [ngTemplateOutlet]="productCard"
                      [ngTemplateOutletContext]="{ c: c }"
                    />
                  }
                </ul>
              }
              @if (products().length === 0) {
                @if (surrogateFilterActive()) {
                  <div class="board-empty">
                    <span nz-icon nzType="function" nzTheme="outline" aria-hidden="true"></span>
                    <p i18n="@@program_catalog.surrogate.no_match">
                      No calculation matches this filter.
                    </p>
                  </div>
                } @else {
                  <div class="board-empty">
                    <span nz-icon nzType="function" nzTheme="outline" aria-hidden="true"></span>
                    <p i18n="@@program_catalog.surrogate.empty3">
                      No calculation for a customer with no payslip yet. Add the first one with New
                      product.
                    </p>
                  </div>
                }
              }
            </section>
          </div>
        }

        @if (deprecated().length > 0) {
          <section class="lane-group">
            <h2 class="lane-head muted">
              <span nz-icon nzType="history" nzTheme="outline" aria-hidden="true"></span>
              <span i18n="@@program_catalog.deprecated">Deprecated</span>
              <span class="lane-n">{{ deprecated().length }}</span>
            </h2>
            <ul class="cards" role="list">
              @for (r of deprecated(); track r.id) {
                <li class="card deprecated">
                  <div class="card-head">
                    <span class="chip" data-tone="warning" aria-hidden="true">
                      <span nz-icon nzType="history" nzTheme="outline"></span>
                    </span>
                    <span class="name">{{ nameOf(r) }}</span>
                  </div>
                  <div class="card-foot">
                    <span class="tag warn">{{ deprecatedLabel }}</span>
                    <span class="foot-spacer"></span>
                    <div class="row-actions">
                      <button
                        class="icon-action"
                        type="button"
                        (click)="edit(r)"
                        nz-tooltip
                        nzTooltipTitle="Edit"
                        i18n-nzTooltipTitle="@@program_catalog.edit"
                        [attr.aria-label]="editLabel"
                      >
                        <span nz-icon nzType="edit" nzTheme="outline"></span>
                      </button>
                      <!-- Delete belongs here most of all: a deprecated name is one
                           somebody already decided is finished, and the row only stays
                           to explain keys old programs carry. When nothing carries it,
                           the tombstone is noise. -->
                      <button
                        class="icon-action danger"
                        type="button"
                        (click)="confirmDelete(r)"
                        nz-tooltip
                        nzTooltipTitle="Delete"
                        i18n-nzTooltipTitle="@@program_catalog.delete"
                        [attr.aria-label]="deleteLabel"
                      >
                        <span nz-icon nzType="delete" nzTheme="outline"></span>
                      </button>
                    </div>
                  </div>
                </li>
              }
            </ul>
          </section>
        }
      }

      <ng-template #nameCard let-r="r" let-unlinked="unlinked">
        <li class="card is-name" [class.muted]="!r.active" [class.is-surrogate]="isNoPayslip(r)">
          <!-- The whole card opens the name: one anchor, stretched over the card by
               ::after, with the action row lifted above it. A row of small
               "configure" links instead would give every card three competing
               targets and still leave the biggest one dead. -->
          <a class="open" [routerLink]="[r.key]" [attr.aria-label]="openLabel(r)">
            <span class="card-head">
              <span class="chip" [attr.data-tone]="r.active ? 'brand' : 'muted'" aria-hidden="true">
                <span
                  nz-icon
                  [nzType]="r.active ? 'appstore' : 'poweroff'"
                  nzTheme="outline"
                ></span>
              </span>
              <span class="name">{{ nameOf(r) }}</span>
            </span>

            <span class="config">
              @if (categoriesOf(r).length === 0) {
                <span class="cat-none" i18n="@@program_catalog.card.parked">No loan types yet</span>
              } @else {
                <span class="cats">
                  @for (c of categoriesOf(r); track c) {
                    <span class="cat" [style.--cat-accent]="'var(--color-cat-' + c + ')'">
                      <span class="cat-dot" aria-hidden="true"></span>
                      {{ label(c) }}
                    </span>
                  }
                </span>
                <!-- WHICH figure a bank works the income out from is the BANK's answer,
                     entered on its own program. The board says only how this name may be
                     sold; naming a fact here was a second, weaker claim that no quote
                     ever read. -->
                @if (!isNoPayslip(r) && noPayslipPrograms(r) > 0) {
                  <!-- The contradiction worth colour: banks ARE selling this name without a
                       payslip, on a name the catalog says is payslip-only. One of the two
                       is wrong, and only a human knows which. -->
                  <span class="q-none" i18n="@@program_catalog.card.unmarked_no_payslip"
                    >Banks sell this on a surrogate basis, but the name is not marked for it</span
                  >
                }
              }
            </span>
          </a>

          <div class="card-foot">
            <!-- Does any bank actually sell this name? The row actions are
                 hover-only, so the board has to answer it at rest. -->
            <span class="usage" [class.zero]="usageOf(r).programs === 0">
              @if (usageOf(r).programs === 0) {
                <span i18n="@@program_catalog.usage.none">Not offered yet</span>
              } @else {
                {{ usageLabel(r) }}
              }
            </span>
            <!-- The one badge worth a colour on this board: a program typed "no
                 payslip" whose bank never entered a table produces NO income and
                 says nothing to the customer. Gated on the COUNT alone now — the
                 lane flag it used to also require is gone, and the count is the
                 fact. -->
            @if (missingTables(r) > 0) {
              <span class="tag warn">{{ missingTableLabel(r) }}</span>
            }
            <!-- Only the half of this group that is actually broken. A name stating its own
                 calculation quotes perfectly well, and badging those too put a tag on nine
                 cards out of eleven — at which point the row of colour says nothing and the
                 two that need a human are the hardest to find. Same rule the Inactive pill
                 on this board already follows: only the exception is badged. -->
            @if (unlinked === 'nothing') {
              <span class="tag warn" i18n="@@program_catalog.card.no_calculation"
                >Works out no income</span
              >
            }
            <!-- Only the EXCEPTION is badged. Nearly every name is active, so an
                 ACTIVE pill on all sixteen cards said nothing and cost a row of
                 colour; absence now means active. -->
            @if (!r.active) {
              <span class="tag">{{ inactiveLabel }}</span>
            }
            <span class="foot-spacer"></span>
            <div class="row-actions">
              <button
                class="icon-action"
                type="button"
                (click)="edit(r)"
                nz-tooltip
                nzTooltipTitle="Edit"
                i18n-nzTooltipTitle="@@program_catalog.edit"
                [attr.aria-label]="editLabel"
              >
                <span nz-icon nzType="edit" nzTheme="outline"></span>
              </button>
              <button
                class="icon-action"
                type="button"
                (click)="toggleActive(r, !r.active)"
                nz-tooltip
                [nzTooltipTitle]="r.active ? deactivateLabel : activateLabel"
                [attr.aria-label]="r.active ? deactivateLabel : activateLabel"
              >
                <span nz-icon nzType="poweroff" nzTheme="outline"></span>
              </button>
              <!-- Delete, with no deprecate beside it. Two ways to retire a name
                   read as a choice the operator has to understand, and the safe one
                   left a tombstone card nobody could ever clear. This board now
                   offers deactivate (reversible, keeps the name pickable-later) and
                   delete (permanent, refused while anything points at the key) —
                   deprecation stays a stored state the tail section still renders,
                   it is simply no longer something this screen creates. -->
              <button
                class="icon-action danger"
                type="button"
                (click)="confirmDelete(r)"
                nz-tooltip
                nzTooltipTitle="Delete"
                i18n-nzTooltipTitle="@@program_catalog.delete"
                [attr.aria-label]="deleteLabel"
              >
                <span nz-icon nzType="delete" nzTheme="outline"></span>
              </button>
            </div>
            <!-- The same affordance the product card carries, in the same corner: the
                 action row is hover-only, so without it the foot's end edge is empty at
                 rest on one grid and arrowed on the other — two boards ten pixels apart
                 that open the same way and only one of them says so. -->
            <span class="go" aria-hidden="true">
              <span nz-icon nzType="arrow-right" nzTheme="outline"></span>
            </span>
          </div>
          <p class="card-dates">{{ datesLine(r.createdAt, r.updatedAt) }}</p>
        </li>
      </ng-template>

      <!-- NOT one big anchor. The action row holds real buttons, and a control inside an
           <a> is invalid HTML — the browser closes the outer one and the inner target wins
           the whole card. So the title is a stretched link and the row is a SIBLING lifted
           above its overlay, exactly how the name card escapes the same overlay. -->
      <ng-template #productCard let-c="c">
        <li class="card is-product" [class.muted]="!c.product.active">
          <a
            class="open"
            [routerLink]="[productBase, c.product.key]"
            [attr.aria-label]="openProductLabel(c)"
          >
            <span class="card-head">
              <span class="chip" data-tone="surrogate" aria-hidden="true">
                <span nz-icon nzType="function" nzTheme="outline"></span>
              </span>
              <span class="name">{{ productName(c) }}</span>
            </span>
            <span class="config">
              <span class="q-count">{{ reads(c.product) }}</span>
              <!-- Which loan TYPES this calculation is sold under — the union of every
                   selling name's own assignment, not a fact about the product itself (one
                   product routinely sells under several: the compound guarantee sells under
                   Personal, Car and Mortgage at once). Absence means no selling name has been
                   assigned a loan type yet, which the "No catalog name sells this yet" tag
                   below already says. -->
              @if (c.categories.length > 0) {
                <span class="cats">
                  @for (cat of c.categories; track cat) {
                    <span class="cat" [style.--cat-accent]="'var(--color-cat-' + cat + ')'">
                      <span class="cat-dot" aria-hidden="true"></span>
                      {{ label(cat) }}
                    </span>
                  }
                </span>
              }
            </span>
          </a>

          <div class="sold-as">
            @if (c.names.length === 0 && c.product.capOnly) {
              <!-- NOT the warn tag. A cap-only product works out no income, so the catalog
                   refuses to let any name sell it (SURROGATE_PRODUCT_CAP_ONLY) — asking for one
                   was asking for the one thing the operator cannot do. It is sold by a bank
                   capping its own program by the answer, which the foot line counts. -->
              <span class="tag" i18n="@@sp.cap_only">Sold as a cap on each bank's program</span>
            } @else if (c.names.length === 0) {
              <!-- The actionable state, so a warn tag rather than the disabled-ink metadata
                   line it shipped as: a calculation nothing sells quotes for nobody, and the
                   disabled ink token sits under 4.5:1 for a sentence somebody must read. -->
              <span class="tag warn" i18n="@@sp.unused">No catalog name sells this yet</span>
            }
            <!-- The names that sell this, EXCEPT one that only repeats the product's own title —
                 that read as a duplicate of the heading. A name an operator just added under
                 a different label is exactly what they came back to the board to find, so it
                 shows, as a chip that opens that name. -->
            @for (n of soldNames(c).shown; track n.id) {
              <a class="name-chip" [routerLink]="[nameBase, n.key]">{{ nameOf(n) }}</a>
            }
            @for (k of c.orphanNameKeys; track k) {
              <span class="name-chip is-orphan" [attr.title]="orphanTitle">{{ k }}</span>
            }
          </div>

          <div class="card-foot">
            <span class="usage" [class.zero]="c.programs === 0 && c.capPrograms === 0">
              @if (c.programs > 0) {
                {{ productUsageLabel(c) }}
              } @else if (c.capPrograms > 0) {
                <!-- A product that works out no income is sold through no catalog name — the
                     link is refused — so the walk above finds nothing however many banks use
                     it. Saying "no bank quotes from it" about a product three banks cap by
                     was simply false, and it read as the one card nobody had finished. -->
                {{ productCapUsageLabel(c) }}
              } @else {
                <!-- Not the name card's "Not offered yet": a product is not offered to
                     anybody, it is what a bank program quotes FROM. Borrowing the name's
                     wording here would have the card claim the wrong thing about itself. -->
                <span i18n="@@program_catalog.product.unquoted">No bank quotes from it yet</span>
              }
            </span>
            @if (c.missingTables > 0) {
              <span class="tag warn">{{ productMissingLabel(c) }}</span>
            }
            <!-- The SAME word the name cards use for the same state. "Retired" implied
                 permanence, and one board with two vocabularies for one gesture is worse
                 than either word. -->
            @if (isDraftCard(c)) {
              <span class="tag warn">{{ draftLabel }}</span>
            } @else if (!c.product.active) {
              <span class="tag">{{ inactiveLabel }}</span>
            }
            <!-- Switched off while names still sell it: three live names quoting nothing, on
                 a board that otherwise looks complete. This is the one state the merge could
                 hide, because the names stay INSIDE the (muted) card. -->
            @if (!c.product.active && c.names.length > 0) {
              <span class="tag warn">{{ productStoppedLabel(c) }}</span>
            }
            <span class="foot-spacer"></span>
            <!-- Lifted above the stretched link's overlay, the same escape the name card's
                 action row uses: an <a> inside an <a> is invalid and the browser closes the
                 outer one. -->
            <div class="row-actions">
              <!-- Edit, power, Delete: the name card's three, in its order. A product's name
                   is step 1 of its own page, so Edit opens that. -->
              <button
                class="icon-action"
                type="button"
                (click)="editProduct(c)"
                nz-tooltip
                nzTooltipTitle="Edit"
                i18n-nzTooltipTitle="@@program_catalog.edit"
                [attr.aria-label]="editLabel"
              >
                <span nz-icon nzType="edit" nzTheme="outline"></span>
              </button>
              <button
                class="icon-action"
                type="button"
                (click)="toggleProduct(c)"
                nz-tooltip
                [nzTooltipTitle]="c.product.active ? deactivateLabel : activateLabel"
                [attr.aria-label]="productPowerLabel(c)"
              >
                <span nz-icon nzType="poweroff" nzTheme="outline"></span>
              </button>
              <!-- The same Delete the name card carries; its dialog refuses while anything
                   still quotes from the product. -->
              <button
                class="icon-action danger"
                type="button"
                (click)="deleteProduct(c)"
                nz-tooltip
                nzTooltipTitle="Delete"
                i18n-nzTooltipTitle="@@program_catalog.delete"
                [attr.aria-label]="deleteLabel"
              >
                <span nz-icon nzType="delete" nzTheme="outline"></span>
              </button>
            </div>
            <span class="go" aria-hidden="true">
              <span nz-icon nzType="arrow-right" nzTheme="outline"></span>
            </span>
          </div>
          @if (c.product.createdAt) {
            <p class="card-dates">{{ datesLine(c.product.createdAt, c.product.updatedAt) }}</p>
          }
        </li>
      </ng-template>
    </section>
  `,
  styles: [
    `
      :host {
        display: block;
      }
      .page {
        display: flex;
        flex-direction: column;
        gap: var(--space-5);
        padding: var(--space-6);
        max-inline-size: 1120px;
        margin-inline: auto;
      }
      .toolbar {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: var(--space-3);
      }
      .search {
        max-inline-size: 420px;
        inline-size: 100%;
        flex: 1 1 240px;
      }
      .toolbar-spacer {
        flex: 1;
      }
      .add-btn [nz-icon] {
        margin-inline-end: var(--space-1);
      }
      /* --- Lane groups ------------------------------------------------------ */
      /* Section HEADINGS, not cards. The cards are the page's card layer; wrapping
         each group in a panel would put cards inside cards for no gain, and the
         heading plus its count already separates the two lists. */
      .lane-group {
        display: flex;
        flex-direction: column;
        gap: var(--space-3);
      }
      .lane-head {
        display: flex;
        align-items: center;
        gap: var(--space-2);
        margin: 0;
        font-size: var(--text-xxs);
        font-weight: var(--font-weight-semibold);
        letter-spacing: 0.06em;
        text-transform: uppercase;
        color: var(--color-text-secondary);
      }
      .lane-head.muted {
        color: var(--color-text-tertiary);
      }
      .lane-n {
        font-family: var(--font-family-numeric);
        font-feature-settings: var(--font-feature-tabular);
        letter-spacing: 0;
        color: var(--color-text-tertiary);
      }
      /* --- Income-basis panels ---------------------------------------------- */
      /* The two income bases read as two roomy cards, not two snug labels. */
      .basis-rail {
        --rail-seg-min: min(280px, calc(50vw - 48px));
      }
      /* The control itself is the shared segmented rail; only the PANEL is styled here.
         It enters rather than cutting: the two panels hold different objects, so a swap
         with no transition reads as the page having reloaded under the pointer. Short and
         downward-settling, the house entry, and gone entirely under reduced motion. */
      .basis-panel {
        display: flex;
        flex-direction: column;
        gap: var(--space-5);
        animation: basis-panel-in var(--motion-duration-base) var(--motion-easing-standard) both;
      }
      @keyframes basis-panel-in {
        from {
          opacity: 0;
          transform: translateY(4px);
        }
      }
      @media (prefers-reduced-motion: reduce) {
        .basis-panel {
          animation: none;
        }
      }

      /* A note under a group heading, when the heading alone cannot say why the group
         exists. Secondary, not tertiary: it is read, not decoration. */
      .lane-note {
        margin: 0;
        max-inline-size: 62ch;
        font-size: var(--text-sm);
        color: var(--color-text-secondary);
        line-height: var(--leading-relaxed, 1.6);
      }

      /* --- Surrogate product card ------------------------------------------ */
      /* Shell tokens are the name card's, one for one — it IS a .card, and any divergence
         between two grids ten pixels apart reads as two different products. What tells them
         apart is the medallion's hue and the row of names, which is content. */
      .chip[data-tone='surrogate'] {
        background: color-mix(in srgb, var(--color-income-surrogate) 14%, transparent);
        color: var(--color-income-surrogate);
      }
      .card.is-product {
        border-inline-start: 3px solid
          color-mix(in srgb, var(--color-income-surrogate) 70%, var(--color-surface-default));
      }
      /* Lifted above the stretched .open::after overlay, or every chip in here is
         unclickable — it covers them. Same escape the action row uses. */
      .sold-as {
        position: relative;
        z-index: 1;
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: var(--space-1) var(--space-2);
        min-inline-size: 0;
      }
      /* Not the .tag ink — tertiary sits under 4.5:1 at this size, and this is a key
         somebody is meant to read and act on. */
      .name-chip {
        display: inline-flex;
        align-items: center;
        min-block-size: 24px;
        padding-inline: var(--space-2);
        border: 1px solid var(--color-border-default);
        border-radius: var(--radius-pill);
        background: var(--color-surface-default);
        color: var(--color-text-secondary);
        font-size: var(--text-xs);
        text-decoration: none;
        white-space: nowrap;
      }
      /* A key with no name behind it: not a link, and not quietly dropped either. */
      .name-chip.is-orphan {
        border-style: dashed;
        border-color: var(--color-warning);
        color: var(--color-warning);
        font-family: var(--font-family-mono, monospace);
      }
      /* Every card that OPENS carries it — not only the product one. The deprecated
         tombstone has no open link and so has no arrow. The arrow points along the
         reading direction, so it mirrors in Arabic. */
      .card .go {
        color: var(--color-text-tertiary);
        display: inline-flex;
      }
      :host-context([dir='rtl']) .card .go {
        transform: scaleX(-1);
      }

      /* The no-payslip card's identity is a leading edge, not a fill: a tinted card
         would compete with the "inactive" muted state and with the warn tag it also
         has to carry. Plum, the hue this concept already owns — not the brand azure,
         which every active card's chip is already using. */
      /* The payslip name's own edge, in the hue its medallion already uses. The same
         3px silhouette as the product card and the same mix formula: the two panels are
         mutually exclusive, so within one grid the edge is uniform and it is the HUE that
         says which basis is on stage — exactly what the medallion says one line up. */
      .card.is-name {
        border-inline-start: 3px solid
          color-mix(in srgb, var(--color-brand-primary) 70%, var(--color-surface-default));
      }
      /* Declared after .card.is-name, which ties on specificity: a name sold without a
         payslip takes the plum edge, not the azure one. */
      .card.is-surrogate {
        border-inline-start: 3px solid
          color-mix(in srgb, var(--color-income-surrogate) 70%, var(--color-surface-default));
      }
      /* MEASURED, not assumed: a global dark-theme rule in styles.scss
         ([data-theme='dark'] .card { border-color: … !important }) flattens
         every one of these edges in dark — so the product card's plum edge has been
         invisible there since it shipped, and an azure one would have been too. Only
         !important can answer !important; specificity then decides, and these carry a
         second class the global rule does not. Colour only — the 3px width survives the
         global rule, which sets border-COLOR. */
      :host-context([data-theme='dark']) .card.is-name {
        border-inline-start-color: color-mix(
          in srgb,
          var(--color-brand-primary) 70%,
          var(--color-surface-default)
        ) !important;
      }
      :host-context([data-theme='dark']) .card.is-product,
      :host-context([data-theme='dark']) .card.is-surrogate {
        border-inline-start-color: color-mix(
          in srgb,
          var(--color-income-surrogate) 70%,
          var(--color-surface-default)
        ) !important;
      }
      .board-empty {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: var(--space-2);
        padding: var(--space-6);
        color: var(--color-text-tertiary);
        text-align: center;
      }
      .board-empty [nz-icon] {
        font-size: 32px;
        opacity: 0.6;
      }
      .board-empty p {
        margin: 0;
        font-size: var(--text-sm);
      }
      .sk {
        display: block;
        border-radius: var(--radius-sm);
        background: linear-gradient(
          90deg,
          var(--color-surface-elevated) 0%,
          var(--color-surface-muted) 50%,
          var(--color-surface-elevated) 100%
        );
        background-size: 200% 100%;
        animation: catalog-shimmer 1.2s ease-in-out infinite;
      }
      /* Matches the real card: 36px chip/name head + 12px gap + 30px action
         floor + 2×16px padding. */
      .sk-card {
        block-size: 110px;
        border-radius: var(--radius-lg);
      }
      @keyframes catalog-shimmer {
        0% {
          background-position: 200% 0;
        }
        100% {
          background-position: -200% 0;
        }
      }
      @media (prefers-reduced-motion: reduce) {
        .sk {
          animation: none;
          background: var(--color-surface-muted);
        }
      }
      .cards {
        list-style: none;
        margin: 0;
        padding: 0;
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(268px, 1fr));
        /* Every row as tall as the tallest card: one set of equal boxes. */
        grid-auto-rows: 1fr;
        /* Same gap as the stat strip above, so at 1120px both grids land on
           three columns whose edges line up. */
        gap: var(--space-4);
      }
      /* Two rows: a chip/name head, then a meta/action floor. Column layout so
         the name owns the card's full width — the status pill + hover actions
         used to reserve ~130px inline and squeeze longer names ("Government
         Employees") into an ellipsis.

         Shell tokens are the stat card's, one for one — radius-lg, the DEFAULT
         border, resting shadow-sm, shadow-md + brand edge on hover — because the
         two grids sit ten pixels apart and any divergence reads as two different
         products. Surface-DEFAULT, not -elevated: on this palette "elevated"
         (#F5F3F0) is a shade DARKER than the page (#F8F6F4), and a name board of
         nine recessed tiles reads as one flat grey field. */
      .card {
        position: relative;
        display: flex;
        flex-direction: column;
        align-items: stretch;
        gap: var(--space-3);
        padding: var(--space-4);
        background: var(--color-surface-default);
        border: 1px solid var(--color-border-default);
        border-radius: var(--radius-lg);
        box-shadow: var(--shadow-sm);
        transition:
          transform var(--motion-duration-fast) var(--motion-easing-standard),
          box-shadow var(--motion-duration-fast) var(--motion-easing-standard),
          border-color var(--motion-duration-fast) var(--motion-easing-standard);
      }
      .card:hover {
        transform: translateY(-2px);
        box-shadow: var(--shadow-md);
        border-color: var(--color-brand-primary);
      }
      /* Recessed instead of faded: the "Inactive" tag already carries the state,
         and dimming the whole card only cost the name its contrast. */
      .card.muted {
        background: var(--color-surface-elevated);
      }
      .card.muted .name {
        color: var(--color-text-secondary);
      }
      /* Dashed is reserved for deprecated — the one destructive state here.
         A retired name is not a resting object, so it drops the shadow too. */
      .card.deprecated {
        background: var(--color-surface-elevated);
        border-style: dashed;
        border-color: var(--color-border-default);
        box-shadow: none;
      }
      /* Declared after .card.deprecated, which ties on specificity and would
         otherwise pin the border back to default on the hover it is meant to
         answer. Warning, not brand: the only action left here is Edit. */
      .card.deprecated:hover {
        border-color: var(--color-warning);
        box-shadow: var(--shadow-sm);
      }
      /* The open link owns the card's body, and its ::after stretches the hit area
         over the whole card so the target is the card, not the text — while the
         anchor itself stays a normal flow element, which is what keeps the name
         selectable and the focus ring tight around the content. */
      .open {
        display: flex;
        flex-direction: column;
        gap: var(--space-3);
        min-inline-size: 0;
        color: inherit;
        text-decoration: none;
        border-radius: var(--radius-sm);
      }
      .open::after {
        content: '';
        position: absolute;
        inset: 0;
        border-radius: var(--radius-lg);
      }
      .open:focus-visible {
        outline: 2px solid var(--color-brand-primary);
        outline-offset: 2px;
      }
      .card-head {
        display: flex;
        align-items: flex-start;
        gap: var(--space-3);
        min-inline-size: 0;
      }
      /* Config summary: which loan types this name is offered under. Metadata, not
         a card of its own — nesting a panel inside a card to hold one fact is
         hierarchy for its own sake. */
      .config {
        display: flex;
        flex-direction: column;
        gap: var(--space-1);
        min-inline-size: 0;
      }
      .cats {
        display: flex;
        flex-wrap: wrap;
        gap: var(--space-1) var(--space-2);
      }
      .cat {
        display: inline-flex;
        align-items: center;
        gap: var(--space-1);
        font-size: var(--text-xs);
        color: var(--color-text-secondary);
        white-space: nowrap;
      }
      /* A dot, not a coloured pill: four filled pills per card across a 16-card
         grid is a confetti field, and the label already carries the meaning. The
         dot only has to make the set countable at a glance. */
      .cat-dot {
        inline-size: 6px;
        block-size: 6px;
        border-radius: var(--radius-pill);
        background: var(--cat-accent, var(--color-cat-other));
      }
      /* SECONDARY, not disabled. Disabled ink is #B8ACA3, which measures 2.16:1 on
         this card ground in light mode (3.34:1 dark) — under AA in BOTH themes, so a
         dark-mode review does not rescue it either. "No loan types yet" is the state
         somebody opens the card to fix, not decoration. */
      .cat-none {
        font-size: var(--text-xs);
        color: var(--color-text-secondary);
      }
      /* The contradiction line — banks selling a name the catalog says is payslip-only —
         which shipped in the LOWEST ink on the board at 2.16:1. Warning INK is not the
         answer either: .tag.warn records it at 2.53:1 on its own wash, so the wash carries
         the state and the words keep live ink (14.35:1 light, 13.4:1 dark).
         The WASH and not .tag.warn's dot: this sentence wraps to two or three lines in a
         268px column, and a flex dot beside a wrapped sentence sits against the middle
         line. And not .tag itself, which is a nowrap pill sized for the foot row. */
      .q-none {
        align-self: flex-start;
        padding-inline: var(--space-2);
        padding-block: 2px;
        border-radius: var(--radius-sm);
        background: color-mix(in srgb, var(--color-warning) 14%, transparent);
        font-size: var(--text-xs);
        color: var(--color-text-primary);
      }
      /* The one sentence on a product card that says what the product IS — "An assumed
         income from the down payment". Tertiary measures 3.83:1 here in light mode
         (5.24:1 dark), the same light-only failure .tag records eighty lines down.
         Secondary is 6.17:1 light / 8.92:1 dark. */
      .q-count {
        font-size: var(--text-xs);
        color: var(--color-text-secondary);
        font-variant-numeric: tabular-nums lining-nums;
      }
      /* The stat strip's 36px tonal chip, same size and radius. It is decoration
         with a job: it gives every card a fixed optical anchor so a three-column
         grid of ragged, wrapping names still scans down a straight edge. */
      .chip {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        flex: none;
        inline-size: 36px;
        block-size: 36px;
        border-radius: var(--radius-md);
        font-size: var(--text-lg);
        background: color-mix(in srgb, var(--color-brand-primary) 12%, transparent);
        color: var(--color-brand-primary);
      }
      .chip[data-tone='muted'] {
        background: color-mix(in srgb, var(--color-text-tertiary) 14%, transparent);
        color: var(--color-text-tertiary);
      }
      .chip[data-tone='warning'] {
        background: color-mix(in srgb, var(--color-warning) 12%, transparent);
        color: var(--color-warning);
      }
      /* Names wrap in full — never truncated (they are the card's whole point).
         text-lg is the system's card-title size; a name IS this card's title. */
      .name {
        min-inline-size: 0;
        padding-block-start: 2px;
        font-size: var(--text-lg);
        font-weight: var(--font-weight-semibold);
        line-height: var(--leading-snug);
        color: var(--color-text-primary);
        text-wrap: balance;
        overflow-wrap: break-word;
      }
      /* Usage line: whether any bank actually sells this program. */
      /* text-xs, the system's metadata floor — xxs (11px) sat below it. */
      .usage {
        min-inline-size: 0;
        font-size: var(--text-xs);
        color: var(--color-text-secondary);
        font-variant-numeric: tabular-nums lining-nums;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      /* No italics — Arabic has no italic tradition and synthesised slant is ugly
         at this size (Principle IV). Tone alone carries the "unused" signal, and
         the card border stays solid: dashed is reserved for deprecated, the one
         destructive state on this board. */
      /* SECONDARY, not disabled: 2.16:1 light / 3.34:1 dark is under AA in BOTH themes, and
         this is the card's actionable state ("Not offered yet", "No bank quotes from it yet").
         Not the warn tag either — every unsold name would carry one and a board of amber pills
         says nothing; the tag stays for the rarer "no catalog name sells this". */
      .usage.zero {
        color: var(--color-text-secondary);
      }
      /* Pinned to the card floor so the meta + action rows align across a grid
         row regardless of how many lines each name takes. */
      /* WRAPS. Three nowrap tags are reachable at once — a product switched off, still sold
         by names, and missing figure tables — and with the usage line, the hover actions and
         the arrow they overflow a 268px column. Longer again in ar-EG. */
      .card-foot {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: var(--space-1) var(--space-2);
        margin-block-start: auto;
      }
      .foot-spacer {
        flex: 1;
      }
      /* When the card was made and last changed — a full-width quiet line at its foot. */
      .card-dates {
        margin: calc(-1 * var(--space-2)) 0 0;
        font-size: var(--text-xs);
        color: var(--text-tertiary);
        font-variant-numeric: tabular-nums;
      }
      .tag {
        flex: none;
        padding-inline: var(--space-2);
        padding-block: 1px;
        border-radius: var(--radius-pill);
        background: var(--color-surface-muted);
        /* SECONDARY, not tertiary. A chip darkens the ground under its own text, and
           measured on this one tertiary ink lands at 3.28:1 in LIGHT mode (4.44:1 in dark,
           which is why a light-only failure survives a dark-mode review). Secondary is
           5.29:1 light / 7.56:1 dark. It matters more now: this is the chip that carries a
           product's switched-off state, which is a word somebody has to read. */
        color: var(--color-text-secondary);
        /* Matches .usage — the two share the foot row and any size gap between
           them reads as a mistake at this scale. */
        font-size: var(--text-xs);
        font-weight: var(--font-weight-semibold);
        white-space: nowrap;
      }
      /* Warning ink on its own 14% warning wash measures 2.53:1 in light mode — a sentence
         nobody can read is not a warning. The state is carried by the WASH and a dot, and
         the words keep live ink (14.35:1 light, 13.4:1 dark). */
      .tag.warn {
        display: inline-flex;
        align-items: center;
        gap: var(--space-1);
        background: color-mix(in srgb, var(--color-warning) 14%, transparent);
        color: var(--color-text-primary);
      }
      .tag.warn::before {
        content: '';
        flex: none;
        inline-size: 6px;
        block-size: 6px;
        border-radius: var(--radius-pill);
        background: var(--color-warning);
      }
      /* Lifted above the stretched open-link, or the buttons would be unclickable
         — the overlay covers them. */
      .row-actions {
        position: relative;
        z-index: 1;
        display: inline-flex;
        align-items: center;
        gap: 2px;
        opacity: 0;
        transition: opacity var(--motion-duration-fast) var(--motion-easing-standard);
      }
      .card:hover .row-actions,
      .card:focus-within .row-actions {
        opacity: 1;
      }
      .icon-action {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        inline-size: 30px;
        block-size: 30px;
        border: none;
        border-radius: var(--radius-sm);
        background: transparent;
        color: var(--color-text-secondary);
        cursor: pointer;
        transition:
          background var(--motion-duration-fast) var(--motion-easing-standard),
          color var(--motion-duration-fast) var(--motion-easing-standard);
      }
      .icon-action:hover {
        background: var(--color-surface-row-hover);
        color: var(--color-text-primary);
      }
      .icon-action.danger:hover {
        color: var(--color-error);
      }
      .icon-action:active {
        background: var(--color-tonal-accent-bg);
      }
      .icon-action:focus-visible {
        outline: 2px solid var(--color-brand-primary);
        outline-offset: 1px;
      }
      .cards-divider {
        grid-column: 1 / -1;
        display: flex;
        align-items: center;
        gap: var(--space-2);
        margin-block-start: var(--space-2);
        font-size: var(--text-xxs);
        font-weight: var(--font-weight-semibold);
        letter-spacing: 0.06em;
        text-transform: uppercase;
        /* 3.64:1 on the page ground in light mode. A section heading is read, not decoration. */
        color: var(--color-text-secondary);
      }
      @media (hover: none) {
        .row-actions {
          opacity: 1;
        }
        /* 44, not 40: the touch-target floor this repo already applies to the name chips
           one screen over. */
        .icon-action {
          inline-size: 44px;
          block-size: 44px;
        }
      }
      @media (prefers-reduced-motion: reduce) {
        .card,
        .row-actions {
          transition: none;
        }
        .card:hover {
          transform: none;
        }
      }
      @media (max-width: 720px) {
        .page {
          padding: var(--space-4);
        }
        .cards {
          grid-template-columns: 1fr;
        }
      }
    `,
  ],
})
export class ProgramCatalogPage implements OnInit {
  private readonly api = inject(LookupsApiService);
  private readonly programs = inject(BankProgramsApiService);
  private readonly enums = inject(PlatformEnumerationsService);
  private readonly modal = inject(NzModalService);
  private readonly drawer = inject(NzDrawerService);
  private readonly message = inject(NzMessageService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly isAr = inject(LOCALE_ID).startsWith('ar');
  private readonly dateFmt = new Intl.DateTimeFormat(this.isAr ? 'ar-EG' : 'en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

  /** "Created 31 Oct 2026 · Updated 6 Nov 2026" — the second half only when it differs. */
  protected datesLine(createdAt: string, updatedAt: string | undefined): string {
    const created = this.dateFmt.format(new Date(createdAt));
    const updated = updatedAt ? this.dateFmt.format(new Date(updatedAt)) : created;
    return updated === created
      ? $localize`:@@program_catalog.card.created:Created ${created}:DATE:`
      : $localize`:@@program_catalog.card.created_updated:Created ${created}:CREATED: · Updated ${updated}:UPDATED:`;
  }

  protected readonly loading = signal(true);
  private readonly rows = signal<EnumerationRow[]>([]);
  private readonly productRows = signal<readonly SurrogateProductSummary[]>([]);

  protected readonly productBase = PRODUCT_BASE;
  protected readonly nameBase = CATALOG_BASE;

  /**
   * Add a program name. No `?basis=`: the create screen asks no basis any more — every name
   * it makes is sold against a payslip.
   */
  protected readonly newNameLink = CATALOG_NEW;

  /** Fixed-length placeholders for the shape-matched loading skeleton. */
  protected readonly skeletonCards = [0, 1, 2, 3, 4, 5];

  protected readonly searchControl = new FormControl<string>('', { nonNullable: true });
  protected readonly search = toSignal(this.searchControl.valueChanges, { initialValue: '' });

  // Localized action labels reused across tooltips + aria.
  protected readonly inactiveLabel = $localize`:@@program_catalog.status.inactive:Inactive`;

  /** OFF, sold by nothing, and missing what it needs to go live — a product being built. */
  protected readonly draftLabel = $localize`:@@program_catalog.status.draft:Draft — not ready`;

  protected isDraftCard(c: ProductCard): boolean {
    return !c.product.active && c.names.length === 0 && (c.product.notReady?.length ?? 0) > 0;
  }

  protected readonly deprecatedLabel = $localize`:@@program_catalog.status.deprecated:Deprecated`;
  protected readonly editLabel = $localize`:@@program_catalog.edit:Edit`;
  protected readonly activateLabel = $localize`:@@program_catalog.activate:Activate`;
  protected readonly deactivateLabel = $localize`:@@program_catalog.deactivate:Deactivate`;
  protected readonly deleteLabel = $localize`:@@program_catalog.delete:Delete`;
  protected readonly basisFilterAria = $localize`:@@program_catalog.basis.aria:How the bank reads the income`;

  /**
   * Everything the grid renders, from the two lists this page loads.
   *
   * ONE derivation, in a pure module with its own spec — this used to be six computeds and
   * two private methods on this class, none of which could be exercised, and the case that
   * matters (a name reachable from no group at all) fails silently.
   */
  private readonly board = computed(() =>
    buildBoard({
      names: this.rows(),
      products: this.productRows(),
      search: this.search(),
      isAr: this.isAr,
      category: this.categoryFilter(),
    }),
  );

  protected readonly proofNames = computed(() => this.board().proofNames);
  protected readonly products = computed(() => this.board().products);
  protected readonly unlinked = computed(() => this.board().unlinked);
  protected readonly deprecated = computed(() => this.board().deprecated);

  /**
   * Income basis is a FACET, not a taxonomy — hence a filter over one board rather than the
   * headed lanes this page used to carry per loan category.
   *
   * What the facet switches is the KIND of object on screen: names sold against a payslip,
   * or the calculations a no-payslip name quotes off. It lives in `?basis=` so a pasted link
   * and a reload land where the operator was, and so `/program-catalog/products` has
   * somewhere to redirect to. Same posture as `?step=` and `?loan=` on the two detail pages:
   * the signal is the source of truth and the URL mirrors it with `replaceUrl`, so flipping
   * a tab does not fill the back button with filter states.
   *
   * `payslip` is the landing state — the ordinary product, and the side the Add button
   * serves — so an operator who followed a plain link is not asked to pick before reading.
   */
  protected readonly basisFilter = signal<BasisFilter>(this.initialBasis());

  protected setBasis(next: BasisFilter): void {
    this.basisFilter.set(next);
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { basis: next },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  /** The rail speaks ids as strings; this is the one place they become the union again. */
  protected asBasis(id: string): BasisFilter {
    return id === 'no_payslip' ? 'no_payslip' : 'payslip';
  }

  private initialBasis(): BasisFilter {
    return this.asBasis(this.route.snapshot.queryParamMap.get('basis') ?? '');
  }

  protected readonly showProof = computed(() => this.basisFilter() === 'payslip');
  protected readonly showSurrogate = computed(() => this.basisFilter() === 'no_payslip');

  /** Nothing loaded at all — distinct from "nothing matches the chip", which is per group. */
  protected readonly isEmpty = computed(
    () => this.rows().length === 0 && this.productRows().length === 0,
  );

  /**
   * Whether "Add program" is offered: on the Income proof side, which is the only kind a name
   * made there can be — and on a board with nothing on it at all, whose empty state asks for
   * the first one and draws no tabs to be on the wrong side of. Not while loading, when every
   * board reads as empty for a moment.
   */
  protected readonly canAdd = computed(
    () => this.showProof() || (!this.loading() && this.isEmpty()),
  );

  /** Used by the name card's accent. */
  protected isNoPayslip(row: EnumerationRow): boolean {
    return isNoPayslipName(row);
  }

  /**
   * The two segments. The NOTE is what an "All" view needed a pair of section headings to
   * say — which kind of object is on stage — and it belongs on the control that switches
   * them rather than repeated inside the panel one gap below.
   */
  protected readonly basisChips = computed<RailTabItem[]>(() => {
    const c = this.board().counts;
    return [
      // The accent is the one the panel's own cards wear — azure for a name, plum for a
      // surrogate calculation — so the live segment's edge and count name the hue of what
      // it just put on stage rather than painting both sides one brand colour.
      {
        id: 'payslip',
        label: incomeBasisLabel('payslip'),
        note: this.proofHead,
        count: c.payslip,
        countLabel: this.proofCountLabel,
        accent: 'var(--color-brand-primary)',
      },
      {
        id: 'no_payslip',
        label: incomeBasisLabel('no_payslip'),
        note: this.surrogateHead,
        count: c.no_payslip,
        countLabel: this.surrogateCountLabel,
        accent: 'var(--color-income-surrogate)',
      },
    ];
  });

  /**
   * Which loan type narrows the no-payslip panel — `'all'` or one of the four. Lives in
   * `?cat=` beside `?basis=`, same posture: the signal is the source of truth, the URL
   * mirrors it with `replaceUrl` so flipping a chip does not fill the back button.
   *
   * A facet, like the basis rail above it, and for the same reason: a calculation is
   * routinely sold under several loan types at once (the compound guarantee sells under
   * Personal, Car and Mortgage from one product), so it has no single lane to sit in either.
   */
  protected readonly categoryFilter = signal<CategoryFilter>(this.initialCategory());

  protected setCategory(next: CategoryFilter): void {
    this.categoryFilter.set(next);
    void this.router.navigate([], {
      relativeTo: this.route,
      // `null` drops the param rather than writing `cat=all` into every pasted link.
      queryParams: { cat: next === 'all' ? null : next },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  /** The rail speaks ids as strings; this is the one place `'all'` and the four rejoin the union. */
  protected asCategory(id: string): CategoryFilter {
    return isLoanCategory(id) ? id : 'all';
  }

  private initialCategory(): CategoryFilter {
    return this.asCategory(this.route.snapshot.queryParamMap.get('cat') ?? '');
  }

  protected readonly categoryFilterAria = $localize`:@@program_catalog.category.aria:Filter by loan type`;

  /** Search box text OR a picked category — either can be why a lane reads as empty. */
  protected readonly surrogateFilterActive = computed(
    () => this.search().trim() !== '' || this.categoryFilter() !== 'all',
  );

  /**
   * Only the loan types a no-payslip product is actually sold under get a chip — a "Mortgage 0"
   * chip offered a filter that can never show anything. The picked one stays even if its last
   * product went, so a pasted `?cat=` link never lands on a filter with no chip lit.
   */
  protected readonly categoryChips = computed<RailTabItem[]>(() => {
    const board = this.board();
    const picked = this.categoryFilter();
    return this.chipsFor(
      board.categoryCounts,
      this.surrogateCountLabel,
      LOAN_CATEGORIES.filter((cat) => board.surrogateCategories.includes(cat) || cat === picked),
    );
  });

  protected readonly proofCategoryChips = computed<RailTabItem[]>(() =>
    this.chipsFor(this.board().proofCategoryCounts, this.proofCountLabel),
  );

  /** One chip per loan type; the unit matches the basis chip above, since it narrows that set. */
  private chipsFor(
    counts: Readonly<Record<CategoryFilter, number>>,
    countLabel: string,
    categories: readonly LoanCategory[] = LOAN_CATEGORIES,
  ): RailTabItem[] {
    return [
      {
        id: 'all',
        label: $localize`:@@program_catalog.category.all:All`,
        count: counts.all,
        countLabel,
      },
      ...categories.map((cat) => ({
        id: cat,
        label: categoryLabel(cat),
        count: counts[cat],
        countLabel,
        accent: `var(--color-cat-${cat})`,
      })),
    ];
  }

  protected readonly stats = computed<StatStripItem[]>(() => {
    const all = this.rows();
    const active = all.filter((r) => r.active && !r.deprecatedAt).length;
    return [
      {
        label: $localize`:@@program_catalog.stat.total:Programs`,
        value: all.length,
        icon: 'appstore',
        hint: $localize`:@@program_catalog.stat.total.hint:across all loan types`,
      },
      {
        label: $localize`:@@program_catalog.stat.active:Active`,
        value: active,
        tone: 'success',
        icon: 'check-circle',
      },
      // The products, not the deprecated names: this board lists both kinds of object now,
      // and a strip that counted only one of them under-reported the section by a third.
      // Nothing is lost — the deprecated tail section carries its own count in its heading,
      // which is where somebody looking for it already is.
      {
        label: $localize`:@@program_catalog.stat.products:Surrogate calculations`,
        value: this.productRows().length,
        icon: 'function',
        hint: $localize`:@@program_catalog.stat.products.hint:ways to work an income out with no payslip`,
      },
    ];
  });

  ngOnInit(): void {
    // The fact registry backs `reads()` for a `fact:<key>` product, so it names the fact
    // rather than printing a raw key. Lazily cached — nothing fetches it unless a screen
    // asks, and this is now one of them.
    void this.enums.load('surrogate_fact');
    void this.reload();
  }

  edit(row: EnumerationRow): void {
    this.openDrawer(row);
  }

  // --- Card meta ------------------------------------------------------------

  /**
   * ONE name per card, in the reading locale — not the en/ar pair the board used
   * to stack. Both labels are still authored in the edit dialog and both are
   * still searchable; showing them together only doubled every card's height for
   * a translation the operator can already read. Locale-aware rather than
   * hardcoded English so the ar-EG build stays Arabic-first (Principle IV).
   */
  nameOf(row: EnumerationRow): string {
    return this.isAr ? row.labelAr : row.labelEn;
  }

  /** Server omits `usage` for non-`program_name` types; treat that as unused. */
  usageOf(row: EnumerationRow): {
    programs: number;
    banks: number;
    noPayslipPrograms: number;
    noPayslipProgramsWithoutTable: number;
  } {
    return (
      row.usage ?? {
        programs: 0,
        banks: 0,
        noPayslipPrograms: 0,
        noPayslipProgramsWithoutTable: 0,
      }
    );
  }

  /** How many bank programs behind this name are sold with no payslip. */
  protected noPayslipPrograms(row: EnumerationRow): number {
    return this.usageOf(row).noPayslipPrograms;
  }

  protected missingTables(row: EnumerationRow): number {
    return this.usageOf(row).noPayslipProgramsWithoutTable;
  }

  protected missingTableLabel(row: EnumerationRow): string {
    const count = this.missingTables(row);
    return $localize`:@@program_catalog.card.no_table:${count}:COUNT: with no table yet`;
  }

  usageLabel(row: EnumerationRow): string {
    const u = this.usageOf(row);
    return $localize`:@@program_catalog.usage.value:${u.programs}:PROGRAMS: programs · ${u.banks}:BANKS: banks`;
  }

  /**
   * Loan categories this name may be offered under, in canonical order.
   *
   * `categories` is absent on a backend that has not deployed the assignment
   * endpoints; that reads as "unknown", not as parked, so the card falls back to
   * an empty list and the card shows no loan types, which is the correct outcome
   * for a version skew.
   */
  protected categoriesOf(row: EnumerationRow): LoanCategory[] {
    return canonicalCategories(row.categories ?? []);
  }

  protected label(category: LoanCategory): string {
    return categoryLabel(category);
  }

  protected openLabel(row: EnumerationRow): string {
    return $localize`:@@program_catalog.card.open:Set up ${this.nameOf(row)}:NAME:`;
  }

  async toggleActive(row: EnumerationRow, next: boolean): Promise<void> {
    this.patchRow(row.id, { active: next });
    try {
      await this.api.update(row.id, { active: next });
    } catch {
      this.patchRow(row.id, { active: !next });
    }
  }

  /**
   * Switch a surrogate product on or off — the operator's ONE lifecycle action on a product.
   *
   * A product is not created or deleted from the admin: the eleven predefined ones are put in
   * by the blueprint seed, and what this board decides is which of them the platform sells.
   *
   * CONFIRMED ONLY WHEN IT COSTS SOMETHING. Off with names on it stops every bank program
   * under them from matching, so the operator reads that first — as a statement of what
   * happens, not as "are you sure". Off with nothing on it changes no quote, so it flips
   * immediately and the tag is the feedback; a dialog there teaches operators to click
   * through dialogs. On NEVER confirms: it restores service and can destroy nothing.
   */
  toggleProduct(card: ProductCard): void {
    if (!card.product.active || card.names.length === 0) {
      void this.setProductActive(card, !card.product.active);
      return;
    }
    this.modal.confirm({
      nzTitle: $localize`:@@sp.power.off_title:Switch “${this.productName(card)}:PRODUCT:” off?`,
      nzContent:
        card.programs > 0
          ? $localize`:@@sp.power.off_body:The ${card.names.length}:NAMES: catalog name(s) that take their calculation from it work out no income while it is off, so the ${card.programs}:PROGRAMS: bank program(s) under them stop matching anybody. Offers already issued keep their own figures. Nothing is deleted.`
          : $localize`:@@sp.power.off_body_names:The ${card.names.length}:NAMES: catalog name(s) that take their calculation from it work out no income while it is off. No bank quotes from it yet. Nothing is deleted.`,
      nzOkText: $localize`:@@sp.power.off_ok:Switch it off`,
      nzCancelText: $localize`:@@sp.power.off_cancel:Keep it on`,
      nzOkDanger: true,
      nzOnOk: () => this.setProductActive(card, false),
    });
  }

  /**
   * Optimistic flip, rolled back on refusal — the pattern the name toggle above and the
   * shared lookup panel both use. The global interceptor already explains the failure, so
   * the card returning to its previous state is the whole of the local handling.
   *
   * Patched BY KEY: no product DTO carries the registry id.
   */
  private async setProductActive(card: ProductCard, next: boolean): Promise<void> {
    const key = card.product.key;
    this.patchProduct(key, next);
    try {
      await this.programs.setSurrogateProductActive(key, next);
    } catch {
      this.patchProduct(key, !next);
    }
  }

  private patchProduct(key: string, active: boolean): void {
    this.productRows.update((list) => list.map((p) => (p.key === key ? { ...p, active } : p)));
  }

  /**
   * Delete, behind a confirmation popup — the one irreversible action on this
   * board.
   *
   * Two different popups, because the two outcomes are not the same conversation:
   * a name bank programs are using cannot be deleted at all, and offering a
   * "Delete" button that always fails would teach operators to distrust the
   * dialog. So a used name gets an explanation and the way out that is still on
   * this board (switch it off — same disappearance from the picker, reversible),
   * and a free one gets a danger confirm that names what is about to go.
   *
   * The count is only a shortcut. The server re-checks — including applications,
   * which this board does not count — and refuses with `ENUMERATION_IN_USE`; the
   * toast interceptor renders that, so a stale board cannot delete anything.
   *
   * NOT optimistic, unlike `toggleActive` above. That is one boolean that can be
   * flipped back; a card that vanishes and then reappears reads as a bug, and the
   * operator has just been told the action is permanent.
   */
  protected confirmDelete(row: EnumerationRow): void {
    const inUse = this.usageOf(row).programs;
    if (inUse > 0) {
      this.modal.info({
        nzTitle: $localize`:@@program_catalog.delete.blocked.title:This name is still in use`,
        nzContent: $localize`:@@program_catalog.delete.blocked.body:${inUse}:PROGRAMS: bank programs use ${this.nameOf(row)}:NAME:, so it cannot be deleted. Switch it off instead — it leaves the picker and every saved program keeps working.`,
        nzOkText: $localize`:@@program_catalog.delete.blocked.ok:Got it`,
      });
      return;
    }
    this.modal.confirm({
      nzTitle: $localize`:@@program_catalog.delete.title:Delete this program name?`,
      nzContent: $localize`:@@program_catalog.delete.body:${this.nameOf(row)}:NAME: is removed for good, along with its loan types. This cannot be undone.`,
      nzOkText: this.deleteLabel,
      nzOkDanger: true,
      nzOnOk: () => this.remove(row),
    });
  }

  private async remove(row: EnumerationRow): Promise<void> {
    try {
      await this.api.remove(row.id);
      this.rows.update((list) => list.filter((r) => r.id !== row.id));
      this.message.success($localize`:@@program_catalog.delete.success:Program name deleted.`);
    } catch {
      // Refused — almost always `ENUMERATION_IN_USE`, which the toast interceptor
      // has already explained. Reload instead of leaving the board untouched: a
      // refusal means these counts are stale, and without the refresh the next
      // click would ask the same question and get the same surprise.
      void this.reload({ silent: true });
    }
  }

  private patchRow(id: string, patch: Partial<EnumerationRow>): void {
    this.rows.update((list) => list.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  }

  /**
   * EDIT only — the side sheet keeps the board's counts on screen while a name is renamed.
   *
   * Creating is a screen of its own (`/program-catalog/new`): it also offers the name under
   * its loan types and sets what their applicants are asked, which is well past what a sheet
   * holds. Editing did not move — two labels and a sort order, and the list they are edited
   * against is worth keeping in view.
   */
  private openDrawer(row: EnumerationRow): void {
    const ref = openFormDrawer<EnumerationEditDrawerComponent, EnumerationEditDrawerData, boolean>(
      this.drawer,
      {
        content: EnumerationEditDrawerComponent,
        data: {
          mode: 'edit',
          type: ENUM_TYPE,
          row,
          title: $localize`:@@program_catalog.dialog.edit:Edit program name`,
          submitLabel: $localize`:@@lookups.dialog.save:Save`,
          subtitle: $localize`:@@program_catalog.dialog.edit_sub2:Renames the name everywhere banks already use it.`,
        },
      },
    );
    ref.afterClose.subscribe((saved: boolean | undefined) => {
      if (saved) void this.reload({ silent: true });
    });
  }

  protected editProduct(c: ProductCard): void {
    void this.router.navigate([this.productBase, c.product.key], { queryParams: { step: 1 } });
  }

  protected deleteProduct(c: ProductCard): void {
    const ref = this.modal.create<
      DeleteProductDialogComponent,
      DeleteProductDialogData,
      boolean | undefined
    >({
      nzContent: DeleteProductDialogComponent,
      nzData: { key: c.product.key, label: this.productName(c) },
      nzWidth: 520,
      nzFooter: null,
    });
    ref.afterClose.subscribe((deleted) => {
      if (deleted) void this.reload({ silent: true });
    });
  }

  /** Silent reload keeps the board on screen (no skeleton flash) after a save. */
  private async reload(opts: { silent?: boolean } = {}): Promise<void> {
    if (!opts.silent) this.loading.set(true);
    try {
      // Concurrent: the two lists are independent, and the board cannot render either half
      // correctly without both — a product card's names and counts are joined from the name
      // rows, so showing the products first would print every card as "not offered yet".
      const [names, products] = await Promise.all([
        this.api.list(ENUM_TYPE),
        this.programs.listSurrogateProducts(),
      ]);
      this.rows.set(names);
      this.productRows.set(products.data);
    } finally {
      if (!opts.silent) this.loading.set(false);
    }
  }

  // --- Surrogate product cards ---------------------------------------------

  protected readonly proofHead = $localize`:@@program_catalog.proof.head:Sold against a payslip`;
  protected readonly surrogateHead = $localize`:@@program_catalog.surrogate.head:Worked out without a payslip`;
  // A bare number on a tab is announced as part of its name with no unit — "Income proof 10".
  protected readonly proofCountLabel = $localize`:@@program_catalog.proof.count:program names`;
  protected readonly surrogateCountLabel = $localize`:@@program_catalog.surrogate.count:calculations`;
  protected readonly orphanTitle = $localize`:@@program_catalog.product.orphan:A name points at this calculation, but that name is no longer on the board.`;

  /**
   * The fact registry, so a `fact:<key>` product names its fact rather than rendering the
   * raw key.
   */
  private readonly facts = computed(() =>
    registryFacts(this.enums.membersFor('surrogate_fact')(), this.isAr),
  );

  /**
   * The names on a calculation card: those sold WITHOUT a payslip under the loan type on stage,
   * which is exactly what the segment chip counts — so the number on the chip is the number of
   * names on screen, chips and name cards together. No de-duplication against the card's own
   * title: dropping a name that reads like the heading made the count one short.
   */
  protected soldNames(c: ProductCard): { shown: readonly EnumerationRow[] } {
    const cat = this.categoryFilter();
    return { shown: c.names.filter((n) => soldWith(n, 'no_payslip', cat)) };
  }

  protected productName(c: ProductCard): string {
    return this.isAr ? c.product.labelAr : c.product.labelEn;
  }

  /**
   * What the calculation reads, in the operator's words.
   *
   * `incomeMethodLabel` is the same mapper the bank wizard and the name pages use, so a
   * method is named identically wherever it appears — including `steps`, which reads as a
   * multi-step product rather than as a blank.
   */
  protected reads(p: ProductCard['product']): string {
    if (p.strategy === null) {
      return $localize`:@@sp.reads_none:No calculation stated yet`;
    }

    // A pipeline product's generic label is the same sentence for every one of them, so a
    // list of them says nothing about what tells them apart — which is how two products that
    // are really one read as duplicates. What DOES tell them apart is what the calculation
    // arrives at and how many ways it offers of getting there, so the card says that.
    const ways = p.wayCount;
    if (ways !== null && ways > 0 && p.outputKind !== null) {
      // ONE way is the case where the count above says nothing at all: it is true of most of
      // this board, and it was true of both Suez Canal auto products, which then differed by
      // their title alone. So the single way names the fact it reads instead of counting
      // itself. Two or more ways keeps the count — that IS what separates those, and listing
      // four facts on one line would not fit or scan.
      const fact = ways === 1 ? this.soleFactLabel(p) : null;
      if (fact !== null) {
        return p.outputKind === 'maxAmount'
          ? $localize`:@@sp.reads_ceiling_from:A borrowing ceiling from ${fact}:fact:`
          : $localize`:@@sp.reads_income_from:An assumed income from ${fact}:fact:`;
      }
      return p.outputKind === 'maxAmount'
        ? $localize`:@@sp.reads_ceiling:A borrowing ceiling, worked out ${this.waysWord(ways)}:ways:`
        : $localize`:@@sp.reads_income:An assumed income, worked out ${this.waysWord(ways)}:ways:`;
    }

    // The label is already a complete phrase, so it stands alone — "Reads By Academic rank"
    // reads as a typo.
    return incomeMethodLabel(p.strategy as IncomeAssumptionStrategy, this.facts());
  }

  /**
   * The label of the one fact a single-way product reads, or `null`.
   *
   * `null` on every uncertainty rather than a guess: a backend that predates the field sends
   * none (absent, not empty), a flat-amount way states none, and a key the registry cannot
   * resolve would print a slug where a name belongs. Each of those falls back to the ways
   * sentence, which is never wrong — only vague.
   */
  private soleFactLabel(p: ProductCard['product']): string | null {
    const keys = p.readsFactKeys;
    if (keys === undefined || keys.length !== 1) return null;
    const key = keys[0];
    const fact = this.facts().find((f) => f.key === key);
    if (fact === undefined) return null;
    // A registry label is whatever the blueprint or the operator typed, and two of them are
    // the QUESTION rather than a name for the answer — "How much is the certificate or
    // deposit you would pledge?". Read into this sentence that is not a shorter card, it is
    // a broken one, so a question falls back to the ways line, which is only ever vague.
    // Both marks, because the Arabic label ends in U+061F and the English one in U+003F.
    const label = fact.label.trimEnd();
    if (label.endsWith('?') || label.endsWith('\u061F')) return null;
    return label;
  }

  /**
   * "one way" / "two ways" / "4 ways".
   *
   * Spelled out to three because a numeral inside a sentence at that size reads as a figure
   * the bank stated, and this is a count of shapes; past three the numeral is the clearer
   * half. Arabic has its own plural rules and its own translation of each of these, which is
   * why each is a separate message rather than a number substituted into one.
   */
  protected waysWord(count: number): string {
    if (count === 1) return $localize`:@@sp.ways_1:one way`;
    if (count === 2) return $localize`:@@sp.ways_2:two ways`;
    if (count === 3) return $localize`:@@sp.ways_3:three ways`;
    return $localize`:@@sp.ways_n:${count}:count: ways`;
  }

  /**
   * Programs only, never banks. A program is filed under a NAME and reaches the product
   * through it, so the sum is exact; banks are not, because one bank selling two names under
   * one product would be counted twice and there is no per-bank identity here to fold on.
   */
  /**
   * What a CAP-ONLY product is used by — programs that cap their maximum by one of its
   * answers rather than quoting a calculation from it.
   *
   * Worded as capping and not as quoting, because that is the whole difference: these
   * products work out no income, and a bank reading one is not taking a figure from it, it is
   * limiting a loan by an answer it asks for.
   */
  protected productCapUsageLabel(c: ProductCard): string {
    return $localize`:@@program_catalog.product.cap_usage:${c.capPrograms}:PROGRAMS: programs cap a loan by this answer`;
  }

  protected productUsageLabel(c: ProductCard): string {
    return $localize`:@@program_catalog.product.usage:${c.programs}:PROGRAMS: programs quote from this`;
  }

  protected productMissingLabel(c: ProductCard): string {
    return $localize`:@@program_catalog.card.no_table:${c.missingTables}:COUNT: with no table yet`;
  }

  /**
   * A product that is off while names still sell it — the state the merge could hide.
   *
   * `catalog-board.ts` joins names to a product regardless of its active flag, deliberately,
   * so those names stay INSIDE the muted card. Without this tag they would be live names
   * quoting nothing on a board that reads as complete.
   */
  protected productStoppedLabel(c: ProductCard): string {
    return $localize`:@@program_catalog.product.off_in_use:${c.names.length}:COUNT: name(s) sell this and quote nothing while it is off`;
  }

  /**
   * The power button's accessible name.
   *
   * Names the PRODUCT, not just the verb: a screen reader on this board hears one of a dozen
   * identical "Deactivate" buttons otherwise, with no card heading in view to tell them apart.
   */
  protected productPowerLabel(c: ProductCard): string {
    return c.product.active
      ? $localize`:@@sp.power.off_aria:Switch ${this.productName(c)}:PRODUCT: off`
      : $localize`:@@sp.power.on_aria:Switch ${this.productName(c)}:PRODUCT: back on`;
  }

  protected openProductLabel(c: ProductCard): string {
    return $localize`:@@program_catalog.product.open:Set up ${this.productName(c)}:NAME:`;
  }
}
