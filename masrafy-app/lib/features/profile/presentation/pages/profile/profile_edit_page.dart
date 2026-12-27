part of 'profile.imports.dart';

/// Edit profile (Fresh) — ONE screen for everything the customer may change:
/// the photo (on the blue hero card), first + last name, email, and the two
/// National-ID sides; birthday and phone are shown locked. One "Save changes"
/// in a bar pinned to the bottom saves the names + email; the photo and each
/// ID side upload the moment they are picked. Saving pops the merged
/// [ProfileData] back to Profile. Single route-level widget (Principle XXXVI);
/// seeded once from the route's [initial].
@RoutePage()
class ProfileEditPage extends StatelessWidget {
  const ProfileEditPage({super.key, required this.initial});

  final ProfileData initial;

  @override
  Widget build(BuildContext context) {
    return BlocProvider<ProfileEditCubit>(
      create: (_) => getIt<ProfileEditCubit>()
        ..seed(initial)
        ..loadDocumentsStatus(),
      child: _ProfileEditView(initial: initial),
    );
  }
}

class _ProfileEditView extends StatefulWidget {
  const _ProfileEditView({required this.initial});

  final ProfileData initial;

  @override
  State<_ProfileEditView> createState() => _ProfileEditViewState();
}

class _ProfileEditViewState extends State<_ProfileEditView> {
  late final TextEditingController _firstName;
  late final TextEditingController _lastName;
  late final TextEditingController _email;

  @override
  void initState() {
    super.initState();
    final s = context.read<ProfileEditCubit>().state;
    _firstName = TextEditingController(text: s.firstName);
    _lastName = TextEditingController(text: s.lastName);
    _email = TextEditingController(text: s.email);
  }

  @override
  void dispose() {
    _firstName.dispose();
    _lastName.dispose();
    _email.dispose();
    super.dispose();
  }

  Future<void> _pickPhoto(BuildContext context, ProfileEditCubit cubit) async {
    final l = AppLocalizations.of(context);
    final source = await MasrafyPhotoSourceSheet.show(
      context,
      title: l.photo_source_title,
      cameraLabel: l.photo_source_camera,
      galleryLabel: l.photo_source_gallery,
    );
    if (source == null) return;
    await cubit.pickAndUploadPhoto(source);
  }

  /// Navigation stays on the screen (Principle XXXI): the page opens the framed
  /// camera, the cubit only uploads what comes back.
  Future<void> _captureAndUploadId(
    BuildContext context,
    ProfileEditCubit cubit, {
    required bool front,
  }) async {
    final image = await captureNationalId(context, front: front);
    if (image == null) return;
    await cubit.uploadNationalId(front: front, image: image);
  }

  /// The line in an empty ID frame — what the app actually knows. "Checking"
  /// and "couldn't check" matter: a side must never read as missing off a
  /// status request that has not answered.
  String _idStatus(
    AppLocalizations l,
    ProfileEditState state, {
    required bool uploading,
    required bool uploaded,
  }) {
    if (uploading) return l.profile_id_uploading;
    if (uploaded) return l.profile_id_uploaded;
    return switch (state.docsStatus) {
      RequestState.initial || RequestState.loading => l.profile_id_checking,
      RequestState.error => l.profile_id_check_failed,
      RequestState.loaded => l.profile_id_tap_to_upload,
    };
  }

  /// Maps a save [Failure] code to a localized message (Principle III — never
  /// show a raw backend string).
  String _saveError(AppLocalizations l, Failure f) {
    switch (f.code) {
      case 'CUSTOMER_EMAIL_ALREADY_REGISTERED':
        return l.profile_email_taken;
      case 'PROFILE_FIELD_IMMUTABLE':
        return l.auth_profile_field_immutable;
      case 'AGE_INVALID':
        return l.auth_age_invalid;
      case 'NETWORK_UNREACHABLE':
        return l.error_network;
      default:
        return l.profile_save_failed;
    }
  }

  /// Upload errors: offline and over-budget images are told apart from the
  /// generic per-asset fallback (both are actionable; "try again" is not).
  String _uploadError(AppLocalizations l, Failure f, String fallback) =>
      switch (f.code) {
        'NETWORK_UNREACHABLE' => l.error_network,
        'IMAGE_TOO_LARGE' => l.error_image_too_large,
        _ => fallback,
      };

