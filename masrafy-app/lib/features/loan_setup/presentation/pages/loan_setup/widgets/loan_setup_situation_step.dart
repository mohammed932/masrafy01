import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:gap/gap.dart';

import 'package:app/core/widgets/cards/masrafy_choice_card.dart';
import 'package:app/core/widgets/common/masrafy_stagger_in.dart';
import 'package:app/features/loan_setup/presentation/pages/loan_setup/cubit/loan_setup/loan_setup_cubit.dart';
import 'package:app/features/loan_setup/presentation/pages/loan_setup/loan_setup_labels.dart';
import 'package:app/features/loan_setup/presentation/pages/loan_setup/widgets/loan_setup_step_scaffold.dart';
import 'package:app/features/questionnaire/presentation/pages/mortgage/mortgage_situation_look.dart';
import 'package:app/l10n/generated/app_localizations.dart';

/// A mortgage's step before its programs — "What best describes your
/// situation?": two cards, "I have a unit" and "I need a unit", as the
/// reference flow opens.
///
/// Recorded only (operator's call, v37.10.0): the pick is sent with the
/// application as the answer to `mortgage_situation` when the program asks it,
/// and changes no program on the next step and no figure. The questionnaire does
/// not ask it again.
class LoanSetupSituationStep extends StatelessWidget {
  const LoanSetupSituationStep({super.key, required this.state});

  final LoanSetupState state;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final cubit = context.read<LoanSetupCubit>();

    return LoanSetupStepScaffold(
      title: l.mortgage_situation_question,
      subtitle: l.loan_setup_step_situation_helper,
      chips: [
        categoryLabel(l, state.category),
        if (state.incomeType != null) incomeTypeLabel(l, state.incomeType!),
      ],
      stepIndex: state.stepIndex,
      totalSteps: state.totalSteps,
      onBack: () => cubit.back(),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          for (var i = 0; i < kMortgageSituations.length; i++) ...[
            if (i > 0) Gap(12.h),
            MasrafyStaggerIn(
              index: i + 2,
              child: _card(context, l, cubit, kMortgageSituations[i]),
            ),
          ],
        ],
      ),
    );
  }

  Widget _card(
    BuildContext context,
    AppLocalizations l,
    LoanSetupCubit cubit,
    String code,
  ) {
    final look = mortgageSituationLook(context, code);
    return MasrafyChoiceCard(
      title: mortgageSituationLabel(l, code),
      subtitle: look?.description,
      icon: look?.icon,
      iconColor: look?.iconColor,
      showRadio: true,
      selected: state.situation == code,
      onTap: () => cubit.selectSituation(code),
    );
  }
}
