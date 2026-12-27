import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  LOCALE_ID,
  TemplateRef,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { NzAutocompleteModule } from 'ng-zorro-antd/auto-complete';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDrawerRef, NzDrawerService } from 'ng-zorro-antd/drawer';
import { NzDropDownModule } from 'ng-zorro-antd/dropdown';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalService } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzToolTipModule } from 'ng-zorro-antd/tooltip';
import { FormDrawerComponent, PageHeaderComponent, openFormDrawer } from '@shared/ui';
import { LookupsApiService, type EnumerationRow } from '../lookups/lookups.api.service';
import { BankProgramsApiService } from '../bank-programs/bank-programs.api.service';
import { CarListDeleteDialogComponent, type CarListDeleteData } from './car-list-delete.dialog';

/**
 * The car list (v36.4.0, levels v36.6.0, redesigned v37.7.0): a chain of linked lists —
 * category → brand → model → as many more levels as the operator adds (trim, engine, …).
 *
 * The chain is DATA: each level is a list filed under the one before it (`parentTypeKey`),
 * found by walking from `car_category`. Each list IS the answers of its question, so a value
 * added here is an answer the customer can pick, and the app shows only the answers filed
 * under the one picked a level up. A bank prices any level on its program's Cases.
 *
 * v37.7.0: find any car from the header, add a value inline (Enter, "English | Arabic"),
 * arrow keys walk the columns, and every value or level below the first can be deleted WITH
 * what is filed under it — the dialog says what goes, or why it can't, before it confirms.
 */
const ROOT_LEVEL = 'car_category';
/** A column offers its own search once it holds this many values. */
const SEARCH_FROM = 8;
/** How many matches the "Find a car" box lists. */
const FIND_LIMIT = 30;

interface Level {
  key: string;
  labelEn: string;
  labelAr: string;
  /** Has its question yet — made once the level holds two values (a choice needs two). */
  asked: boolean;
}

interface SheetData {
  /** The level a value is renamed in / pasted into, or the level renamed; '' to add a level. */
  level: string;
  mode: 'rename' | 'paste' | 'level' | 'level-rename';
  row?: EnumerationRow;
}

interface Hit {
  id: string;
  name: string;
  /** "Brand · European › Mercedes-Benz" — where it is filed. */
  where: string;
}

function slug(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40);
}

/** "Corolla | كورولا" → both names; one name → the English, Arabic left to follow it. */
function splitNames(text: string): { labelEn: string; labelAr: string } | null {
  const [en, ar] = text.split('|').map((x) => x.trim());
  if (en === undefined || en === '') return null;
  return { labelEn: en, labelAr: ar !== undefined && ar !== '' ? ar : en };
}

