import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:gap/gap.dart';

import 'package:app/core/theme/colors/masrafy_color_theme.dart';
import 'package:app/core/theme/masrafy_fresh.dart';
import 'package:app/core/theme/typography/masrafy_text_theme.dart';

/// One editable row inside a profile card (Fresh Edit profile): the 12/600
/// label over a borderless 16/600 input, the whole row the tap target. While
/// focused the row takes the blue-tinted plate with a 2px blue inset edge, so
/// the field being typed into is the one lit — the card itself never moves.
///
/// [errorText], when set, replaces nothing: it is added under the input in
/// the error tone and the edge turns red. Flow-local (Principle XXXII).
class ProfileInlineField extends StatefulWidget {
  const ProfileInlineField({
    super.key,
    required this.label,
    required this.controller,
    required this.onChanged,
    this.keyboardType,
    this.textInputAction,
    this.autofillHints,
    this.textCapitalization = TextCapitalization.none,
    this.errorText,
  });

  final String label;
  final TextEditingController controller;
  final ValueChanged<String> onChanged;
  final TextInputType? keyboardType;
  final TextInputAction? textInputAction;
  final Iterable<String>? autofillHints;
  final TextCapitalization textCapitalization;
  final String? errorText;

  @override
  State<ProfileInlineField> createState() => _ProfileInlineFieldState();
}

class _ProfileInlineFieldState extends State<ProfileInlineField> {
  final FocusNode _focus = FocusNode();

  @override
  void initState() {
    super.initState();
    _focus.addListener(_onFocus);
  }

  void _onFocus() => setState(() {});

  @override
  void dispose() {
    _focus
      ..removeListener(_onFocus)
      ..dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final colors = MasrafyColorTheme.of(context);
    final text = MasrafyTextTheme.of(context);
    final focused = _focus.hasFocus;
    final hasError = widget.errorText != null;
    final edge = hasError ? colors.error.main : colors.primary.main;

    return GestureDetector(
      behavior: HitTestBehavior.opaque,
      onTap: _focus.requestFocus,
      child: AnimatedContainer(
        duration: MasrafyFresh.fast,
        curve: MasrafyFresh.ease,
        constraints: BoxConstraints(minHeight: 60.h),
        // 14 + the 2px edge = 16, so the text lines up with the locked rows.
        padding: EdgeInsetsDirectional.symmetric(
          horizontal: 14.w,
          vertical: 6.h,
        ),
        decoration: BoxDecoration(
          color: focused ? colors.primary.bg : Colors.transparent,
          border: focused || hasError
              ? Border.all(color: edge, width: 2)
              : Border.all(color: Colors.transparent, width: 2),
        ),
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text(
              widget.label,
              style: text.caption.semiBold().copyWith(
                    color: colors.text.secondary,
                  ),
            ),
            Gap(2.h),
            TextField(
              controller: widget.controller,
              focusNode: _focus,
              onChanged: widget.onChanged,
              keyboardType: widget.keyboardType,
              textInputAction: widget.textInputAction,
              autofillHints: widget.autofillHints,
              textCapitalization: widget.textCapitalization,
              inputFormatters: [LengthLimitingTextInputFormatter(120)],
              style: text.bodyLarge.semiBold().copyWith(
                    color: colors.text.heading,
                  ),
              cursorColor: colors.primary.main,
              decoration: InputDecoration(
                isDense: true,
                isCollapsed: true,
                filled: false,
                border: InputBorder.none,
                enabledBorder: InputBorder.none,
                focusedBorder: InputBorder.none,
                contentPadding: EdgeInsets.symmetric(vertical: 2.h),
                semanticCounterText: '',
              ),
            ),
            if (hasError) ...[
              Gap(2.h),
              Text(
                widget.errorText!,
                style: text.caption.copyWith(color: colors.error.text),
              ),
            ],
          ],
        ),
      ),
    );
  }
}
