import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:gap/gap.dart';

import 'package:app/core/widgets/cards/masrafy_choice_card.dart';
import 'package:app/core/widgets/common/masrafy_stagger_in.dart';
import 'package:app/features/business_lead/presentation/pages/business_lead/cubit/business_lead/business_lead_cubit.dart';
import 'package:app/features/business_lead/presentation/pages/business_lead/widgets/business_lead_step_scaffold.dart';
import 'package:app/l10n/generated/app_localizations.dart';

/// Step 2 — "What are your revenues per year?": the operator's revenue bands.
/// One tap picks one and moves on. The company size the band is filed under is
/// the team's and is never shown here.
class BusinessLeadRevenueStep extends StatelessWidget {
  const BusinessLeadRevenueStep({super.key, required this.state});

  final BusinessLeadState state;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final cubit = context.read<BusinessLeadCubit>();
    final isAr = l.localeName.startsWith('ar');
    final revenues = state.form?.revenues ?? const [];

    return BusinessLeadStepScaffold(
      title: l.business_lead_revenue_question,
      subtitle: l.business_lead_revenue_helper,
      chips: [
        if (state.activity != null) state.activity!.label(isAr: isAr),
      ],
      stepIndex: state.stepIndex,
      totalSteps: state.totalSteps,
      onBack: () => cubit.back(),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          for (var i = 0; i < revenues.length; i++) ...[
            if (i > 0) Gap(12.h),
            MasrafyStaggerIn(
              index: i + 2,
              child: MasrafyChoiceCard(
                title: revenues[i].label(isAr: isAr),
                selected: state.revenueKey == revenues[i].key,
                onTap: () => cubit.selectRevenue(revenues[i].key),
              ),
            ),
          ],
        ],
      ),
    );
  }
}
