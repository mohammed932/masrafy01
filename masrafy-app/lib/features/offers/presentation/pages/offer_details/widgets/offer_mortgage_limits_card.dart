import 'package:flutter/material.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:gap/gap.dart';
import 'package:intl/intl.dart';

import 'package:app/core/theme/colors/masrafy_color_theme.dart';
import 'package:app/core/theme/masrafy_fresh.dart';
import 'package:app/core/theme/typography/masrafy_text_theme.dart';
import 'package:app/l10n/generated/app_localizations.dart';

import '../../../models/match_results_args.dart';

/// A mortgage offer's figures the way the client's mortgage calculator states
/// them (v37.10.1): the three limits a bank checks, each as a bar with the
/// bank's limit marked on it — the share of the unit's value it finances, this
/// loan's installment against the income, and every installment together —
/// then the unit's value, the most these numbers could borrow here, what this
/// offer finances, the income the bank counts, the installments already paid
/// and the income left each month.
///
/// Every figure is the offer's own, frozen when it was made; a figure the offer
/// does not carry (an offer made before it was recorded, a bank that states no
/// such limit) is left out rather than invented. [hasContent] says whether
/// anything is left to draw. Flow-local (Principle XXXII); UI-only.
class OfferMortgageLimitsCard extends StatelessWidget {
  const OfferMortgageLimitsCard({super.key, required this.offer});

  final MatchOffer offer;

  /// True when the offer carries at least one figure this card shows.
  static bool hasContent(MatchOffer offer) =>
      _limits(offer).isNotEmpty ||
      offer.assetPrice != null ||
      offer.maxLoan != null ||
      offer.existingSharePct != null ||
      offer.incomeLeft != null;

  /// The limits the offer can be measured against: a value and the bank's
  /// limit on it, both known.
  static List<_Limit> _limits(MatchOffer offer) => [
        if ((offer.financedSharePct, offer.ltvCeilingPct)
            case (final double value?, final double limit?))
          (kind: _LimitKind.financeToValue, value: value, limit: limit),
        if ((offer.installmentPct, offer.installmentCapPct)
            case (final double value?, final double limit?))
          (kind: _LimitKind.installmentToIncome, value: value, limit: limit),
        if ((offer.dbrPct, offer.dbrCapPct)
            case (final double value?, final double limit?))
          (kind: _LimitKind.allInstallments, value: value, limit: limit),
      ];

  @override
  Widget build(BuildContext context) {
    final colors = MasrafyColorTheme.of(context);
    final text = MasrafyTextTheme.of(context);
    final l = AppLocalizations.of(context);
    final grouped = NumberFormat.decimalPattern();
    String egp(num v) => l.results_amount_egp(grouped.format(v.round()));

    final limits = _limits(offer);
    // The same tolerance the client's calculator allows in its comparisons.
    final within = limits.every((x) => x.value <= x.limit + 1e-9);

    final rows = <({String label, String value})>[
      if (offer.assetPrice case final price?)
        (label: l.offer_mortgage_unit_value, value: egp(price)),
      if (offer.maxLoan case final most?)
        (label: l.offer_mortgage_highest_finance, value: egp(most)),
      (label: l.offer_mortgage_finance_used, value: egp(offer.offeredPrincipal)),
      // The income the two ratios are measured on — said out loud, because the
      // bank may count less than the customer typed (an I-Score haircut), and
      // without it the ratios and "income left" would not add up to their pay.
      if (offer.recognisedIncome case final income?)
        (label: l.offer_mortgage_income_counted, value: egp(income)),
      if (offer.existingSharePct case final share?)
        (label: l.offer_mortgage_installments_today, value: _pct(share)),
      if (offer.incomeLeft case final left?)
        (label: l.offer_mortgage_income_left, value: egp(left)),
    ];

    return Container(
      padding: EdgeInsetsDirectional.all(16.r),
      decoration: MasrafyFresh.card(colors, radius: 20.r),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          if (limits.isNotEmpty) ...[
            _Verdict(within: within),
            for (final limit in limits) ...[
              Gap(16.h),
              _LimitBar(
                label: switch (limit.kind) {
                  _LimitKind.financeToValue => l.offer_mortgage_finance_to_value,
                  _LimitKind.installmentToIncome =>
                    l.offer_mortgage_installment_to_income,
                  _LimitKind.allInstallments => l.offer_mortgage_all_installments,
                },
                value: limit.value,
                limit: limit.limit,
              ),
            ],
            Gap(16.h),
            Divider(height: 1, thickness: 1, color: colors.border.split),
          ],
          for (final (i, row) in rows.indexed) ...[
            if (i > 0) Divider(height: 1, thickness: 1, color: colors.border.split),
            Padding(
              padding: EdgeInsetsDirectional.symmetric(vertical: 12.h),
              child: Row(
                children: [
                  Expanded(
                    child: Text(
                      row.label,
                      style: text.body.copyWith(
                        fontSize: 14.sp,
                        color: colors.text.label,
                      ),
                    ),
                  ),
                  Gap(10.w),
                  Text(
                    row.value,
                    style: text.body.bold().copyWith(
                      fontSize: 14.sp,
                      color: colors.text.heading,
                      fontFeatures: const [FontFeature.tabularFigures()],
                    ),
                  ),
                ],
              ),
            ),
          ],
        ],
      ),
    );
  }
}

