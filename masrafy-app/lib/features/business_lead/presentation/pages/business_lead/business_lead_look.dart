import 'package:flutter/material.dart';

import 'package:app/core/theme/colors/masrafy_color_theme.dart';
import 'package:app/l10n/generated/app_localizations.dart';

/// How one activity card looks: its icon, the icon's colour and the line under
/// the title.
typedef BusinessActivityLook = ({
  IconData icon,
  Color? iconColor,
  String? description,
});

/// The three seeded activities (`business_activity`: `industrial`, `services`,
/// `commercial`) get their own icon and a line of examples, as in the client's
/// form. The TITLE is always the server's label — the operator may rename one —
/// and an activity the operator adds later gets a plain card with no line, not
/// a guess.
BusinessActivityLook businessActivityLook(BuildContext context, String key) {
  final l = AppLocalizations.of(context);
  final colors = MasrafyColorTheme.of(context);
  return switch (key) {
    'industrial' => (
        icon: Icons.factory_outlined,
        iconColor: null,
        description: l.business_lead_activity_industrial_hint,
      ),
    'services' => (
        icon: Icons.support_agent_outlined,
        iconColor: colors.info.main,
        description: l.business_lead_activity_services_hint,
      ),
    'commercial' => (
        icon: Icons.storefront_outlined,
        iconColor: colors.success.main,
        description: l.business_lead_activity_commercial_hint,
      ),
    _ => (icon: Icons.business_center_outlined, iconColor: null, description: null),
  };
}
