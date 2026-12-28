part of 'offer_documents.imports.dart';

/// "Upload your documents" — the step between choosing an offer and sending the
/// application. Lists the papers the offer's bank asks for (the National ID is
/// already on the profile), uploads each against the application, and pops
/// `true` once every one is in so the offer screen sends the application
/// (select-offer). Popping without finishing returns `false` and sends nothing.
///
/// Fresh: the collapsing flat header (Principle XXXIII / A35), a card naming
/// the bank with an "n of N" count and a green bar that fills on every upload,
/// one row per paper (done rows turn green; pending ones carry a camera
/// button), and the send CTA pinned under them with how many are left. The
/// single route-level widget for this file (Principle XXXVI).
@RoutePage()
class OfferDocumentsPage extends StatelessWidget {
  const OfferDocumentsPage({
    super.key,
    required this.applicationId,
    required this.bankLabel,
    required this.requiredDocuments,
    this.optionalDocuments = const [],
  });

  final String applicationId;

  /// How the offer screens name the bank — the masked "Partner bank A".
  final String bankLabel;

  /// `required_document` registry keys, as the bank program lists them.
  final List<String> requiredDocuments;

  /// The keys the bank marked optional — shown, never waited for.
  final List<String> optionalDocuments;

  @override
  Widget build(BuildContext context) {
    return BlocProvider<OfferDocumentsCubit>(
      create: (_) => getIt<OfferDocumentsCubit>()
        ..start(
          applicationId: applicationId,
          requiredDocuments: requiredDocuments,
          optionalDocuments: optionalDocuments,
        ),
      child: _OfferDocumentsView(bankLabel: bankLabel),
    );
  }
}

class _OfferDocumentsView extends StatelessWidget {
  const _OfferDocumentsView({required this.bankLabel});

  final String bankLabel;

  String _errorText(AppLocalizations l, Failure f) => switch (f.code) {
        'IMAGE_TOO_LARGE' => l.error_image_too_large,
        _ => l.apply_docs_upload_error,
      };

  @override
  Widget build(BuildContext context) {
    final colors = MasrafyColorTheme.of(context);
    final l = AppLocalizations.of(context);
    final topInset = MediaQuery.of(context).viewPadding.top;
    final title = l.offer_docs_title;
    final subtitle = l.offer_docs_subtitle;

    return BlocConsumer<OfferDocumentsCubit, OfferDocumentsState>(
      listenWhen: (p, c) => p.errorSeq != c.errorSeq && c.error != null,
      listener: (ctx, state) =>
          MasrafyToast.error(ctx, _errorText(l, state.error!)),
      builder: (ctx, state) {
        return Scaffold(
          backgroundColor: colors.bg.layout,
          body: CustomScrollView(
            physics: const BouncingScrollPhysics(
              parent: AlwaysScrollableScrollPhysics(),
            ),
            slivers: [
              SliverPersistentHeader(
                pinned: true,
                delegate: MasrafySliverGradientHeaderDelegate(
                  title: title,
                  subtitle: subtitle,
                  onBack: () => ctx.router.maybePop<bool>(false),
                  expandedHeight: MasrafyGradientHeader.expandedHeightFor(
                    ctx,
                    title: title,
                    subtitle: subtitle,
                    hasBack: true,
                  ),
                  collapsedHeight: topInset + kToolbarHeight + 14,
                ),
              ),
              SliverPadding(
                padding: EdgeInsetsDirectional.fromSTEB(
                  MasrafyFresh.screenEdge,
                  6.h,
                  MasrafyFresh.screenEdge,
                  24.h,
                ),
                sliver: SliverToBoxAdapter(
                  child: _DocumentsList(state: state, bankLabel: bankLabel),
                ),
              ),
            ],
          ),
          bottomNavigationBar: _SubmitBar(state: state),
        );
      },
    );
  }
}

