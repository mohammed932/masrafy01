import 'package:flutter/widgets.dart';
import 'package:url_launcher/url_launcher.dart';

import 'package:app/core/widgets/common/masrafy_toast.dart';
import 'package:app/features/business_lead/presentation/pages/business_lead/cubit/business_lead/business_lead_cubit.dart';
import 'package:app/l10n/generated/app_localizations.dart';

/// "Contact our team": opens the team's WhatsApp with the request written out —
/// activity, yearly revenues, and the mobile and name when given — in the app's
/// language. Shared by the contact step and the "sent" view.
///
/// Nothing is saved here: a customer who only chats is not a lead until they
/// press "Request a call" (spec §2 — the WhatsApp path is the fallback).
Future<void> openBusinessLeadWhatsApp(
  BuildContext context,
  BusinessLeadState state,
) async {
  final l = AppLocalizations.of(context);
  final isAr = l.localeName.startsWith('ar');
  final phone = state.normalisedPhone;
  final name = state.contactName.trim();
  final lines = <String>[
    l.business_lead_msg_title,
    if (state.activity != null)
      '${l.business_lead_msg_activity}: ${state.activity!.label(isAr: isAr)}',
    if (state.revenue != null)
      '${l.business_lead_msg_revenue}: ${state.revenue!.label(isAr: isAr)}',
    if (phone != null) '${l.business_lead_msg_mobile}: +$phone',
    if (name.isNotEmpty) '${l.business_lead_msg_name}: $name',
  ];
  final uri = state.whatsappUri(lines.join('\n'));
  var opened = false;
  if (uri != null) {
    try {
      opened = await launchUrl(uri, mode: LaunchMode.externalApplication);
    } on Exception {
      opened = false;
    }
  }
  if (!opened && context.mounted) {
    MasrafyToast.error(context, l.business_lead_whatsapp_failed);
  }
}
