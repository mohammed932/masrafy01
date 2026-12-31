import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:gap/gap.dart';
import 'package:app/core/theme/colors/masrafy_color_theme.dart';
import 'package:app/core/theme/typography/masrafy_text_theme.dart';
import 'package:app/core/widgets/bottom_sheets/masrafy_bottom_sheet_base.dart';
import 'package:app/core/widgets/buttons/masrafy_primary_button.dart';
import 'package:app/core/widgets/buttons/masrafy_secondary_button.dart';

/// What a date-picker sheet's body shows: the day grid, or the year and month
/// pickers its header label opens (so a birthday decades back is two taps
/// away, not hundreds of arrow presses).
enum MasrafyCalendarView { days, years, months }

/// Abstract base for every Masrafy date-picker sheet's `State` class.
///
/// Subclasses implement four hooks:
///   • [initialDisplayedMonth] — what month to open on.
///   • [buildPickerBody] — the calendar widget(s) below the day-of-week headers.
///   • [onSavePressed] — return `null` to keep Save disabled.
///   • [buildCalendarFooter] — optional widget rendered between the grid and
///     the Cancel/Save actions (e.g. a "Today" link row).
///
/// Optional: [firstSelectableDate] / [lastSelectableDate] bound the arrows and
/// the year list; [onMonthJumped] hears a jump made from the year / month
/// pickers.
///
/// The [showDayOfWeekHeaders] getter controls whether [MasrafyDayOfWeekHeaders]
/// is inserted above the picker body.
abstract class MasrafyDatePickerBase<W extends StatefulWidget> extends State<W> {
  late DateTime _displayedMonth;
  MasrafyCalendarView _view = MasrafyCalendarView.days;

  DateTime get displayedMonth => _displayedMonth;

  /// Shows [month] (clamped to the selectable range) in the day grid, and
  /// returns to the day grid from the year / month pickers.
  @protected
  void setDisplayedMonth(DateTime month) {
    if (!mounted) return;
    final next = _clampMonth(DateTime(month.year, month.month));
    if (next == _displayedMonth && _view == MasrafyCalendarView.days) return;
    setState(() {
      _displayedMonth = next;
      _view = MasrafyCalendarView.days;
    });
  }

  // ── Hooks ─────────────────────────────────────────────────────────────

  DateTime initialDisplayedMonth();
  Widget buildPickerBody(BuildContext context);
  VoidCallback? onSavePressed(BuildContext context);

  bool get showDayOfWeekHeaders => false;
  String get cancelLabel => 'Cancel';
  String get saveLabel => 'Save';

  /// Earliest / latest day the sheet lets the user pick. They stop the arrows
  /// at the range's ends and bound the year list. `null` = unbounded.
  DateTime? get firstSelectableDate => null;
  DateTime? get lastSelectableDate => null;

  /// Called after the user jumps to [month] from the year or month picker.
  /// The single-date sheet moves its selection there; the default does nothing.
  @protected
  void onMonthJumped(DateTime month) {}

  /// Optional footer rendered between the calendar grid and the Cancel/Save
  /// actions — e.g. a "Today" link row with a top border.
  Widget? buildCalendarFooter(BuildContext context) => null;

  // ── Range ─────────────────────────────────────────────────────────────

  DateTime? get _firstMonth {
    final d = firstSelectableDate;
    return d == null ? null : DateTime(d.year, d.month);
  }

  DateTime? get _lastMonth {
    final d = lastSelectableDate;
    return d == null ? null : DateTime(d.year, d.month);
  }

  DateTime _clampMonth(DateTime month) =>
      masrafyClampMonth(month, _firstMonth, _lastMonth);

  int get _firstYear =>
      firstSelectableDate?.year ?? DateTime.now().year - 100;
  int get _lastYear => lastSelectableDate?.year ?? DateTime.now().year + 50;

  // ── Year / month pickers ──────────────────────────────────────────────

  void _onHeaderTap() {
    setState(() {
      _view = _view == MasrafyCalendarView.days
          ? MasrafyCalendarView.years
          : MasrafyCalendarView.days;
    });
  }

  void _onYearPicked(int year) {
    final target = _clampMonth(DateTime(year, _displayedMonth.month));
    setState(() {
      _displayedMonth = target;
      _view = MasrafyCalendarView.months;
    });
    onMonthJumped(target);
  }