@Component({
  selector: 'app-car-list-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  // Delegated: the arrow keys walk the column rows wherever focus is in them.
  host: { '(keydown)': 'onKey($event)' },
  imports: [
    ReactiveFormsModule,
    NzAutocompleteModule,
    NzButtonModule,
    NzDropDownModule,
    NzInputModule,
    NzSelectModule,
    NzToolTipModule,
    PageHeaderComponent,
    FormDrawerComponent,
  ],
  template: `
    <section class="page">
      <app-page-header [title]="titleText" [subtitle]="subtitleText">
        <!-- Find any car, at any level: picking one opens the columns down to it. -->
        <div class="cl-find">
          <svg class="cl-find__icon" viewBox="0 0 16 16" aria-hidden="true">
            <circle cx="7" cy="7" r="4.5" fill="none" stroke="currentColor" stroke-width="1.5" />
            <path
              d="M10.5 10.5 14 14"
              stroke="currentColor"
              stroke-width="1.5"
              stroke-linecap="round"
            />
          </svg>
          <input
            class="cl-find__input"
            type="search"
            [attr.aria-label]="findLabel"
            [placeholder]="findPlaceholder"
            [formControl]="findCtl"
            [nzAutocomplete]="findAuto"
          />
          <nz-autocomplete
            #findAuto
            [nzBackfill]="false"
            [nzDefaultActiveFirstOption]="true"
            nzOverlayClassName="cl-find-panel"
            (selectionChange)="jump($event.nzValue)"
          >
            @for (hit of hits(); track hit.id) {
              <nz-auto-option [nzValue]="hit.id" [nzLabel]="hit.name">
                <span class="cl-hit">
                  <span class="cl-hit__name">{{ hit.name }}</span>
                  <span class="cl-hit__where">{{ hit.where }}</span>
                </span>
              </nz-auto-option>
            }
            @if (findQuery().length > 0 && hits().length === 0) {
              <nz-auto-option nzDisabled [nzValue]="''" [nzLabel]="''">
                <span class="cl-hit__none">{{ findNoneText }}</span>
              </nz-auto-option>
            }
          </nz-autocomplete>
        </div>
      </app-page-header>

      @if (loading()) {
        <div class="cl-shell" aria-hidden="true">
          <div class="cl-bar"><span class="sk sk--path"></span></div>
          <div class="sk-cols">
            @for (c of [0, 1, 2]; track c) {
              <div class="sk-col">
                <span class="sk sk--title"></span>
                @for (r of [0, 1, 2, 3, 4, 5]; track r) {
                  <span class="sk sk--row"></span>
                }
              </div>
            }
          </div>
        </div>
      } @else {
        <div class="cl-shell">
          <!-- Where the columns are, as one line: it stays readable when they scroll sideways. -->
          <div class="cl-bar">
            <ol class="cl-path" [attr.aria-label]="pathAria">
              @for (step of path(); track step.level; let first = $first) {
                <li>
                  @if (!first) {
                    <svg viewBox="0 0 16 16" aria-hidden="true">
                      <path
                        d="M6 3.5 10.5 8 6 12.5"
                        fill="none"
                        stroke="currentColor"
                        stroke-width="1.6"
                        stroke-linecap="round"
                        stroke-linejoin="round"
                      />
                    </svg>
                  }
                  <button type="button" (click)="focusPick(step.index, step.key)">
                    {{ step.name }}
                  </button>
                </li>
              } @empty {
                <li class="cl-path__none">{{ pathNoneText }}</li>
              }
            </ol>
            <p class="cl-bar__meta">{{ totalsText() }}</p>
          </div>

          <!-- ONE panel, a column per level: a value opens what is filed under it. -->
          <div class="cl" #panel [style.--cl-n]="columns().length">
            @for (col of columns(); track col.level) {
              <section
                class="cl__col"
                [attr.data-index]="col.index"
                [attr.aria-labelledby]="'cl-h-' + col.level"
              >
                <header class="cl__head">
                  <span class="cl__step" aria-hidden="true">{{ col.index + 1 }}</span>
                  <div class="cl__titles">
                    <h2 class="cl__title" [id]="'cl-h-' + col.level">{{ col.title }}</h2>
                    <p class="cl__ctx">{{ col.context }}</p>
                  </div>
                  @if (!col.parentMissing) {
                    <span class="cl__count" [attr.aria-label]="col.countAria">{{
                      col.totalText
                    }}</span>
                  }
                  <button
                    type="button"
                    class="cl__kebab"
                    nz-dropdown
                    nzTrigger="click"
                    nzPlacement="bottomRight"
                    [nzDropdownMenu]="levelMenu"
                    [attr.aria-label]="col.menuAria"
                  >
                    <svg viewBox="0 0 16 16" aria-hidden="true">
                      <circle cx="3.5" cy="8" r="1.25" fill="currentColor" />
                      <circle cx="8" cy="8" r="1.25" fill="currentColor" />
                      <circle cx="12.5" cy="8" r="1.25" fill="currentColor" />
                    </svg>
                  </button>
                  <nz-dropdown-menu #levelMenu="nzDropdownMenu">
                    <ul nz-menu>
                      <li
                        nz-menu-item
                        tabindex="0"
                        (click)="openSheet(col.level, 'level-rename')"
                        (keydown.enter)="openSheet(col.level, 'level-rename')"
                      >
                        {{ renameLevelText }}
                      </li>
                      <li
                        nz-menu-item
                        tabindex="0"
                        (click)="openSheet(col.level, 'paste')"
                        (keydown.enter)="openSheet(col.level, 'paste')"
                      >
                        {{ pasteText }}
                      </li>
                      <!-- The first level stays: bank tables key on it. -->
                      @if (col.index > 0) {
                        <li
                          nz-menu-item
                          nzDanger
                          tabindex="0"
                          (click)="deleteLevel(col.index)"
                          (keydown.enter)="deleteLevel(col.index)"
                        >
                          {{ deleteLevelText }}
                        </li>
                      } @else {
                        <li
                          nz-menu-item
                          nzDisabled
                          nz-tooltip
                          [nzTooltipTitle]="rootLevelText"
                          nzTooltipPlacement="left"
                        >
                          {{ deleteLevelText }}
                        </li>
                      }
                    </ul>
                  </nz-dropdown-menu>
                </header>

                @if (!col.asked) {
                  <p class="cl__unasked">
                    <span class="cl__dot" aria-hidden="true"></span>{{ unaskedText }}
                  </p>
                }

                @if (col.searchable) {
                  <div class="cl__search">
                    <svg viewBox="0 0 16 16" aria-hidden="true">
                      <circle
                        cx="7"
                        cy="7"
                        r="4.5"
                        fill="none"
                        stroke="currentColor"
                        stroke-width="1.5"
                      />
                      <path
                        d="M10.5 10.5 14 14"
                        stroke="currentColor"
                        stroke-width="1.5"
                        stroke-linecap="round"
                      />
                    </svg>
                    <input
                      type="search"
                      class="cl__search-input"
                      [attr.aria-label]="col.searchText"
                      [placeholder]="col.searchText"
                      [value]="query()[col.level] ?? ''"
                      (input)="setQuery(col.level, $any($event.target).value)"
                    />
                  </div>
                }

                <div class="cl__body">
                  @if (col.parentMissing) {
                    <p class="cl__empty">{{ pickFirstText }}</p>
                  } @else if (col.total === 0) {
                    <p class="cl__empty">{{ emptyText }}</p>
                  } @else if (col.rows.length === 0) {
                    <p class="cl__empty">{{ noMatchText }}</p>
                  } @else {
                    <ul class="cl__list" role="list">
                      @for (row of col.rows; track row.id) {
                        <li
                          class="cl__row"
                          [class.on]="!col.leaf && row.key === col.selected"
                          [class.flash]="row.id === flashId()"
                          [attr.data-key]="row.key"
                        >
                          <button
                            type="button"
                            class="cl__pick"
                            [attr.tabindex]="row.key === col.roving ? 0 : -1"
                            [attr.aria-current]="
                              !col.leaf && row.key === col.selected ? 'true' : null
                            "
                            [attr.title]="col.leaf ? editText : null"
                            (focus)="setRoving(col.level, row.key)"
                            (click)="
                              col.leaf
                                ? openSheet(col.level, 'rename', row)
                                : select(col.index, row.key)
                            "
                          >
                            <span class="cl__label">{{ primary(row) }}</span>
                            @if (secondary(row) !== primary(row)) {
                              <span class="cl__sub" [attr.lang]="isAr ? 'en' : 'ar'">{{
                                secondary(row)
                              }}</span>
                            }
                            @if (!col.leaf) {
                              <span class="cl__kids">{{ childCount(col.index, row.key) }}</span>
                              <svg class="cl__chev" viewBox="0 0 16 16" aria-hidden="true">
                                <path
                                  d="M6 3.5 10.5 8 6 12.5"
                                  fill="none"
                                  stroke="currentColor"
                                  stroke-width="1.6"
                                  stroke-linecap="round"
                                  stroke-linejoin="round"
                                />
                              </svg>
                            }
                          </button>
                          <button
                            type="button"
                            class="cl__kebab cl__kebab--row"
                            nz-dropdown
                            nzTrigger="click"
                            nzPlacement="bottomRight"
                            [nzDropdownMenu]="rowMenu"
                            [attr.tabindex]="row.key === col.roving ? 0 : -1"
                            [attr.aria-label]="actionsAria(row)"
                          >
                            <svg viewBox="0 0 16 16" aria-hidden="true">
                              <circle cx="3.5" cy="8" r="1.25" fill="currentColor" />
                              <circle cx="8" cy="8" r="1.25" fill="currentColor" />
                              <circle cx="12.5" cy="8" r="1.25" fill="currentColor" />
                            </svg>
                          </button>
                          <nz-dropdown-menu #rowMenu="nzDropdownMenu">
                            <ul nz-menu>
                              <li
                                nz-menu-item
                                tabindex="0"
                                (click)="openSheet(col.level, 'rename', row)"
                                (keydown.enter)="openSheet(col.level, 'rename', row)"
                              >
                                {{ editText }}
                              </li>
                              <!-- The first level's values stay: bank tables key on them. -->
                              @if (col.index > 0) {
                                <li
                                  nz-menu-item
                                  nzDanger
                                  tabindex="0"
                                  (click)="deleteValue(row)"
                                  (keydown.enter)="deleteValue(row)"
                                >
                                  {{ deleteText }}
                                </li>
                              } @else {
                                <li
                                  nz-menu-item
                                  nzDisabled
                                  nz-tooltip
                                  [nzTooltipTitle]="rootValueText"
                                  nzTooltipPlacement="left"
                                >
                                  {{ deleteText }}
                                </li>
                              }
                            </ul>
                          </nz-dropdown-menu>
                        </li>
                      }
                    </ul>
                  }
                </div>

                @if (col.canAdd) {
                  <footer class="cl__foot">
                    <div class="cl__foot-row">
                      <!-- Add in place: type, Enter, type the next. "English | Arabic" for both. -->
                      <div class="cl__add" [class.busy]="adding() === col.level">
                        <svg viewBox="0 0 16 16" aria-hidden="true">
                          <path
                            d="M8 3.5v9M3.5 8h9"
                            stroke="currentColor"
                            stroke-width="1.6"
                            stroke-linecap="round"
                          />
                        </svg>
                        <input
                          class="cl__add-input"
                          type="text"
                          autocomplete="off"
                          [attr.data-add]="col.level"
                          [attr.aria-label]="col.addText"
                          [attr.aria-describedby]="'cl-add-hint-' + col.level"
                          [placeholder]="col.addText"
                          [value]="drafts()[col.level] ?? ''"
                          [disabled]="adding() === col.level"
                          (input)="setDraft(col.level, $any($event.target).value)"
                          (keydown.enter)="quickAdd(col.index); $event.preventDefault()"
                          (keydown.escape)="setDraft(col.level, '')"
                        />
                        @if ((drafts()[col.level] ?? '').trim() !== '') {
                          <kbd class="cl__enter" aria-hidden="true">↵</kbd>
                        }
                      </div>
                      <button
                        type="button"
                        class="cl__paste"
                        nz-tooltip
                        [nzTooltipTitle]="pasteText"
                        [attr.aria-label]="pasteText"
                        (click)="openSheet(col.level, 'paste')"
                      >
                        <svg viewBox="0 0 16 16" aria-hidden="true">
                          <rect
                            x="3.5"
                            y="3"
                            width="9"
                            height="11"
                            rx="1.5"
                            fill="none"
                            stroke="currentColor"
                            stroke-width="1.4"
                          />
                          <path
                            d="M6 3V2.2h4V3M6 7h4M6 9.5h4M6 12h2.5"
                            fill="none"
                            stroke="currentColor"
                            stroke-width="1.4"
                            stroke-linecap="round"
                          />
                        </svg>
                      </button>
                    </div>
                    <!-- Said while typing only: a hint in every column at rest is noise. -->
                    <p class="cl__hint" [id]="'cl-add-hint-' + col.level">{{ addHint }}</p>
                  </footer>
                }
              </section>
            }

            <!-- The chain grows: one more level under the last (trim, engine, …). -->
            <div class="cl__more">
              <button type="button" class="cl__more-btn" (click)="openSheet('', 'level')">
                <svg viewBox="0 0 16 16" aria-hidden="true">
                  <path
                    d="M8 3.5v9M3.5 8h9"
                    stroke="currentColor"
                    stroke-width="1.6"
                    stroke-linecap="round"
                  />
                </svg>
                <span>{{ addLevelText }}</span>
              </button>
              <p class="cl__more-note">{{ addLevelNote() }}</p>
            </div>
          </div>
        </div>
      }
    </section>

    <ng-template #sheetTpl>
      @if (sheet(); as data) {
        <app-form-drawer
          [title]="sheetTitle(data)"
          [subtitle]="sheetSub(data)"
          [submitLabel]="data.mode === 'paste' || data.mode === 'level' ? addSubmitText : saveText"
          [submitDisabled]="!sheetValid(data)"
          [submitting]="saving()"
          (cancelled)="closeSheet()"
          (submitted)="submitSheet(data)"
        >
          <div class="cl-form">
            <!-- Where it is filed: any value one level up, the current pick to start with. -->
            @if (filed(data) && parentChoices(data).length > 0) {
              <div class="cl-field">
                <label class="cl-field__label" for="clParent">{{ parentLabel(data) }}</label>
                <nz-select
                  nzId="clParent"
                  class="cl__parent"
                  nzShowSearch
                  [nzPlaceHolder]="parentPlaceholder"
                  [formControl]="parentCtl"
                >
                  @for (o of parentChoices(data); track o.key) {
                    <nz-option [nzValue]="o.key" [nzLabel]="o.label" />
                  }
                </nz-select>
                <p class="cl-field__hint">{{ parentHint }}</p>
              </div>
            }
            @if (data.mode === 'paste') {
              <div class="cl-field">
                <label class="cl-field__label" for="clPaste">{{ pasteLabel }}</label>
                <textarea
                  nz-input
                  id="clPaste"
                  rows="10"
                  [formControl]="pasteCtl"
                  [placeholder]="pastePlaceholder"
                ></textarea>
                <p class="cl-field__hint">{{ pasteHint }} {{ pasteCountText() }}</p>
              </div>
            } @else {
              <div class="cl-field">
                <label class="cl-field__label" for="clNameEn">{{ nameEnLabel }}</label>
                <input nz-input id="clNameEn" [formControl]="nameEn" />
                @if (data.mode === 'level') {
                  <p class="cl-field__hint">{{ levelHint }}</p>
                }
                @if (data.mode === 'level-rename') {
                  <p class="cl-field__hint">{{ levelRenameHint }}</p>
                }
              </div>
              <div class="cl-field">
                <label class="cl-field__label" for="clNameAr">
                  {{ nameArLabel }}
                  <span class="cl-field__opt">{{ optionalText }}</span>
                </label>
                <input nz-input id="clNameAr" dir="rtl" lang="ar" [formControl]="nameAr" />
                <p class="cl-field__hint">{{ nameArHint }}</p>
              </div>
            }
          </div>
        </app-form-drawer>
      }
    </ng-template>
  `,
  styles: [
    `
      :host {
        display: block;
      }

      /* ---- Find a car ------------------------------------------------------------ */
      .cl-find {
        position: relative;
        display: flex;
        align-items: center;
        inline-size: 20rem;
        max-inline-size: 100%;
      }
      .cl-find__icon {
        position: absolute;
        inset-inline-start: var(--space-3);
        inline-size: 1rem;
        block-size: 1rem;
        color: var(--color-text-tertiary);
        pointer-events: none;
      }
      .cl-find__input {
        inline-size: 100%;
        block-size: 2.5rem;
        padding-inline: calc(var(--space-3) + 1rem + var(--space-2)) var(--space-3);
        border: 1px solid var(--color-border-default);
        border-radius: var(--radius-field);
        background: var(--color-surface-default);
        color: var(--color-text-primary);
        font: inherit;
        font-size: var(--text-sm);
        transition:
          border-color var(--motion-duration-fast) var(--motion-easing-standard),
          box-shadow var(--motion-duration-fast) var(--motion-easing-standard);
      }
      .cl-find__input::placeholder {
        color: var(--color-text-tertiary);
      }
      .cl-find__input:hover {
        border-color: var(--color-border-strong);
      }
      .cl-find__input:focus-visible {
        outline: var(--focus-ring-width) solid var(--focus-ring-color);
        outline-offset: var(--focus-ring-offset);
        border-color: var(--color-border-focus);
      }
      /* Two lines per match: the option's own single-line box would overlap them. */
      .cl-hit {
        display: flex;
        flex-direction: column;
        gap: var(--space-0-5);
        min-inline-size: 0;
        padding-block: var(--space-1);
        line-height: var(--line-height-tight);
        white-space: normal;
      }
      .cl-hit__name {
        color: var(--color-text-primary);
        font-weight: var(--font-weight-medium);
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .cl-hit__where {
        color: var(--color-text-tertiary);
        font-size: var(--text-xs);
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .cl-hit__none {
        color: var(--color-text-secondary);
      }

      /* ---- The frame: path bar on top, columns below, one surface -------------- */
      .cl-shell {
        margin-block-start: var(--space-4);
        border: 1px solid var(--color-border-default);
        border-radius: var(--radius-lg);
        background: var(--color-surface-default);
        overflow: hidden;
      }
      .cl-bar {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: var(--space-2) var(--space-4);
        min-block-size: 2.75rem;
        padding: var(--space-2) var(--space-4);
        border-block-end: 1px solid var(--color-border-default);
        background: var(--color-surface-elevated);
      }
      .cl-bar__meta {
        margin: 0;
        color: var(--color-text-tertiary);
        font-size: var(--text-xs);
        font-variant-numeric: tabular-nums;
      }
      .cl-path {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: var(--space-1);
        margin: 0;
        padding: 0;
        list-style: none;
        font-size: var(--text-sm);
        color: var(--color-text-tertiary);
        min-inline-size: 0;
      }
      .cl-path li {
        display: inline-flex;
        align-items: center;
        gap: var(--space-1);
      }
      .cl-path svg {
        inline-size: 0.75rem;
        block-size: 0.75rem;
      }
      :host-context([dir='rtl']) .cl-path svg {
        transform: scaleX(-1);
      }
      .cl-path button {
        border: 0;
        background: none;
        padding: var(--space-0-5) var(--space-1-5);
        border-radius: var(--radius-sm);
        color: var(--color-text-secondary);
        font: inherit;
        cursor: pointer;
        transition: background-color var(--motion-duration-fast) var(--motion-easing-standard);
      }
      .cl-path button:hover {
        color: var(--color-text-primary);
        background: var(--color-surface-row-hover);
      }
      .cl-path li:last-child button {
        color: var(--color-text-primary);
        font-weight: var(--font-weight-semibold);
      }

      /* A column per level, all the same height, each scrolling on its own. */
      .cl {
        /* A level column keeps one width however many levels there are: a new level adds a
           column, it never squeezes the ones already there. */
        --cl-col: 21rem;
        display: grid;
        grid-template-columns: repeat(var(--cl-n), var(--cl-col)) minmax(13rem, 1fr);
        block-size: clamp(28rem, calc(100dvh - 21rem), 44rem);
        overflow-x: auto;
        overflow-y: hidden;
        scrollbar-width: thin;
        scrollbar-color: var(--color-border-strong) transparent;
      }
      .cl__col {
        display: flex;
        flex-direction: column;
        min-inline-size: 0;
        min-block-size: 0;
      }
      .cl__col + .cl__col {
        border-inline-start: 1px solid var(--color-border-default);
      }

      .cl__head {
        flex: none;
        display: flex;
        align-items: center;
        gap: var(--space-2-5);
        padding: var(--space-4) var(--space-3) var(--space-3) var(--space-4);
      }
      .cl__step {
        flex: none;
        display: inline-grid;
        place-items: center;
        inline-size: 1.5rem;
        block-size: 1.5rem;
        border-radius: var(--radius-pill);
        background: var(--color-tonal-accent-bg);
        color: var(--color-tonal-accent-ink);
        font-size: var(--text-xs);
        font-weight: var(--font-weight-semibold);
        font-variant-numeric: tabular-nums;
      }
      .cl__titles {
        flex: 1 1 auto;
        min-inline-size: 0;
      }
      .cl__title {
        margin: 0;
        font-size: var(--text-base);
        font-weight: var(--font-weight-semibold);
        line-height: var(--line-height-tight);
        color: var(--color-text-primary);
        overflow-wrap: anywhere;
      }
      .cl__ctx {
        margin: var(--space-0-5) 0 0;
        font-size: var(--text-xs);
        color: var(--color-text-tertiary);
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .cl__count {
        flex: none;
        padding: var(--space-0-5) var(--space-2);
        border-radius: var(--radius-pill);
        background: var(--color-surface-muted);
        color: var(--color-text-secondary);
        font-size: var(--text-xs);
        font-weight: var(--font-weight-medium);
        font-variant-numeric: tabular-nums;
      }
      .cl__kebab {
        flex: none;
        display: inline-grid;
        place-items: center;
        inline-size: 2rem;
        block-size: 2rem;
        border: 0;
        border-radius: var(--radius-md);
        background: transparent;
        color: var(--color-text-tertiary);
        cursor: pointer;
        transition:
          background-color var(--motion-duration-fast) var(--motion-easing-standard),
          color var(--motion-duration-fast) var(--motion-easing-standard),
          opacity var(--motion-duration-fast) var(--motion-easing-standard);
      }
      .cl__kebab svg {
        inline-size: 1rem;
        block-size: 1rem;
      }
      .cl__kebab:hover,
      .cl__kebab.ant-dropdown-open {
        background: var(--color-surface-muted);
        color: var(--color-text-primary);
      }
      .cl__kebab:active {
        background: var(--color-border-default);
      }

      .cl__unasked {
        flex: none;
        display: flex;
        align-items: center;
        gap: var(--space-2);
        margin: 0 var(--space-4) var(--space-2);
        color: var(--color-text-secondary);
        font-size: var(--text-xs);
      }
      .cl__dot {
        flex: none;
        inline-size: 0.5rem;
        block-size: 0.5rem;
        border-radius: var(--radius-pill);
        background: var(--color-warning-dot);
      }

      .cl__search {
        flex: none;
        display: flex;
        align-items: center;
        gap: var(--space-2);
        margin: 0 var(--space-3) var(--space-2);
        padding-inline: var(--space-3);
        block-size: 2.25rem;
        border: 1px solid var(--color-border-default);
        border-radius: var(--radius-md);
        background: var(--color-surface-elevated);
        color: var(--color-text-tertiary);
        transition: border-color var(--motion-duration-fast) var(--motion-easing-standard);
      }
      .cl__search:focus-within {
        border-color: var(--color-border-focus);
        background: var(--color-surface-default);
      }
      .cl__search svg {
        flex: none;
        inline-size: 0.875rem;
        block-size: 0.875rem;
      }
      .cl__search-input {
        flex: 1 1 auto;
        min-inline-size: 0;
        border: 0;
        outline: 0;
        background: transparent;
        color: var(--color-text-primary);
        font: inherit;
        font-size: var(--text-sm);
      }
      .cl__search-input::placeholder,
      .cl__add-input::placeholder {
        color: var(--color-text-tertiary);
      }

      .cl__body {
        flex: 1 1 auto;
        min-block-size: 0;
        overflow-y: auto;
        padding: 0 var(--space-2) var(--space-2);
        scrollbar-width: thin;
        scrollbar-color: var(--color-border-strong) transparent;
      }
      .cl__empty {
        margin: 0;
        padding: var(--space-8) var(--space-4);
        text-align: center;
        color: var(--color-text-secondary);
        font-size: var(--text-sm);
        line-height: var(--line-height-base);
      }
      .cl__list {
        list-style: none;
        margin: 0;
        padding: 0;
        display: flex;
        flex-direction: column;
        gap: var(--space-0-5);
      }
      .cl__row {
        position: relative;
        display: flex;
        align-items: center;
        border-radius: var(--radius-md);
        animation: cl-in var(--motion-duration-base) var(--motion-easing-standard) both;
        transition: background-color var(--motion-duration-fast) var(--motion-easing-standard);
      }
      .cl__row:hover {
        background: var(--color-surface-row-hover);
      }
      /* Selected: a tinted row with a bar on its leading edge — the path's next step. */
      .cl__row.on {
        background: var(--color-tonal-accent-bg);
      }
      .cl__row.on::before {
        content: '';
        position: absolute;
        inset-block: var(--space-2);
        inset-inline-start: 0;
        inline-size: 3px;
        border-radius: var(--radius-pill);
        background: var(--color-brand-primary);
      }
      .cl__row.on .cl__label {
        color: var(--color-tonal-accent-ink);
        font-weight: var(--font-weight-semibold);
      }
      .cl__row.on .cl__kids {
        background: var(--color-surface-default);
        color: var(--color-tonal-accent-ink);
      }
      .cl__row.on .cl__chev {
        color: var(--color-tonal-accent-ink);
      }
      /* Found, added or jumped to: one soft pulse so the eye lands on it. */
      .cl__row.flash {
        animation: cl-flash 1.6s var(--motion-easing-standard) both;
      }
      .cl__pick {
        flex: 1 1 auto;
        min-inline-size: 0;
        display: grid;
        grid-template-columns: minmax(0, 1fr) auto auto;
        grid-template-areas:
          'label kids chev'
          'sub kids chev';
        align-items: center;
        column-gap: var(--space-2);
        min-block-size: 2.5rem;
        padding: var(--space-2) var(--space-1) var(--space-2) var(--space-3);
        border: 0;
        background: transparent;
        color: inherit;
        font: inherit;
        text-align: start;
        cursor: pointer;
        border-radius: var(--radius-md);
      }
      .cl__label {
        grid-area: label;
        color: var(--color-text-primary);
        font-size: var(--text-sm);
        font-weight: var(--font-weight-medium);
        overflow-wrap: anywhere;
      }
      .cl__sub {
        grid-area: sub;
        color: var(--color-text-tertiary);
        font-size: var(--text-xs);
      }
      .cl__kids {
        grid-area: kids;
        min-inline-size: 1.75rem;
        padding: 0 var(--space-1-5);
        border-radius: var(--radius-pill);
        background: var(--color-surface-muted);
        text-align: center;
        color: var(--color-text-secondary);
        font-size: var(--text-xs);
        line-height: 1.5rem;
        font-variant-numeric: tabular-nums;
      }
      .cl__chev {
        grid-area: chev;
        inline-size: 0.875rem;
        block-size: 0.875rem;
        color: var(--color-text-tertiary);
        transition: transform var(--motion-duration-fast) var(--motion-easing-standard);
      }
      .cl__row:hover .cl__chev {
        transform: translateX(2px);
      }
      :host-context([dir='rtl']) .cl__chev {
        transform: scaleX(-1);
      }
      :host-context([dir='rtl']) .cl__row:hover .cl__chev {
        transform: scaleX(-1) translateX(2px);
      }
      /* A row's menu shows on hover / focus / the row picked — always on touch. */
      .cl__kebab--row {
        margin-inline-end: var(--space-1);
        opacity: 0;
      }
      .cl__row:hover .cl__kebab--row,
      .cl__row:focus-within .cl__kebab--row,
      .cl__row.on .cl__kebab--row,
      .cl__kebab--row.ant-dropdown-open {
        opacity: 1;
      }
      @media (hover: none) {
        .cl__kebab--row {
          opacity: 1;
        }
        /* A finger needs a 44px target; a pointer does not. */
        .cl__kebab {
          inline-size: 2.75rem;
          block-size: 2.75rem;
        }
      }

      .cl__foot {
        flex: none;
        display: flex;
        flex-direction: column;
        padding: var(--space-3);
        border-block-start: 1px solid var(--color-border-default);
      }
      .cl__foot-row {
        display: flex;
        align-items: center;
        gap: var(--space-2);
      }
      .cl__hint {
        max-block-size: 0;
        margin: 0;
        overflow: hidden;
        color: var(--color-text-tertiary);
        font-size: var(--text-xs);
        opacity: 0;
        transition:
          max-block-size var(--motion-duration-fast) var(--motion-easing-standard),
          opacity var(--motion-duration-fast) var(--motion-easing-standard),
          margin var(--motion-duration-fast) var(--motion-easing-standard);
      }
      .cl__foot:focus-within .cl__hint {
        max-block-size: 3rem;
        margin-block-start: var(--space-1-5);
        opacity: 1;
      }
      .cl__paste {
        flex: none;
        display: inline-grid;
        place-items: center;
        inline-size: 2.5rem;
        block-size: 2.5rem;
        border: 1px solid var(--color-border-default);
        border-radius: var(--radius-md);
        background: var(--color-surface-default);
        color: var(--color-text-secondary);
        cursor: pointer;
        transition:
          border-color var(--motion-duration-fast) var(--motion-easing-standard),
          color var(--motion-duration-fast) var(--motion-easing-standard),
          background-color var(--motion-duration-fast) var(--motion-easing-standard);
      }
      .cl__paste svg {
        inline-size: 1rem;
        block-size: 1rem;
      }
      .cl__paste:hover {
        border-color: var(--color-border-strong);
        background: var(--color-surface-row-hover);
        color: var(--color-text-primary);
      }
      .cl__paste:active {
        background: var(--color-surface-muted);
      }
      .cl__add {
        flex: 1 1 auto;
        min-inline-size: 0;
        display: flex;
        align-items: center;
        gap: var(--space-2);
        padding-inline: var(--space-3) var(--space-2);
        block-size: 2.5rem;
        border: 1px dashed var(--color-border-strong);
        border-radius: var(--radius-md);
        color: var(--color-brand-primary);
        transition:
          border-color var(--motion-duration-fast) var(--motion-easing-standard),
          background-color var(--motion-duration-fast) var(--motion-easing-standard);
      }
      .cl__add:hover {
        background: var(--color-surface-row-hover);
      }
      .cl__add:focus-within {
        border-style: solid;
        border-color: var(--color-border-focus);
        background: var(--color-surface-default);
      }
      .cl__add.busy {
        opacity: 0.6;
      }
      .cl__add svg {
        flex: none;
        inline-size: 0.875rem;
        block-size: 0.875rem;
      }
      .cl__add-input {
        flex: 1 1 auto;
        min-inline-size: 0;
        border: 0;
        outline: 0;
        background: transparent;
        color: var(--color-text-primary);
        font: inherit;
        font-size: var(--text-sm);
      }
      .cl__enter {
        flex: none;
        padding: 0 var(--space-1-5);
        border: 1px solid var(--color-border-default);
        border-radius: var(--radius-sm);
        background: var(--color-surface-elevated);
        color: var(--color-text-secondary);
        font-family: var(--font-mono);
        font-size: var(--text-xs);
        line-height: 1.25rem;
      }

      .cl__more {
        display: flex;
        flex-direction: column;
        justify-content: center;
        align-items: flex-start;
        gap: var(--space-2);
        padding: var(--space-5) var(--space-4);
        border-inline-start: 1px solid var(--color-border-default);
        background: var(--color-surface-elevated);
      }
      .cl__more-btn {
        display: inline-flex;
        align-items: center;
        gap: var(--space-2);
        padding: var(--space-2) var(--space-3);
        border: 1px dashed var(--color-border-strong);
        border-radius: var(--radius-md);
        background: transparent;
        color: var(--color-tonal-accent-ink);
        font: inherit;
        font-size: var(--text-sm);
        font-weight: var(--font-weight-medium);
        cursor: pointer;
        transition:
          border-color var(--motion-duration-fast) var(--motion-easing-standard),
          background-color var(--motion-duration-fast) var(--motion-easing-standard);
      }
      .cl__more-btn svg {
        inline-size: 0.875rem;
        block-size: 0.875rem;
      }
      .cl__more-btn:hover {
        border-color: var(--color-brand-primary);
        background: var(--color-surface-default);
      }
      .cl__more-note {
        margin: 0;
        max-inline-size: 18rem;
        font-size: var(--text-xs);
        line-height: var(--line-height-base);
        color: var(--color-text-tertiary);
      }

      .cl-path button:focus-visible,
      .cl__pick:focus-visible,
      .cl__kebab:focus-visible,
      .cl__paste:focus-visible,
      .cl__more-btn:focus-visible {
        outline: var(--focus-ring-width) solid var(--focus-ring-color);
        outline-offset: calc(-1 * var(--focus-ring-width));
      }

      /* ---- Loading: the panel's own shape, not a spinner ------------------------ */
      .sk-cols {
        display: grid;
        grid-template-columns: repeat(3, 21rem) minmax(13rem, 1fr);
        block-size: clamp(28rem, calc(100dvh - 21rem), 44rem);
        overflow: hidden;
      }
      .sk-col {
        display: flex;
        flex-direction: column;
        gap: var(--space-2);
        padding: var(--space-4) var(--space-3);
      }
      .sk-col + .sk-col {
        border-inline-start: 1px solid var(--color-border-default);
      }
      .sk {
        display: block;
        border-radius: var(--radius-sm);
        background: var(--color-surface-muted);
        animation: cl-pulse 1.4s ease-in-out infinite;
      }
      .sk--path {
        inline-size: 12rem;
        block-size: var(--space-3);
      }
      .sk--title {
        inline-size: 7rem;
        block-size: var(--space-4);
        margin-block-end: var(--space-2);
      }
      .sk--row {
        block-size: 2.25rem;
      }

      /* ---- The side sheet ------------------------------------------------------- */
      .cl-form {
        display: flex;
        flex-direction: column;
        gap: var(--space-6);
      }
      .cl-field {
        display: flex;
        flex-direction: column;
        gap: var(--space-2);
      }
      .cl-field__label {
        font-size: var(--text-sm);
        font-weight: var(--font-weight-semibold);
        color: var(--color-text-primary);
      }
      .cl-field__opt {
        margin-inline-start: var(--space-1);
        font-weight: var(--font-weight-regular);
        color: var(--color-text-tertiary);
      }
      .cl-field__hint {
        margin: 0;
        font-size: var(--text-xs);
        line-height: var(--line-height-base);
        color: var(--color-text-secondary);
      }
      .cl__parent {
        inline-size: 100%;
      }

      @keyframes cl-in {
        from {
          opacity: 0;
        }
      }
      @keyframes cl-flash {
        0%,
        35% {
          background: var(--color-tonal-accent-bg);
          box-shadow: inset 0 0 0 1px var(--color-tonal-accent);
        }
        100% {
          box-shadow: inset 0 0 0 1px transparent;
        }
      }
      @keyframes cl-pulse {
        50% {
          opacity: 0.55;
        }
      }

      /* Narrow: the columns stack, each a short scrolling list of its own. */
      @media (max-width: 960px) {
        .cl {
          grid-template-columns: minmax(0, 1fr);
          block-size: auto;
          overflow-x: hidden;
        }
        .cl__col + .cl__col {
          border-inline-start: 0;
          border-block-start: 1px solid var(--color-border-default);
        }
        .cl__body {
          max-block-size: 18rem;
        }
        .cl__more {
          border-inline-start: 0;
          border-block-start: 1px solid var(--color-border-default);
        }
        .cl-find {
          inline-size: 100%;
        }
      }
      @media (prefers-reduced-motion: reduce) {
        .cl__row,
        .cl__row.flash,
        .cl__kebab,
        .cl__chev,
        .cl__hint,
        .cl__paste,
        .cl__add,
        .sk {
          animation: none;
          transition: none;
        }
        .cl__row.flash {
          background: var(--color-tonal-accent-bg);
        }
      }
    `,
  ],
})
export class CarListPage {
  private readonly api = inject(LookupsApiService);
  private readonly programs = inject(BankProgramsApiService);
  private readonly drawer = inject(NzDrawerService);
  private readonly modal = inject(NzModalService);
  private readonly message = inject(NzMessageService);
  private readonly locale = inject(LOCALE_ID);
  protected readonly isAr = this.locale.startsWith('ar');

