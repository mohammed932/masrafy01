import 'package:flutter/material.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';

import 'package:app/core/theme/colors/masrafy_color_theme.dart';
import 'package:app/core/theme/typography/masrafy_text_theme.dart';
import 'package:app/l10n/generated/app_localizations.dart';

/// A small neutral "Optional" pill beside a name — a document the bank takes
/// but does not insist on (v37.6.0). Shared by the offer's documents card and
/// the upload screen (Principle XXXIII).
class MasrafyOptionalTag extends StatelessWidget {
  const MasrafyOptionalTag({super.key});

  @override
  Widget build(BuildContext context) {
    final colors = MasrafyColorTheme.of(context);
    final text = MasrafyTextTheme.of(context);
    return Container(
      padding: EdgeInsetsDirectional.symmetric(horizontal: 8.w, vertical: 2.h),
      decoration: BoxDecoration(
        color: colors.fill.secondary,
        borderRadius: BorderRadius.circular(999),
      ),
      child: Text(
        AppLocalizations.of(context).offer_docs_optional,
        style: text.caption.copyWith(
          fontSize: 11.sp,
          fontWeight: FontWeight.w600,
          color: colors.text.secondary,
        ),
      ),
    );
  }
}