  void _onMonthPicked(int month) {
    final target = _clampMonth(DateTime(_displayedMonth.year, month));
    setState(() {
      _displayedMonth = target;
      _view = MasrafyCalendarView.days;
    });
    onMonthJumped(target);
  }

  // ── Lifecycle ─────────────────────────────────────────────────────────

  @override
  void initState() {
    super.initState();
    final initial = initialDisplayedMonth();
    _displayedMonth = _clampMonth(DateTime(initial.year, initial.month));
  }

  @override
  Widget build(BuildContext context) {
    final calendarFooter = buildCalendarFooter(context);
    return MasrafyDatePickerScaffold(
      actions: MasrafyDatePickerActions(
        cancelLabel: cancelLabel,
        saveLabel: saveLabel,
        onCancel: () => Navigator.of(context).pop(),
        onSave: onSavePressed(context),
      ),
      content: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          MasrafyMonthNavRow(
            displayedMonth: _displayedMonth,
            onMonthChanged: setDisplayedMonth,
            firstMonth: _firstMonth,
            lastMonth: _lastMonth,
            view: _view,
            onLabelTap: _onHeaderTap,
          ),
          Padding(
            padding: EdgeInsets.symmetric(horizontal: 18.w, vertical: 8.h),
            // The day grid always lays out (hidden under the year / month
            // picker) so the sheet keeps its height when the picker opens.
            child: Stack(
              children: [
                Visibility(
                  visible: _view == MasrafyCalendarView.days,
                  maintainSize: true,
                  maintainAnimation: true,
                  maintainState: true,
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      if (showDayOfWeekHeaders) ...[
                        const MasrafyDayOfWeekHeaders(),
                        Gap(4.h),
                      ],
                      buildPickerBody(context),
                    ],
                  ),
                ),
                if (_view == MasrafyCalendarView.years)
                  Positioned.fill(
                    child: MasrafyYearGrid(
                      firstYear: _firstYear,
                      lastYear: _lastYear,
                      selectedYear: _displayedMonth.year,
                      onYearTap: _onYearPicked,
                    ),
                  ),
                if (_view == MasrafyCalendarView.months)
                  Positioned.fill(
                    child: MasrafyMonthGrid(
                      year: _displayedMonth.year,
                      selectedMonth: _displayedMonth.month,
                      firstMonth: _firstMonth,
                      lastMonth: _lastMonth,
                      onMonthTap: _onMonthPicked,
                    ),
                  ),
              ],
            ),
          ),
          if (calendarFooter != null) calendarFooter,
        ],
      ),
    );
  }
}

// ── Scaffold ──────────────────────────────────────────────────────────────────

class MasrafyDatePickerScaffold extends StatelessWidget {
  const MasrafyDatePickerScaffold({
    super.key,
    required this.content,
    required this.actions,
  });

  final Widget content;
  final Widget actions;

  @override
  Widget build(BuildContext context) {
    final colors = MasrafyColorTheme.of(context);
    return MasrafyBottomSheetShell(
      topRadius: 20,
      dragHandleColor: colors.fill.secondary,
      contentPadding: EdgeInsets.symmetric(horizontal: 16.w),
      footer: Padding(
        padding: EdgeInsets.fromLTRB(16.w, 8.h, 16.w, 16.h),
        child: actions,
      ),
      content: content,
    );
  }
}

// ── Month nav row ─────────────────────────────────────────────────────────────

/// Header row with 4 navigation buttons: prev-year (<<), prev-month (<),
/// next-month (>), next-year (>>), and the centred month+year label.
///
/// [firstMonth] / [lastMonth] stop the arrows at the selectable range (a year
/// jump past an end lands on that end). With [onLabelTap] the label is a
/// button that opens the year picker; while [view] is not
/// [MasrafyCalendarView.days] the arrows hide and the label shows a close caret.
class MasrafyMonthNavRow extends StatelessWidget {
  const MasrafyMonthNavRow({
    super.key,
    required this.displayedMonth,
    required this.onMonthChanged,
    this.firstMonth,
    this.lastMonth,
    this.view = MasrafyCalendarView.days,
    this.onLabelTap,
  });

  final DateTime displayedMonth;
  final ValueChanged<DateTime> onMonthChanged;
  final DateTime? firstMonth;
  final DateTime? lastMonth;
  final MasrafyCalendarView view;
  final VoidCallback? onLabelTap;