  private readonly sheetTpl = viewChild.required<TemplateRef<unknown>>('sheetTpl');
  private readonly panel = viewChild<ElementRef<HTMLElement>>('panel');
  private sheetRef: NzDrawerRef | null = null;

  protected readonly titleText = $localize`:@@cars.title:Car list`;
  protected readonly subtitleText = $localize`:@@cars.subtitle_levels:Each level is filed under the one before it: category, brand, model and any level you add. Customers see only what is filed under their pick, and a bank prices any level on its program's Cases.`;
  protected readonly pathAria = $localize`:@@cars.path_aria:Where you are in the list`;
  protected readonly pathNoneText = $localize`:@@cars.path_none:Pick a value to open what is filed under it.`;
  protected readonly findLabel = $localize`:@@cars.find_label:Find a car`;
  protected readonly findPlaceholder = $localize`:@@cars.find_placeholder:Find a car…`;
  protected readonly findNoneText = $localize`:@@cars.find_none:No car by that name. Check the spelling, or add it in its column.`;
  protected readonly pasteText = $localize`:@@cars.paste:Paste a list`;
  protected readonly editText = $localize`:@@cars.edit:Edit`;
  protected readonly deleteText = $localize`:@@cars.delete:Delete…`;
  protected readonly renameLevelText = $localize`:@@cars.rename_level:Rename level`;
  protected readonly deleteLevelText = $localize`:@@cars.delete_level:Delete level…`;
  protected readonly rootValueText = $localize`:@@cars.root_value:The first level stays as it is: bank tables key on its values.`;
  protected readonly rootLevelText = $localize`:@@cars.root_level:The first level can't be deleted: bank tables key on it.`;
  protected readonly saveText = $localize`:@@cars.save:Save`;
  protected readonly addSubmitText = $localize`:@@cars.add_submit:Add`;
  protected readonly addLevelText = $localize`:@@cars.add_level:Add a level`;
  protected readonly addHint = $localize`:@@cars.add_hint:Enter to add · “English | عربي” for both names`;
  protected readonly nameEnLabel = $localize`:@@cars.name_en:Name in English`;
  protected readonly nameArLabel = $localize`:@@cars.name_ar:Name in Arabic`;
  protected readonly nameArHint = $localize`:@@cars.name_ar_hint:Leave it blank to use the English name.`;
  protected readonly levelHint = $localize`:@@cars.level_hint:What the level holds, e.g. Trim. Customers are asked it once it holds two values.`;
  protected readonly levelRenameHint = $localize`:@@cars.level_rename_hint:The name of the column here. The question customers see is worded on the Questions screen.`;
  protected readonly optionalText = $localize`:@@cars.optional:Optional`;
  protected readonly pasteLabel = $localize`:@@cars.paste_label:One per line`;
  protected readonly pasteHint = $localize`:@@cars.paste_hint:Add the Arabic name after a bar if you have it. Names already in the list are skipped.`;
  protected readonly pastePlaceholder = $localize`:@@cars.paste_placeholder_generic:Corolla\nYaris\nRAV4`;
  protected readonly pickFirstText = $localize`:@@cars.pick_first:Pick one on the left to see what is filed under it.`;
  protected readonly emptyText = $localize`:@@cars.empty:Nothing here yet. Add the first one.`;
  protected readonly noMatchText = $localize`:@@cars.no_match:Nothing matches that search.`;
  protected readonly unaskedText = $localize`:@@cars.unasked:Customers are asked this once it holds two values.`;
  protected readonly parentHint = $localize`:@@cars.parent_hint:Customers see it only after picking this one.`;
  protected readonly parentPlaceholder = $localize`:@@cars.parent_pick:Pick one`;

  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  /** The level a quick add is being saved to; its input waits. */
  protected readonly adding = signal<string | null>(null);
  /** What the open side sheet is doing; read by its template. */
  protected readonly sheet = signal<SheetData | null>(null);
  /** The row to pulse once (found, added). */
  protected readonly flashId = signal<string | null>(null);
  private flashTimer: ReturnType<typeof setTimeout> | null = null;

