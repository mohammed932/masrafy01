import 'package:flutter/material.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:gap/gap.dart';
import 'package:app/core/theme/colors/masrafy_color_theme.dart';
import 'package:app/core/theme/masrafy_fresh.dart';
import 'package:app/core/theme/typography/masrafy_text_theme.dart';
import 'package:app/core/widgets/input_controls/masrafy_sheet_search_field.dart';

/// One selectable option for the Masrafy selection surfaces. [value] is a
/// stable, language-neutral identifier; [label] is the already-localized
/// display text. [code] is an optional prefix (e.g. subject code "010")
/// joined with [label] as `"$code - $label"` in the rendered row.
///
/// This is the SINGLE option model app-wide (Principle XXXIII) — the trigger
/// [MasrafySelectField] and this sheet share it.
class MasrafySelectOption<T> {
  const MasrafySelectOption({
    required this.value,
    required this.label,
    this.code = '',
  });

  final T value;
  final String label;
  final String code;
}

/// Single-select bottom sheet matching Figma `3268:44496` and the shared
/// design system. **Instant tap-to-select** (Principle XXXIII): tapping a row
/// applies that value and closes the sheet immediately — there is no
/// Save/Cancel footer. Dismissing (drag-down / back / tap-outside) returns
/// `null` (no change). Pass [nullOptionLabel] to prepend a "clear" row that
/// commits `null`.
///
/// Visual:
/// - Header (76h): centered 44×4 drag handle → 24h gap → centered title
///   (14sp semibold) → 0.75px bottom divider.
/// - Content (px16/py24): optional [MasrafySheetSearchField] → radio list with 0.75px hairlines. The current
///   value reads as selected (filled radio dot) on open.
///
/// Each row label renders as `"$code - $label"` when [MasrafySelectOption.code]
/// is non-empty, otherwise just [MasrafySelectOption.label].
Future<T?> showMasrafySingleSelectSheet<T>({
  required BuildContext context,
  required String title,
  required List<MasrafySelectOption<T>> options,
  required T? initialValue,
  bool showSearch = false,
  String searchHint = 'Search',
  String? nullOptionLabel,
  String emptyMessage = 'No items available',
  String noMatchesMessage = 'No matches',
}) {
  final theme = MasrafyColorTheme.of(context);
  return showModalBottomSheet<_Result<T>>(
    context: context,
    isScrollControlled: true,
    backgroundColor: Colors.transparent,
    // Fresh scrim: navy at 35% over the page (black in dark).
    barrierColor: theme.bg.mask,
    builder: (_) => MasrafyColorThemeProvider(
      theme: theme,
      child: _SingleSelectSheet<T>(
        title: title,
        options: options,
        initialValue: initialValue,
        showSearch: showSearch,
        searchHint: searchHint,
        nullOptionLabel: nullOptionLabel,
        emptyMessage: emptyMessage,
        noMatchesMessage: noMatchesMessage,
      ),
    ),
  ).then((result) => result?.value);
}

/// Wrapper so the sheet can distinguish a dismiss (`null` future) from an
/// explicit tap on a row whose value is `null` (the [nullOptionLabel] clear
/// row). The public helper unwraps to `T?` for the common case.
class _Result<T> {
  const _Result(this.value);
  final T? value;
}

class _SingleSelectSheet<T> extends StatefulWidget {
  const _SingleSelectSheet({
    required this.title,
    required this.options,
    required this.initialValue,
    required this.showSearch,
    required this.searchHint,
    required this.nullOptionLabel,
    required this.emptyMessage,
    required this.noMatchesMessage,
  });

  final String title;
  final List<MasrafySelectOption<T>> options;
  final T? initialValue;
  final bool showSearch;
  final String searchHint;
  final String? nullOptionLabel;
  final String emptyMessage;
  final String noMatchesMessage;

  @override
  State<_SingleSelectSheet<T>> createState() => _SingleSelectSheetState<T>();
}

class _SingleSelectSheetState<T> extends State<_SingleSelectSheet<T>> {
  final _searchCtrl = TextEditingController();
  String _query = '';

  /// The row just tapped — painted selected for a beat before the sheet
  /// closes, so the choice visibly lands instead of the sheet just vanishing.
  T? _tapped;
  bool _hasTapped = false;