/// The bank card, then one row per document.
class _DocumentsList extends StatelessWidget {
  const _DocumentsList({required this.state, required this.bankLabel});

  final OfferDocumentsState state;
  final String bankLabel;

  Future<void> _upload(BuildContext context, String key) async {
    final l = AppLocalizations.of(context);
    final cubit = context.read<OfferDocumentsCubit>();
    final source = await MasrafyPhotoSourceSheet.show(
      context,
      title: l.offer_docs_source_title,
      cameraLabel: l.photo_source_camera,
      galleryLabel: l.photo_source_gallery,
    );
    if (source == null) return;
    await cubit.pickAndUpload(key, source);
  }

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final isArabic = l.localeName.startsWith('ar');

    var slot = 0;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        MasrafyStaggerIn(
          index: slot++,
          child: _BankProgressCard(state: state, bankLabel: bankLabel),
        ),
        Gap(14.h),
        if (state.asksNationalId) ...[
          MasrafyStaggerIn(
            index: slot++,
            child: _DocumentRow(
              label: l.signup_national_id_label,
              subtitle: l.offer_docs_national_id_on_file,
              status: OfferDocumentStatus.uploaded,
              onTap: null,
            ),
          ),
          Gap(10.h),
        ],
        for (final key in state.documentKeys) ...[
          MasrafyStaggerIn(
            index: slot++,
            child: _DocumentRow(
              label: state.labelOf(key, isArabic: isArabic),
              optional: state.isOptional(key),
              subtitle: switch (state.statusOf(key)) {
                OfferDocumentStatus.missing => l.offer_docs_take_photo,
                OfferDocumentStatus.uploading => l.offer_docs_uploading,
                OfferDocumentStatus.uploaded => l.offer_docs_uploaded,
                OfferDocumentStatus.failed => l.offer_docs_failed,
              },
              status: state.statusOf(key),
              onTap: state.statusOf(key) == OfferDocumentStatus.uploading
                  ? null
                  : () => _upload(context, key),
            ),
          ),
          Gap(10.h),
        ],
      ],
    );
  }
}

/// "DOCUMENTS FOR / Partner bank A · 1 of 4" over a green bar that eases to
/// the new fill on every upload. The National ID, already on the profile,
/// counts as one of them — it is one of the papers the bank gets.
class _BankProgressCard extends StatelessWidget {
  const _BankProgressCard({required this.state, required this.bankLabel});

  final OfferDocumentsState state;
  final String bankLabel;