  /** The chain, root first. */
  private readonly levels = signal<Level[]>([]);
  private readonly rows = signal<Record<string, EnumerationRow[]>>({});
  /** The value picked in each level but the last. */
  private readonly selected = signal<Record<string, string | null>>({});
  /** The row that takes Tab in each column (roving focus); the pick, else the first. */
  private readonly roving = signal<Record<string, string>>({});
  protected readonly query = signal<Record<string, string>>({});
  protected readonly drafts = signal<Record<string, string>>({});

  protected readonly findCtl = new FormControl('', { nonNullable: true });
  protected readonly findQuery = signal('');
  protected readonly nameEn = new FormControl('', {
    nonNullable: true,
    validators: [Validators.required],
  });
  protected readonly nameAr = new FormControl('', { nonNullable: true });
  protected readonly pasteCtl = new FormControl('', { nonNullable: true });
  /** The value one level up the item is filed under (the sheet's "Filed under"). */
  protected readonly parentCtl = new FormControl<string | null>(null);
  private readonly parentValue = signal<string | null>(null);
  private readonly pasteValue = signal('');
  private readonly nameValue = signal('');

  constructor() {
    this.pasteCtl.valueChanges.subscribe((v) => this.pasteValue.set(v));
    this.parentCtl.valueChanges.subscribe((v) => this.parentValue.set(v));
    this.nameEn.valueChanges.subscribe((v) => this.nameValue.set(v));
    this.findCtl.valueChanges.subscribe((v) => this.findQuery.set((v ?? '').trim()));
    void this.load();
  }

