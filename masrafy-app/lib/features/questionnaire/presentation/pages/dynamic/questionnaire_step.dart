import 'package:auto_route/auto_route.dart';
import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:gap/gap.dart';

import 'package:app/core/theme/colors/masrafy_color_theme.dart';
import 'package:app/core/theme/typography/masrafy_text_theme.dart';
import 'package:app/core/utils/grouped_number_input_formatter.dart';
import 'package:app/core/widgets/cards/masrafy_choice_card.dart';
import 'package:app/core/widgets/common/masrafy_stagger_in.dart';
import 'package:app/core/widgets/input_controls/masrafy_field_helper.dart';
import 'package:app/core/widgets/input_controls/masrafy_field_metrics.dart';
import 'package:app/core/widgets/input_controls/masrafy_multi_select_field.dart';
import 'package:app/core/widgets/input_controls/masrafy_select_field.dart';
import 'package:app/core/widgets/input_controls/masrafy_text_field/masrafy_text_field.dart';
import 'package:app/features/questionnaire/domain/entities/question_answer.dart';
import 'package:app/features/questionnaire/domain/entities/questionnaire_snapshot_entity.dart';
import 'package:app/features/questionnaire/domain/enums/question_type.dart';
import 'package:app/features/questionnaire/presentation/pages/dynamic/question_choice_screen.dart';
import 'package:app/features/questionnaire/presentation/pages/dynamic/questionnaire_cubit.dart';
import 'package:app/features/questionnaire/presentation/pages/dynamic/questionnaire_step_scaffold.dart';
import 'package:app/l10n/generated/app_localizations.dart';

/// One questionnaire step — renders a backend [group]'s visible questions
/// inside the collapsing hero scaffold, one control per answer type
/// (feature 010): single choice and multi choice use the shared tap-to-select
/// bottom sheets (Principle XXXIII / A36), number and text use the themed
/// input. Each control drives the cubit. Flow-local, UI-only
/// (Principle XXXII / XXXVI).
class QuestionnaireStep extends StatelessWidget {
  const QuestionnaireStep({
    super.key,
    required this.state,
    required this.group,
    required this.stepIndex,
    this.choiceScreens = const [],
    this.wordingOf,
  });

  final QuestionnaireState state;
  final QuestionGroupEntity group;
  final int stepIndex;

  /// The looks of the questions this loan type draws on a screen of their own;
  /// used when [group] is one ([QuestionGroupEntity.isOwnScreen]).
  final List<QuestionChoiceScreen> choiceScreens;

  /// Wording this loan type draws on some questions given the answers so far
  /// (the mortgage unit value and amount, by the situation picked).
  final QuestionWordingOf? wordingOf;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final cubit = context.read<QuestionnaireCubit>();
    final isAr = Localizations.localeOf(context).languageCode == 'ar';
    final questions = state.visibleQuestions(group);

    void onBack() {
      if (!cubit.back()) context.router.maybePop();
    }

