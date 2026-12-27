import 'package:auto_route/auto_route.dart';
import 'package:flutter/material.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:gap/gap.dart';

import 'package:app/core/router/router.gr.dart';
import 'package:app/core/theme/colors/masrafy_color_theme.dart';
import 'package:app/core/theme/masrafy_fresh.dart';
import 'package:app/core/theme/typography/masrafy_text_theme.dart';
import 'package:app/core/widgets/buttons/masrafy_gradient_button.dart';
import 'package:app/core/widgets/buttons/masrafy_secondary_button.dart';
import 'package:app/core/widgets/common/masrafy_stagger_in.dart';
import 'package:app/core/widgets/icons/masrafy_success_check_icon.dart';
import 'package:app/features/business_lead/presentation/pages/business_lead/cubit/business_lead/business_lead_cubit.dart';
import 'package:app/features/business_lead/presentation/pages/business_lead/widgets/business_lead_whatsapp.dart';
import 'package:app/l10n/generated/app_localizations.dart';

/// "Our team will contact you": shown once the server has saved the request —
/// never before (spec §5: success only after the server confirms).
class BusinessLeadDoneView extends StatelessWidget {
  const BusinessLeadDoneView({super.key, required this.state});

  final BusinessLeadState state;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final colors = MasrafyColorTheme.of(context);
    final text = MasrafyTextTheme.of(context);
    final phone = state.callbackPhone ?? state.phone;

    return SafeArea(
      child: Center(
        child: SingleChildScrollView(
          padding: EdgeInsetsDirectional.symmetric(
            horizontal: MasrafyFresh.screenEdge,
            vertical: 24.h,
          ),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              MasrafyStaggerIn(
                index: 0,
                child: Center(child: MasrafySuccessCheckIcon(size: 96.r)),
              ),
              Gap(24.h),
              MasrafyStaggerIn(
                index: 1,
                child: Text(
                  l.business_lead_done_title,
                  textAlign: TextAlign.center,
                  style: text.heading4.semiBold().copyWith(
                        color: colors.text.heading,
                      ),
                ),
              ),
              Gap(8.h),
              MasrafyStaggerIn(
                index: 2,
                child: Text(
                  // The number reads left-to-right inside the Arabic sentence.
                  l.business_lead_done_body('\u2066$phone\u2069'),
                  textAlign: TextAlign.center,
                  style: text.body.regular().copyWith(
                        color: colors.text.secondary,
                        height: 1.5,
                      ),
                ),
              ),
              Gap(32.h),
              MasrafyStaggerIn(
                index: 3,
                child: MasrafyGradientButton(
                  label: l.business_lead_back_home,
                  showChevron: false,
                  onPressed: () =>
                      context.router.replaceAll([MainShellRoute()]),
                ),
              ),
              if (state.form?.contact != null) ...[
                Gap(12.h),
                MasrafyStaggerIn(
                  index: 4,
                  child: MasrafySecondaryButton(
                    label: l.business_lead_contact_team,
                    icon: Icon(
                      Icons.chat_outlined,
                      size: 20.r,
                      color: colors.success.main,
                    ),
                    onPressed: () => openBusinessLeadWhatsApp(context, state),
                  ),
                ),
              ],
            ],
          ),
        ),
      ),
    );
  }
}