  // --- reading --------------------------------------------------------------------

  private sorted(list: EnumerationRow[]): EnumerationRow[] {
    return list
      .filter((r) => r.active)
      .sort((a, b) => a.sortOrder - b.sortOrder || a.labelEn.localeCompare(b.labelEn));
  }

  private async load(): Promise<void> {
    try {
      // The chain: from the root, each level the list filed under the one before it.
      const types = await this.api.listTypes();
      const chain: Level[] = [];
      let at: string | null = ROOT_LEVEL;
      while (at !== null && !chain.some((l) => l.key === at)) {
        const def = types.find((t) => t.type === at)?.definition;
        if (!def) break;
        chain.push({
          key: def.key,
          labelEn: def.labelEn,
          labelAr: def.labelAr,
          asked: def.mirrorQuestionId !== null,
        });
        const parent: string = def.key;
        at =
          types.find((t) => t.type.startsWith('car_') && t.definition?.parentTypeKey === parent)
            ?.type ?? null;
      }
      const lists = await Promise.all(chain.map((l) => this.api.list(l.key)));
      const rows: Record<string, EnumerationRow[]> = {};
      chain.forEach((l, i) => (rows[l.key] = this.sorted(lists[i] ?? [])));
      this.levels.set(chain);
      this.rows.set(rows);
      // Keep each pick while it still exists; otherwise the first value under the pick above.
      const picked: Record<string, string | null> = {};
      for (let i = 0; i < chain.length - 1; i++) {
        const level = chain[i]!.key;
        const options = this.optionsAt(i, picked, rows);
        const was = this.selected()[level] ?? null;
        picked[level] = options.some((r) => r.key === was) ? was : (options[0]?.key ?? null);
      }
      this.selected.set(picked);
    } finally {
      this.loading.set(false);
    }
  }