  @override
  void initState() {
    super.initState();
    _searchCtrl.addListener(() {
      setState(() => _query = _searchCtrl.text.trim().toLowerCase());
    });
  }

  @override
  void dispose() {
    _searchCtrl.dispose();
    super.dispose();
  }

  List<MasrafySelectOption<T>> get _filtered {
    if (_query.isEmpty) return widget.options;
    return widget.options
        .where(
          (o) =>
              o.label.toLowerCase().contains(_query) ||
              o.code.toLowerCase().contains(_query),
        )
        .toList();
  }

  Future<void> _commit(T? value) async {
    if (_hasTapped) return;
    setState(() {
      _tapped = value;
      _hasTapped = true;
    });
    await Future<void>.delayed(MasrafyFresh.fast);
    if (mounted) Navigator.of(context).pop(_Result<T>(value));
  }

  bool _isSelected(T? value) =>
      _hasTapped ? _tapped == value : widget.initialValue == value;

  @override
  Widget build(BuildContext context) {
    final colors = MasrafyColorTheme.of(context);
    final texts = MasrafyTextTheme.of(context);
    final mediaQuery = MediaQuery.of(context);

    final rows = _filtered;
    final hasNullRow = widget.nullOptionLabel != null;
    final showEmpty = !hasNullRow && rows.isEmpty;
    final totalCount = rows.length + (hasNullRow ? 1 : 0);
    final emptyMessage =
        widget.options.isEmpty ? widget.emptyMessage : widget.noMatchesMessage;

    return AnimatedPadding(
      duration: const Duration(milliseconds: 150),
      padding: EdgeInsets.only(bottom: mediaQuery.viewInsets.bottom),
      child: Container(
        constraints: BoxConstraints(maxHeight: mediaQuery.size.height * 0.85),
        decoration: BoxDecoration(
          color: colors.bg.container,
          borderRadius: BorderRadius.vertical(
            top: Radius.circular(MasrafyFresh.radiusSheet),
          ),
        ),
        child: SafeArea(
          top: false,
          // mainAxisSize.min + a SINGLE Flexible around the list = hug the
          // content when short, cap + scroll when long. A second nested
          // Flexible defeats the hug and inflates the sheet toward maxHeight.
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              _Header(title: widget.title),
              if (widget.showSearch)
                Padding(
                  padding: EdgeInsets.fromLTRB(20.w, 2.h, 20.w, 8.h),
                  child: MasrafySheetSearchField(
                    controller: _searchCtrl,
                    hint: widget.searchHint,
                  ),
                ),
              if (showEmpty)
                Padding(
                  padding:
                      EdgeInsets.symmetric(horizontal: 16.w, vertical: 32.h),
                  child: Text(
                    emptyMessage,
                    textAlign: TextAlign.center,
                    style: texts.body.regular().copyWith(
                          color: colors.text.secondary,
                        ),
                  ),
                )
              else
                Flexible(
                  child: ListView.builder(
                    shrinkWrap: true,
                    // Fresh rows are 50-tall pills on the white sheet with no
                    // hairlines between them; the selected one is washed blue.
                    padding: EdgeInsets.fromLTRB(20.w, 4.h, 20.w, 16.h),
                    itemCount: totalCount,
                    itemBuilder: (_, i) {
                      final Widget row;
                      if (hasNullRow && i == 0) {
                        row = _OptionRow<T>.nullValue(
                          label: widget.nullOptionLabel!,
                          isSelected: _isSelected(null),
                          onTap: () => _commit(null),
                        );
                      } else {
                        final option = rows[hasNullRow ? i - 1 : i];
                        row = _OptionRow<T>(
                          option: option,
                          isSelected: _isSelected(option.value),
                          onTap: () => _commit(option.value),
                        );
                      }
                      // The first rows rise in after the sheet; a long list
                      // does not make its tail wait.
                      return i < 10
                          ? _RowEntrance(index: i, child: row)
                          : row;
                    },
                  ),
                ),
            ],
          ),
        ),
      ),
    );
  }
}

class _Header extends StatelessWidget {
  const _Header({required this.title});

  final String title;