  @override
  Widget build(BuildContext context) {
    final colors = MasrafyColorTheme.of(context);
    final l = AppLocalizations.of(context);

    return BlocConsumer<ProfileEditCubit, ProfileEditState>(
      listenWhen: (p, c) =>
          (p.photoError != c.photoError && c.photoError != null) ||
          (p.docError != c.docError && c.docError != null) ||
          (p.saveError != c.saveError && c.saveError != null) ||
          (!p.saved && c.saved),
      listener: (ctx, state) {
        if (state.photoError != null) {
          MasrafyToast.error(
            ctx,
            _uploadError(l, state.photoError!, l.profile_photo_upload_failed),
          );
        } else if (state.docError != null) {
          MasrafyToast.error(
            ctx,
            _uploadError(l, state.docError!, l.profile_id_upload_failed),
          );
        } else if (state.saveError != null) {
          MasrafyToast.error(ctx, _saveError(l, state.saveError!));
        } else if (state.saved) {
          MasrafyToast.success(ctx, l.profile_save_success);
          ctx.router.maybePop(state.applyTo(widget.initial));
        }
      },
      builder: (ctx, state) {
        final cubit = ctx.read<ProfileEditCubit>();
        final bottomInset = MediaQuery.viewPaddingOf(ctx).bottom;

        return Scaffold(
          backgroundColor: colors.bg.layout,
          // The CTA bar: Mist plate, hairline on top, the one action pinned
          // under the form. An open keyboard covers it rather than riding up
          // over the field being typed into.
          bottomNavigationBar: DecoratedBox(
            decoration: BoxDecoration(
              color: colors.bg.layout,
              border: Border(top: BorderSide(color: colors.border.main)),
            ),
            child: Padding(
              padding: EdgeInsetsDirectional.fromSTEB(
                MasrafyFresh.screenEdge,
                16.h,
                MasrafyFresh.screenEdge,
                bottomInset > 0 ? bottomInset + 4.h : 24.h,
              ),
              child: MasrafyGradientButton(
                label: l.profile_save_changes,
                showChevron: false,
                isLoading: state.saving,
                onPressed: state.canSave ? cubit.save : null,
              ),
            ),
          ),
          body: SafeArea(
            bottom: false,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                MasrafyBackTitleHeader(
                  title: l.profile_edit_title,
                  onBack: () => ctx.router.maybePop(),
                ),
                Expanded(
                  child: SingleChildScrollView(
                    physics: const BouncingScrollPhysics(
                      parent: AlwaysScrollableScrollPhysics(),
                    ),
                    keyboardDismissBehavior:
                        ScrollViewKeyboardDismissBehavior.onDrag,
                    padding: EdgeInsetsDirectional.fromSTEB(
                      MasrafyFresh.screenEdge,
                      6.h,
                      MasrafyFresh.screenEdge,
                      24.h,
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        MasrafyStaggerIn(
                          index: 0,
                          child: _HeroCard(
                            state: state,
                            onPhoto: () => _pickPhoto(ctx, cubit),
                          ),
                        ),
                        Gap(16.h),
                        MasrafyStaggerIn(
                          index: 1,
                          child: _personal(ctx, l, state, cubit),
                        ),
                        Gap(16.h),
                        MasrafyStaggerIn(
                          index: 2,
                          child: _contact(l, state, cubit),
                        ),
                        Gap(16.h),
                        MasrafyStaggerIn(
                          index: 3,
                          child: _nationalId(ctx, l, state, cubit),
                        ),
                      ],
                    ),
                  ),
                ),
              ],
            ),
          ),
        );
      },
    );
  }

  /// First + last name side by side, the locked birthday under them.
  Widget _personal(
    BuildContext ctx,
    AppLocalizations l,
    ProfileEditState state,
    ProfileEditCubit cubit,
  ) {
    final colors = MasrafyColorTheme.of(ctx);
    final locale = Localizations.localeOf(ctx).toString();
    final birthday = state.birthday;
    return ProfileFormSection(
      title: l.profile_section_personal,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          IntrinsicHeight(
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Expanded(
                  child: ProfileInlineField(
                    label: l.profile_first_name,
                    controller: _firstName,
                    textInputAction: TextInputAction.next,
                    textCapitalization: TextCapitalization.words,
                    autofillHints: const [AutofillHints.givenName],
                    onChanged: (v) =>
                        cubit.updateField(ProfileEditField.firstName, v),
                  ),
                ),
                VerticalDivider(
                  width: 1,
                  thickness: 1,
                  color: colors.border.split,
                ),
                Expanded(
                  child: ProfileInlineField(
                    label: l.profile_last_name,
                    controller: _lastName,
                    textInputAction: TextInputAction.next,
                    textCapitalization: TextCapitalization.words,
                    autofillHints: const [AutofillHints.familyName],
                    onChanged: (v) =>
                        cubit.updateField(ProfileEditField.lastName, v),
                  ),
                ),
              ],
            ),
          ),
          Divider(height: 1, thickness: 1, color: colors.border.split),
          // Immutable once set (Principle XXXVII) — and the profile is only
          // reachable once complete, so it is always set here.
          ProfileLockedRow(
            label: l.profile_dob,
            value: birthday == null
                ? '—'
                : DateFormat('d MMMM y', locale).format(birthday),
            lockedLabel: l.profile_cant_change,
          ),
        ],
      ),
    );
  }

  /// The verified phone (locked, Principle XIII) and the editable email.
  Widget _contact(
    AppLocalizations l,
    ProfileEditState state,
    ProfileEditCubit cubit,
  ) {
    final colors = MasrafyColorTheme.of(context);
    final phone = '${widget.initial.dialCode} ${widget.initial.phone}'.trim();
    return ProfileFormSection(
      title: l.profile_section_contact,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          ProfileLockedRow(
            label: l.profile_phone,
            value: phone,
            lockedLabel: l.profile_cant_change,
          ),
          Divider(height: 1, thickness: 1, color: colors.border.split),
          ProfileInlineField(
            label: l.profile_email,
            controller: _email,
            keyboardType: TextInputType.emailAddress,
            textInputAction: TextInputAction.done,
            autofillHints: const [AutofillHints.email],
            errorText: state.emailValid ? null : l.profile_email_invalid,
            onChanged: (v) => cubit.updateField(ProfileEditField.email, v),
          ),
        ],
      ),
    );
  }

  /// The two ID sides as a pair, the pair's verdict beside the heading — shown
  /// only once BOTH sides are known on file.
  Widget _nationalId(
    BuildContext ctx,
    AppLocalizations l,
    ProfileEditState state,
    ProfileEditCubit cubit,
  ) {
    final known = state.docsStatus == RequestState.loaded;
    ProfileIdTile tile({required bool front}) {
      final uploading = front ? state.frontUploading : state.backUploading;
      final uploaded = front ? state.frontUploaded : state.backUploaded;
      return ProfileIdTile(
        label: front ? l.profile_id_front : l.profile_id_back,
        actionLabel: uploaded || !known ? l.profile_id_replace : l.profile_id_add,
        status: _idStatus(l, state, uploading: uploading, uploaded: uploaded),
        unavailableText: l.profile_id_unavailable,
        image: front ? state.frontImage : state.backImage,
        uploaded: uploaded && known,
        uploading: uploading,
        onTap: uploading
            ? null
            : () => _captureAndUploadId(ctx, cubit, front: front),
      );
    }

    return ProfileFormSection(
      title: l.profile_national_id,
      hint: l.profile_id_required,
      trailing: AnimatedSwitcher(
        duration: MasrafyFresh.medium,
        child: state.idOnFile
            ? ProfileStatusPill(label: l.profile_id_uploaded, done: true)
            : const SizedBox.shrink(),
      ),
      padding: EdgeInsetsDirectional.all(14.r),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Expanded(child: tile(front: true)),
          Gap(12.w),
          Expanded(child: tile(front: false)),
        ],
      ),
    );
  }
}

