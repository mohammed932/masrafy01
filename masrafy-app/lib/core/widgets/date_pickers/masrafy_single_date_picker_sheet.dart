import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:app/core/theme/colors/masrafy_color_theme.dart';
import 'package:app/core/theme/typography/masrafy_text_theme.dart';
import 'package:app/core/widgets/date_pickers/masrafy_date_picker_base.dart';

/// Bottom-sheet single-date picker.
///
/// Uses the shared [MasrafyCalendarGrid] for pixel-perfect Figma parity.
/// A "Today" link is rendered below the grid with a top divider — only when
/// today is a day the sheet allows (a birthday's range ends 18 years ago).
/// Tapping the month label picks a year, then a month.
class MasrafySingleDatePickerSheet extends StatefulWidget {
  const MasrafySingleDatePickerSheet({
    super.key,
    required this.onDateSelected,
    this.initialDate,
    this.firstDate,
    this.lastDate,
    this.disabledDates = const {},
  });

  final ValueChanged<DateTime> onDateSelected;
  final DateTime? initialDate;
  final DateTime? firstDate;
  final DateTime? lastDate;
  final Set<DateTime> disabledDates;

  @override
  State<MasrafySingleDatePickerSheet> createState() =>
      _MasrafySingleDatePickerSheetState();
}

class _MasrafySingleDatePickerSheetState
    extends MasrafyDatePickerBase<MasrafySingleDatePickerSheet> {
  late DateTime _current;

  @override
  void initState() {
    _current = DateUtils.dateOnly(widget.initialDate ?? DateTime.now());
    super.initState();
  }

  @override
  DateTime initialDisplayedMonth() => _current;

  @override
  bool get showDayOfWeekHeaders => true;

  @override
  DateTime? get firstSelectableDate => widget.firstDate;

  @override
  DateTime? get lastSelectableDate => widget.lastDate;

  DateTime? get _first =>
      widget.firstDate == null ? null : DateUtils.dateOnly(widget.firstDate!);
  DateTime? get _last =>
      widget.lastDate == null ? null : DateUtils.dateOnly(widget.lastDate!);

  bool _isSelectable(DateTime day) {
    final d = DateUtils.dateOnly(day);
    if (_first != null && d.isBefore(_first!)) return false;
    if (_last != null && d.isAfter(_last!)) return false;
    return !widget.disabledDates.contains(d);
  }

  /// A jump from the year / month picker carries the selection along: same
  /// day of the month (shortened to fit it), pulled inside the range.
  @override
  void onMonthJumped(DateTime month) {
    final day = math.min(
      _current.day,
      DateUtils.getDaysInMonth(month.year, month.month),
    );
    var next = DateTime(month.year, month.month, day);
    if (_first != null && next.isBefore(_first!)) next = _first!;
    if (_last != null && next.isAfter(_last!)) next = _last!;
    setState(() => _current = next);
  }

  @override
  VoidCallback? onSavePressed(BuildContext context) {
    if (!_isSelectable(_current)) return null;
    return () {
      widget.onDateSelected(_current);
      Navigator.of(context).pop();
    };
  }

  @override
  Widget buildPickerBody(BuildContext context) {
    return MasrafyCalendarGrid(
      displayedMonth: displayedMonth,
      selectedDate: _current,
      minDate: widget.firstDate,
      maxDate: widget.lastDate,
      disabledDates: widget.disabledDates,
      onDayTap: (date) {
        setState(() => _current = date);
        setDisplayedMonth(date);
      },
    );
  }

  @override
  Widget? buildCalendarFooter(BuildContext context) {
    if (!_isSelectable(DateTime.now())) return null;
    final colors = MasrafyColorTheme.of(context);
    final texts = MasrafyTextTheme.of(context);
    return DecoratedBox(
      decoration: BoxDecoration(
        border: Border(
          top: BorderSide(color: colors.border.split, width: 1),
        ),
      ),
      child: SizedBox(
        width: double.infinity,
        child: Padding(
          padding: EdgeInsets.symmetric(vertical: 9.h),
          child: GestureDetector(
            onTap: () {
              final today = DateUtils.dateOnly(DateTime.now());
              setState(() => _current = today);
              setDisplayedMonth(today);
            },
            child: Center(
              child: Text(
                'Today',
                style: texts.bodySmall.copyWith(color: colors.primary.text),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