    return QuestionnaireStepScaffold(
      title: group.title(isAr),
      subtitle: l.q_dyn_subtitle,
      stepIndex: stepIndex,
      totalSteps: state.totalSteps,
      onBack: onBack,
      child: group.isOwnScreen && questions.length == 1
          ? _ChoiceCards(
              question: questions.single,
              options: questions.single.optionsFor(state.answers),
              value: switch (state.answers[questions.single.code]) {
                SingleChoiceAnswer(:final optionCode) => optionCode,
                _ => null,
              },
              look: _screenFor(questions.single.code),
              isAr: isAr,
            )
          : _fields(context, questions, isAr),
    );
  }

  QuestionChoiceScreen? _screenFor(String code) {
    for (final screen in choiceScreens) {
      if (screen.questionCode == code) return screen;
    }
    return null;
  }

  /// [question] with the wording this loan type draws on it, if any.
  QuestionEntity _worded(BuildContext context, QuestionEntity question) {
    final wording = wordingOf?.call(context, question.code, state.answers);
    if (wording == null) return question;
    return question.reworded(
      question: wording.question,
      helper: wording.helper,
    );
  }

  /// The step's questions as fields, one under another.
  Widget _fields(
    BuildContext context,
    List<QuestionEntity> questions,
    bool isAr,
  ) {
    // Grows and shrinks smoothly as an answer opens or closes follow-ups,
    // instead of the fields below jumping.
    return AnimatedSize(
      duration: const Duration(milliseconds: 280),
      curve: Curves.easeOutCubic,
      alignment: AlignmentDirectional.topStart,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          for (var i = 0; i < questions.length; i++) ...[
            if (i > 0) Gap(18.h),
            // Keyed by code so a branch rule that swaps the visible set never
            // hands one question's text controller (or its finished entrance)
            // to another; a follow-up that appears gets its own entrance.
            MasrafyStaggerIn(
              key: ValueKey('in-${questions[i].code}'),
              // A follow-up opened by an answer comes in at once; the step's
              // own questions cascade on arrival, capped so a long page
              // never waits on its last field.
              index: questions[i].enabledWhen != null ? 0 : (i < 8 ? i : 8),
              child: _QuestionField(
                key: ValueKey(questions[i].code),
                question: _worded(context, questions[i]),
                answer: state.answers[questions[i].code],
                answers: state.answers,
                isAr: isAr,
                isDerived: state.isDerivedObligationsTotal(questions[i]),
              ),
            ),
          ],
        ],
      ),
    );
  }
}

/// A question on a screen of its own: the prompt as the screen's heading, then
/// one full card per answer (icon, the answer's label, a line under it) — the
/// mortgage "I have a unit / I need a unit" pick. A tap picks; Next moves on.
///
/// Not an A36 field: the cards ARE the screen, as on loan setup's
/// "How do you prove your income?", so there is no form for a dropdown to
/// compete with.
class _ChoiceCards extends StatelessWidget {
  const _ChoiceCards({
    required this.question,
    required this.options,
    required this.value,
    required this.look,
    required this.isAr,
  });

  final QuestionEntity question;
  final List<QuestionOptionEntity> options;
  final String? value;
  final QuestionChoiceScreen? look;
  final bool isAr;

  @override
  Widget build(BuildContext context) {
    final colors = MasrafyColorTheme.of(context);
    final text = MasrafyTextTheme.of(context);
    final cubit = context.read<QuestionnaireCubit>();
    final looks = [
      for (final option in options) look?.lookOf(context, option.code),
    ];
    // The helper explains the answers in one line; when every card says what
    // it means under its own label, that line would only repeat them.
    final helper = question.helper(isAr)?.trim();
    final showHelper = helper != null &&
        helper.isNotEmpty &&
        looks.every((l) => l?.description == null);

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        MasrafyStaggerIn(
          index: 0,
          child: Text(
            question.label(isAr),
            style: text.heading5.bold().copyWith(
                  color: colors.text.heading,
                  height: 1.3,
                ),
          ),
        ),
        if (showHelper) ...[
          Gap(6.h),
          MasrafyStaggerIn(
            index: 0,
            child: Text(
              helper,
              style: text.body.regular().copyWith(
                    color: colors.text.secondary,
                    height: 1.5,
                  ),
            ),
          ),
        ],
        Gap(18.h),
        for (var i = 0; i < options.length; i++) ...[
          if (i > 0) Gap(12.h),
          MasrafyStaggerIn(
            key: ValueKey('card-${options[i].code}'),
            index: i + 1,
            child: MasrafyChoiceCard(
              title: options[i].label(isAr),
              subtitle: looks[i]?.description,
              // Every card keeps a tile so labels line up; an answer this
              // build has no icon for gets a plain check-circle.
              icon: looks[i]?.icon ?? Icons.radio_button_checked_rounded,
              iconColor: looks[i]?.iconColor,
              showRadio: true,
              selected: value == options[i].code,
              onTap: () => cubit.selectOne(question.code, options[i].code),
            ),
          ),
        ],
      ],
    );
  }
}

/// Dispatches one question to the control its type calls for. An unknown type
/// renders nothing rather than crashing.
class _QuestionField extends StatelessWidget {
  const _QuestionField({
    super.key,
    required this.question,
    required this.answer,
    required this.answers,
    required this.isAr,
    this.isDerived = false,
  });

