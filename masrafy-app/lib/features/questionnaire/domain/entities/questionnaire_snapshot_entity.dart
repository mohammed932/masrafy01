import '../enums/enabled_when_operator.dart';
import '../enums/question_type.dart';
import 'question_answer.dart';

/// Domain view of the immutable questionnaire snapshot returned by
/// `GET /api/v1/questionnaire` (Constitution Principle V — the questionnaire is
/// admin-editable DATA, published as versioned content-only snapshots).
/// Feature 010 / constitution v10.0.0 made it ONE GLOBAL pool: the snapshot no
/// longer carries a category, and the chosen loan category filters only which
/// *programs* match, never which questions are asked. Bilingual labels are kept
/// as-is; the UI resolves the active locale via `label(isAr)`.
///
/// Root entity + its nested entities (group / question / option / rules /
/// enabledWhen) live in this one file on purpose (payload co-location); do not
/// split per-class.
class QuestionnaireSnapshotEntity {
  const QuestionnaireSnapshotEntity({
    required this.versionNumber,
    required this.groups,
  });

  final int versionNumber;

  /// Groups in display order (sorted at the data boundary).
  final List<QuestionGroupEntity> groups;

  /// This snapshot with each single-choice question in [questionCodes] on a
  /// screen of its own — the mortgage "I have a unit / I need a unit" pick is
  /// drawn as two full cards, not a field among others.
  ///
  /// Nothing is reordered: the group is cut AT the question, so what came before
  /// it stays a step before it and what came after a step after it, in the
  /// order the program serves. Every question stays in the pool, so visibility
  /// rules, required checks and the submitted answers are untouched. A code
  /// the snapshot does not serve, or a question that is not single choice,
  /// changes nothing.
  ///
  /// A question in [answeredBefore] — answered on loan setup, before the program
  /// was known — is lifted the same way but marked
  /// [QuestionGroupEntity.isAnsweredBefore]: still in the pool, so its answer is
  /// sent when the program serves it (and dropped when it does not), but never
  /// a step, so it is not asked twice.
  QuestionnaireSnapshotEntity withOwnScreens(
    Set<String> questionCodes, {
    Set<String> answeredBefore = const {},
  }) {
    if (questionCodes.isEmpty && answeredBefore.isEmpty) return this;
    final out = <QuestionGroupEntity>[];
    for (final group in groups) {
      if (group.isOwnScreen || group.isAnsweredBefore) {
        out.add(group);
        continue;
      }
      var pending = <QuestionEntity>[];
      var part = 0;
      void flush() {
        if (pending.isEmpty) return;
        out.add(group._part(
            part == 0 ? group.code : '${group.code}#$part', pending));
        part++;
        pending = <QuestionEntity>[];
      }

      for (final question in group.questions) {
        final before = answeredBefore.contains(question.code);
        final ownScreen = !before &&
            questionCodes.contains(question.code) &&
            question.type == QuestionType.singleSelect;
        if (!ownScreen && !before) {
          pending.add(question);
          continue;
        }
        flush();
        out.add(group._part('${group.code}#${question.code}', [question],
            isOwnScreen: ownScreen, isAnsweredBefore: before));
      }
      flush();
    }
    return QuestionnaireSnapshotEntity(
      versionNumber: versionNumber,
      groups: List.unmodifiable(out),
    );
  }
}

class QuestionGroupEntity {
  const QuestionGroupEntity({
    required this.code,
    required this.titleAr,
    required this.titleEn,
    required this.displayOrder,
    required this.questions,
    this.isOwnScreen = false,
    this.isAnsweredBefore = false,
  });

  final String code;
  final String titleAr;
  final String titleEn;
  final int displayOrder;

  /// Questions in display order (sorted at the data boundary).
  final List<QuestionEntity> questions;

  /// True for a single question lifted onto a screen of its own
  /// ([QuestionnaireSnapshotEntity.withOwnScreens]) and drawn as choice cards.
  /// Never on the wire — the server pages by group only.
  final bool isOwnScreen;

  /// True for a question already answered before the questionnaire (loan
  /// setup). Kept so its answer is submitted; never drawn as a step.
  final bool isAnsweredBefore;

  /// A slice of this group under its own [code], same title and order.
  QuestionGroupEntity _part(
    String code,
    List<QuestionEntity> questions, {
    bool isOwnScreen = false,
    bool isAnsweredBefore = false,
  }) =>
      QuestionGroupEntity(
        code: code,
        titleAr: titleAr,
        titleEn: titleEn,
        displayOrder: displayOrder,
        questions: List.unmodifiable(questions),
        isOwnScreen: isOwnScreen,
        isAnsweredBefore: isAnsweredBefore,
      );

  String title(bool isAr) => isAr ? titleAr : titleEn;
}

