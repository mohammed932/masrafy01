import 'package:flutter/material.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:gap/gap.dart';
import 'package:intl/intl.dart';

import 'package:app/core/theme/colors/masrafy_color_theme.dart';
import 'package:app/core/theme/masrafy_fresh.dart';
import 'package:app/core/theme/typography/masrafy_text_theme.dart';
import 'package:app/core/widgets/buttons/masrafy_gradient_button.dart';
import 'package:app/core/widgets/cards/masrafy_kpi_cell.dart';
import 'package:app/core/widgets/cards/masrafy_partner_bank_heading.dart';
import 'package:app/core/widgets/common/masrafy_pressable.dart';
import 'package:app/l10n/generated/app_localizations.dart';

import '../../../models/match_results_args.dart';

/// A single match card in the offers list (Fresh). Leads with the masked BANK
/// and the loan type + term, then Rate / Monthly / Total in three soft cells,
/// the max-borrow band, the lines that say why the amount stopped where it
/// did, and the View-offer CTA. The top pick is the blue-tinted, lifted card
/// with the solid Bank-blue CTA; the rest are white glass cards with a quiet
/// outlined CTA. Flow-local (Principle XXXII); UI-only.
class MatchOfferCard extends StatelessWidget {
  const MatchOfferCard({
    super.key,
    required this.offer,
    required this.productLabel,
    required this.onViewOffer,
  });

  final MatchOffer offer;

  /// Localized loan-type label, e.g. "Mortgage".
  final String productLabel;

  final VoidCallback onViewOffer;

  @override
  Widget build(BuildContext context) {
    final colors = MasrafyColorTheme.of(context);
    final text = MasrafyTextTheme.of(context);
    final l = AppLocalizations.of(context);
    final topPick = offer.isTopPick;
    final grouped = NumberFormat.decimalPattern();
    final noteStyle = text.caption.copyWith(
      fontSize: 12.sp,
      color: colors.text.secondary,
    );

    // A MASKED bank leads (see MasrafyPartnerBankHeading): neither the bank nor
    // the program name — which often carries the bank's — is shown.
    final subline = '$productLabel · ${l.results_months(offer.termMonths)}';

    return Container(
      width: double.infinity,
      padding: EdgeInsetsDirectional.all(18.r),
      decoration: MasrafyFresh.card(colors, radius: 24.r, selected: topPick),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          MasrafyPartnerBankHeading(
            label: MasrafyPartnerBankHeading.labelFor(l, offer.rank),
            subline: subline,
            onTintedCard: topPick,
          ),
          Gap(16.h),
          Row(
            children: [
              Expanded(
                child: MasrafyKpiCell(
                  label: l.results_rate,
                  value: '${_trimRate(offer.ratePct)}%',
                  valueColor: colors.primary.text,
                  onTint: topPick,
                ),
              ),
              Gap(8.w),
              Expanded(
                child: MasrafyKpiCell(
                  label: l.results_monthly,
                  value: grouped.format(offer.monthly),
                  valueColor: colors.text.heading,
                  onTint: topPick,
                ),
              ),
              Gap(8.w),
              Expanded(
                child: MasrafyKpiCell(
                  label: l.results_total,
                  value: offer.totalLabel,
                  valueColor: colors.success.text,
                  onTint: topPick,
                ),
              ),
            ],
          ),
          if (offer.maxLoan != null) ...[
            Gap(8.h),
            _MaxBorrowBand(
              label: l.results_max_borrow,
              value: l.results_max_borrow_value(grouped.format(offer.maxLoan)),
              emphasised: offer.hasUnusedHeadroom,
            ),
          ],
          // A no-payslip offer's figures come from the unit, and nothing else on this card
          // says so — the max-borrow band above reads as "what your salary supports" to a
          // customer who never gave us one.
          if (offer.collateralCeiling != null) ...[
            Gap(8.h),
            Text(
              l.offer_collateral_ceiling(grouped.format(offer.collateralCeiling)),
              style: noteStyle,
            ),
          ],
          // What the customer puts in, and what stopped the amount going higher. Two lines
          // that answer the question a cut offer always raises — "why this much?" — which
          // the card could not answer at all before: on an auto loan the difference between
          // "borrow less" and "put more down" is the whole decision.
          if (offer.requiredDownPayment != null) ...[
            Gap(6.h),
            Text(
              l.offer_required_down_payment(
                grouped.format(offer.requiredDownPayment),
              ),
              style: noteStyle,
            ),
          ],
          if (_limitedByLabel(l, offer.bindingConstraint) case final String limit) ...[
            Gap(4.h),
            Text(limit, style: noteStyle),
          ],
          Gap(16.h),
          topPick
              ? MasrafyGradientButton(
                  label: l.results_view_offer,
                  onPressed: onViewOffer,
                  height: 48,
                  fontSize: 15,
                )
              : _ViewOfferButton(label: l.results_view_offer, onTap: onViewOffer),
        ],
      ),
    );
  }

  /// Why the amount stopped where it did, in the customer's words.
  ///
  /// Only the ceilings that CUT the amount get a line. `requested_amount` means nothing was
  /// cut, a term constraint already shows as the term, and an unknown code prints nothing —
  /// never the raw token, which is untranslated English to an Arabic-first reader.
  static String? _limitedByLabel(AppLocalizations l, String? constraint) => switch (constraint) {
        'ltv_ceiling' => l.offer_limited_by_ltv,
        'dbr_affordability' => l.offer_limited_by_dbr,
        'program_max' => l.offer_limited_by_program_max,
        'program_max_by_fact' => l.offer_limited_by_program_row,
        'collateral_ceiling' => l.offer_limited_by_collateral,
        // The one TERM constraint that does get a caption, and the exception is deliberate.
        // The others are self-evident from the term itself or from the customer's own age;
        // "this bank finances a car this old for a shorter time" is a fact about the CAR that
        // nothing else on the card mentions, and it is one the customer can act on — a newer
        // car, or a bigger deposit where the bank's table keys on that too.
        'vehicle_tenor_cap' => l.offer_limited_by_vehicle,
        _ => null,
      };

  /// 9.5 → "9.5", 10.0 → "10".
  static String _trimRate(double rate) =>
      rate == rate.truncateToDouble() ? rate.truncate().toString() : rate.toString();
}

