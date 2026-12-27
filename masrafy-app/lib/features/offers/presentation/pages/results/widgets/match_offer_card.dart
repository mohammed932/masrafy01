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
/// the lines that say why the amount stopped where it did, and the View-offer
/// CTA. The top pick is the blue-tinted, lifted card
/// with the solid Bank-blue CTA; the rest are white glass cards with a quiet
/// outlined CTA. Flow-local (Principle XXXII); UI-only.
class MatchOfferCard extends StatelessWidget {
  const MatchOfferCard({
    super.key,
    required this.offer,
    required this.productLabel,
    required this.onViewOffer,
    this.financesUnit = false,
  });

  final MatchOffer offer;

  /// A mortgage offer (v37.10.0): the bank's financed share is a share of the
  /// unit's value, not of a car's price, and the captions say so.
  final bool financesUnit;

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
          // No max-borrow line: beside the offer the income ceiling read as a second, bigger
          // offer (and on a car loan it can never be taken). The offer page's headroom note
          // says it in words.
          //
          // A no-payslip offer's figures come from the unit, and nothing else on this card
          // says so.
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
          // Only when the amount really stopped there: with room left under the
          // ceiling (the customer asked for less), nothing capped it, whatever
          // the tightest ceiling was.
          if (!offer.hasUnusedHeadroom)
            if (_limitedByLabel(l, offer.bindingConstraint, financesUnit: financesUnit)
                case final String limit) ...[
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
  static String? _limitedByLabel(
    AppLocalizations l,
    String? constraint, {
    required bool financesUnit,
  }) =>
      switch (constraint) {
        'ltv_ceiling' =>
          financesUnit ? l.offer_limited_by_ltv_unit : l.offer_limited_by_ltv,
        'dbr_affordability' => l.offer_limited_by_dbr,
        // v37.10.0 — this loan's own installment limit (a mortgage's 40% of income).
        'installment_cap' => l.offer_limited_by_installment_cap,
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