class QuestionEntity {
  const QuestionEntity({
    required this.code,
    required this.type,
    required this.questionAr,
    required this.questionEn,
    required this.isRequired,
    required this.displayOrder,
    required this.options,
    this.helperTextAr,
    this.helperTextEn,
    this.enabledWhen,
    this.numeric,
    this.text,
    this.optionsDependOn,
  });

  final String code;
  final QuestionType type;
  final String questionAr;
  final String questionEn;
  final bool isRequired;
  final int displayOrder;
  final List<QuestionOptionEntity> options;
  final String? helperTextAr;
  final String? helperTextEn;

  /// Conditional-visibility rule, or null when the question is always shown.
  final QuestionEnabledWhenEntity? enabledWhen;

  /// Bounds + display unit, present only on [QuestionType.numeric] questions.
  final NumericRulesEntity? numeric;

  /// Length cap, present only on [QuestionType.text] questions.
  final TextRulesEntity? text;

  /// The earlier question whose answer this one's options are filed under
  /// (v36.4.0 — car brand ← car category, car model ← brand). Null when every
  /// option is always offered.
  final String? optionsDependOn;

  String label(bool isAr) => isAr ? questionAr : questionEn;
  String? helper(bool isAr) => isAr ? helperTextAr : helperTextEn;

  /// This question as drawn with [question] and [helper] in place of the
  /// server's wording — already in the screen's language, so both locales get
  /// it. For display only: the copy never goes back into the cubit, so code,
  /// answers and rules stay the server's.
  QuestionEntity reworded({required String question, String? helper}) =>
      QuestionEntity(
        code: code,
        type: type,
        questionAr: question,
        questionEn: question,
        isRequired: isRequired,
        displayOrder: displayOrder,
        options: options,
        helperTextAr: helper,
        helperTextEn: helper,
        enabledWhen: enabledWhen,
        numeric: numeric,
        text: text,
        optionsDependOn: optionsDependOn,
      );

  /// The options to offer given [answers] — the server's rule, also what the
  /// admin's matching simulator shows: those whose [QuestionOptionEntity.parentCode]
  /// is what was picked on [optionsDependOn]; ALL of them while that question is
  /// unanswered or has nothing filed under its pick.
  List<QuestionOptionEntity> optionsFor(Map<String, QuestionAnswer> answers) {
    final parent = optionsDependOn;
    if (parent == null) return options;
    final picked = answers[parent]?.pickedOptionCodes ?? const <String>[];
    if (picked.isEmpty) return options;
    final under = [
      for (final option in options)
        if (option.parentCode != null && picked.contains(option.parentCode))
          option,
    ];
    return under.isEmpty ? options : under;
  }
}

/// CONTENT rules for a NUMERIC question — the admin-set bounds mirrored from
/// `Question.numericMin/Max/Step/Unit*`. Values stay decimal STRINGS on the
/// wire (Principle I); [minNum] / [maxNum] / [stepNum] parse them for local
/// bound feedback only. The server remains the authority
/// (`ANSWER_OUT_OF_RANGE`).
class NumericRulesEntity {
  const NumericRulesEntity({
    this.minValue,
    this.maxValue,
    this.step,
    this.unitAr,
    this.unitEn,
  });

  final String? minValue;
  final String? maxValue;
  final String? step;
  final String? unitAr;
  final String? unitEn;

  num? get minNum => minValue == null ? null : num.tryParse(minValue!);
  num? get maxNum => maxValue == null ? null : num.tryParse(maxValue!);
  num? get stepNum => step == null ? null : num.tryParse(step!);

  /// Display forms of the bounds — the wire carries 2-dp decimals
  /// (`20000000.00`), which read as `20,000,000` in hints and range messages.
  String? get minDisplay => _display(minValue);
  String? get maxDisplay => _display(maxValue);
  String? get stepDisplay => _display(step);

  /// Drops an all-zero fraction (`120.00` → `120`, `1.50` → `1.5`) and groups
  /// the integer part in thousands (`20000000.00` → `20,000,000`).
  static String? _display(String? raw) {
    if (raw == null) return null;
    var value = raw;
    if (value.contains('.')) {
      value = value.replaceFirst(RegExp(r'\.?0+$'), '');
      if (value.isEmpty) return '0';
    }
    final dot = value.indexOf('.');
    final whole = dot == -1 ? value : value.substring(0, dot);
    final fraction = dot == -1 ? '' : value.substring(dot);
    final grouped = whole.replaceAllMapped(
      RegExp(r'(\d)(?=(\d{3})+$)'),
      (m) => '${m[1]},',
    );
    return '$grouped$fraction';
  }

  String? unit(bool isAr) => isAr ? unitAr : unitEn;

  /// Whether [value] satisfies the bounds. Mirrors the server's rule exactly:
  /// inclusive min/max, and the step counted UP FROM the minimum (0 when no
  /// minimum is set).
  bool accepts(num value) => withinBounds(value) && onStep(value);

