part of 'questionnaire_cubit.dart';

/// State for the generic questionnaire wizard. [answers] maps each answered
/// question's code to its typed [QuestionAnswer] — single choice, multi choice,
/// number or text (feature 010 widened this from option-codes-only).
/// Derivations (visible questions, step gating, submit payload) live here, not
/// on the cubit (Principle XXXI).
@freezed
class QuestionnaireState with _$QuestionnaireState {
  const factory QuestionnaireState({
    @Default(RequestState.initial) RequestState status,
    QuestionnaireSnapshotEntity? snapshot,
    Failure? failure,
    @Default(<String, QuestionAnswer>{}) Map<String, QuestionAnswer> answers,
    @Default(0) int currentStep,
    @Default(false) bool submitted,
  }) = _QuestionnaireState;

  const QuestionnaireState._();

  /// Every group in the snapshot — the pool the branch rules resolve against.
  /// Not the wizard's step list; see [steps].
  List<QuestionGroupEntity> get groups => snapshot?.groups ?? const [];

  /// The groups that actually have something to ask, in snapshot order — the
  /// wizard's steps. A group can hold nothing: the global pool (feature 010)
  /// merges a question into the FIRST group claiming its code, so a later group
  /// arrives empty, and `enabledWhen` can hide a group's last question for THIS
  /// applicant. Either way it must not occupy a blank step with a live Next.
  /// Nor does a question answered before the questionnaire (loan setup): it
  /// stays in [groups], so its answer is sent, but it is not asked again.
  List<QuestionGroupEntity> get steps {
    final byCode = _questionsByCode;
    return groups
        .where((g) => !g.isAnsweredBefore && _visible(g, byCode).isNotEmpty)
        .toList();
  }

  int get totalSteps => steps.length;

  /// [currentStep] clamped into [steps] — answering a question can hide a whole
  /// group and shorten the wizard under the cursor.
  int get stepIndex =>
      totalSteps == 0 ? 0 : currentStep.clamp(0, totalSteps - 1);

  bool get isFirstStep => stepIndex == 0;
  bool get isLastStep => totalSteps == 0 || stepIndex >= totalSteps - 1;

  /// 1-based fill ratio for the segmented progress bar.
  double get progress => totalSteps == 0 ? 0 : (stepIndex + 1) / totalSteps;

  QuestionGroupEntity? get currentGroup =>
      totalSteps == 0 ? null : steps[stepIndex];

  /// Every question in the snapshot, keyed by code — used to spot a branch rule
  /// that points at a question the pool no longer has.
  Map<String, QuestionEntity> get _questionsByCode => {
        for (final group in groups)
          for (final question in group.questions) question.code: question,
      };

  /// Questions in [group] visible after applying each question's `enabledWhen`
  /// rule against the current [answers]. A rule whose source question is not in
  /// the pool is DANGLING and never hides its target — mirrors the server's
  /// `isQuestionVisible`. Nor does a rule whose operator this build does not
  /// recognise, or one missing its target code(s)
  /// ([QuestionEnabledWhenEntity.isSatisfied]).
  List<QuestionEntity> visibleQuestions(QuestionGroupEntity group) =>
      _visible(group, _questionsByCode);

  /// [visibleQuestions] with the pool index passed in, so [steps] resolves every
  /// group against one index instead of rebuilding it per group.
  List<QuestionEntity> _visible(
    QuestionGroupEntity group,
    Map<String, QuestionEntity> byCode,
  ) {
    return group.questions.where((q) {
      final rule = q.enabledWhen;
      if (rule == null) return true;
      if (!byCode.containsKey(rule.questionCode)) return true;
      return rule.isSatisfied(answers);
    }).toList();
  }

  /// Whether [question] is the DERIVED obligations total — summed from the
  /// per-debt answers rather than typed.
  ///
  /// True only while this snapshot actually serves the debt-type question. A
  /// questionnaire published before itemisation still asks for the lump sum
  /// directly, and that field must stay editable.
  bool isDerivedObligationsTotal(QuestionEntity question) =>
      question.code == kExistingObligationsQuestion &&
      _questionsByCode.containsKey(kDebtTypesQuestion);

  /// Whether [answer] is one the server would accept for [question]: a required
  /// question needs a value, and a typed number / text must satisfy that
  /// question's own CONTENT rules. Mirrors the server's `validateAnswer` so an
  /// out-of-range figure is caught here instead of coming back as
  /// `ANSWER_OUT_OF_RANGE`.
  bool isAnswerAcceptable(QuestionEntity question, QuestionAnswer? answer) {
    if (answer == null || answer.isEmpty) return !question.isRequired;
    return switch (answer) {
      NumericAnswer(:final asNum) =>
        asNum != null && (question.numeric?.accepts(asNum) ?? true),
      TextAnswer(:final value) =>
        value.length <= (question.text?.maxLength ?? value.length),
      _ => true,
    };
  }