/// The blue hero plate at the top of Edit profile: the editable photo with its
/// camera button, and the name + email it belongs to (live as they are typed).
class _HeroCard extends StatelessWidget {
  const _HeroCard({required this.state, required this.onPhoto});

  final ProfileEditState state;
  final VoidCallback onPhoto;

  @override
  Widget build(BuildContext context) {
    final colors = MasrafyColorTheme.of(context);
    final text = MasrafyTextTheme.of(context);
    final l = AppLocalizations.of(context);
    final name = '${state.firstName.trim()} ${state.lastName.trim()}'.trim();
    final email = state.email.trim();

    return Container(
      padding: EdgeInsetsDirectional.symmetric(horizontal: 16.w, vertical: 14.h),
      decoration: MasrafyFresh.card(
        colors,
        radius: 24.r,
        color: colors.primary.bg,
        borderColor: colors.primary.border,
      ),
      child: Row(
        children: [
          // Room for the camera button that sits over the photo's corner.
          Padding(
            padding: EdgeInsetsDirectional.only(end: 6.r, bottom: 6.r),
            child: ProfileAvatarEditor(
              imageUrl: state.photoUrl,
              imageBytes: state.photoBytes,
              uploading: state.photoUploading,
              plateColor: colors.primary.bg,
              semanticLabel: l.profile_change_photo,
              onTap: onPhoto,
            ),
          ),
          Gap(14.w),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  name,
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                  style: text.heading5.extraBold().copyWith(
                        fontSize: 19.sp,
                        color: colors.text.heading,
                      ),
                ),
                if (email.isNotEmpty) ...[
                  Gap(4.h),
                  Text(
                    email,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: text.bodySmall.copyWith(
                      fontSize: 13.sp,
                      color: colors.text.secondary,
                    ),
                  ),
                ],
              ],
            ),
          ),
        ],
      ),
    );
  }
}