  @override
  Widget build(BuildContext context) {
    final colors = MasrafyColorTheme.of(context);
    final y = displayedMonth.year;
    final m = displayedMonth.month;
    final current = DateTime(y, m);
    final showArrows = view == MasrafyCalendarView.days;
    // chevron_*_rounded mirror themselves in RTL; the double arrows do not.
    final rtl = Directionality.of(context) == TextDirection.rtl;

    VoidCallback? goTo(DateTime target) {
      final clamped = masrafyClampMonth(target, firstMonth, lastMonth);
      if (clamped == current) return null;
      return () => onMonthChanged(clamped);
    }

    Widget arrows(List<Widget> buttons) => Visibility(
          visible: showArrows,
          maintainSize: true,
          maintainAnimation: true,
          maintainState: true,
          child: Row(mainAxisSize: MainAxisSize.min, children: buttons),
        );

    return DecoratedBox(
      decoration: BoxDecoration(
        border: Border(
          bottom: BorderSide(color: colors.border.split, width: 1),
        ),
      ),
      child: Padding(
        padding: EdgeInsets.symmetric(horizontal: 4.w, vertical: 6.h),
        child: Row(
          children: [
            // << < (prev year, prev month)
            arrows([
              _NavButton(
                icon: rtl
                    ? Icons.keyboard_double_arrow_right_rounded
                    : Icons.keyboard_double_arrow_left_rounded,
                onTap: goTo(DateTime(y - 1, m)),
              ),
              _NavButton(
                icon: Icons.chevron_left_rounded,
                onTap: goTo(DateTime(y, m - 1)),
              ),
            ]),
            // Month + year label (opens the year picker)
            Expanded(
              child: Center(
                child: _HeaderLabel(
                  label: view == MasrafyCalendarView.months
                      ? '$y'
                      : '${masrafyMonthName(m)} $y',
                  open: !showArrows,
                  onTap: onLabelTap,
                ),
              ),
            ),
            // > >> (next month, next year)
            arrows([
              _NavButton(
                icon: Icons.chevron_right_rounded,
                onTap: goTo(DateTime(y, m + 1)),
              ),
              _NavButton(
                icon: rtl
                    ? Icons.keyboard_double_arrow_left_rounded
                    : Icons.keyboard_double_arrow_right_rounded,
                onTap: goTo(DateTime(y + 1, m)),
              ),
            ]),
          ],
        ),
      ),
    );
  }
}

class _HeaderLabel extends StatelessWidget {
  const _HeaderLabel({
    required this.label,
    required this.open,
    required this.onTap,
  });

  final String label;
  final bool open;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final colors = MasrafyColorTheme.of(context);
    final texts = MasrafyTextTheme.of(context);
    final text = Text(
      label,
      textAlign: TextAlign.center,
      maxLines: 1,
      overflow: TextOverflow.ellipsis,
      style: texts.bodySmall.semiBold().copyWith(color: colors.text.primary),
    );
    if (onTap == null) return text;

