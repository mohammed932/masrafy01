import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:gap/gap.dart';

import 'package:app/core/theme/colors/masrafy_color_theme.dart';
import 'package:app/core/theme/typography/masrafy_text_theme.dart';
import 'package:app/core/widgets/buttons/masrafy_gradient_button.dart';
import 'package:app/core/widgets/buttons/masrafy_secondary_button.dart';
import 'package:app/core/widgets/common/masrafy_or_divider.dart';
import 'package:app/core/widgets/common/masrafy_stagger_in.dart';
import 'package:app/core/widgets/input_controls/masrafy_text_field/masrafy_text_field.dart';
import 'package:app/features/business_lead/presentation/pages/business_lead/cubit/business_lead/business_lead_cubit.dart';
import 'package:app/features/business_lead/presentation/pages/business_lead/widgets/business_lead_step_scaffold.dart';
import 'package:app/features/business_lead/presentation/pages/business_lead/widgets/business_lead_whatsapp.dart';
import 'package:app/l10n/generated/app_localizations.dart';

/// Step 3 — "Where should we call you?": the mobile (required, starts as the
/// account's) and a name or company (optional), then "Request a call", which
/// saves the request. When the team has a WhatsApp link, "Contact our team"
/// opens it with the answers already written.
class BusinessLeadContactStep extends StatelessWidget {
  const BusinessLeadContactStep({super.key, required this.state});

  final BusinessLeadState state;

  /// Latin, Arabic-Indic and Persian digits only. No spaces, dashes or `+`:
  /// any of them would let the bidi pass reorder the number's groups on an
  /// Arabic screen. `00` covers a number abroad. 15 digits after a `00`.
  static final _phoneFormatters = <TextInputFormatter>[
    FilteringTextInputFormatter.allow(RegExp('[0-9٠-٩۰-۹]')),
    LengthLimitingTextInputFormatter(17),
  ];

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final colors = MasrafyColorTheme.of(context);
    final text = MasrafyTextTheme.of(context);
    final cubit = context.read<BusinessLeadCubit>();
    final isAr = l.localeName.startsWith('ar');
    final contact = state.form?.contact;
    final language = Localizations.localeOf(context).languageCode;

    return BusinessLeadStepScaffold(
      title: l.business_lead_contact_question,
      subtitle: l.business_lead_contact_helper,
      chips: [
        if (state.activity != null) state.activity!.label(isAr: isAr),
        if (state.revenue != null) state.revenue!.label(isAr: isAr),
      ],
      stepIndex: state.stepIndex,
      totalSteps: state.totalSteps,
      onBack: () => cubit.back(),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          MasrafyStaggerIn(
            index: 2,
            child: MasrafyTextField(
              label: l.business_lead_phone_label,
              hint: l.business_lead_phone_hint,
              initialValue: state.phone,
              onChanged: cubit.setPhone,
              keyboardType: TextInputType.phone,
              textInputAction: TextInputAction.next,
              inputFormatters: _phoneFormatters,
              autofillHints: const [AutofillHints.telephoneNumber],
              // Said only once a send was refused, then live as they type —
              // not while the customer is still on their first keystrokes.
              autovalidateMode: AutovalidateMode.always,
              validator: (value) => state.showErrors &&
                      normaliseBusinessLeadPhone(value ?? '') == null
                  ? l.business_lead_phone_error
                  : null,
            ),
          ),
          Gap(16.h),
          MasrafyStaggerIn(
            index: 3,
            child: MasrafyTextField(
              label: l.business_lead_name_label,
              initialValue: state.contactName,
              onChanged: cubit.setContactName,
              keyboardType: TextInputType.name,
              textInputAction: TextInputAction.done,
              autofillHints: const [AutofillHints.name],
              // The server stores 120 at most; a counter would shout it.
              inputFormatters: [LengthLimitingTextInputFormatter(120)],
            ),
          ),
          Gap(24.h),
          MasrafyStaggerIn(
            index: 4,
            child: MasrafyGradientButton(
              label: l.business_lead_send,
              showChevron: false,
              isLoading: state.isSending,
              onPressed: state.activity != null &&
                      state.revenue != null &&
                      !state.isSending
                  ? () {
                      FocusManager.instance.primaryFocus?.unfocus();
                      cubit.send(language);
                    }
                  : null,
            ),
          ),
          Gap(12.h),
          Text(
            l.business_lead_agree,
            textAlign: TextAlign.center,
            style: text.caption.regular().copyWith(
                  color: colors.text.secondary,
                  height: 1.5,
                ),
          ),
          if (contact != null) ...[
            Gap(20.h),
            MasrafyOrDivider(label: l.business_lead_or),
            Gap(20.h),
            MasrafySecondaryButton(
              label: l.business_lead_contact_team,
              icon: Icon(
                Icons.chat_outlined,
                size: 20.r,
                color: colors.success.main,
              ),
              onPressed: () => openBusinessLeadWhatsApp(context, state),
            ),
            Gap(10.h),
            Text(
              // The number reads left-to-right inside the Arabic sentence.
              l.business_lead_whatsapp_or_call('\u2066${contact.phone}\u2069'),
              textAlign: TextAlign.center,
              style: text.caption.regular().copyWith(
                    color: colors.text.secondary,
                  ),
            ),
          ],
        ],
      ),
    );
  }
}