  final QuestionEntity question;
  final QuestionAnswer? answer;

  /// Every answer so far — a question whose options follow an earlier answer
  /// (car brand ← car category, model ← brand) offers only those filed under it.
  final Map<String, QuestionAnswer> answers;
  final bool isAr;

  /// Computed for the applicant rather than typed by him — currently only the
  /// obligations total, summed from the per-debt answers.
  final bool isDerived;

  @override
  Widget build(BuildContext context) {
    return switch (question.type) {
      QuestionType.singleSelect => _SingleChoiceField(
          question: question,
          options: question.optionsFor(answers),
          value: answer is SingleChoiceAnswer
              ? (answer! as SingleChoiceAnswer).optionCode
              : null,
          isAr: isAr,
        ),
      QuestionType.multiSelect => _MultiChoiceField(
          question: question,
          options: question.optionsFor(answers),
          values: answer is MultiChoiceAnswer
              ? (answer! as MultiChoiceAnswer).optionCodes
              : const [],
          isAr: isAr,
        ),
      QuestionType.numeric => isDerived
          ? _DerivedTotalField(
              question: question,
              value:
                  answer is NumericAnswer ? (answer! as NumericAnswer).value : '',
              isAr: isAr,
            )
          : _NumericField(
              question: question,
              initialValue: answer is NumericAnswer
                  ? (answer! as NumericAnswer).value
                  : '',
              isAr: isAr,
            ),
      QuestionType.text => _FreeTextField(
          question: question,
          initialValue:
              answer is TextAnswer ? (answer! as TextAnswer).value : '',
          isAr: isAr,
        ),
    };
  }
}

/// `SINGLE_SELECT` — the shared instant tap-to-select field. [value] is the
/// language-neutral option code. Long lists get search.
class _SingleChoiceField extends StatelessWidget {
  const _SingleChoiceField({
    required this.question,
    required this.options,
    required this.value,
    required this.isAr,
  });

  final QuestionEntity question;

  /// [QuestionEntity.optionsFor] the current answers — narrowed by an earlier
  /// answer where the question follows one.
  final List<QuestionOptionEntity> options;
  final String? value;
  final bool isAr;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final cubit = context.read<QuestionnaireCubit>();
    final label = question.label(isAr);
    final items = [
      for (final option in options)
        MasrafySelectOption<String>(
          value: option.code,
          label: option.label(isAr),
        ),
    ];

    return MasrafySelectField<String>(
      label: label,
      helper: question.helper(isAr),
      hint: l.q_dyn_select_hint,
      sheetTitle: label,
      options: items,
      value: value,
      showSearch: items.length > 12,
      searchHint: l.q_common_search_hint,
      onSelected: (code) => cubit.selectOne(question.code, code),
    );
  }
}

/// `MULTI_SELECT` — the shared multi-select sheet (toggle rows, Save applies).
class _MultiChoiceField extends StatelessWidget {
  const _MultiChoiceField({
    required this.question,
    required this.options,
    required this.values,
    required this.isAr,
  });

  final QuestionEntity question;
  final List<QuestionOptionEntity> options;
  final List<String> values;
  final bool isAr;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final cubit = context.read<QuestionnaireCubit>();
    final label = question.label(isAr);
    final items = [
      for (final option in options)
        MasrafyMultiSelectOption<String>(
          value: option.code,
          label: option.label(isAr),
        ),
    ];

    return MasrafyMultiSelectField<String>(
      label: label,
      helper: question.helper(isAr),
      hint: l.q_dyn_select_many_hint,
      sheetTitle: label,
      options: items,
      values: values,
      showSearch: items.length > 12,
      searchHint: l.q_common_search_hint,
      applyLabel: l.q_common_save,
      cancelLabel: l.q_common_cancel,
      emptyMessage: l.q_dyn_empty,
      onChanged: (codes) => cubit.selectMany(question.code, codes),
    );
  }
}

