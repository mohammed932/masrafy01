import 'package:flutter/material.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:gap/gap.dart';
import 'package:intl/intl.dart';

import 'package:app/core/theme/colors/masrafy_color_theme.dart';
import 'package:app/core/theme/masrafy_fresh.dart';
import 'package:app/core/theme/typography/masrafy_text_theme.dart';
import 'package:app/core/widgets/cards/masrafy_kpi_cell.dart';
import 'package:app/core/widgets/cards/masrafy_partner_bank_heading.dart';
import 'package:app/core/widgets/common/masrafy_pressable.dart';
import 'package:app/features/offers/presentation/models/match_results_args.dart';
import 'package:app/l10n/generated/app_localizations.dart';

import '../../../models/previous_applications_args.dart';

/// A single past-application card on the "Applications" screen (Fresh).
/// Mirrors the live-offers `MatchOfferCard` — a masked "Partner
/// bank" heading, "{type} · {n} months" subtitle, a Rate / Monthly / Total KPI row
/// and an outlined "View offer" CTA — plus a status pill (Applied / Approved /
/// Rejected) where the results list has none. Flow-local (Principle XXXII);
/// UI-only.
class PastApplicationCard extends StatelessWidget {
  const PastApplicationCard({
    super.key,
    required this.application,
    required this.onViewOffer,
  });

  final PastApplication application;
  final VoidCallback onViewOffer;

  @override
  Widget build(BuildContext context) {
    final colors = MasrafyColorTheme.of(context);
    final l = AppLocalizations.of(context);
    final offer = application.offer;
    final productLabel = loanTypeLabel(l, application.loanTypeKey);
    // A masked bank leads, as on every offer screen (see
    // MasrafyPartnerBankHeading) — neither the bank nor its program name, which
    // often carries the bank's. No results list behind it, so no letter.
    final subline = '$productLabel · ${l.results_months(offer.termMonths)}';

    return Container(
      width: double.infinity,
      padding: EdgeInsetsDirectional.all(18.r),
      decoration: MasrafyFresh.card(colors, radius: 24.r),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(
                child: MasrafyPartnerBankHeading(
                  label: MasrafyPartnerBankHeading.labelFor(l, -1),
                  subline: subline,
                ),
              ),
              Gap(8.w),
              _StatusPill(status: application.status),
            ],
          ),
          Gap(16.h),
          Row(
            children: [
              Expanded(
                child: MasrafyKpiCell(
                  label: l.results_rate,
                  value: '${_trimRate(offer.ratePct)}%',
                  valueColor: colors.primary.text,
                ),
              ),
              Gap(8.w),
              Expanded(
                child: MasrafyKpiCell(
                  label: l.results_monthly,
                  value: NumberFormat.decimalPattern().format(offer.monthly),
                  valueColor: colors.text.heading,
                ),
              ),
              Gap(8.w),
              Expanded(
                child: MasrafyKpiCell(
                  label: l.results_total,
                  value: offer.totalLabel,
                  valueColor: colors.success.text,
                ),
              ),
            ],
          ),
          Gap(16.h),
          _ViewOfferButton(label: l.results_view_offer, onTap: onViewOffer),
        ],
      ),
    );
  }

  /// 9.5 → "9.5", 10.0 → "10".
  static String _trimRate(double rate) => rate == rate.truncateToDouble()
      ? rate.truncate().toString()
      : rate.toString();
}

/// Decision pill — colour resolved from [PastApplicationStatus] (Figma
/// `4088:339` Applied / `4088:366` Approved / `4088:393` Rejected).
class _StatusPill extends StatelessWidget {
  const _StatusPill({required this.status});

  final PastApplicationStatus status;

  @override
  Widget build(BuildContext context) {
    final colors = MasrafyColorTheme.of(context);
    final text = MasrafyTextTheme.of(context);

    final l = AppLocalizations.of(context);
    final (tone, label) = switch (status) {
      PastApplicationStatus.applied => (
          colors.warning,
          l.previous_applications_status_applied,
        ),
      PastApplicationStatus.approved => (
          colors.success,
          l.previous_applications_status_approved,
        ),
      PastApplicationStatus.rejected => (
          colors.error,
          l.previous_applications_status_rejected,
        ),
    };

    return Container(
      padding: EdgeInsetsDirectional.symmetric(horizontal: 12.w, vertical: 6.h),
      decoration: BoxDecoration(
        color: MasrafyFresh.tint(tone.main, alpha: 0.14),
        borderRadius: BorderRadius.circular(999),
      ),
      child: Text(
        label,
        style: text.caption.extraBold().copyWith(
              color: tone.text,
              fontSize: 12.sp,
            ),
      ),
    );
  }
}

/// The card's quiet "View offer" CTA: a white plate with a blue edge and a
/// blue label, as on the results list.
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