  @override
  Widget build(BuildContext context) {
    final colors = MasrafyColorTheme.of(context);
    final text = MasrafyTextTheme.of(context);
    final l = AppLocalizations.of(context);
    final onFile = state.asksNationalId ? 1 : 0;
    final done = state.uploadedCount + onFile;
    final total = state.total + onFile;
    final progress = total == 0 ? 1.0 : done / total;

    return Container(
      padding: EdgeInsetsDirectional.fromSTEB(16.w, 16.h, 16.w, 16.h),
      decoration: MasrafyFresh.card(colors),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              Container(
                width: 40.r,
                height: 40.r,
                decoration: BoxDecoration(
                  color: MasrafyFresh.tint(colors.primary.main, alpha: 0.14),
                  borderRadius: BorderRadius.circular(12.r),
                ),
                child: Icon(
                  Icons.account_balance_outlined,
                  size: 20.r,
                  color: colors.primary.text,
                ),
              ),
              Gap(12.w),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      l.offer_docs_for.toUpperCase(),
                      style: text.eyebrow.copyWith(
                        fontSize: 11.sp,
                        color: colors.text.tertiary,
                      ),
                    ),
                    Gap(2.h),
                    Text(
                      bankLabel,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: text.bodyLarge.extraBold().copyWith(
                            color: colors.text.heading,
                          ),
                    ),
                  ],
                ),
              ),
              Gap(8.w),
              AnimatedSwitcher(
                duration: MasrafyFresh.medium,
                transitionBuilder: (child, a) => FadeTransition(
                  opacity: a,
                  child: ScaleTransition(scale: a, child: child),
                ),
                child: Text(
                  l.offer_docs_count(done, total),
                  key: ValueKey(done),
                  style: text.bodySmall.extraBold().copyWith(
                        fontSize: 13.sp,
                        color: colors.text.heading,
                      ),
                ),
              ),
            ],
          ),
          Gap(14.h),
          ClipRRect(
            borderRadius: BorderRadius.circular(999),
            child: TweenAnimationBuilder<double>(
              tween: Tween<double>(end: progress),
              duration: MasrafyFresh.slow,
              curve: Curves.easeOutCubic,
              builder: (context, value, _) => LinearProgressIndicator(
                value: value,
                minHeight: 6.h,
                backgroundColor: colors.fill.secondary,
                valueColor: AlwaysStoppedAnimation<Color>(colors.success.main),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

/// One document: a tile, its name and where it stands. A done row turns
/// green with a check; a pending one carries a camera button. The plate, the
/// tile and the line under the name all animate between missing → uploading
/// → uploaded.
class _DocumentRow extends StatelessWidget {
  const _DocumentRow({
    required this.label,
    required this.subtitle,
    required this.status,
    required this.onTap,
    this.optional = false,
  });

  final String label;
  final String subtitle;
  final OfferDocumentStatus status;
  final VoidCallback? onTap;

  /// The bank takes it but does not insist: tagged "Optional", never counted
  /// as left to upload.
  final bool optional;

  @override
  Widget build(BuildContext context) {
    final colors = MasrafyColorTheme.of(context);
    final text = MasrafyTextTheme.of(context);
    final done = status == OfferDocumentStatus.uploaded;
    final busy = status == OfferDocumentStatus.uploading;
    final failed = status == OfferDocumentStatus.failed;

    final row = AnimatedContainer(
      duration: MasrafyFresh.medium,
      curve: MasrafyFresh.ease,
      padding: EdgeInsetsDirectional.fromSTEB(14.w, 14.h, 14.w, 14.h),
      decoration: MasrafyFresh.card(
        colors,
        radius: 20.r,
        color: done ? colors.success.bg : colors.bg.container,
        borderColor: done
            ? colors.success.border
            : failed
                ? colors.error.border
                : colors.border.main,
      ),
      child: Row(
        children: [
          AnimatedContainer(
            duration: MasrafyFresh.medium,
            width: 44.r,
            height: 44.r,
            decoration: BoxDecoration(
              color: MasrafyFresh.tint(
                done
                    ? colors.success.main
                    : failed
                        ? colors.error.main
                        : colors.primary.main,
                alpha: done ? 0.16 : 0.12,
              ),
              borderRadius: BorderRadius.circular(MasrafyFresh.radiusIcon),
            ),
            alignment: Alignment.center,
            child: AnimatedSwitcher(
              duration: MasrafyFresh.medium,
              transitionBuilder: (child, anim) => ScaleTransition(
                scale: CurvedAnimation(
                  parent: anim,
                  curve: MasrafyFresh.emphasized,
                ),
                child: FadeTransition(opacity: anim, child: child),
              ),
              child: busy
                  ? SizedBox(
                      key: const ValueKey('busy'),
                      width: 20.r,
                      height: 20.r,
                      child: CircularProgressIndicator(
                        strokeWidth: 2.2,
                        color: colors.primary.text,
                      ),
                    )
                  : Icon(
                      done
                          ? Icons.check_rounded
                          : failed
                              ? Icons.error_outline_rounded
                              : Icons.description_outlined,
                      key: ValueKey(status),
                      size: 22.r,
                      color: done
                          ? colors.success.text
                          : failed
                              ? colors.error.text
                              : colors.primary.text,
                    ),
            ),
          ),
          Gap(14.w),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Wrap(
                  crossAxisAlignment: WrapCrossAlignment.center,
                  spacing: 8.w,
                  runSpacing: 4.h,
                  children: [
                    Text(
                      label,
                      style: text.bodyLarge.bold().copyWith(
                            color: colors.text.heading,
                          ),
                    ),
                    if (optional) const MasrafyOptionalTag(),
                  ],
                ),
                Gap(2.h),
                AnimatedSwitcher(
                  duration: MasrafyFresh.fast,
                  child: Text(
                    subtitle,
                    key: ValueKey(subtitle),
                    style: text.bodySmall.copyWith(
                      fontSize: 13.sp,
                      fontWeight: done || failed ? FontWeight.w600 : null,
                      color: done
                          ? colors.success.text
                          : failed
                              ? colors.error.text
                              : colors.text.secondary,
                    ),
                  ),
                ),
              ],
            ),
          ),
          if (onTap != null && !done) ...[
            Gap(8.w),
            Container(
              width: 44.r,
              height: 44.r,
              decoration: BoxDecoration(
                color: colors.primary.bg,
                borderRadius: BorderRadius.circular(MasrafyFresh.radiusIcon),
                border: Border.all(color: colors.primary.border),
              ),
              child: Icon(
                Icons.photo_camera_outlined,
                size: 20.r,
                color: colors.primary.text,
              ),
            ),
          ],
        ],
      ),
    );

    final l = AppLocalizations.of(context);
    final spoken = optional
        ? '$label, ${l.offer_docs_optional}, $subtitle'
        : '$label, $subtitle';
    return onTap == null
        ? Semantics(label: spoken, excludeSemantics: true, child: row)
        : MasrafyPressable(
            onTap: onTap,
            scale: 0.98,
            semanticLabel: spoken,
            child: row,
          );
  }
}