  /// Inclusive min/max check only — separated from [onStep] so a field can tell
  /// the applicant WHICH rule the figure broke instead of always naming the
  /// range (a step-6 tenor rejected `9`, yet read "enter 6 – 120").
  bool withinBounds(num value) {
    final min = minNum;
    final max = maxNum;
    if (min != null && value < min) return false;
    if (max != null && value > max) return false;
    return true;
  }

  /// Whether [value] sits on the step grid counted up from the minimum (from 0
  /// when no minimum is set). True when the question declares no usable step.
  bool onStep(num value) {
    final step = stepNum;
    if (step == null || step <= 0) return true;
    final offset = value - (minNum ?? 0);
    // Tolerant remainder: the values are 2-dp decimals typed as doubles, so a
    // strict `% == 0` would reject e.g. 3000 against a 1000 step.
    final remainder = (offset / step - (offset / step).roundToDouble()).abs();
    return remainder <= 1e-6;
  }

  /// Nearest step-aligned value at or BELOW [value], as a display string —
  /// null when there is no step, or when the grid point falls outside the
  /// bounds. Names a concrete alternative in the off-step error message.
  String? stepBelowDisplay(num value) => _display(_rawOf(_aligned(value, up: false)));

  /// Nearest step-aligned value at or ABOVE [value]; see [stepBelowDisplay].
  String? stepAboveDisplay(num value) => _display(_rawOf(_aligned(value, up: true)));

  /// Snaps [value] onto the grid in one direction, then drops it if the result
  /// leaves the accepted band.
  num? _aligned(num value, {required bool up}) {
    final step = stepNum;
    if (step == null || step <= 0) return null;
    final base = minNum ?? 0;
    final multiples = (value - base) / step;
    final snapped = base + (up ? multiples.ceil() : multiples.floor()) * step;
    if (!withinBounds(snapped)) return null;
    return snapped;
  }

  /// A [num] in the same 2-dp decimal-string form the wire uses, so it can go
  /// through [_display] with the bounds.
  static String? _rawOf(num? value) {
    if (value == null) return null;
    return value.toStringAsFixed(value == value.roundToDouble() ? 0 : 2);
  }
}

/// CONTENT rules for a TEXT question — mirrors `Question.textMaxLength`.
class TextRulesEntity {
  const TextRulesEntity({required this.maxLength});

  final int maxLength;
}

class QuestionOptionEntity {
  const QuestionOptionEntity({
    required this.code,
    required this.labelAr,
    required this.labelEn,
    required this.displayOrder,
    this.parentCode,
  });

  final String code;
  final String labelAr;
  final String labelEn;
  final int displayOrder;

  /// The answer of the question's `optionsDependOn` this option is filed under
  /// (a model's brand, a brand's car category). Null on an ordinary question.
  final String? parentCode;

  String label(bool isAr) => isAr ? labelAr : labelEn;
}

class QuestionEnabledWhenEntity {
  const QuestionEnabledWhenEntity({
    required this.questionCode,
    required this.operator,
    required this.optionCode,
    this.optionCodes = const [],
  });

  final String questionCode;
  final EnabledWhenOperator operator;

  /// Target of an [EnabledWhenOperator.equals] / [EnabledWhenOperator.notEquals]
  /// rule; empty on an [EnabledWhenOperator.oneOf] rule.
  final String optionCode;

  /// Targets of an [EnabledWhenOperator.oneOf] rule (2+ codes); empty on the
  /// single-code operators.
  final List<String> optionCodes;

  /// Whether the guarded question should be visible given the current
  /// [answers]. Mirrors the server's `isQuestionVisible`: a multi-pick answer
  /// satisfies `equals` when ANY picked code matches and `oneOf` when ANY picked
  /// code is in [optionCodes], and an unanswered controlling question reads as
  /// "not picked" — so an `equals` / `oneOf` gate stays hidden until a trigger
  /// value is chosen.
  ///
  /// A rule this build cannot evaluate never hides its question: an operator it
  /// does not know ([EnabledWhenOperator.unknown]), or a HALF rule missing the
  /// code(s) its operator compares against — which the server also reads as no
  /// gate. Hiding there would drop a question the server may require.
  bool isSatisfied(Map<String, QuestionAnswer> answers) {
    final picked = answers[questionCode]?.pickedOptionCodes ?? const <String>[];
    return switch (operator) {
      EnabledWhenOperator.equals =>
        optionCode.isEmpty || picked.contains(optionCode),
      EnabledWhenOperator.notEquals =>
        optionCode.isEmpty || !picked.contains(optionCode),
      EnabledWhenOperator.oneOf =>
        optionCodes.isEmpty || picked.any(optionCodes.contains),
      EnabledWhenOperator.unknown => true,
    };
  }
}