enum _LimitKind { financeToValue, installmentToIncome, allInstallments }

typedef _Limit = ({_LimitKind kind, double value, double limit});

/// One decimal, as the client's calculator prints a ratio: 21.04 → "21.0%".
String _pct(double v) => '${v.toStringAsFixed(1)}%';

/// "Within this bank's limits" in a green pill — or, should an offer ever sit
/// past one, the warning tone saying so.
class _Verdict extends StatelessWidget {
  const _Verdict({required this.within});

  final bool within;

  @override
  Widget build(BuildContext context) {
    final colors = MasrafyColorTheme.of(context);
    final text = MasrafyTextTheme.of(context);
    final l = AppLocalizations.of(context);
    final tone = within ? colors.success : colors.warning;
    return Align(
      alignment: AlignmentDirectional.centerStart,
      child: Container(
        padding: EdgeInsetsDirectional.fromSTEB(10.w, 6.h, 12.w, 6.h),
        decoration: BoxDecoration(
          color: tone.bg,
          borderRadius: BorderRadius.circular(999),
          border: Border.all(color: tone.border),
        ),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(
              within ? Icons.check_circle_rounded : Icons.error_outline_rounded,
              size: 16.r,
              color: tone.text,
            ),
            Gap(6.w),
            Flexible(
              child: Text(
                within
                    ? l.offer_mortgage_within_limits
                    : l.offer_mortgage_outside_limits,
                style: text.bodySmall.semiBold().copyWith(color: tone.text),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// A ratio against the bank's limit on it: the label and the figure, a track
/// from 0 to 100% filled to the figure with a mark at the limit, and "Limit
/// 80%" under it. The fill sweeps in on first draw (still under reduce-motion).
class _LimitBar extends StatelessWidget {
  const _LimitBar({
    required this.label,
    required this.value,
    required this.limit,
  });

  final String label;
  final double value;
  final double limit;

  @override
  Widget build(BuildContext context) {
    final colors = MasrafyColorTheme.of(context);
    final text = MasrafyTextTheme.of(context);
    final l = AppLocalizations.of(context);
    final reduce = MasrafyFresh.reduceMotion(context);
    final fill = (value / 100).clamp(0.0, 1.0);
    final mark = (limit / 100).clamp(0.0, 1.0);
    final over = value > limit + 1e-9;
    final limitLabel = l.offer_mortgage_limit(_trim(limit));

    return Semantics(
      label: '$label, ${_pct(value)}, $limitLabel',
      excludeSemantics: true,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              Expanded(
                child: Text(
                  label,
                  style: text.body.bold().copyWith(
                        fontSize: 14.sp,
                        color: colors.text.heading,
                      ),
                ),
              ),
              Gap(10.w),
              Text(
                _pct(value),
                style: text.body.extraBold().copyWith(
                      fontSize: 14.sp,
                      color: colors.text.heading,
                      fontFeatures: const [FontFeature.tabularFigures()],
                    ),
              ),
            ],
          ),
          Gap(8.h),
          SizedBox(
            height: 14.h,
            child: TweenAnimationBuilder<double>(
              tween: Tween<double>(begin: reduce ? 1 : 0, end: 1),
              duration: const Duration(milliseconds: 900),
              curve: MasrafyFresh.ease,
              builder: (_, t, __) => LayoutBuilder(
                builder: (_, c) {
                  final w = c.maxWidth;
                  final barH = 8.h;
                  final top = (14.h - barH) / 2;
                  return Stack(
                    children: [
                      PositionedDirectional(
                        start: 0,
                        end: 0,
                        top: top,
                        height: barH,
                        child: Container(
                          decoration: BoxDecoration(
                            color: colors.fill.secondary,
                            borderRadius: BorderRadius.circular(999),
                          ),
                        ),
                      ),
                      PositionedDirectional(
                        start: 0,
                        top: top,
                        height: barH,
                        // Never thinner than its own height, so a 1% share
                        // still reads as a dot rather than nothing.
                        width: (w * fill * t).clamp(barH, w),
                        child: Container(
                          decoration: BoxDecoration(
                            color: over
                                ? colors.warning.main
                                : colors.success.main,
                            borderRadius: BorderRadius.circular(999),
                          ),
                        ),
                      ),
                      PositionedDirectional(
                        start: (w * mark - 1).clamp(0.0, w - 2),
                        top: 0,
                        bottom: 0,
                        width: 2,
                        child: ColoredBox(color: colors.text.heading),
                      ),
                    ],
                  );
                },
              ),
            ),
          ),
          Gap(6.h),
          Text(
            limitLabel,
            style: text.bodySmall.copyWith(color: colors.text.secondary),
          ),
        ],
      ),
    );
  }
}

/// A limit as the bank states it: 80.0000 → "80", 42.5 → "42.5".
String _trim(double v) {
  final r = (v * 100).round() / 100;
  return r == r.truncateToDouble() ? r.truncate().toString() : '$r';
}