/// The send CTA, pinned under the list, with how many papers are still to come
/// and the contact consent it waits on.
class _SubmitBar extends StatelessWidget {
  const _SubmitBar({required this.state});

  final OfferDocumentsState state;

  @override
  Widget build(BuildContext context) {
    final colors = MasrafyColorTheme.of(context);
    final text = MasrafyTextTheme.of(context);
    final l = AppLocalizations.of(context);
    final left = state.total - state.uploadedCount;
    // Required ones all in, an optional one still not: say the application can
    // go, without claiming "everything" is in.
    final optionalPending = state.optionalKeys
        .any((k) => state.statusOf(k) != OfferDocumentStatus.uploaded);

    return Padding(
      padding: EdgeInsetsDirectional.fromSTEB(
        MasrafyFresh.screenEdge,
        8.h,
        MasrafyFresh.screenEdge,
        12.h,
      ),
      child: SafeArea(
        top: false,
        maintainBottomViewPadding: true,
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            AnimatedSwitcher(
              duration: MasrafyFresh.medium,
              child: Padding(
                key: ValueKey(left),
                padding: EdgeInsets.only(bottom: 10.h),
                child: Text(
                  left <= 0 && optionalPending
                      ? l.offer_docs_required_in
                      : l.offer_docs_left(left < 0 ? 0 : left),
                  textAlign: TextAlign.center,
                  style: text.bodySmall.copyWith(
                    fontSize: 13.sp,
                    color: left <= 0 ? colors.success.text : colors.text.secondary,
                  ),
                ),
              ),
            ),
            // v37.14.0 — required: the application is a lead the bank and
            // Masrafy will call about, so Send waits on the tick as it waits
            // on the documents.
            MasrafyCheckboxTile(
              label: l.offer_contact_consent,
              value: state.contactConsent,
              showDivider: false,
              onChanged: context.read<OfferDocumentsCubit>().setContactConsent,
            ),
            Gap(6.h),
            MasrafyGradientButton(
              label: l.offer_docs_submit,
              onPressed: state.canSend
                  ? () => context.router.maybePop<bool>(true)
                  : null,
            ),
          ],
        ),
      ),
    );
  }
}
