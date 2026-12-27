import 'package:flutter/material.dart';

import 'package:app/core/theme/colors/masrafy_color_theme.dart';
import 'package:app/features/questionnaire/domain/constants/money_field_bindings.dart';
import 'package:app/features/questionnaire/domain/entities/question_answer.dart';
import 'package:app/features/questionnaire/presentation/pages/dynamic/question_choice_screen.dart';
import 'package:app/features/questionnaire/presentation/pages/mortgage/mortgage_apply_mapper.dart';
import 'package:app/l10n/generated/app_localizations.dart';

/// The two answers of "What best describes your situation?", in the order the
/// cards stand. Mirrors `MORTGAGE_SITUATIONS` in
/// `backend/src/questionnaire/mortgage-questions.ts`.
const List<String> kMortgageSituations = [
  kMortgageSituationHave,
  kMortgageSituationNeed,
];

/// The card's title for [code] on loan setup, where the question is asked
/// before a program — and so before any snapshot — is known. The same words as
/// the seeded answer labels; inside the questionnaire the server's labels are
/// used instead.
String mortgageSituationLabel(AppLocalizations l, String code) =>
    switch (code) {
      kMortgageSituationHave => l.mortgage_situation_have,
      kMortgageSituationNeed => l.mortgage_situation_need,
      _ => code,
    };

/// The icon, icon colour and line under each situation card — one look on loan
/// setup and in the questionnaire alike.
ChoiceCardLook? mortgageSituationLook(BuildContext context, String optionCode) {
  final l = AppLocalizations.of(context);
  final colors = MasrafyColorTheme.of(context);
  return switch (optionCode) {
    kMortgageSituationHave => ChoiceCardLook(
        icon: Icons.home_outlined,
        description: l.mortgage_situation_have_description,
      ),
    kMortgageSituationNeed => ChoiceCardLook(
        icon: Icons.add_home_outlined,
        iconColor: colors.success.main,
        description: l.mortgage_situation_need_description,
      ),
    _ => null,
  };
}

/// The unit value and amount questions, worded for the situation picked: an
/// owner is asked what their unit is worth today and how much they want
/// against it; a buyer, the unit's price and how much they want financed
/// (the client's mortgage spec: "only the field labels change"). The figures
/// mean the same either way and are priced the same; the server's wording
/// stays while no situation is picked.
({String question, String? helper})? mortgageWordingOf(
  BuildContext context,
  String questionCode,
  Map<String, QuestionAnswer> answers,
) {
  final situation = switch (answers[kMortgageSituationQuestion]) {
    SingleChoiceAnswer(:final optionCode) => optionCode,
    _ => null,
  };
  final have = situation == kMortgageSituationHave;
  if (!have && situation != kMortgageSituationNeed) return null;
  final l = AppLocalizations.of(context);
  return switch (questionCode) {
    kMortgageUnitValueQuestion => have
        ? (
            question: l.mortgage_value_have_question,
            helper: l.mortgage_value_have_helper,
          )
        : (
            question: l.mortgage_value_need_question,
            helper: l.mortgage_value_need_helper,
          ),
    kRequestedAmountQuestion => have
        ? (
            question: l.mortgage_amount_have_question,
            helper: l.mortgage_amount_have_helper,
          )
        : (
            question: l.mortgage_amount_need_question,
            helper: l.mortgage_amount_need_helper,
          ),
    _ => null,
  };
}
