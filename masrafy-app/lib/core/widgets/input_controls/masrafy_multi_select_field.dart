import 'package:flutter/material.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:gap/gap.dart';
import 'package:app/core/theme/colors/masrafy_color_theme.dart';
import 'package:app/core/theme/masrafy_fresh.dart';
import 'package:app/core/theme/typography/masrafy_text_theme.dart';
import 'package:app/core/widgets/input_controls/masrafy_field_helper.dart';
import 'package:app/core/widgets/input_controls/masrafy_field_metrics.dart';
import 'package:app/core/widgets/input_controls/masrafy_multi_select_sheet.dart';

export 'package:app/core/widgets/input_controls/masrafy_multi_select_sheet.dart'
    show MasrafyMultiSelectOption;

/// The multi-value sibling of [MasrafySelectField] (Principle XXXIII / A36):
/// a labeled, tappable field that opens the shared multi-select bottom sheet
/// ([showMasrafyMultiSelectSheet]) — never an inline / floating / overlay
/// dropdown. The field shows the selected options' labels joined by `, `
/// (or [hint] when none are selected) plus a chevron; tapping opens the sheet,
/// where the user toggles rows and taps Save to apply the new list via
/// [onChanged] (cancel / dismiss leaves the selection unchanged).
///
/// Uses the same default questionnaire chrome as [MasrafySelectField]:
/// uppercased `caption` label, 44h field, borderless 12r plate, down chevron.
/// Tokens only — no raw hex (Principle VIII / A18); logical insets only (A19).
class MasrafyMultiSelectField<T> extends StatelessWidget {
  const MasrafyMultiSelectField({
    super.key,
    required this.label,
    required this.options,
    required this.values,
    required this.onChanged,
    this.hint,
    this.helper,
    this.sheetTitle,
    this.searchHint,
    this.applyLabel,
    this.cancelLabel,
    this.emptyMessage,
    this.noMatchesMessage,
    this.showSearch = false,
    this.isEnabled = true,
  });

  /// Question / field prompt shown above the field (uppercased).
  final String label;

  /// Optional sub-label between [label] and the field — see
  /// [MasrafyFieldHelper]. Same slot the single-select and the questionnaire's
  /// numeric and free-text fields give `Question.helperText*`, so a helper an
  /// operator writes reads the same wherever the question's type lands it.
  final String? helper;
  final List<MasrafyMultiSelectOption<T>> options;
  final List<T> values;
  final ValueChanged<List<T>> onChanged;
  final String? hint;

  /// Sheet header title. Defaults to [label] when null.
  final String? sheetTitle;

  /// Localized sheet labels (default to the sheet's English fallbacks). Pass
  /// these for Arabic-first correctness (Principle IV).
  final String? searchHint;
  final String? applyLabel;
  final String? cancelLabel;
  final String? emptyMessage;
  final String? noMatchesMessage;

  final bool showSearch;
  final bool isEnabled;

  Future<void> _open(BuildContext context) async {
    // Drop any text field's keyboard BEFORE the sheet builds — see the note in
    // MasrafySelectField._open (stale viewInsets pad = double-motion on entry).
    FocusManager.instance.primaryFocus?.unfocus();
    final picked = await showMasrafyMultiSelectSheet<T>(
      context: context,
      title: sheetTitle ?? label,
      options: options,
      initialValues: values,
      showSearch: showSearch,
      searchHint: searchHint ?? 'Search',
      cancelLabel: cancelLabel ?? 'Cancel',
      applyLabel: applyLabel ?? 'Save',
      emptyMessage: emptyMessage ?? 'No items available',
      noMatchesMessage: noMatchesMessage ?? 'No matches',
    );
    if (picked != null) onChanged(picked);
  }

  @override
  Widget build(BuildContext context) {
    final colors = MasrafyColorTheme.of(context);
    final text = MasrafyTextTheme.of(context);
    final picked = <String>[
      for (final option in options)
        if (values.contains(option.value)) option.label,
    ];

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          label,
          style: text.bodySmall.bold().copyWith(
                fontSize: 13.sp,
                color: colors.text.label,
                height: 1.35,
              ),
        ),
        MasrafyFieldHelper(helper),
        Gap(MasrafyFieldMetrics.labelGap),
        GestureDetector(
          onTap: isEnabled ? () => _open(context) : null,
          behavior: HitTestBehavior.opaque,
          child: Container(
            // Starts at the shared single-line height so an empty multi-select
            // sits level with the selects and inputs around it, and grows as
            // the picked chips wrap.
            constraints: BoxConstraints(minHeight: MasrafyFieldMetrics.height),
            padding: EdgeInsetsDirectional.fromSTEB(
              picked.isEmpty ? MasrafyFieldMetrics.horizontalPadding : 8.w,
              8.h,
              MasrafyFieldMetrics.horizontalPadding,
              8.h,
            ),
            // Same expression as the single-select sibling — the two sit in
            // the same forms and must not read as different controls.
            decoration:
                MasrafyFieldMetrics.decorationFor(colors, enabled: isEnabled),
            child: Row(
              children: [
                Expanded(
                  // The picks show as the Fresh "selected" chips (blue edge,
                  // tinted plate, tick) — the same look the design gives a
                  // picked answer — while the choosing itself stays in the
                  // shared sheet (A36).
                  child: AnimatedSize(
                    duration: MasrafyFresh.medium,
                    curve: MasrafyFresh.ease,
                    alignment: AlignmentDirectional.topStart,
                    child: picked.isEmpty
                        ? Text(
                            hint ?? '',
                            maxLines: 2,
                            overflow: TextOverflow.ellipsis,
                            style: text.bodyLarge.copyWith(
                              color: colors.text.placeholder,
                            ),
                          )
                        : Wrap(
                            spacing: 8.w,
                            runSpacing: 8.h,
                            children: [
                              for (final label in picked)
                                _PickedChip(key: ValueKey(label), label: label),
                            ],
                          ),
                  ),
                ),
                Gap(8.w),
                Icon(
                  Icons.keyboard_arrow_down_rounded,
                  size: 22.r,
                  color: colors.text.secondary,
                ),
              ],
            ),
          ),
        ),
      ],
    );
  }
}

/// One picked answer: blue edge, tinted plate, a tick — it pops in when added.
class _PickedChip extends StatelessWidget {
  const _PickedChip({super.key, required this.label});

  final String label;

  @override
  Widget build(BuildContext context) {
    final colors = MasrafyColorTheme.of(context);
    final text = MasrafyTextTheme.of(context);
    return TweenAnimationBuilder<double>(
      tween: Tween<double>(begin: 0.7, end: 1),
      duration: MasrafyFresh.medium,
      curve: MasrafyFresh.emphasized,
      builder: (_, s, child) => Transform.scale(
        scale: s,
        child: Opacity(opacity: ((s - 0.7) / 0.3).clamp(0.0, 1.0), child: child),
      ),
      child: Container(
        height: 36.h,
        padding: EdgeInsetsDirectional.symmetric(horizontal: 12.w),
        decoration: BoxDecoration(
          color: colors.primary.bg,
          borderRadius: BorderRadius.circular(12.r),
          border: Border.all(color: colors.primary.main),
        ),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(Icons.check_rounded, size: 15.r, color: colors.primary.main),
            Gap(6.w),
            Flexible(
              child: Text(
                label,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: text.body.semiBold().copyWith(
                      fontSize: 14.sp,
                      color: colors.text.heading,
                    ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