  /** The values of level `i` filed under the pick one level up (all of them at the root). */
  private optionsAt(
    i: number,
    picked: Record<string, string | null> = this.selected(),
    rows: Record<string, EnumerationRow[]> = this.rows(),
  ): EnumerationRow[] {
    const level = this.levels()[i]?.key ?? Object.keys(rows)[i];
    if (level === undefined) return [];
    const all = rows[level] ?? [];
    if (i === 0) return all;
    const parentLevel = this.levels()[i - 1]?.key ?? Object.keys(rows)[i - 1];
    const parent = parentLevel === undefined ? null : (picked[parentLevel] ?? null);
    return parent === null ? [] : all.filter((r) => r.parentKey === parent);
  }

  protected primary(row: EnumerationRow): string {
    return (this.isAr ? row.labelAr : row.labelEn) || row.labelEn;
  }

  protected secondary(row: EnumerationRow): string {
    return (this.isAr ? row.labelEn : row.labelAr) || row.labelEn;
  }

  private levelName(level: Level | undefined): string {
    if (!level) return '';
    return (this.isAr ? level.labelAr : level.labelEn) || level.labelEn;
  }

  private labelOf(level: string, key: string | null): string {
    const row = (this.rows()[level] ?? []).find((r) => r.key === key);
    return row ? this.primary(row) : '';
  }

  private fmt(n: number): string {
    return n.toLocaleString(this.locale);
  }

  protected selectedKey(level: string): string | null {
    return this.selected()[level] ?? null;
  }

  protected childCount(index: number, key: string): number {
    const child = this.levels()[index + 1];
    if (!child) return 0;
    return (this.rows()[child.key] ?? []).filter((r) => r.parentKey === key).length;
  }

  /** The picks, root first — the path line above the columns. */
  protected readonly path = computed(() =>
    this.levels()
      .slice(0, -1)
      .flatMap((level, index) => {
        const key = this.selectedKey(level.key);
        return key === null
          ? []
          : [{ level: level.key, index, key, name: this.labelOf(level.key, key) }];
      }),
  );

  protected readonly totalsText = computed(() => {
    const values = this.fmt(Object.values(this.rows()).reduce((sum, list) => sum + list.length, 0));
    const levels = this.fmt(this.levels().length);
    return $localize`:@@cars.totals:${values}:N: values across ${levels}:L: levels`;
  });

  protected setQuery(level: string, text: string): void {
    this.query.update((q) => ({ ...q, [level]: text }));
  }

  protected setDraft(level: string, text: string): void {
    this.drafts.update((d) => ({ ...d, [level]: text }));
  }

  protected setRoving(level: string, key: string): void {
    if (this.roving()[level] !== key) this.roving.update((r) => ({ ...r, [level]: key }));
  }

  private searched(level: string, rows: EnumerationRow[]): EnumerationRow[] {
    const q = (this.query()[level] ?? '').trim().toLowerCase();
    if (q === '') return rows;
    return rows.filter(
      (r) => r.labelEn.toLowerCase().includes(q) || r.labelAr.toLowerCase().includes(q),
    );
  }

  protected readonly columns = computed(() => {
    const chain = this.levels();
    return chain.map((level, i) => {
      const parentLevel = chain[i - 1];
      const parentKey = parentLevel ? this.selectedKey(parentLevel.key) : null;
      const all = this.optionsAt(i);
      const rows = this.searched(level.key, all);
      const parentName = parentLevel ? this.labelOf(parentLevel.key, parentKey) : '';
      const title = this.levelName(level);
      const selected = this.selectedKey(level.key);
      const roving = this.roving()[level.key];
      const total = this.fmt(all.length);
      return {
        level: level.key,
        index: i,
        leaf: i === chain.length - 1,
        title,
        context: parentName
          ? $localize`:@@cars.under:Under ${parentName}:NAME:`
          : $localize`:@@cars.top_level:Top level`,
        rows,
        total: all.length,
        totalText: total,
        countAria: $localize`:@@cars.count_aria:${total}:N: in ${title}:LEVEL:`,
        menuAria: $localize`:@@cars.level_menu_aria:${title}:LEVEL: level actions`,
        addText: $localize`:@@cars.add_to:Add to ${title}:LEVEL:…`,
        selected,
        // The one row Tab lands on: the last one focused while it is still shown, else the pick.
        roving: rows.some((r) => r.key === roving)
          ? roving
          : rows.some((r) => r.key === selected)
            ? selected
            : rows[0]?.key,
        parentMissing: i > 0 && parentKey === null,
        searchable: all.length >= SEARCH_FROM,
        searchText: $localize`:@@cars.search:Search`,
        canAdd: i === 0 || parentKey !== null,
        asked: level.asked,
      };
    });
  });

  protected readonly addLevelNote = computed(() => {
    const last = this.levels()[this.levels().length - 1];
    const name = this.levelName(last);
    return $localize`:@@cars.add_level_note:Filed under ${name}:NAME:, e.g. a trim under each model.`;
  });