/// `NUMERIC` — a typed figure with the admin-set bounds. The value travels as a
/// decimal STRING (Principle I / A3); the bounds are enforced here only for
/// immediate feedback, and authoritatively by the server
/// (`ANSWER_OUT_OF_RANGE`).
class _NumericField extends StatefulWidget {
  const _NumericField({
    required this.question,
    required this.initialValue,
    required this.isAr,
  });

  final QuestionEntity question;
  final String initialValue;
  final bool isAr;

  @override
  State<_NumericField> createState() => _NumericFieldState();
}

class _NumericFieldState extends State<_NumericField> {
  // A saved answer arrives ungrouped (`1000000`), so it is formatted once on
  // seed; every later keystroke is grouped by the input formatter.
  late final TextEditingController _controller = TextEditingController(
    text: GroupedNumberInputFormatter.format(widget.initialValue) ??
        widget.initialValue,
  );

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  /// Local mirror of the server's numeric rule. Returns null when the value is
  /// acceptable (or empty — "required" is the wizard's gate, not this field's).
  ///
  /// The message names the rule that actually failed: a bounds violation reads
  /// as a range, an OFF-STEP figure reads as a step. Reporting the range for
  /// both told a `step: 6` tenor typed as `9` to "enter 6 – 120", which it
  /// already had.
  String? _validate(String? raw, AppLocalizations l) {
    // `raw` carries the grouped display text — the separators come off before
    // the bounds are checked.
    final value = GroupedNumberInputFormatter.unformat((raw ?? '').trim());
    if (value.isEmpty) return null;
    final parsed = num.tryParse(value);
    if (parsed == null) return l.q_dyn_number_invalid;

    final rules = widget.question.numeric;
    if (rules == null || rules.accepts(parsed)) return null;
    if (!rules.withinBounds(parsed)) return _boundsError(rules, l);
    return _stepError(rules, parsed, l);
  }

  /// Value outside [min, max].
  String _boundsError(NumericRulesEntity rules, AppLocalizations l) {
    final min = rules.minDisplay;
    final max = rules.maxDisplay;
    if (min != null && max != null) return l.q_dyn_number_range(min, max);
    if (min != null) return l.q_dyn_number_min(min);
    if (max != null) return l.q_dyn_number_max(max);
    return l.q_dyn_number_invalid;
  }

  /// Value inside the band but off the step grid — the two grid points either
  /// side are named, so the fix is a tap away instead of a guess.
  String _stepError(NumericRulesEntity rules, num parsed, AppLocalizations l) {
    final step = rules.stepDisplay ?? '';
    final below = rules.stepBelowDisplay(parsed);
    final above = rules.stepAboveDisplay(parsed);
    if (below != null && above != null) {
      return l.q_dyn_number_step_nearest(step, below, above);
    }
    final only = below ?? above;
    if (only != null) return l.q_dyn_number_step_nearest_one(step, only);
    return l.q_dyn_number_step(step);
  }

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final cubit = context.read<QuestionnaireCubit>();
    final rules = widget.question.numeric;
    final unit = rules?.unit(widget.isAr);

    // The unit rides the field as a trailing suffix (`6 – 120  months`) instead
    // of tailing the prompt — it stays visible once the user types.
    return _TitledField(
      title: widget.question.label(widget.isAr),
      helper: widget.question.helper(widget.isAr),
      // The step rule is invisible in a `6 – 120` hint, so it stands at the end
      // of the label row ("In steps of 1,000") until the value breaks it.
      trailingHint: _stepHelper(rules, l),
      child: MasrafyTextField(
        hint: _boundsHint(rules, l),
        suffixIcon: unit == null || unit.isEmpty ? null : _UnitSuffix(unit),
        controller: _controller,
        keyboardType: const TextInputType.numberWithOptions(decimal: true),
        // Digits + one decimal point only, grouped in thousands for reading
        // (`1,000,000`); the cubit and the server take the ungrouped 2-dp
        // decimal string.
        inputFormatters: [
          GroupedNumberInputFormatter.allowedCharacters,
          const GroupedNumberInputFormatter(),
        ],
        validator: (raw) => _validate(raw, l),
        onChanged: (raw) => cubit.setNumber(
          widget.question.code,
          GroupedNumberInputFormatter.unformat(raw),
        ),
      ),
    );
  }

  /// Standing note about the step grid, or null when any figure in the band is
  /// acceptable.
  String? _stepHelper(NumericRulesEntity? rules, AppLocalizations l) {
    final step = rules?.stepNum;
    // A step of 1 only says "whole numbers" — the error says so if a fraction
    // is typed, so the label row stays quiet.
    if (step == null || step <= 0 || step == 1) return null;
    return l.q_dyn_number_step_helper(rules!.stepDisplay ?? '');
  }

  /// Placeholder describing the accepted band, e.g. `1000 – 20000000`.
  String _boundsHint(NumericRulesEntity? rules, AppLocalizations l) {
    final min = rules?.minDisplay;
    final max = rules?.maxDisplay;
    if (min != null && max != null) return '$min – $max';
    if (min != null) return l.q_dyn_number_min(min);
    if (max != null) return l.q_dyn_number_max(max);
    return l.q_dyn_number_hint;
  }
}

