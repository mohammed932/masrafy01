part of 'signup.imports.dart';

/// Create-Account screen (Fresh canvas "Create account"). The flat Fresh header
/// over the full PHONE-signup form, grouped into glass section cards: profile
/// photo, ABOUT YOU (name, phone, email, date of birth), SECURITY (password +
/// strength, confirm), NATIONAL ID (optional now), and terms. Submitting fires
/// the SMS OTP and routes to [OtpPage]. Photo + National ID capture are UI-only
/// for now (deferred). One route-level widget; private leaf helpers below
/// (Principle XXXVI).
@RoutePage()
class SignupPage extends StatelessWidget {
  const SignupPage({super.key});

  @override
  Widget build(BuildContext context) {
    return BlocProvider<SignupCubit>(
      create: (_) => getIt<SignupCubit>(),
      child: const _SignupView(),
    );
  }
}

class _SignupView extends StatefulWidget {
  const _SignupView();

  @override
  State<_SignupView> createState() => _SignupViewState();
}

class _SignupViewState extends State<_SignupView> {
  final _firstName = TextEditingController();
  final _lastName = TextEditingController();
  final _email = TextEditingController();
  final _password = TextEditingController();
  final _confirm = TextEditingController();

  @override
  void dispose() {
    _firstName.dispose();
    _lastName.dispose();
    _email.dispose();
    _password.dispose();
    _confirm.dispose();
    super.dispose();
  }

  String _errorMessage(AppLocalizations l, Failure f) {
    switch (f.code) {
      case 'CUSTOMER_PHONE_ALREADY_REGISTERED':
        return l.auth_phone_already_registered;
      case 'OTP_RATE_LIMITED':
        return l.auth_otp_rate_limited;
      case 'NETWORK_UNREACHABLE':
        return l.error_network;
      default:
        return l.error_generic;
    }
  }

  Future<void> _pickBirthday(
    BuildContext context,
    SignupCubit cubit,
    DateTime? current,
  ) async {
    final now = DateTime.now();
    await showModalBottomSheet<void>(
      context: context,
      backgroundColor: Colors.transparent,
      isScrollControlled: true,
      builder: (_) => MasrafySingleDatePickerSheet(
        initialDate: current ?? DateTime(now.year - 25, now.month, now.day),
        firstDate: DateTime(now.year - 80, now.month, now.day),
        lastDate: DateTime(now.year - 18, now.month, now.day),
        onDateSelected: (d) => cubit.updateField(SignupField.birthday, d),
      ),
    );
  }

  /// Opens the framed National-ID camera and keeps the shot. Navigation stays
  /// on the screen (Principle XXXI) — the cubit only receives the image, and it
  /// cannot upload it yet: this runs before the account (and its JWT) exists,
  /// so the bytes go up right after OTP verification.
  Future<void> _captureId(
    BuildContext context,
    SignupCubit cubit, {
    required bool front,
  }) async {
    final image = await captureNationalId(context, front: front);
    if (image == null) return;
    cubit.setNationalId(front: front, image: image);
  }