    return Semantics(
      button: true,
      expanded: open,
      child: GestureDetector(
        onTap: onTap,
        behavior: HitTestBehavior.opaque,
        child: AnimatedContainer(
          duration: const Duration(milliseconds: 150),
          padding: EdgeInsets.symmetric(horizontal: 10.w, vertical: 8.h),
          decoration: BoxDecoration(
            color: open ? colors.primary.bg : Colors.transparent,
            borderRadius: BorderRadius.circular(8.r),
          ),
          child: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              Flexible(child: text),
              Gap(4.w),
              Icon(
                open
                    ? Icons.keyboard_arrow_up_rounded
                    : Icons.keyboard_arrow_down_rounded,
                size: 18.r,
                color: colors.text.secondary,
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _NavButton extends StatelessWidget {
  const _NavButton({required this.icon, required this.onTap});

  final IconData icon;

  /// `null` when the move would leave the selectable range — drawn dimmed.
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final colors = MasrafyColorTheme.of(context);
    return Semantics(
      button: true,
      enabled: onTap != null,
      child: GestureDetector(
        onTap: onTap,
        behavior: HitTestBehavior.opaque,
        child: Padding(
          padding: EdgeInsets.all(9.r),
          child: Icon(
            icon,
            size: 20.r,
            color: onTap == null ? colors.text.disabled : colors.text.secondary,
          ),
        ),
      ),
    );
  }
}

// ── Year / month pickers ──────────────────────────────────────────────────────

/// The years [firstYear]…[lastYear], four to a row, opened by tapping the
/// sheet's month label. Opens scrolled so [selectedYear] sits mid-view.
class MasrafyYearGrid extends StatefulWidget {
  const MasrafyYearGrid({
    super.key,
    required this.firstYear,
    required this.lastYear,
    required this.selectedYear,
    required this.onYearTap,
  });

  final int firstYear;
  final int lastYear;
  final int selectedYear;
  final ValueChanged<int> onYearTap;

  @override
  State<MasrafyYearGrid> createState() => _MasrafyYearGridState();
}

class _MasrafyYearGridState extends State<MasrafyYearGrid> {
  static const _columns = 4;
  ScrollController? _controller;

  @override
  void dispose() {
    _controller?.dispose();
    super.dispose();
  }

  double _initialOffset(double viewport, double rowExtent, int count) {
    final rows = (count / _columns).ceil();
    final index = (widget.selectedYear - widget.firstYear).clamp(0, count - 1);
    final row = index ~/ _columns;
    final maxOffset = math.max(0.0, rows * rowExtent - viewport);
    final centred = row * rowExtent - (viewport - rowExtent) / 2;
    return centred.clamp(0.0, maxOffset);
  }

  @override
  Widget build(BuildContext context) {
    final count = math.max(0, widget.lastYear - widget.firstYear + 1);
    final rowExtent = 48.r;
    return LayoutBuilder(
      builder: (context, constraints) {
        _controller ??= ScrollController(
          initialScrollOffset:
              _initialOffset(constraints.maxHeight, rowExtent, count),
        );
        return GridView.builder(
          controller: _controller,
          padding: EdgeInsets.zero,
          gridDelegate: SliverGridDelegateWithFixedCrossAxisCount(
            crossAxisCount: _columns,
            mainAxisExtent: rowExtent,
          ),
          itemCount: count,
          itemBuilder: (context, i) {
            final year = widget.firstYear + i;
            return _PickerCell(
              label: '$year',
              selected: year == widget.selectedYear,
              enabled: true,
              onTap: () => widget.onYearTap(year),
            );
          },
        );
      },
    );
  }
}

/// The twelve months of [year], three to a row, shown after a year is picked.
/// A month wholly outside [firstMonth]…[lastMonth] is disabled.
class MasrafyMonthGrid extends StatelessWidget {
  const MasrafyMonthGrid({
    super.key,
    required this.year,
    required this.selectedMonth,
    required this.onMonthTap,
    this.firstMonth,
    this.lastMonth,
  });

  final int year;
  final int selectedMonth;
  final ValueChanged<int> onMonthTap;
  final DateTime? firstMonth;
  final DateTime? lastMonth;

  bool _enabled(int month) {
    final m = DateTime(year, month);
    if (firstMonth != null && m.isBefore(firstMonth!)) return false;
    if (lastMonth != null && m.isAfter(lastMonth!)) return false;
    return true;
  }

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        for (int row = 0; row < 4; row++)
          Expanded(
            child: Row(
              children: [
                for (int col = 0; col < 3; col++)
                  Expanded(
                    child: _PickerCell(
                      label: masrafyMonthName(row * 3 + col + 1).substring(0, 3),
                      selected: row * 3 + col + 1 == selectedMonth,
                      enabled: _enabled(row * 3 + col + 1),
                      onTap: () => onMonthTap(row * 3 + col + 1),
                    ),
                  ),
              ],
            ),
          ),
      ],
    );
  }
}

class _PickerCell extends StatelessWidget {
  const _PickerCell({
    required this.label,
    required this.selected,
    required this.enabled,
    required this.onTap,
  });