  /// True when every visible question in the current step holds an acceptable
  /// answer — gates the Next / Finish button.
  bool get canAdvance {
    final group = currentGroup;
    if (group == null) return false;
    for (final q in visibleQuestions(group)) {
      if (!isAnswerAcceptable(q, answers[q.code])) return false;
    }
    return true;
  }

  /// [answers] minus any pick no longer offered because the answer it follows
  /// changed — a car model left behind when the brand moves, and the brand when
  /// the car category does. Repeated to a fixpoint so a cleared brand clears its
  /// model too — so a model is never sent beside a brand it does not belong to,
  /// and the field asks again instead of keeping a pick it no longer lists.
  Map<String, QuestionAnswer> withoutStaleDependentPicks(
    Map<String, QuestionAnswer> answers,
  ) {
    final dependents = [
      for (final group in groups)
        for (final question in group.questions)
          if (question.optionsDependOn != null) question,
    ];
    if (dependents.isEmpty) return answers;
    final out = {...answers};
    var changed = true;
    while (changed) {
      changed = false;
      for (final question in dependents) {
        final answer = out[question.code];
        if (answer == null) continue;
        final offered = {
          for (final option in question.optionsFor(out)) option.code,
        };
        final kept = [
          for (final code in answer.pickedOptionCodes)
            if (offered.contains(code)) code,
        ];
        if (kept.length == answer.pickedOptionCodes.length) continue;
        changed = true;
        if (answer is MultiChoiceAnswer && kept.isNotEmpty) {
          out[question.code] = MultiChoiceAnswer(List.unmodifiable(kept));
        } else {
          out.remove(question.code);
        }
      }
    }
    return out;
  }

  /// Answers restricted to currently-visible questions across all groups, so a
  /// stale answer for a now-hidden question is never submitted to the backend.
  Map<String, QuestionAnswer> get visibleAnswers {
    final out = <String, QuestionAnswer>{};
    for (final group in groups) {
      for (final question in visibleQuestions(group)) {
        final a = answers[question.code];
        if (a != null && a.isNotEmpty) out[question.code] = a;
      }
    }
    return out;
  }

  /// Every VISIBLE question, in any step, that the snapshot marks required and that
  /// holds no acceptable answer.
  ///
  /// Read from the published questionnaire — `isRequired` and `enabledWhen` — and not
  /// from any list in this app. It replaced `missingMoneyFigures`, which held Finish
  /// down until four hardcoded codes resolved (`kMoneyFieldQuestionCodes`). That list
  /// could not see a fifth question an operator made required, and worse, it was silent
  /// in the one case that mattered: when a loan type stopped ASKING one of the four, the
  /// question was not on screen to answer, so the button stayed grey forever with no
  /// field to fill and nothing on the phone able to say why. Car shipped in exactly that
  /// state.
  ///
  /// The guarantee that a quote's four figures are asked at all now lives server-side in
  /// `check:money`, which fails the build naming the flow and the question. This is the
  /// client half: it validates what the snapshot says, so an operator changing what is
  /// required changes the form without an app release.
  ///
  /// Spans ALL groups, not just the current one: `canAdvance` gates Next step by step, but
  /// a cross-group `enabledWhen` can reveal a required question on a step already left
  /// behind, and Finish is the last moment that can be caught.
  List<String> get unansweredRequired {
    final out = <String>[];
    for (final group in groups) {
      for (final q in visibleQuestions(group)) {
        if (!q.isRequired) continue;
        if (!isAnswerAcceptable(q, answers[q.code])) out.add(q.code);
      }
    }
    return out;
  }

  /// Finish is allowed once every required question the customer was actually shown
  /// holds an acceptable answer.
  bool get canFinish => canAdvance && unansweredRequired.isEmpty;

  /// The first step, in wizard order, holding a visible required question with no
  /// acceptable answer — or null when there is none.
  ///
  /// An answer on a late step can reveal a required question filed under an earlier one;
  /// Finish then has nothing on screen to point at. Pressing it takes the customer to this
  /// step instead of leaving a grey button with every visible field filled.
  int? get firstStepWithUnansweredRequired {
    final byCode = _questionsByCode;
    final visibleSteps = steps;
    for (var i = 0; i < visibleSteps.length; i++) {
      for (final q in _visible(visibleSteps[i], byCode)) {
        if (q.isRequired && !isAnswerAcceptable(q, answers[q.code])) return i;
      }
    }
    return null;
  }

  /// True when this step asks only OPTIONAL questions and none is answered yet.
  ///
  /// A collateral product's questions are a step of their own and every one is optional: a
  /// customer who says they own a compound unit and then changes their mind must not be
  /// blocked from finishing. Next is already enabled for them, but a CTA that says "Next"
  /// over ten blank fields reads as "you have not finished", so the step says out loud that
  /// skipping is allowed and what skipping costs — the program stays listed, without figures
  /// (FR-020).
  bool get isSkippableStep {
    final group = currentGroup;
    if (group == null) return false;
    final visible = visibleQuestions(group);
    if (visible.isEmpty) return false;
    if (visible.any((q) => q.isRequired)) return false;
    return visible.every((q) => (answers[q.code]?.isNotEmpty ?? false) == false);
  }
}