  @override
  Widget build(BuildContext context) {
    final texts = MasrafyTextTheme.of(context);
    final colors = MasrafyColorTheme.of(context);
    return Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        Gap(12.h),
        Container(
          width: 40.w,
          height: 5.h,
          decoration: BoxDecoration(
            color: colors.fill.handleBg,
            borderRadius: BorderRadius.circular(5.r),
          ),
        ),
        Gap(16.h),
        Padding(
          padding: EdgeInsetsDirectional.symmetric(horizontal: 20.w),
          child: Text(
            title,
            textAlign: TextAlign.center,
            style: texts.bodyLarge.extraBold().copyWith(
                  fontSize: 18.sp,
                  color: colors.text.heading,
                  height: 1.3,
                ),
          ),
        ),
        Gap(14.h),
      ],
    );
  }
}

class _OptionRow<T> extends StatelessWidget {
  const _OptionRow({
    required MasrafySelectOption<T> this.option,
    required this.isSelected,
    required this.onTap,
  }) : nullLabel = null;

  const _OptionRow.nullValue({
    required String label,
    required this.isSelected,
    required this.onTap,
  })  : option = null,
        nullLabel = label;

  final MasrafySelectOption<T>? option;
  final String? nullLabel;
  final bool isSelected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final colors = MasrafyColorTheme.of(context);
    final texts = MasrafyTextTheme.of(context);

    final String label;
    if (option != null) {
      label = option!.code.isNotEmpty
          ? '${option!.code} - ${option!.label}'
          : option!.label;
    } else {
      label = nullLabel!;
    }

    return Semantics(
      button: true,
      selected: isSelected,
      child: GestureDetector(
        behavior: HitTestBehavior.opaque,
        onTap: onTap,
        child: AnimatedContainer(
          duration: MasrafyFresh.fast,
          curve: MasrafyFresh.ease,
          constraints: BoxConstraints(minHeight: 50.h),
          padding: EdgeInsets.symmetric(horizontal: 12.w, vertical: 12.h),
          decoration: BoxDecoration(
            color: isSelected ? colors.primary.bg : colors.bg.container,
            borderRadius: BorderRadius.circular(MasrafyFresh.radiusIcon),
          ),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.center,
            children: [
              _RadioDot(isSelected: isSelected),
              Gap(14.w),
              Expanded(
                child: Text(
                  label,
                  style: texts.bodyLarge.semiBold().copyWith(
                        color: colors.text.heading,
                        height: 1.3,
                      ),
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _RadioDot extends StatelessWidget {
  const _RadioDot({required this.isSelected});

  final bool isSelected;

  @override
  Widget build(BuildContext context) {
    final colors = MasrafyColorTheme.of(context);
    // An empty ring has to be findable on both pages: the icon tone, softened.
    final ring = colors.icon.main.withValues(alpha: 0.5);
    return AnimatedContainer(
      duration: MasrafyFresh.fast,
      curve: MasrafyFresh.ease,
      width: 22.r,
      height: 22.r,
      alignment: Alignment.center,
      decoration: BoxDecoration(
        shape: BoxShape.circle,
        border: Border.all(
          color: isSelected ? colors.primary.main : ring,
          width: 2,
        ),
      ),
      child: AnimatedScale(
        scale: isSelected ? 1 : 0,
        duration: MasrafyFresh.medium,
        curve: MasrafyFresh.emphasized,
        child: Container(
          width: 10.r,
          height: 10.r,
          decoration: BoxDecoration(
            shape: BoxShape.circle,
            color: colors.primary.main,
          ),
        ),
      ),
    );
  }
}

/// A sheet row rising in [index] beats after the sheet opens.
class _RowEntrance extends StatelessWidget {
  const _RowEntrance({required this.index, required this.child});

  final int index;
  final Widget child;

  @override
  Widget build(BuildContext context) {
    if (MasrafyFresh.reduceMotion(context)) return child;
    final delay = 30 * index;
    final total = 240 + delay;
    return TweenAnimationBuilder<double>(
      tween: Tween<double>(begin: 0, end: 1),
      duration: Duration(milliseconds: total),
      curve: Interval(delay / total, 1, curve: MasrafyFresh.ease),
      builder: (context, t, child) => Opacity(
        opacity: t,
        child: Transform.translate(offset: Offset(0, (1 - t) * 10.h), child: child),
      ),
      child: child,
    );
  }
}