  final String label;
  final bool selected;
  final bool enabled;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final colors = MasrafyColorTheme.of(context);
    final texts = MasrafyTextTheme.of(context);
    final Color textColor;
    if (!enabled) {
      textColor = colors.text.disabled;
    } else if (selected) {
      textColor = Colors.white;
    } else {
      textColor = colors.text.primary;
    }
    return Semantics(
      button: true,
      selected: selected,
      enabled: enabled,
      child: GestureDetector(
        onTap: enabled ? onTap : null,
        behavior: HitTestBehavior.opaque,
        child: Padding(
          padding: EdgeInsets.symmetric(horizontal: 4.r),
          // Same 36-tall pill as a day cell, however tall the row is.
          child: Center(
            child: Container(
              height: 36.r,
              alignment: Alignment.center,
              decoration: BoxDecoration(
                color: selected ? colors.primary.main : Colors.transparent,
                borderRadius: BorderRadius.circular(8.r),
              ),
              child: Text(
                label,
                style: texts.body.copyWith(color: textColor),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

// ── Day-of-week header row ────────────────────────────────────────────────────

/// Su Mo Tu We Th Fr Sa header row — Sunday-first, matches Figma.
class MasrafyDayOfWeekHeaders extends StatelessWidget {
  const MasrafyDayOfWeekHeaders({super.key});

  @override
  Widget build(BuildContext context) {
    final texts = MasrafyTextTheme.of(context);
    final colors = MasrafyColorTheme.of(context);
    return Row(
      children: ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa']
          .map(
            (label) => Expanded(
              child: Center(
                child: Text(
                  label,
                  style: texts.bodySmall.copyWith(color: colors.text.secondary),
                ),
              ),
            ),
          )
          .toList(),
    );
  }
}

// ── Shared calendar grid ──────────────────────────────────────────────────────

/// 6-row × 7-column calendar grid. Shared by single-date picker, range picker,
/// and the standalone [MasrafyCalendar] widget.
///
/// Always renders 42 cells: out-of-month days from the previous and next month
/// are shown greyed and are not tappable.
///
/// Supports three selection modes (set only the relevant fields):
///   - Single date: set [selectedDate].
///   - Range: set [rangeStart] and/or [rangeEnd].
class MasrafyCalendarGrid extends StatelessWidget {
  const MasrafyCalendarGrid({
    super.key,
    required this.displayedMonth,
    required this.onDayTap,
    this.selectedDate,
    this.rangeStart,
    this.rangeEnd,
    this.minDate,
    this.maxDate,
    this.disabledDates = const {},
  });

  final DateTime displayedMonth;
  final ValueChanged<DateTime> onDayTap;
  final DateTime? selectedDate;
  final DateTime? rangeStart;
  final DateTime? rangeEnd;
  final DateTime? minDate;
  final DateTime? maxDate;
  final Set<DateTime> disabledDates;

  @override
  Widget build(BuildContext context) {
    final colors = MasrafyColorTheme.of(context);
    final texts = MasrafyTextTheme.of(context);

    final firstOfMonth = DateTime(displayedMonth.year, displayedMonth.month);
    // Sunday-first column index: Mon=1%7=1 … Sat=6%7=6, Sun=7%7=0
    final leadingCells = firstOfMonth.weekday % 7;
    final daysInMonth =
        DateUtils.getDaysInMonth(displayedMonth.year, displayedMonth.month);
    const totalCells = 42;
    final trailingCells = totalCells - leadingCells - daysInMonth;

    // Build ordered list of (date, isCurrentMonth)
    final cells = <({DateTime date, bool isCurrentMonth})>[];

    // Leading: last N days from the previous month
    final firstLeadingDate =
        firstOfMonth.subtract(Duration(days: leadingCells));
    for (int i = 0; i < leadingCells; i++) {
      cells.add((
        date: firstLeadingDate.add(Duration(days: i)),
        isCurrentMonth: false,
      ));
    }
    // Current month
    for (int d = 1; d <= daysInMonth; d++) {
      cells.add((
        date: DateTime(displayedMonth.year, displayedMonth.month, d),
        isCurrentMonth: true,
      ));
    }
    // Trailing: days from next month
    final nextMonthStart =
        DateTime(displayedMonth.year, displayedMonth.month + 1);
    for (int i = 0; i < trailingCells; i++) {
      cells.add((
        date: nextMonthStart.add(Duration(days: i)),
        isCurrentMonth: false,
      ));
    }

    return Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        for (int row = 0; row < 6; row++)
          Row(
            children: [
              for (int col = 0; col < 7; col++)
                _CalendarDayCell(
                  date: cells[row * 7 + col].date,
                  isCurrentMonth: cells[row * 7 + col].isCurrentMonth,
                  selectedDate: selectedDate,
                  rangeStart: rangeStart,
                  rangeEnd: rangeEnd,
                  minDate: minDate,
                  maxDate: maxDate,
                  disabledDates: disabledDates,
                  onTap: onDayTap,
                  colors: colors,
                  texts: texts,
                ),
            ],
          ),
      ],
    );
  }
}

class _CalendarDayCell extends StatelessWidget {
  const _CalendarDayCell({
    required this.date,
    required this.isCurrentMonth,
    required this.selectedDate,
    required this.rangeStart,
    required this.rangeEnd,
    required this.minDate,
    required this.maxDate,
    required this.disabledDates,
    required this.onTap,
    required this.colors,
    required this.texts,
  });

  final DateTime date;
  final bool isCurrentMonth;
  final DateTime? selectedDate;
  final DateTime? rangeStart;
  final DateTime? rangeEnd;
  final DateTime? minDate;
  final DateTime? maxDate;
  final Set<DateTime> disabledDates;
  final ValueChanged<DateTime> onTap;
  final MasrafyColorTheme colors;
  final MasrafyTextTheme texts;

  bool get _isDisabled {
    if (!isCurrentMonth) return true;
    if (minDate != null && date.isBefore(minDate!)) return true;
    if (maxDate != null && date.isAfter(maxDate!)) return true;
    return disabledDates.contains(DateUtils.dateOnly(date));
  }

  bool get _isSelected =>
      selectedDate != null && DateUtils.isSameDay(date, selectedDate!);
  bool get _isRangeStart =>
      rangeStart != null && DateUtils.isSameDay(date, rangeStart!);
  bool get _isRangeEnd =>
      rangeEnd != null && DateUtils.isSameDay(date, rangeEnd!);
  bool get _isBetween =>
      rangeStart != null &&
      rangeEnd != null &&
      date.isAfter(rangeStart!) &&
      date.isBefore(rangeEnd!);
  bool get _isToday => DateUtils.isSameDay(date, DateTime.now());
  bool get _isHighlighted => _isSelected || _isRangeStart || _isRangeEnd;

  Color _bgColor() {
    if (_isHighlighted) return colors.primary.main;
    if (_isBetween) return colors.primary.bg;
    return Colors.transparent;
  }

  Color _textColor() {
    if (_isDisabled) return colors.text.disabled;
    if (_isHighlighted) return Colors.white;
    if (_isBetween || _isToday) return colors.primary.main;
    return colors.text.primary;
  }

  Border? _border() {
    if (_isToday && !_isHighlighted) {
      return Border.all(color: colors.primary.main, width: 1);
    }
    return null;
  }

  @override
  Widget build(BuildContext context) {
    return Expanded(
      child: GestureDetector(
        onTap: _isDisabled ? null : () => onTap(date),
        child: Padding(
          padding: EdgeInsets.symmetric(horizontal: 4.r, vertical: 6.r),
          child: Center(
            child: Container(
              width: 36.r,
              height: 36.r,
              decoration: BoxDecoration(
                color: _bgColor(),
                border: _border(),
                borderRadius: BorderRadius.circular(8.r),
              ),
              child: Center(
                child: Text(
                  '${date.day}',
                  style: texts.body.copyWith(color: _textColor()),
                  textAlign: TextAlign.center,
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

// ── Actions footer ────────────────────────────────────────────────────────────

class MasrafyDatePickerActions extends StatelessWidget {
  const MasrafyDatePickerActions({
    super.key,
    required this.onCancel,
    required this.onSave,
    this.cancelLabel = 'Cancel',
    this.saveLabel = 'Save',
  });

  final VoidCallback onCancel;
  final VoidCallback? onSave;
  final String cancelLabel;
  final String saveLabel;

  @override
  Widget build(BuildContext context) {
    return Row(
      children: [
        Expanded(
          child: MasrafySecondaryButton(label: cancelLabel, onPressed: onCancel),
        ),
        Gap(12.w),
        Expanded(
          child: MasrafyPrimaryButton(label: saveLabel, onPressed: onSave),
        ),
      ],
    );
  }
}

// ── Helpers ───────────────────────────────────────────────────────────────────

/// [month] (first of its month) pulled inside [first]…[last]; either may be
/// `null` for an open end.
DateTime masrafyClampMonth(DateTime month, DateTime? first, DateTime? last) {
  if (first != null && month.isBefore(first)) return first;
  if (last != null && month.isAfter(last)) return last;
  return month;
}

/// Returns the English month name for `1..12`.
String masrafyMonthName(int month) {
  const names = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December',
  ];
  return names[month - 1];
}
