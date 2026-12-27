import 'package:flutter/material.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';

import 'package:app/core/theme/colors/masrafy_color_theme.dart';
import 'package:app/core/theme/masrafy_fresh.dart';
import 'package:app/core/theme/typography/masrafy_text_theme.dart';
import 'package:app/core/widgets/common/masrafy_pressable.dart';

import 'profile_form_section.dart';

/// A read-only profile section (Fresh Profile): the tracked eyebrow with a
/// blue pencil "Edit" link at the end, over one glass card holding the
/// section's [ProfileFieldRow]s. Flow-local (Principle XXXII).
class ProfileInfoCard extends StatelessWidget {
  const ProfileInfoCard({
    super.key,
    required this.title,
    required this.editLabel,
    required this.onEdit,
    required this.rows,
  });

  final String title;
  final String editLabel;
  final VoidCallback onEdit;
  final List<Widget> rows;

  @override
  Widget build(BuildContext context) {
    final colors = MasrafyColorTheme.of(context);
    final text = MasrafyTextTheme.of(context);

    return ProfileFormSection(
      title: title,
      trailing: MasrafyPressable(
        onTap: onEdit,
        scale: 0.94,
        semanticLabel: '$editLabel, $title',
        // 44-tall hit area around a 14/700 link — the target, not the type,
        // carries the touch size.
        child: ConstrainedBox(
          constraints: BoxConstraints(minHeight: MasrafyFresh.iconButton),
          child: Padding(
            padding: EdgeInsetsDirectional.symmetric(horizontal: 4.w),
            child: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                Icon(Icons.edit_outlined, size: 16.r, color: colors.primary.text),
                SizedBox(width: 6.w),
                Text(
                  editLabel,
                  style: text.body.bold().copyWith(color: colors.primary.text),
                ),
              ],
            ),
          ),
        ),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: rows,
      ),
    );
  }
}
