import 'package:auto_route/auto_route.dart';
import 'package:flutter/material.dart';

import 'package:app/features/questionnaire/domain/entities/question_answer.dart';
import 'package:app/features/questionnaire/domain/enums/loan_category.dart';
import 'package:app/features/questionnaire/presentation/pages/dynamic/question_choice_screen.dart';
import 'package:app/features/questionnaire/presentation/pages/dynamic/questionnaire_cubit.dart';
import 'package:app/features/questionnaire/presentation/pages/dynamic/questionnaire_view.dart';
import 'package:app/features/questionnaire/presentation/pages/mortgage/mortgage_apply_mapper.dart';
import 'package:app/features/questionnaire/presentation/pages/mortgage/mortgage_situation_look.dart';

/// Mortgage-loan questionnaire route — a thin wrapper (Principle XXXVI) over the
/// shared backend-driven [QuestionnaireView]. It loads + renders the mortgage
/// snapshot and maps the picked answers to the apply request via
/// [mapMortgageAnswersToApplyRequest]. The route name `MortgageQuestionnaireRoute`
/// is unchanged, so existing navigation and `router.gr.dart` stay valid.
@RoutePage()
class MortgageQuestionnairePage extends StatelessWidget {
  const MortgageQuestionnairePage({
    super.key,
    this.programNameKey,
    this.incomeType,
    this.situation,
  });

  /// Catalog program name picked in the loan-setup wizard alongside the loan
  /// category; narrows the matched programs to that archetype. Null = whole
  /// category.
  final String? programNameKey;

  /// The income basis picked in the loan-setup wizard (`income_proof` /
  /// `income_surrogate`), carried straight through to the apply request where it
  /// narrows the matched programs to banks that work the income out that way.
  /// Null = both bases, which is what older builds sent.
  final String? incomeType;

  /// "I have a unit" / "I need a unit" (`have` / `need`), picked on loan setup
  /// before the program. Sent as the answer to [kMortgageSituationQuestion] when
  /// the program asks it, and never asked again. Null = not picked there: the
  /// questionnaire asks it itself, as the same two cards.
  final String? situation;

  @override
  Widget build(BuildContext context) {
    return QuestionnaireView(
      category: LoanCategory.mortgage,
      // The picked program decides WHICH questions are served, not only which programs
      // are matched at apply. Forwarded here as well as into the mapper below.
      programNameKey: programNameKey,
      answeredBefore: {
        if (situation != null)
          kMortgageSituationQuestion: SingleChoiceAnswer(situation!),
      },
      // Not picked on loan setup: "I have a unit / I need a unit" is asked as
      // two cards on a screen of their own, wherever the program places it.
      choiceScreens: const [
        QuestionChoiceScreen(
          questionCode: kMortgageSituationQuestion,
          lookOf: mortgageSituationLook,
        ),
      ],
      // "I have a unit" / "I need a unit" words the unit value and amount
      // questions for the customer; it moves no figure.
      wordingOf: mortgageWordingOf,
      buildRequest: (QuestionnaireState state) =>
          mapMortgageAnswersToApplyRequest(
        state.visibleAnswers,
        programNameKey: programNameKey,
        programType: incomeType,
      ),
    );
  }
}
