import 'package:flutter/material.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:gap/gap.dart';
import 'package:intl/intl.dart';

import 'package:app/core/theme/colors/masrafy_color_theme.dart';
import 'package:app/core/theme/masrafy_fresh.dart';
import 'package:app/core/widgets/buttons/masrafy_gradient_button.dart';
import 'package:app/core/widgets/buttons/masrafy_secondary_button.dart';
import 'package:app/core/widgets/buttons/masrafy_square_icon_button.dart';
import 'package:app/core/widgets/cards/masrafy_kpi_cell.dart';
import 'package:app/core/widgets/cards/masrafy_partner_bank_heading.dart';
import 'package:app/features/saved_offers/domain/entities/saved_offer_entity.dart';
import 'package:app/l10n/generated/app_localizations.dart';

/// A single saved-offer card (Fresh): the masked bank heading with the
/// loan type · term under it and a red "saved" heart (tap = unsave), the
/// Rate / Monthly / Total figures in three soft tiles, and a **View offer**
/// (primary) + **Remove** (quiet) pair. Flow-local (Principle XXXII); UI-only.
class SavedOfferCard extends StatelessWidget {
  const SavedOfferCard({
    super.key,
    required this.offer,
    required this.productLabel,
    required this.onView,
    required this.onRemove,
  });

  final SavedOfferEntity offer;

  /// Localized loan-type label, e.g. "Personal".
  final String productLabel;

  final VoidCallback onView;
  final VoidCallback onRemove;

  @override
  Widget build(BuildContext context) {
    final colors = MasrafyColorTheme.of(context);
    final l = AppLocalizations.of(context);
    // A masked bank leads, as on the results cards (see
    // MasrafyPartnerBankHeading). A saved offer has no results list behind it,
    // so it reads "Partner bank" with no letter.
    final subline = '$productLabel · ${l.results_months(offer.termMonths)}';

    return Container(
      width: double.infinity,
      padding: EdgeInsetsDirectional.all(18.r),
      decoration: MasrafyFresh.card(colors, radius: 24.r),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Expanded(
                child: MasrafyPartnerBankHeading(
                  label: MasrafyPartnerBankHeading.labelFor(l, -1),
                  subline: subline,
                ),
              ),
              Gap(12.w),
              MasrafySquareIconButton(
                icon: Icons.favorite_rounded,
                color: colors.error.main,
                tinted: true,
                semanticLabel: l.saved_offers_unsave,
                onTap: onRemove,
              ),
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
          Row(
            children: [
              Expanded(
                child: MasrafyGradientButton(
                  label: l.results_view_offer,
                  onPressed: onView,
                  height: 48,
                  fontSize: 15,
                  showChevron: false,
                ),
              ),
              Gap(10.w),
              MasrafySecondaryButton(
                label: l.saved_offers_remove,
                onPressed: onRemove,
              ),
            ],
          ),
        ],
      ),
    );
  }

  /// 9.5 → "9.5", 10.0 → "10".
  static String _trimRate(double rate) => rate == rate.truncateToDouble()
      ? rate.truncate().toString()
      : rate.toString();
}