  @override
  Widget build(BuildContext context) {
    final colors = MasrafyColorTheme.of(context);
    final text = MasrafyTextTheme.of(context);
    final l = AppLocalizations.of(context);
    final topInset = MediaQuery.viewPaddingOf(context).top;
    final collapsedHeight = topInset + kToolbarHeight + 14;
    // Read ABOVE the Scaffold: resizeToAvoidBottomInset strips viewInsets.bottom
    // from its body's MediaQuery, so nothing below it can see the keyboard.
    final kbProgress = MasrafyKeyboardInset.progressForInset(
      MediaQuery.viewInsetsOf(context).bottom,
    );

    return Scaffold(
      backgroundColor: colors.bg.layout,
      resizeToAvoidBottomInset: true,
      body: BlocConsumer<SignupCubit, SignupState>(
        listenWhen: (p, c) => p.status != c.status,
        listener: (ctx, state) {
          if (state.challengeReady) {
            ctx.router.push(
              OtpRoute(
                challenge: state.challenge!,
                purpose: OtpPurpose.signup,
                draft: state.toDraft(),
              ),
            );
          } else if (state.isFailure) {
            MasrafyToast.error(ctx, _errorMessage(l, state.error!));
          }
        },
        builder: (ctx, state) {
          final cubit = ctx.read<SignupCubit>();
          return CustomScrollView(
            physics: const BouncingScrollPhysics(
              parent: AlwaysScrollableScrollPhysics(),
            ),
            keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
            slivers: [
              SliverPersistentHeader(
                pinned: true,
                delegate: MasrafySliverGradientHeaderDelegate(
                  title: l.signup_title,
                  subtitle: l.signup_subtitle,
                  expandedHeight: MasrafyGradientHeader.expandedHeightFor(
                    ctx,
                    title: l.signup_title,
                    subtitle: l.signup_subtitle,
                    hasBack: true,
                    minHeight: 180.h,
                  ),
                  collapsedHeight: collapsedHeight,
                  // Collapses the hero toward the compact toolbar as the
                  // keyboard rises, handing the height back to the form.
                  keyboardProgress: kbProgress,
                  onBack: () => ctx.router.maybePop(),
                ),
              ),
              SliverToBoxAdapter(
                child: Padding(
                  padding: EdgeInsetsDirectional.fromSTEB(
                    MasrafyFresh.screenEdge,
                    4.h,
                    MasrafyFresh.screenEdge,
                    32.h,
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      MasrafyStaggerIn(
                        index: 0,
                        child: Column(
                          children: [
                            MasrafyPhotoUpload(
                              label: l.signup_photo_upload,
                              onTap: () =>
                                  MasrafyToast.info(ctx, l.common_coming_soon),
                            ),
                            Gap(8.h),
                            Text(
                              l.signup_photo_caption,
                              textAlign: TextAlign.center,
                              style: text.caption
                                  .copyWith(color: colors.text.secondary),
                            ),
                          ],
                        ),
                      ),
                      Gap(22.h),
                      MasrafyStaggerIn(
                        index: 1,
                        child: MasrafyFormSection(
                          title: l.signup_section_about,
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.stretch,
                            children: [
                              Row(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Expanded(
                                    child: MasrafyLabeledField(
                                      label: l.signup_first_name_label,
                                      controller: _firstName,
                                      hint: l.signup_first_name_hint,
                                      showStatusDot: true,
                                      status: state.firstName.trim().isEmpty
                                          ? MasrafyFieldStatus.neutral
                                          : MasrafyFieldStatus.valid,
                                      textInputAction: TextInputAction.next,
                                      onChanged: (v) => cubit.updateField(
                                          SignupField.firstName, v),
                                    ),
                                  ),
                                  Gap(12.w),
                                  Expanded(
                                    child: MasrafyLabeledField(
                                      label: l.signup_last_name_label,
                                      controller: _lastName,
                                      hint: l.signup_last_name_hint,
                                      showStatusDot: true,
                                      status: state.lastName.trim().isEmpty
                                          ? MasrafyFieldStatus.neutral
                                          : MasrafyFieldStatus.valid,
                                      textInputAction: TextInputAction.next,
                                      onChanged: (v) => cubit.updateField(
                                          SignupField.lastName, v),
                                    ),
                                  ),
                                ],
                              ),
                              Gap(14.h),
                              // One label over the row, as drawn: the dial
                              // code and the number are one answer.
                              MasrafyPhoneField(
                                dialCode: state.dialCode,
                                onDialCodeChanged: (c) =>
                                    cubit.updateField(SignupField.dialCode, c),
                                phoneNumber: state.phone,
                                onPhoneNumberChanged: (p) =>
                                    cubit.updateField(SignupField.phone, p),
                                phoneCodeLabel: l.signup_phone_label,
                                phoneNumberLabel: ' ',
                                phoneNumberPlaceholder: l.signup_phone_hint,
                                uppercaseLabels: true,
                              ),
                              Gap(14.h),
                              MasrafyLabeledField(
                                label: l.signup_email_label,
                                controller: _email,
                                hint: l.signup_email_hint,
                                prefixIcon: Icons.mail_outline_rounded,
                                keyboardType: TextInputType.emailAddress,
                                textInputAction: TextInputAction.next,
                                showStatusDot: state.email.isNotEmpty,
                                status: state.email.isEmpty
                                    ? MasrafyFieldStatus.neutral
                                    : (Validators.email(state.email) == null
                                        ? MasrafyFieldStatus.valid
                                        : MasrafyFieldStatus.error),
                                onChanged: (v) =>
                                    cubit.updateField(SignupField.email, v),
                              ),
                              Gap(14.h),
                              MasrafyDobSelector(
                                label: l.signup_dob_label,
                                hint: l.signup_dob_hint,
                                value: state.birthday,
                                ageVerifiedText: state.age != null
                                    ? l.signup_age_verified(state.age!)
                                    : null,
                                onTap: () =>
                                    _pickBirthday(ctx, cubit, state.birthday),
                              ),
                            ],
                          ),
                        ),
                      ),
                      Gap(22.h),
                      MasrafyStaggerIn(
                        index: 2,
                        child: MasrafyFormSection(
                          title: l.signup_section_security,
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.stretch,
                            children: [
                              MasrafyLabeledField(
                                label: l.signup_password_label,
                                controller: _password,
                                hint: l.signup_password_hint,
                                prefixIcon: Icons.lock_outline_rounded,
                                obscure: state.obscure,
                                showStatusDot: true,
                                status: state.password.isEmpty
                                    ? MasrafyFieldStatus.neutral
                                    : (Validators.strongPassword(
                                                state.password) ==
                                            null
                                        ? MasrafyFieldStatus.valid
                                        : MasrafyFieldStatus.error),
                                onChanged: (v) =>
                                    cubit.updateField(SignupField.password, v),
                                suffix: _ObscureToggle(
                                  obscured: state.obscure,
                                  onTap: cubit.toggleObscure,
                                ),
                              ),
                              if (state.password.isNotEmpty) ...[
                                Gap(8.h),
                                MasrafyPasswordStrengthBar(
                                    password: state.password),
                              ],
                              Gap(14.h),
                              MasrafyLabeledField(
                                label: l.signup_confirm_password_label,
                                controller: _confirm,
                                hint: l.signup_confirm_password_hint,
                                prefixIcon: Icons.lock_outline_rounded,
                                obscure: state.obscureConfirm,
                                status: state.confirmPassword.isEmpty
                                    ? MasrafyFieldStatus.neutral
                                    : (state.confirmPassword == state.password
                                        ? MasrafyFieldStatus.valid
                                        : MasrafyFieldStatus.error),
                                onChanged: (v) => cubit.updateField(
                                    SignupField.confirmPassword, v),
                                suffix: _ObscureToggle(
                                  obscured: state.obscureConfirm,
                                  onTap: cubit.toggleObscureConfirm,
                                ),
                              ),
                            ],
                          ),
                        ),
                      ),
                      Gap(22.h),
                      MasrafyStaggerIn(
                        index: 3,
                        child: MasrafyFormSection(
                          title: l.signup_national_id_label,
                          hint: l.signup_national_id_note,
                          padding: EdgeInsets.all(14.r),
                          child: MasrafyNationalIdUploader(
                            frontLabel: l.signup_id_front,
                            backLabel: l.signup_id_back,
                            frontSubtitle: state.idFront != null
                                ? l.signup_id_captured
                                : l.signup_id_tap_to_upload,
                            backSubtitle: state.idBack != null
                                ? l.signup_id_captured
                                : l.signup_id_tap_to_upload,
                            frontUploaded: state.idFront != null,
                            backUploaded: state.idBack != null,
                            frontImage: state.idFrontImage,
                            backImage: state.idBackImage,
                            // Optional here (Principle XXXVII): the tiles stay
                            // neutral rather than red, because nothing on this
                            // screen is blocked by a missing side.
                            frontChecking: state.idFront == null,
                            backChecking: state.idBack == null,
                            onTapFront: () =>
                                _captureId(ctx, cubit, front: true),
                            onTapBack: () =>
                                _captureId(ctx, cubit, front: false),
                          ),
                        ),
                      ),
                      Gap(14.h),
                      MasrafyStaggerIn(
                        index: 4,
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.stretch,
                          children: [
                            MasrafyCheckboxTile(
                              label: l.signup_terms,
                              value: state.agreedToTerms,
                              showDivider: false,
                              onChanged: (v) =>
                                  cubit.updateField(SignupField.terms, v),
                            ),
                            Gap(14.h),
                            MasrafyGradientButton(
                              label: l.signup_cta,
                              isLoading: state.isBusy,
                              onPressed: state.canSubmit
                                  ? () => cubit.submit(
                                      Localizations.localeOf(ctx).languageCode)
                                  : null,
                            ),
                            Gap(16.h),
                            Wrap(
                              alignment: WrapAlignment.center,
                              crossAxisAlignment: WrapCrossAlignment.center,
                              spacing: 6.w,
                              children: [
                                Text(
                                  l.signup_have_account,
                                  style: text.bodySmall.copyWith(
                                    color: colors.text.secondary,
                                  ),
                                ),
                                GestureDetector(
                                  onTap: () => ctx.router.maybePop(),
                                  behavior: HitTestBehavior.opaque,
                                  child: Padding(
                                    padding:
                                        EdgeInsets.symmetric(vertical: 8.h),
                                    child: Text(
                                      l.signup_sign_in,
                                      style: text.bodySmall.bold().copyWith(
                                            color: colors.primary.main,
                                          ),
                                    ),
                                  ),
                                ),
                              ],
                            ),
                          ],
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ],
          );
        },
      ),
    );
  }
}

/// Eye toggle suffix shared by the password + confirm inputs.
class _ObscureToggle extends StatelessWidget {
  const _ObscureToggle({required this.obscured, required this.onTap});

  final bool obscured;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final colors = MasrafyColorTheme.of(context);
    return IconButton(
      splashRadius: 20.r,
      icon: Icon(
        obscured ? Icons.visibility_off_outlined : Icons.visibility_outlined,
        size: 20.r,
        color: colors.icon.main,
      ),
      onPressed: onTap,
    );
  }
}
