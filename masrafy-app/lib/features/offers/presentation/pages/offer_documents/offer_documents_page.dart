part of 'offer_documents.imports.dart';

/// "Upload your documents" — the step between choosing an offer and sending the
/// application. Lists the papers the offer's bank asks for (the National ID is
/// already on the profile), uploads each against the application, and pops
/// `true` once every one is in so the offer screen sends the application
/// (select-offer). Popping without finishing returns `false` and sends nothing.
///
/// A collapsing gradient sliver hero over a rounded sheet (Principle XXXIII /
/// A35); the single route-level widget for this file (Principle XXXVI).
@RoutePage()
class OfferDocumentsPage extends StatelessWidget {
  const OfferDocumentsPage({
    super.key,
    required this.applicationId,
    required this.bankLabel,
    required this.requiredDocuments,
  });

  final String applicationId;

  /// How the offer screens name the bank — the masked "Partner bank A".
  final String bankLabel;

  /// `required_document` registry keys, as the bank program lists them.
  final List<String> requiredDocuments;

  @override
  Widget build(BuildContext context) {
    return BlocProvider<OfferDocumentsCubit>(
      create: (_) => getIt<OfferDocumentsCubit>()
        ..start(
          applicationId: applicationId,
          requiredDocuments: requiredDocuments,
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
                    minHeight: 180.h,
                  ),
                  collapsedHeight: topInset + kToolbarHeight + 14,
                ),
              ),
              SliverToBoxAdapter(
                child: Transform.translate(
                  offset: Offset(0, -28.h),
                  child: Container(
                    width: double.infinity,
                    decoration: BoxDecoration(
                      color: colors.bg.layout,
                      borderRadius: BorderRadiusDirectional.only(
                        topStart: Radius.circular(28.r),
                        topEnd: Radius.circular(28.r),
                      ),
                    ),
                    child: Padding(
                      padding: EdgeInsetsDirectional.fromSTEB(
                        24.w,
                        36.h,
                        24.w,
                        24.h,
                      ),
                      child: _DocumentsList(state: state, bankLabel: bankLabel),
                    ),
                  ),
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

/// Section heading, the progress bar and one row per document.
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
    final colors = MasrafyColorTheme.of(context);
    final text = MasrafyTextTheme.of(context);
    final l = AppLocalizations.of(context);
    final isArabic = l.localeName.startsWith('ar');

    var slot = 0;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        MasrafyStaggerIn(
          index: slot++,
          child: Text(
            l.offer_docs_section(bankLabel),
            style: text.heading5.semiBold().copyWith(color: colors.text.heading),
          ),
        ),
        Gap(10.h),
        MasrafyStaggerIn(
          index: slot++,
          child: _ProgressBar(state: state),
        ),
        Gap(20.h),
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
          Gap(12.h),
        ],
        for (final key in state.documentKeys) ...[
          MasrafyStaggerIn(
            index: slot++,
            child: _DocumentRow(
              label: state.labelOf(key, isArabic: isArabic),
              subtitle: switch (state.statusOf(key)) {
                OfferDocumentStatus.missing => l.offer_docs_tap_to_upload,
                OfferDocumentStatus.uploading => l.offer_docs_uploading,
                OfferDocumentStatus.uploaded => l.offer_docs_uploaded,
              },
              status: state.statusOf(key),
              onTap: state.statusOf(key) == OfferDocumentStatus.uploading
                  ? null
                  : () => _upload(context, key),
            ),
          ),
          Gap(12.h),
        ],
      ],
    );
  }
}

/// "2 of 3 uploaded" over a bar that eases to the new fill on every upload.
class _ProgressBar extends StatelessWidget {
  const _ProgressBar({required this.state});

  final OfferDocumentsState state;

  @override
  Widget build(BuildContext context) {
    final colors = MasrafyColorTheme.of(context);
    final text = MasrafyTextTheme.of(context);
    final l = AppLocalizations.of(context);

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        AnimatedSwitcher(
          duration: const Duration(milliseconds: 250),
          child: Text(
            l.offer_docs_progress(state.uploadedCount, state.total),
            key: ValueKey(state.uploadedCount),
            style: text.bodySmall.copyWith(color: colors.text.secondary),
          ),
        ),
        Gap(8.h),
        ClipRRect(
          borderRadius: BorderRadius.circular(8.r),
          child: TweenAnimationBuilder<double>(
            tween: Tween<double>(end: state.progress),
            duration: const Duration(milliseconds: 450),
            curve: Curves.easeOutCubic,
            builder: (context, value, _) => LinearProgressIndicator(
              value: value,
              minHeight: 6.h,
              backgroundColor: colors.fill.secondary,
              valueColor: AlwaysStoppedAnimation<Color>(
                value >= 1 ? colors.success.main : colors.primary.text,
              ),
            ),
          ),
        ),
      ],
    );
  }
}