  protected actionsAria(row: EnumerationRow): string {
    return $localize`:@@cars.actions_aria:Actions for ${this.primary(row)}:NAME:`;
  }

  // --- moving around ------------------------------------------------------------

  /** Pick a value; every level below re-opens on its first value. */
  protected select(index: number, key: string): void {
    const chain = this.levels();
    const picked = { ...this.selected(), [chain[index]!.key]: key };
    for (let i = index + 1; i < chain.length - 1; i++) {
      picked[chain[i]!.key] = this.optionsAt(i, picked)[0]?.key ?? null;
    }
    this.selected.set(picked);
    this.setRoving(chain[index]!.key, key);
    this.reveal(index + 1);
  }

  /** Open the path down to `key` at level `index`: every level above picks its ancestor. */
  private openTo(index: number, key: string): void {
    const chain = this.levels();
    const keys: string[] = [key];
    for (let k = index; k > 0; k--) {
      const row = (this.rows()[chain[k]!.key] ?? []).find((r) => r.key === keys[0]);
      if (!row?.parentKey) break;
      keys.unshift(row.parentKey);
    }
    const top = index - keys.length + 1;
    keys.forEach((k, n) => {
      const at = top + n;
      if (at < chain.length - 1) this.select(at, k);
    });
    // Its own column may be searched to something that hides it: clear that search.
    const level = chain[index]?.key;
    if (level !== undefined) {
      this.setQuery(level, '');
      this.setRoving(level, key);
    }
  }

  /** Bring a column into view (after a pick, the column it opens; after a new level, it). */
  protected reveal(index: number): void {
    setTimeout(() => {
      const col = this.colEl(index);
      col?.scrollIntoView({ behavior: this.motion(), block: 'nearest', inline: 'nearest' });
    });
  }

  private motion(): ScrollBehavior {
    return matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
  }

  private colEl(index: number): HTMLElement | null {
    return (
      this.panel()?.nativeElement.querySelector<HTMLElement>(`.cl__col[data-index="${index}"]`) ??
      null
    );
  }

  private pickEl(index: number, key: string): HTMLElement | null {
    return (
      this.colEl(index)?.querySelector<HTMLElement>(
        `.cl__row[data-key="${CSS.escape(key)}"] .cl__pick`,
      ) ?? null
    );
  }

  /** The path line's step: show its column with the pick focused. */
  protected focusPick(index: number, key: string): void {
    setTimeout(() => {
      const el = this.pickEl(index, key);
      el?.scrollIntoView({ behavior: this.motion(), block: 'nearest', inline: 'nearest' });
      el?.focus({ preventScroll: true });
    });
  }

  private flash(id: string): void {
    if (this.flashTimer !== null) clearTimeout(this.flashTimer);
    this.flashId.set(id);
    this.flashTimer = setTimeout(() => this.flashId.set(null), 1700);
  }

  /**
   * The keyboard walks the columns like a file browser: up / down within a column, Home /
   * End, forward into what a value holds and back to the pick it came from (mirrored in RTL).
   */
  protected onKey(event: KeyboardEvent): void {
    const pick = (event.target as HTMLElement | null)?.closest<HTMLElement>('.cl__pick');
    if (!pick) return;
    const colEl = pick.closest<HTMLElement>('.cl__col');
    const index = Number(colEl?.dataset['index'] ?? -1);
    const picks = Array.from(colEl?.querySelectorAll<HTMLElement>('.cl__pick') ?? []);
    const at = picks.indexOf(pick);
    const rtl = getComputedStyle(pick).direction === 'rtl';
    const forward = rtl ? 'ArrowLeft' : 'ArrowRight';
    const back = rtl ? 'ArrowRight' : 'ArrowLeft';
    const focus = (el: HTMLElement | undefined): void => {
      if (!el) return;
      event.preventDefault();
      el.focus({ preventScroll: true });
      el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    };
    switch (event.key) {
      case 'ArrowDown':
        focus(picks[at + 1]);
        break;
      case 'ArrowUp':
        focus(picks[at - 1]);
        break;
      case 'Home':
        focus(picks[0]);
        break;
      case 'End':
        focus(picks[picks.length - 1]);
        break;
      case forward: {
        const key = pick.closest<HTMLElement>('.cl__row')?.dataset['key'];
        if (key === undefined || index >= this.levels().length - 1) return;
        event.preventDefault();
        this.select(index, key);
        setTimeout(() => {
          const next = this.colEl(index + 1)?.querySelector<HTMLElement>('.cl__pick[tabindex="0"]');
          next?.focus({ preventScroll: true });
        });
        break;
      }
      case back:
        if (index <= 0) return;
        focus(
          this.colEl(index - 1)?.querySelector<HTMLElement>('.cl__row.on .cl__pick') ?? undefined,
        );
        break;
    }
  }

  // --- find a car -----------------------------------------------------------------

  /** Every value at every level whose name holds the query, best first. */
  protected readonly hits = computed<Hit[]>(() => {
    const q = this.findQuery().toLowerCase();
    if (q === '') return [];
    const chain = this.levels();
    const rows = this.rows();
    const found: Array<{ hit: Hit; rank: number }> = [];
    chain.forEach((level, i) => {
      for (const row of rows[level.key] ?? []) {
        const en = row.labelEn.toLowerCase();
        const ar = row.labelAr.toLowerCase();
        const starts = en.startsWith(q) || ar.startsWith(q);
        if (!starts && !en.includes(q) && !ar.includes(q)) continue;
        found.push({
          hit: { id: row.id, name: this.primary(row), where: this.whereOf(i, row) },
          rank: (starts ? 0 : 1) * 100 + i,
        });
        if (found.length > FIND_LIMIT * 4) break;
      }
    });
    return found
      .sort((a, b) => a.rank - b.rank || a.hit.name.localeCompare(b.hit.name))
      .slice(0, FIND_LIMIT)
      .map((f) => f.hit);
  });

  /** "Model · European › Mercedes-Benz" — the level, then the values above it. */
  private whereOf(index: number, row: EnumerationRow): string {
    const chain = this.levels();
    const names: string[] = [];
    let parent = row.parentKey;
    for (let k = index - 1; k >= 0 && parent !== null; k--) {
      const up = (this.rows()[chain[k]!.key] ?? []).find((r) => r.key === parent);
      if (!up) break;
      names.unshift(this.primary(up));
      parent = up.parentKey;
    }
    const level = this.levelName(chain[index]);
    return names.length > 0 ? `${level} · ${names.join(' › ')}` : level;
  }

  /** A match picked: open the columns down to it, show it, focus it, pulse it once. */
  protected jump(id: unknown): void {
    if (typeof id !== 'string' || id === '') return;
    const chain = this.levels();
    const index = chain.findIndex((l) => (this.rows()[l.key] ?? []).some((r) => r.id === id));
    const row = index < 0 ? undefined : this.rows()[chain[index]!.key]!.find((r) => r.id === id);
    if (!row) return;
    this.openTo(index, row.key);
    // A value with something under it opens it too, so the next column shows its children.
    if (index < chain.length - 1) this.select(index, row.key);
    this.flash(row.id);
    // After the autocomplete has written the pick into the box: the path line now says it.
    setTimeout(() => this.findCtl.setValue(''));
    this.focusPick(index, row.key);
  }

  // --- adding in place ------------------------------------------------------------

  protected async quickAdd(index: number): Promise<void> {
    const level = this.levels()[index];
    if (!level || this.adding() !== null) return;
    const names = splitNames(this.drafts()[level.key] ?? '');
    if (names === null) return;
    const parent = index === 0 ? null : this.selectedKey(this.levels()[index - 1]!.key);
    if (index > 0 && parent === null) return;
    this.adding.set(level.key);
    try {
      const created = await this.api.create({
        type: level.key,
        key: this.keyFor(level.key, names.labelEn, parent),
        ...names,
        ...(parent !== null ? { parentKey: parent } : {}),
      });
      this.setDraft(level.key, '');
      this.setQuery(level.key, '');
      await this.load();
      await this.askOnceReady(level.key);
      this.setRoving(level.key, created.key);
      this.flash(created.id);
      this.message.success($localize`:@@cars.added:${this.primary(created)}:NAME: added.`);
      setTimeout(() => {
        this.pickEl(index, created.key)?.scrollIntoView({ block: 'nearest' });
        this.colEl(index)
          ?.querySelector<HTMLInputElement>(`[data-add="${CSS.escape(level.key)}"]`)
          ?.focus();
      });
    } catch {
      // The error interceptor's toast says why (a name already in the list).
    } finally {
      this.adding.set(null);
    }
  }

  // --- deleting -------------------------------------------------------------------

  private levelNames(): Record<string, string> {
    return Object.fromEntries(this.levels().map((l) => [l.key, this.levelName(l)]));
  }