/// The DERIVED obligations total — summed from the per-debt answers, shown
/// rather than asked.
///
/// Read-only on purpose. The applicant has already stated each debt, so retyping
/// the total could only introduce a disagreement, and the server rejects one
/// (`OBLIGATIONS_TOTAL_MISMATCH`) precisely because the figure is computed on
/// both sides. Rendering it as a plain surface rather than a disabled text field
/// avoids promising an interaction that isn't there.
class _DerivedTotalField extends StatelessWidget {
  const _DerivedTotalField({
    required this.question,
    required this.value,
    required this.isAr,
  });

  final QuestionEntity question;
  final String value;
  final bool isAr;

  /// `"2000.00"` → `"2000"`, leaving a real fraction (`"2000.50"`) alone.
  static String _withoutZeroFraction(String raw) {
    final dot = raw.indexOf('.');
    if (dot == -1) return raw;
    final fraction = raw.substring(dot + 1);
    return fraction.isNotEmpty && fraction.split('').every((c) => c == '0')
        ? raw.substring(0, dot)
        : raw;
  }

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final colors = MasrafyColorTheme.of(context);
    final text = MasrafyTextTheme.of(context);
    final unit = question.numeric?.unit(isAr);
    // DISPLAY only drops a zero fraction — instalments are whole pounds in
    // practice and "2,000" reads as a figure while "2,000.00" reads as a
    // machine total. The ANSWER keeps its two decimals (the cubit's
    // `toStringAsFixed(2)`), which is what the server re-sums against.
    final display =
        GroupedNumberInputFormatter.format(_withoutZeroFraction(value)) ?? value;

    return _TitledField(
      title: question.label(isAr),
      helper: question.helper(isAr),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Container(
            width: double.infinity,
            // Shared field geometry (Principle XXXIII) — it stands in a column
            // of typed fields, so it must not read as a taller species just
            // because it happens to be read-only.
            constraints: BoxConstraints(minHeight: MasrafyFieldMetrics.height),
            padding: EdgeInsetsDirectional.symmetric(
              horizontal: MasrafyFieldMetrics.horizontalPadding,
              vertical: 8.h,
            ),
            decoration: BoxDecoration(
              // Disabled-container fill, so the surface reads as "shown to you"
              // rather than as an input awaiting a tap.
              color: colors.bg.containerDisabled,
              borderRadius: BorderRadius.circular(MasrafyFieldMetrics.radius),
              border: Border.all(
                color: colors.border.main,
                width: MasrafyFieldMetrics.borderWidth,
              ),
            ),
            child: Row(
              children: [
                Expanded(
                  child: Text(
                    display.isEmpty ? '—' : display,
                    style: text.heading5.extraBold().copyWith(
                          color: display.isEmpty
                              ? colors.text.tertiary
                              : colors.text.heading,
                        ),
                  ),
                ),
                if (unit != null && unit.isNotEmpty)
                  Text(
                    unit,
                    style: text.body.bold().copyWith(
                          fontSize: 15.sp,
                          color: colors.text.label,
                        ),
                  ),
              ],
            ),
          ),
          Gap(6.h),
          Text(
            // The admin-authored line when the snapshot carries one (it says how
            // a card limit enters this total), the shipped string otherwise —
            // a snapshot published before the helper was authored must still
            // explain why the field cannot be typed in.
            question.helper(isAr)?.trim().isNotEmpty ?? false
                ? question.helper(isAr)!.trim()
                : l.q_dyn_obligations_total_helper,
            style: text.caption.regular().copyWith(color: colors.text.tertiary),
          ),
        ],
      ),
    );
  }
}

