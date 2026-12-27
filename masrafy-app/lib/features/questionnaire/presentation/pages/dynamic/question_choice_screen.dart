import 'package:flutter/widgets.dart';

import 'package:app/features/questionnaire/domain/entities/question_answer.dart';

/// A single-choice question a loan type draws on a screen of its own, as full
/// choice cards (icon, the answer's label, a line under it) instead of a field
/// among others — the mortgage "I have a unit / I need a unit" pick.
///
/// The question, its answers and their labels stay the server's (admin-edited,
/// served per program); only the LOOK of each answer is here, keyed by the
/// answer's code. An answer this build has no look for still draws, as a card
/// with its label alone, so an operator adding one never breaks the screen.
class QuestionChoiceScreen {
  const QuestionChoiceScreen({
    required this.questionCode,
    required this.lookOf,
  });

  final String questionCode;

  /// Icon, icon colour and description for one answer, or null for none.
  final ChoiceCardLook? Function(BuildContext context, String optionCode)
      lookOf;
}

/// How one answer's card looks. Every part optional.
class ChoiceCardLook {
  const ChoiceCardLook({this.icon, this.iconColor, this.description});

  final IconData? icon;

  /// A theme colour for the icon and its tile; Bank blue when null.
  final Color? iconColor;

  /// Plain language under the answer's label.
  final String? description;
}

/// Wording a loan type draws on one of its questions in place of the server's,
/// chosen from the answers so far — the mortgage unit value and amount read
/// "your unit worth today" to an owner and "the unit's price" to a buyer. Null
/// keeps the server's wording, as does every question it does not name.
///
/// Wording only: the question, its answers and its rules stay the server's.
typedef QuestionWordingOf = ({String question, String? helper})? Function(
  BuildContext context,
  String questionCode,
  Map<String, QuestionAnswer> answers,
);
