import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:gap/gap.dart';

import 'package:app/core/widgets/cards/masrafy_choice_card.dart';
import 'package:app/core/widgets/common/masrafy_stagger_in.dart';
import 'package:app/features/business_lead/presentation/pages/business_lead/business_lead_look.dart';
import 'package:app/features/business_lead/presentation/pages/business_lead/cubit/business_lead/business_lead_cubit.dart';
import 'package:app/features/business_lead/presentation/pages/business_lead/widgets/business_lead_step_scaffold.dart';
import 'package:app/l10n/generated/app_localizations.dart';

/// Step 1 — "What does your business do?": one card per activity on the
/// operator's list. One tap picks it and moves on.
class BusinessLeadActivityStep extends StatelessWidget {
  const BusinessLeadActivityStep({
    super.key,
    required this.state,
    required this.onBack,
  });

  final BusinessLeadState state;

  /// The first step's back leaves the form.
  final VoidCallback onBack;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final cubit = context.read<BusinessLeadCubit>();
    final isAr = l.localeName.startsWith('ar');
    final activities = state.form?.activities ?? const [];

    return BusinessLeadStepScaffold(
      title: l.business_lead_activity_question,
      subtitle: l.business_lead_activity_helper,
      stepIndex: state.stepIndex,
      totalSteps: state.totalSteps,
      onBack: onBack,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          for (var i = 0; i < activities.length; i++) ...[
            if (i > 0) Gap(12.h),
            MasrafyStaggerIn(
              index: i + 1,
              child: Builder(builder: (context) {
                final option = activities[i];
                final look = businessActivityLook(context, option.key);
                return MasrafyChoiceCard(
                  title: option.label(isAr: isAr),
                  subtitle: look.description,
                  icon: look.icon,
                  iconColor: look.iconColor,
                  selected: state.activityKey == option.key,
                  onTap: () => cubit.selectActivity(option.key),
                );
              }),
            ),
          ],
        ],
      ),
    );
  }
}