/// Admin-set unit (`months`, `EGP`, …) pinned to the trailing edge of a numeric
/// field. Sized down to the text so it doesn't eat the 48px suffix slot.
class _UnitSuffix extends StatelessWidget {
  const _UnitSuffix(this.unit);

  final String unit;

  @override
  Widget build(BuildContext context) {
    final colors = MasrafyColorTheme.of(context);
    final text = MasrafyTextTheme.of(context);

    return Padding(
      padding: EdgeInsetsDirectional.only(start: 8.w, end: 14.w),
      child: Align(
        alignment: AlignmentDirectional.centerEnd,
        widthFactor: 1,
        child: Text(
          unit,
          style: text.body.bold().copyWith(
                fontSize: 15.sp,
                color: colors.text.label,
              ),
        ),
      ),
    );
  }
}

/// `TEXT` — free text, capped at the admin-set length.
class _FreeTextField extends StatefulWidget {
  const _FreeTextField({
    required this.question,
    required this.initialValue,
    required this.isAr,
  });

  final QuestionEntity question;
  final String initialValue;
  final bool isAr;

  @override
  State<_FreeTextField> createState() => _FreeTextFieldState();
}

class _FreeTextFieldState extends State<_FreeTextField> {
  late final TextEditingController _controller =
      TextEditingController(text: widget.initialValue);

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final cubit = context.read<QuestionnaireCubit>();

    return _TitledField(
      title: widget.question.label(widget.isAr),
      helper: widget.question.helper(widget.isAr),
      child: MasrafyTextField(
        hint: l.q_dyn_text_hint,
        controller: _controller,
        keyboardType: TextInputType.text,
        maxLength: widget.question.text?.maxLength,
        maxLines: 1,
        onChanged: (raw) => cubit.setText(widget.question.code, raw),
      ),
    );
  }
}

/// Question prompt rendered ABOVE the input instead of as a floating label —
/// a long prompt ellipsizes inside the field, so text/number questions get the
/// same external label the select fields use (Fresh: 13/700 label slate,
/// sentence case), with a short hint left inside. [trailingHint] sits at the
/// end of the label row ("In steps of 1,000").
class _TitledField extends StatelessWidget {
  const _TitledField({
    required this.title,
    required this.child,
    this.helper,
    this.trailingHint,
  });

  final String title;

  /// The admin-authored sub-label (`Question.helperText*`), shown between the
  /// title and the control. It is where a prompt says what a figure IS when the
  /// obvious reading is wrong — the credit-card question asks for a total
  /// LIMIT, which an applicant would otherwise answer with a balance or a
  /// minimum payment.
  final String? helper;

  /// A short standing rule shown at the end of the label row.
  final String? trailingHint;

  final Widget child;

  @override
  Widget build(BuildContext context) {
    final colors = MasrafyColorTheme.of(context);
    final text = MasrafyTextTheme.of(context);

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          crossAxisAlignment: CrossAxisAlignment.end,
          children: [
            Expanded(
              child: Text(
                title,
                style: text.bodySmall.bold().copyWith(
                      fontSize: 13.sp,
                      color: colors.text.label,
                      height: 1.35,
                    ),
              ),
            ),
            if (trailingHint != null) ...[
              Gap(10.w),
              Text(
                trailingHint!,
                style: text.caption.copyWith(
                  fontSize: 12.sp,
                  color: colors.text.tertiary,
                ),
              ),
            ],
          ],
        ),
        MasrafyFieldHelper(helper),
        Gap(MasrafyFieldMetrics.labelGap),
        child,
      ],
    );
  }
}
