part of '../offer_details.imports.dart';

/// The papers this offer's bank asks for.
///
/// Banks have always configured `requiredDocuments` per program, but the list
/// never reached the customer — it arrived in the apply response and stopped
/// there. Showing it here is the difference between "apply and find out" and
/// knowing what to bring.
///
/// Labels come from the operator-managed `required_document` registry so they
/// are bilingual and stay in step with the admin dashboard. If the registry is
/// unreachable (or DI is absent, e.g. a widget test pumping this page), each key
/// degrades to a readable form of itself rather than an empty card.
///
/// v37.6.0 — the bank's optional papers follow the required ones, each tagged
/// "Optional": the customer can send the application without them.
class OfferRequiredDocumentsCard extends StatelessWidget {
  const OfferRequiredDocumentsCard({
    super.key,
    required this.documentKeys,
    this.optionalKeys = const [],
  });

  final List<String> documentKeys;

  /// Shown after [documentKeys], tagged "Optional". A key in both is required.
  final List<String> optionalKeys;

  @override
  Widget build(BuildContext context) {
    final colors = MasrafyColorTheme.of(context);
    final text = MasrafyTextTheme.of(context);
    final l = AppLocalizations.of(context);
    final isArabic = l.localeName.startsWith('ar');
    final keys = [
      ...documentKeys,
      ...optionalKeys.where((k) => !documentKeys.contains(k)),
    ];
    final optional = keys.length - documentKeys.length;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text(
          (optional > 0
                  ? l.offer_docs_card_title
                  : l.match_preview_required_documents)
              .toUpperCase(),
          style: text.eyebrow.copyWith(color: colors.text.tertiary),
        ),
        Gap(10.h),
        Container(
          padding: EdgeInsetsDirectional.symmetric(horizontal: 14.w, vertical: 4.h),
          decoration: MasrafyFresh.card(colors, radius: 20.r),
          child: FutureBuilder<Map<String, String>>(
            future: _labels(isArabic: isArabic),
            builder: (context, snapshot) {
              final labels = snapshot.data ?? const <String, String>{};
              return Column(
                children: [
                  for (var i = 0; i < keys.length; i++)
                    Container(
                      padding: EdgeInsetsDirectional.symmetric(vertical: 10.h),
                      decoration: BoxDecoration(
                        border: i == keys.length - 1
                            ? null
                            : Border(
                                bottom: BorderSide(color: colors.border.split),
                              ),
                      ),
                      child: Row(
                        children: [
                          Container(
                            width: 36.r,
                            height: 36.r,
                            decoration: BoxDecoration(
                              color: MasrafyFresh.tint(colors.primary.main),
                              borderRadius: BorderRadius.circular(11.r),
                            ),
                            child: Icon(
                              Icons.description_outlined,
                              size: 18.r,
                              color: colors.primary.text,
                            ),
                          ),
                          Gap(12.w),
                          Expanded(
                            child: Text(
                              labels[keys[i]] ?? _humanize(keys[i]),
                              style: text.body.semiBold().copyWith(
                                    fontSize: 15.sp,
                                    color: colors.text.heading,
                                  ),
                            ),
                          ),
                          if (i >= keys.length - optional) ...[
                            Gap(8.w),
                            const MasrafyOptionalTag(),
                          ],
                        ],
                      ),
                    ),
                ],
              );
            },
          ),
        ),
      ],
    );
  }

  /// Registry lookup, guarded so this widget stays pumpable without DI.
  Future<Map<String, String>> _labels({required bool isArabic}) async {
    if (!getIt.isRegistered<PlatformEnumerationsUseCase>()) return const {};
    final res = await getIt<PlatformEnumerationsUseCase>()
        .byType(EnumerationTypes.requiredDocument);
    return res.fold(
      (_) => const <String, String>{},
      (list) => {
        for (final m in list) m.key: m.label(isArabic: isArabic),
      },
    );
  }

  /// `bank_statement` → `Bank statement`. Last-resort only.
  static String _humanize(String key) {
    if (key.isEmpty) return key;
    final spaced = key.replaceAll('_', ' ').toLowerCase();
    return spaced[0].toUpperCase() + spaced.substring(1);
  }
}