/// One document: icon, name and where it stands. The frame, icon and subtitle
/// all animate between missing → uploading → uploaded.
class _DocumentRow extends StatelessWidget {
  const _DocumentRow({
    required this.label,
    required this.subtitle,
    required this.status,
    required this.onTap,
  });

  final String label;
  final String subtitle;
  final OfferDocumentStatus status;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final colors = MasrafyColorTheme.of(context);
    final text = MasrafyTextTheme.of(context);
    final done = status == OfferDocumentStatus.uploaded;
    final busy = status == OfferDocumentStatus.uploading;
    final accent = done ? colors.success : colors.primary;

    return Semantics(
      button: onTap != null,
      label: '$label, $subtitle',
      child: AnimatedContainer(
        duration: const Duration(milliseconds: 300),
        curve: Curves.easeOutCubic,
        decoration: BoxDecoration(
          color: done ? colors.success.bg : colors.bg.container,
          borderRadius: BorderRadius.circular(16.r),
          border: Border.all(
            color: done ? colors.success.border : colors.border.split,
          ),
        ),
        child: Material(
          type: MaterialType.transparency,
          child: InkWell(
            borderRadius: BorderRadius.circular(16.r),
            onTap: onTap,
            child: Padding(
              padding: EdgeInsetsDirectional.fromSTEB(14.w, 14.h, 14.w, 14.h),
              child: Row(
                children: [
                  AnimatedContainer(
                    duration: const Duration(milliseconds: 300),
                    width: 44.r,
                    height: 44.r,
                    decoration: BoxDecoration(
                      color: accent.bg,
                      borderRadius: BorderRadius.circular(12.r),
                    ),
                    alignment: Alignment.center,
                    child: AnimatedSwitcher(
                      duration: const Duration(milliseconds: 250),
                      transitionBuilder: (child, anim) => ScaleTransition(
                        scale: anim,
                        child: FadeTransition(opacity: anim, child: child),
                      ),
                      child: busy
                          ? SizedBox(
                              key: const ValueKey('busy'),
                              width: 20.r,
                              height: 20.r,
                              child: CircularProgressIndicator(
                                strokeWidth: 2.2,
                                color: accent.text,
                              ),
                            )
                          : Icon(
                              done
                                  ? Icons.check_rounded
                                  : Icons.upload_file_rounded,
                              key: ValueKey(done),
                              size: 22.r,
                              color: accent.text,
                            ),
                    ),
                  ),
                  Gap(12.w),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          label,
                          style: text.body.semiBold().copyWith(
                                color: colors.text.heading,
                              ),
                        ),
                        Gap(2.h),
                        AnimatedSwitcher(
                          duration: const Duration(milliseconds: 200),
                          child: Text(
                            subtitle,
                            key: ValueKey(subtitle),
                            style: text.bodySmall.copyWith(
                              color: done
                                  ? colors.success.main
                                  : colors.text.secondary,
                            ),
                          ),
                        ),
                      ],
                    ),
                  ),
                  if (onTap != null)
                    Icon(
                      Icons.chevron_right_rounded,
                      size: 22.r,
                      color: colors.icon.main,
                      textDirection: Directionality.of(context),
                    ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}

/// The send CTA, pinned under the list; a hint says why it is dimmed.
class _SubmitBar extends StatelessWidget {
  const _SubmitBar({required this.state});

  final OfferDocumentsState state;

  @override
  Widget build(BuildContext context) {
    final colors = MasrafyColorTheme.of(context);
    final text = MasrafyTextTheme.of(context);
    final l = AppLocalizations.of(context);

    return Padding(
      padding: EdgeInsetsDirectional.fromSTEB(24.w, 8.h, 24.w, 12.h),
      child: SafeArea(
        top: false,
        maintainBottomViewPadding: true,
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            AnimatedSize(
              duration: const Duration(milliseconds: 250),
              curve: Curves.easeOutCubic,
              child: state.canSubmit
                  ? const SizedBox(width: double.infinity)
                  : Padding(
                      padding: EdgeInsets.only(bottom: 8.h),
                      child: Text(
                        l.offer_docs_pending_hint,
                        textAlign: TextAlign.center,
                        style: text.bodySmall.copyWith(
                          color: colors.text.secondary,
                        ),
                      ),
                    ),
            ),
            MasrafyGradientButton(
              label: l.offer_docs_submit,
              onPressed: state.canSubmit
                  ? () => context.router.maybePop<bool>(true)
                  : null,
            ),
          ],
        ),
      ),
    );
  }
}