  protected deleteValue(row: EnumerationRow): void {
    this.openDelete({
      kind: 'value',
      target: row.id,
      name: this.primary(row),
      levelNames: this.levelNames(),
    });
  }

  protected deleteLevel(index: number): void {
    const level = this.levels()[index];
    if (!level || index === 0) return;
    this.openDelete({
      kind: 'level',
      target: level.key,
      name: this.levelName(level),
      levelNames: this.levelNames(),
    });
  }

  private openDelete(data: CarListDeleteData): void {
    const ref = this.modal.create<CarListDeleteDialogComponent, CarListDeleteData, boolean>({
      nzContent: CarListDeleteDialogComponent,
      nzData: data,
      nzWidth: 480,
      nzFooter: null,
      nzClosable: false,
      nzMaskClosable: false,
    });
    ref.afterClose.subscribe((deleted) => {
      if (deleted !== true) return;
      this.message.success($localize`:@@cars.deleted:${data.name}:NAME: deleted.`);
      void this.load();
    });
  }

  // --- the side sheet ----------------------------------------------------------------

  private indexOf(level: string): number {
    return this.levels().findIndex((l) => l.key === level);
  }

  private parentOf(level: string): string | null {
    const i = this.indexOf(level);
    const parent = this.levels()[i - 1];
    return parent ? this.selectedKey(parent.key) : null;
  }

  /** Whether the sheet files a value under one a level up. */
  protected filed(data: SheetData): boolean {
    return data.mode === 'rename' || data.mode === 'paste';
  }

  /**
   * Every value one level up, each with what IT is filed under, so two "Sport" trims of two
   * models read apart: "C 200 · Mercedes-Benz".
   */
  protected parentChoices(data: SheetData): Array<{ key: string; label: string }> {
    const i = this.indexOf(data.level);
    const parentLevel = this.levels()[i - 1];
    if (!parentLevel) return [];
    const grand = this.levels()[i - 2];
    return (this.rows()[parentLevel.key] ?? []).map((r) => {
      const up = grand ? this.labelOf(grand.key, r.parentKey) : '';
      return { key: r.key, label: up ? `${this.primary(r)} · ${up}` : this.primary(r) };
    });
  }

  protected parentLabel(data: SheetData): string {
    const parentLevel = this.levels()[this.indexOf(data.level) - 1];
    const name = this.levelName(parentLevel);
    return $localize`:@@cars.parent_label:Filed under (${name}:LEVEL:)`;
  }

  protected sheetTitle(data: SheetData): string {
    if (data.mode === 'level') return this.addLevelText;
    if (data.mode === 'level-rename') return this.renameLevelText;
    const what = this.levelName(this.levels()[this.indexOf(data.level)]);
    if (data.mode === 'rename') return $localize`:@@cars.sheet_rename:Rename the ${what}:WHAT:`;
    return $localize`:@@cars.sheet_paste:Paste ${what}:WHAT: names`;
  }

  protected sheetSub(data: SheetData): string | null {
    if (data.mode === 'level') return this.addLevelNote();
    return null;
  }

  private parsePaste(): Array<{ labelEn: string; labelAr: string }> {
    return this.pasteValue()
      .split(/\r?\n/)
      .flatMap((line) => {
        const names = splitNames(line);
        return names === null ? [] : [names];
      });
  }

  protected readonly pasteCountText = computed(() => {
    const n = this.parsePaste().length;
    return $localize`:@@cars.paste_count:${n}:N: to add`;
  });

  protected sheetValid(data: SheetData): boolean {
    if (this.filed(data) && this.indexOf(data.level) > 0 && this.parentValue() === null) {
      return false;
    }
    if (data.mode === 'paste') return this.parsePaste().length > 0;
    return this.nameValue().trim() !== '';
  }

  protected openSheet(level: string, mode: SheetData['mode'], row?: EnumerationRow): void {
    const def = this.levels().find((l) => l.key === level);
    if (mode === 'level-rename') {
      this.nameEn.reset(def?.labelEn ?? '');
      this.nameAr.reset(def !== undefined && def.labelAr !== def.labelEn ? def.labelAr : '');
    } else {
      this.nameEn.reset(row?.labelEn ?? '');
      this.nameAr.reset(row !== undefined && row.labelAr !== row.labelEn ? row.labelAr : '');
    }
    this.pasteCtl.reset('');
    this.parentCtl.reset(
      row?.parentKey ?? (mode === 'paste' || mode === 'rename' ? this.parentOf(level) : null),
    );
    this.sheet.set({ level, mode, ...(row !== undefined ? { row } : {}) });
    this.sheetRef = openFormDrawer(this.drawer, {
      content: this.sheetTpl(),
      data: { level, mode },
    });
  }

  protected closeSheet(): void {
    this.sheetRef?.close();
    this.sheetRef = null;
  }

  /**
   * A value's key: its own slug at the first two levels (the codes bank tables already use),
   * below them prefixed with its parent's, so two models' "Sport" never collide.
   */
  private keyFor(level: string, labelEn: string, parent: string | null): string {
    const own = slug(labelEn);
    return this.indexOf(level) >= 2 && parent !== null ? `${parent}_${own}`.slice(0, 64) : own;
  }

  protected async submitSheet(data: SheetData): Promise<void> {
    if (!this.sheetValid(data) || this.saving()) return;
    this.saving.set(true);
    try {
      const labelEn = this.nameEn.value.trim();
      const labelAr = this.nameAr.value.trim() || labelEn;
      const parent = this.parentValue();
      let shown: { index: number; key: string; id: string } | null = null;
      if (data.mode === 'level') {
        await this.addLevel(labelEn, labelAr);
      } else if (data.mode === 'level-rename') {
        await this.api.updateType(data.level, { labelEn, labelAr });
        this.message.success($localize`:@@cars.saved:Saved.`);
      } else if (data.mode === 'paste') {
        const res = await this.api.createValuesBulk({
          type: data.level,
          onDuplicate: 'skip',
          rows: this.parsePaste().map((r) => ({
            ...r,
            key: this.keyFor(data.level, r.labelEn, parent),
            ...(parent !== null ? { parentKey: parent } : {}),
          })),
        });
        this.message.success(
          $localize`:@@cars.pasted:${res.created}:N: added, ${res.skipped}:M: already there.`,
        );
      } else if (data.row !== undefined) {
        await this.api.update(data.row.id, {
          labelEn,
          labelAr,
          // Re-filed when another value was picked above it.
          ...(parent !== null && parent !== data.row.parentKey ? { parentKey: parent } : {}),
        });
        this.message.success($localize`:@@cars.saved:Saved.`);
        shown = { index: this.indexOf(data.level), key: data.row.key, id: data.row.id };
      }
      this.closeSheet();
      await this.load();
      if (data.mode === 'level') {
        this.reveal(this.levels().length - 1);
      } else if (shown !== null) {
        this.openTo(shown.index, shown.key);
        this.flash(shown.id);
        this.focusPick(shown.index, shown.key);
      } else if (data.mode === 'paste' && parent !== null) {
        this.openTo(this.indexOf(data.level) - 1, parent);
      }
      if (data.mode === 'paste') await this.askOnceReady(data.level);
    } catch {
      // The error interceptor's toast says why (a name already in the list, a value in use).
    } finally {
      this.saving.set(false);
    }
  }

  /**
   * One more level under the last: a list filed under it, and the question whose answers it
   * is (with a fact, so a bank's Cases can read it). The served questionnaire then makes its
   * answers follow the level above, like every other level.
   */
  private async addLevel(labelEn: string, labelAr: string): Promise<void> {
    const chain = this.levels();
    const last = chain[chain.length - 1];
    let key = `car_${slug(labelEn)}`.slice(0, 48);
    const taken = new Set((await this.api.listTypes()).map((t) => t.type));
    for (let n = 2; taken.has(key); n++) key = `car_${slug(labelEn)}_${n}`.slice(0, 48);
    await this.api.createType({
      key,
      labelEn,
      labelAr,
      ...(last ? { parentTypeKey: last.key } : {}),
      deletable: true,
      onValuesRail: false,
    });
    this.message.success(
      $localize`:@@cars.level_added:Level added. Add its values; customers are asked it once it holds two.`,
    );
  }

  /**
   * A level's question, made the moment the level can carry one: a choice question needs two
   * answers, so an empty new level waits. Made with a fact, so a bank's Cases can read it.
   */
  private async askOnceReady(levelKey: string): Promise<void> {
    const level = this.levels().find((l) => l.key === levelKey);
    if (!level || level.asked || (this.rows()[levelKey] ?? []).length < 2) return;
    await this.programs.ensureMethodListQuestion(levelKey);
    this.message.success(
      $localize`:@@cars.level_asked:Customers are now asked it. Reword the question on the Questions screen.`,
    );
    await this.load();
  }
}
