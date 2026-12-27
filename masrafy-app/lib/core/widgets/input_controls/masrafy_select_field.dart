import 'package:flutter/material.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:gap/gap.dart';
import 'package:app/core/theme/colors/masrafy_color_theme.dart';
import 'package:app/core/theme/typography/masrafy_text_theme.dart';
import 'package:app/core/widgets/input_controls/masrafy_field_helper.dart';
import 'package:app/core/widgets/input_controls/masrafy_field_metrics.dart';
import 'package:app/core/widgets/input_controls/masrafy_single_select_sheet.dart';

export 'package:app/core/widgets/input_controls/masrafy_single_select_sheet.dart'
    show MasrafySelectOption;

/// The single, app-wide value-selection control (Principle XXXIII / A36):
/// a labeled, tappable field that opens the shared **instant tap-to-select**
/// bottom sheet ([showMasrafySingleSelectSheet]) — never an inline / floating
/// / overlay dropdown. The field shows the currently selected option's label
/// (or [hint]) plus a chevron; tapping opens the sheet, and a row tap applies
/// the value via [onSelected] and closes the sheet.
///
/// Two visual densities — both [MasrafyFieldMetrics.height] tall, like every
/// other single-line field:
/// - default — the questionnaire chrome (uppercased `caption` label, borderless
///   12r plate, down chevron).
/// - [dense] — the edit-form chrome, aligned to `MasrafyLabeledField` so selects
///   and text inputs read as one family (uppercase indigo `caption` label,
///   raised container plate, down chevron) used inside edit forms (e.g. profile).
///
/// Long option lists pass [showSearch] `true` (the sheet scrolls natively).
/// Tokens only — no raw hex (Principle VIII / A18); logical insets only (A19).
class MasrafySelectField<T> extends StatelessWidget {
  const MasrafySelectField({
    super.key,
    required this.label,
    required this.options,
    required this.value,
    required this.onSelected,
    this.hint,
    this.helper,
    this.sheetTitle,
    this.searchHint,
    this.showSearch = false,
    this.isEnabled = true,
    this.dense = false,
  });

  /// Question / field prompt shown above the field. Uppercased in the default
  /// density; shown as-is in [dense].
  final String label;

  /// Optional sub-label between [label] and the field, for the sentence that
  /// says what the value IS when the prompt alone reads two ways.
  ///
  /// Same slot, same type ramp and same gap as the questionnaire's numeric and
  /// free-text fields give `Question.helperText*`: without it, a helper an
  /// operator writes on a CHOICE question is carried by the snapshot, delivered
  /// to the app and then silently dropped, while the identical helper on a
  /// number shows — so the admin screen and the form disagree about what the
  /// applicant is told.
  final String? helper;
  final List<MasrafySelectOption<T>> options;
  final T? value;
  final ValueChanged<T> onSelected;
  final String? hint;

  /// Sheet header title. Defaults to [label] when null.
  final String? sheetTitle;

  /// Search-field placeholder (only used when [showSearch] is true).
  final String? searchHint;
  final bool showSearch;
  final bool isEnabled;
  final bool dense;

  String? get _selectedLabel {
    for (final option in options) {
      if (option.value == value) return option.label;
    }
    return null;
  }

  Future<void> _open(BuildContext context) async {
    // Drop any text field's keyboard BEFORE the sheet builds. The sheet pads
    // itself with viewInsets.bottom read at build time, so opening it while a
    // keyboard is still up gives it a stale ~300px bottom pad that then
    // animates away — a visible double-motion on entry.
    FocusManager.instance.primaryFocus?.unfocus();
    final picked = await showMasrafySingleSelectSheet<T>(
      context: context,
      title: sheetTitle ?? label,
      options: options,
      initialValue: value,
      showSearch: showSearch,
      searchHint: searchHint ?? 'Search',
    );
    if (picked != null) onSelected(picked);
  }

  @override
  Widget build(BuildContext context) {
    return dense ? _buildDense(context) : _buildDefault(context);
  }

  Widget _buildDefault(BuildContext context) {
    final colors = MasrafyColorTheme.of(context);
    final text = MasrafyTextTheme.of(context);
    final selectedLabel = _selectedLabel;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        // Fresh field label: 13/700 in the label slate, sentence case — the
        // question reads as a question, not a shouted caption.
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
            height: MasrafyFieldMetrics.height,
            padding: EdgeInsetsDirectional.symmetric(
              horizontal: MasrafyFieldMetrics.horizontalPadding,
            ),
            // Raised, borderless plate + lift. A disabled one drops to the flat
            // fill and loses the shadow, so it reads as furniture, not as
            // something to tap.
            decoration:
                MasrafyFieldMetrics.decorationFor(colors, enabled: isEnabled),
            child: Row(
              children: [
                Expanded(
                  child: Text(
                    selectedLabel ?? hint ?? '',
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: text.bodyLarge.copyWith(
                      fontWeight: selectedLabel != null
                          ? FontWeight.w600
                          : FontWeight.w500,
                      color: selectedLabel != null
                          ? colors.text.heading
                          : colors.text.placeholder,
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

  Widget _buildDense(BuildContext context) {
    final colors = MasrafyColorTheme.of(context);
    final text = MasrafyTextTheme.of(context);
    final selectedLabel = _selectedLabel;

    return GestureDetector(
      onTap: isEnabled ? () => _open(context) : null,
      behavior: HitTestBehavior.opaque,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            label.toUpperCase(),
            style: text.caption.semiBold().copyWith(
                  color: colors.primary.text,
                  letterSpacing: 0.66,
                ),
          ),
          MasrafyFieldHelper(helper),
          Gap(MasrafyFieldMetrics.labelGap),
          Container(
            height: MasrafyFieldMetrics.height,
            padding: EdgeInsetsDirectional.symmetric(
              horizontal: MasrafyFieldMetrics.horizontalPadding,
            ),
            decoration:
                MasrafyFieldMetrics.decorationFor(colors, enabled: isEnabled),
            child: Row(
              children: [
                Expanded(
                  child: Text(
                    selectedLabel ?? hint ?? '',
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: text.bodyLarge.copyWith(
                      fontWeight: selectedLabel != null
                          ? FontWeight.w600
                          : FontWeight.w500,
                      color: selectedLabel != null
                          ? colors.text.heading
                          : colors.text.placeholder,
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
        ],
      ),
    );
  }
}