/// Full-width affordability line under the KPI row: the ceiling this salary
/// supports at this program. Deliberately its own band rather than a fourth KPI
/// cell — the number runs to seven digits and would be unreadable at cell width.
/// Tinted when the customer asked for less than they qualify for, which is the
/// one case nothing else on the card reveals.
class _MaxBorrowBand extends StatelessWidget {
  const _MaxBorrowBand({
    required this.label,
    required this.value,
    required this.emphasised,
  });

  final String label;
  final String value;
  final bool emphasised;

  @override
  Widget build(BuildContext context) {
    final colors = MasrafyColorTheme.of(context);
    final text = MasrafyTextTheme.of(context);
    final accent = emphasised ? colors.success.text : colors.text.heading;

    return Container(
      width: double.infinity,
      padding: EdgeInsetsDirectional.symmetric(horizontal: 12.w, vertical: 10.h),
      decoration: BoxDecoration(
        color: emphasised
            ? MasrafyFresh.tint(colors.success.main, alpha: 0.1)
            : colors.fill.quaternary,
        borderRadius: BorderRadius.circular(MasrafyFresh.radiusIcon),
      ),
      child: Row(
        children: [
          Expanded(
            child: Text(
              label,
              style: text.caption.copyWith(
                color: colors.text.secondary,
                fontSize: 12.sp,
              ),
            ),
          ),
          Gap(8.w),
          Text(
            value,
            style: text.bodySmall.extraBold().copyWith(color: accent),
          ),
        ],
      ),
    );
  }
}

/// The quiet CTA of a card that is not the top pick: a white plate with a
/// blue edge and a blue label.
class _ViewOfferButton extends StatelessWidget {
  const _ViewOfferButton({required this.label, required this.onTap});

  final String label;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final colors = MasrafyColorTheme.of(context);
    final text = MasrafyTextTheme.of(context);
    return MasrafyPressable(
      onTap: onTap,
      semanticLabel: label,
      child: Container(
        width: double.infinity,
        height: 48.h,
        alignment: Alignment.center,
        decoration: BoxDecoration(
          color: colors.bg.container,
          borderRadius: BorderRadius.circular(15.r),
          border: Border.all(color: colors.primary.border),
        ),
        child: Text(
          label,
          style: text.body.bold().copyWith(
                fontSize: 15.sp,
                color: colors.primary.text,
              ),
        ),
      ),
    );
  }
}
