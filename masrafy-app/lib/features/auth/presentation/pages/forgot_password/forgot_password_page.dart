part of 'forgot_password.imports.dart';

/// Forgot-Password screen (PHONE/OTP, Principle XIII; Fresh canvas "Reset
/// password"). A single route-level widget hosting three internal steps
/// (phone → OTP → new password) under one collapsing Fresh header with a
/// blue icon tile above the title; the body cross-fades between steps and
/// each step's CTA sits at the foot of the screen. On a
/// successful reset the backend revokes all sessions and the user is sent back
/// to Login. One route-level widget; private leaf helpers below (Principle
/// XXXVI).
@RoutePage()
class ForgotPasswordPage extends StatelessWidget {
  const ForgotPasswordPage({super.key});

  @override
  Widget build(BuildContext context) {
    return BlocProvider<ForgotPasswordCubit>(
      create: (_) => getIt<ForgotPasswordCubit>(),
      child: const _ForgotPasswordView(),
    );
  }
}

class _ForgotPasswordView extends StatefulWidget {
  const _ForgotPasswordView();

  @override
  State<_ForgotPasswordView> createState() => _ForgotPasswordViewState();
}

class _ForgotPasswordViewState extends State<_ForgotPasswordView> {
  final _newPassword = TextEditingController();
  final _confirm = TextEditingController();
  final _scroll = ScrollController();

  /// The step the body last showed — a new one starts at the top, with the
  /// header fully open (the code step's keyboard may have scrolled it).
  ForgotPasswordStep _shownStep = ForgotPasswordStep.phone;

  @override
  void dispose() {
    _newPassword.dispose();
    _confirm.dispose();
    _scroll.dispose();
    super.dispose();
  }

  String _errorMessage(AppLocalizations l, Failure f) {
    switch (f.code) {
      case 'OTP_INVALID':
        return l.auth_otp_invalid;
      case 'OTP_EXPIRED':
        return l.auth_otp_expired;
      case 'OTP_CONSUMED':
        return l.auth_otp_consumed;
      case 'OTP_ATTEMPTS_EXCEEDED':
        return l.auth_otp_attempts_exceeded;
      case 'OTP_RATE_LIMITED':
        return l.auth_otp_rate_limited;
      case 'VERIFIED_MOBILE_TOKEN_INVALID':
        return l.auth_verified_mobile_token_invalid;
      case 'VERIFIED_MOBILE_TOKEN_EXPIRED':
        return l.auth_verified_mobile_token_expired;
      case 'VERIFIED_MOBILE_TOKEN_CONSUMED':
        return l.auth_verified_mobile_token_consumed;
      case 'RESET_UNAVAILABLE':
        return l.forgot_password_error_unavailable;
      case 'PASSWORD_BREACHED':
        return l.change_password_error_breached;
      case 'PASSWORD_ON_COMMON_LIST':
        return l.change_password_error_common;
      case 'PASSWORD_BREACH_CHECK_UNAVAILABLE':
        return l.change_password_error_breach_check_unavailable;
      case 'PASSWORD_TOO_SHORT':
      case 'PASSWORD_TOO_LONG':
        return l.change_password_error_policy;
      case 'RATE_LIMITED':
        return l.error_rate_limited;
      case 'NETWORK_UNREACHABLE':
        return l.error_network;
      default:
        return l.error_generic;
    }
  }

  String _formatCountdown(int seconds) {
    final m = seconds ~/ 60;
    final s = seconds % 60;
    return '$m:${s.toString().padLeft(2, '0')}';
  }

  String _title(AppLocalizations l, ForgotPasswordStep step) {
    switch (step) {
      case ForgotPasswordStep.phone:
        return l.forgot_password_phone_title;
      case ForgotPasswordStep.otp:
        return l.forgot_password_otp_title;
      case ForgotPasswordStep.newPassword:
        return l.forgot_password_new_title;
    }
  }

  String _subtitle(
    AppLocalizations l,
    ForgotPasswordStep step,
    String masked,
  ) {
    switch (step) {
      case ForgotPasswordStep.phone:
        return l.forgot_password_phone_subtitle;
      case ForgotPasswordStep.otp:
        return l.otp_subtitle(masked);
      case ForgotPasswordStep.newPassword:
        return l.forgot_password_new_subtitle;
    }
  }

  IconData _badgeIcon(ForgotPasswordStep step) {
    switch (step) {
      case ForgotPasswordStep.phone:
        return Icons.lock_reset_rounded;
      case ForgotPasswordStep.otp:
        return Icons.sms_outlined;
      case ForgotPasswordStep.newPassword:
        return Icons.key_rounded;
    }
  }

  void _onBack(BuildContext ctx, ForgotPasswordStep step) {
    if (step == ForgotPasswordStep.otp) {
      ctx.read<ForgotPasswordCubit>().backToPhone();
    } else {
      ctx.router.maybePop();
    }
  }

  @override
  Widget build(BuildContext context) {
    final colors = MasrafyColorTheme.of(context);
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
      body: BlocConsumer<ForgotPasswordCubit, ForgotPasswordState>(
        listenWhen: (p, c) =>
            p.status != c.status || p.error != c.error || p.step != c.step,
        listener: (ctx, state) {
          if (state.step != _shownStep) {
            _shownStep = state.step;
            if (_scroll.hasClients) {
              _scroll.animateTo(
                0,
                duration: MasrafyFresh.medium,
                curve: MasrafyFresh.ease,
              );
            }
          }
          if (state.isSuccess) {
            MasrafyToast.success(ctx, l.forgot_password_success);
            ctx.router.replaceAll([const LoginRoute()]);
          } else if (state.isFailure) {
            MasrafyToast.error(ctx, _errorMessage(l, state.error!));
          }
        },
        builder: (ctx, state) {
          final title = _title(l, state.step);
          final subtitle = _subtitle(l, state.step, state.maskedDestination);
          return CustomScrollView(
            controller: _scroll,
            physics: const BouncingScrollPhysics(
              parent: AlwaysScrollableScrollPhysics(),
            ),
            keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
            slivers: [
              SliverPersistentHeader(
                pinned: true,
                delegate: MasrafySliverGradientHeaderDelegate(
                  title: title,
                  subtitle: subtitle,
                  badge: _StepBadge(icon: _badgeIcon(state.step)),
                  expandedHeight: MasrafyGradientHeader.expandedHeightFor(
                    ctx,
                    title: title,
                    subtitle: subtitle,
                    hasBack: true,
                    badgeHeight: _StepBadge.size,
                    minHeight: 180.h,
                  ),
                  collapsedHeight: collapsedHeight,
                  // Collapses the hero toward the compact toolbar as the
                  // keyboard rises, handing the height back to the form.
                  keyboardProgress: kbProgress,
                  onBack: () => _onBack(ctx, state.step),
                ),
              ),
              // Fills the rest of the screen so each step's CTA rests at the
              // foot (as drawn); a step taller than the screen just scrolls.
              SliverFillRemaining(
                hasScrollBody: false,
                child: Padding(
                  padding: EdgeInsetsDirectional.fromSTEB(
                    MasrafyFresh.screenEdge,
                    4.h,
                    MasrafyFresh.screenEdge,
                    28.h,
                  ),
                  child: AnimatedSwitcher(
                    duration: MasrafyFresh.medium,
                    switchInCurve: MasrafyFresh.ease,
                    child: _buildStep(state),
                  ),
                ),
              ),
            ],
          );
        },
      ),
    );
  }

  Widget _buildStep(ForgotPasswordState state) {
    switch (state.step) {
      case ForgotPasswordStep.phone:
        return _PhoneStep(key: const ValueKey('phone'), state: state);
      case ForgotPasswordStep.otp:
        return _OtpStep(
          key: const ValueKey('otp'),
          state: state,
          formatCountdown: _formatCountdown,
        );
      case ForgotPasswordStep.newPassword:
        return _NewPasswordStep(
          key: const ValueKey('newPassword'),
          state: state,
          newController: _newPassword,
          confirmController: _confirm,
        );
    }
  }
}

/// Blue icon tile above the header title — what the current step is about
/// (reset, code, new key). The glyph cross-fades as the step changes.
class _StepBadge extends StatelessWidget {
  const _StepBadge({required this.icon});

  final IconData icon;

  /// Tile side, folded into the header's expanded height.
  static double get size => 64.r;

  @override
  Widget build(BuildContext context) {
    final colors = MasrafyColorTheme.of(context);
    return ExcludeSemantics(
      child: Container(
        width: size,
        height: size,
        decoration: BoxDecoration(
          color: MasrafyFresh.tint(colors.primary.main, alpha: 0.10),
          borderRadius: BorderRadius.circular(20.r),
        ),
        child: AnimatedSwitcher(
          duration: MasrafyFresh.medium,
          child: Icon(
            icon,
            key: ValueKey(icon),
            size: 30.r,
            color: colors.primary.main,
          ),
        ),
      ),
    );
  }
}

/// A step's fields on one white glass card (radius 20, 16 inside).
class _StepCard extends StatelessWidget {
  const _StepCard({required this.child});

  final Widget child;

  @override
  Widget build(BuildContext context) {
    final colors = MasrafyColorTheme.of(context);
    return DecoratedBox(
      decoration: MasrafyFresh.card(colors, radius: 20.r),
      child: Padding(padding: EdgeInsets.all(16.r), child: child),
    );
  }
}

/// Step 1 — enter the phone number that receives the reset OTP.
class _PhoneStep extends StatelessWidget {
  const _PhoneStep({super.key, required this.state});

  final ForgotPasswordState state;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final colors = MasrafyColorTheme.of(context);
    final text = MasrafyTextTheme.of(context);
    final cubit = context.read<ForgotPasswordCubit>();
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        MasrafyStaggerIn(
          index: 0,
          child: _StepCard(
            // One label over the row, as drawn: the dial code and the number
            // are one answer.
            child: MasrafyPhoneField(
              uppercaseLabels: true,
              dialCode: state.dialCode,
              onDialCodeChanged: cubit.updateDialCode,
              phoneNumber: state.phone,
              onPhoneNumberChanged: cubit.updatePhone,
              phoneCodeLabel: l.signup_phone_label,
              phoneNumberLabel: ' ',
              phoneNumberPlaceholder: l.signup_phone_hint,
            ),
          ),
        ),
        Gap(24.h),
        MasrafyStaggerIn(
          index: 1,
          child: _InfoNote(text: l.forgot_password_phone_hint),
        ),
        const Spacer(),
        Gap(24.h),
        MasrafyGradientButton(
          label: l.forgot_password_send_cta,
          isLoading: state.isBusy,
          onPressed: state.canSendCode
              ? () =>
                  cubit.sendCode(Localizations.localeOf(context).languageCode)
              : null,
        ),
        Gap(6.h),
        Wrap(
          alignment: WrapAlignment.center,
          crossAxisAlignment: WrapCrossAlignment.center,
          spacing: 6.w,
          children: [
            Text(
              l.forgot_password_remembered,
              style: text.bodySmall.copyWith(color: colors.text.secondary),
            ),
            GestureDetector(
              onTap: () => context.router.maybePop(),
              behavior: HitTestBehavior.opaque,
              child: Padding(
                padding: EdgeInsets.symmetric(vertical: 12.h),
                child: Text(
                  l.signup_sign_in,
                  style: text.bodySmall
                      .bold()
                      .copyWith(color: colors.primary.main),
                ),
              ),
            ),
          ],
        ),
      ],
    );
  }
}

/// Step 2 — enter the 6-digit SMS code (mirrors the OTP verify screen).
class _OtpStep extends StatelessWidget {
  const _OtpStep({
    super.key,
    required this.state,
    required this.formatCountdown,
  });

  final ForgotPasswordState state;
  final String Function(int) formatCountdown;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final colors = MasrafyColorTheme.of(context);
    final text = MasrafyTextTheme.of(context);
    final cubit = context.read<ForgotPasswordCubit>();
    final expiryMinutes = (state.challenge?.expiresInSeconds ?? 300) ~/ 60;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        MasrafyStaggerIn(
          index: 0,
          child: _StepCard(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Row(
                  children: [
                    Expanded(
                      child: Text(
                        l.otp_enter_code,
                        style: text.bodySmall.bold().copyWith(
                              fontSize: 13.sp,
                              color: colors.text.label,
                            ),
                      ),
                    ),
                    Gap(8.w),
                    Text(
                      l.otp_attempts_left(state.attemptsLeft),
                      style:
                          text.caption.copyWith(color: colors.text.tertiary),
                    ),
                  ],
                ),
                Gap(12.h),
                OtpCodeField(
                  value: state.code,
                  hasError: state.isFailure,
                  onChanged: cubit.updateCode,
                ),
                Gap(14.h),
                Center(
                  child: state.secondsRemaining > 0
                      ? Text.rich(
                          TextSpan(children: [
                            TextSpan(
                              text: '${l.otp_resend_in} ',
                              style: text.bodySmall
                                  .copyWith(color: colors.text.secondary),
                            ),
                            TextSpan(
                              text: formatCountdown(state.secondsRemaining),
                              style: text.bodySmall
                                  .bold()
                                  .copyWith(color: colors.primary.main),
                            ),
                          ]),
                        )
                      : GestureDetector(
                          onTap: () => cubit.resend(
                              Localizations.localeOf(context).languageCode),
                          behavior: HitTestBehavior.opaque,
                          child: Padding(
                            padding: EdgeInsets.symmetric(vertical: 8.h),
                            child: Text(
                              l.otp_resend_action,
                              style: text.bodySmall
                                  .bold()
                                  .copyWith(color: colors.primary.main),
                            ),
                          ),
                        ),
                ),
              ],
            ),
          ),
        ),
        Gap(24.h),
        MasrafyStaggerIn(
          index: 1,
          child: _InfoNote(text: l.otp_expiry_notice(expiryMinutes)),
        ),
        const Spacer(),
        Gap(24.h),
        MasrafyGradientButton(
          label: l.otp_verify_cta,
          isLoading: state.isBusy,
          onPressed: state.canVerify ? cubit.verifyCode : null,
        ),
      ],
    );
  }
}

/// Step 3 — set the new password (new + confirm, strength bar).
class _NewPasswordStep extends StatelessWidget {
  const _NewPasswordStep({
    super.key,
    required this.state,
    required this.newController,
    required this.confirmController,
  });

  final ForgotPasswordState state;
  final TextEditingController newController;
  final TextEditingController confirmController;

  MasrafyFieldStatus _statusFor(String value, bool valid) {
    if (value.isEmpty) return MasrafyFieldStatus.neutral;
    return valid ? MasrafyFieldStatus.valid : MasrafyFieldStatus.error;
  }

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final cubit = context.read<ForgotPasswordCubit>();
    final newValid = Validators.strongPassword(state.newPassword) == null &&
        state.newPassword.length >= 12;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        MasrafyStaggerIn(
          index: 0,
          child: _StepCard(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                MasrafyLabeledField(
                  label: l.change_password_new_label,
                  controller: newController,
                  hint: l.change_password_new_hint,
                  prefixIcon: Icons.lock_outline_rounded,
                  obscure: state.obscureNew,
                  showStatusDot: true,
                  status: _statusFor(state.newPassword, newValid),
                  textInputAction: TextInputAction.next,
                  onChanged: cubit.updateNewPassword,
                  suffix: _ObscureToggle(
                    obscured: state.obscureNew,
                    onTap: cubit.toggleObscureNew,
                  ),
                ),
                if (state.newPassword.isNotEmpty) ...[
                  Gap(8.h),
                  MasrafyPasswordStrengthBar(password: state.newPassword),
                ],
                Gap(14.h),
                MasrafyLabeledField(
                  label: l.change_password_confirm_label,
                  controller: confirmController,
                  hint: l.change_password_confirm_hint,
                  prefixIcon: Icons.lock_outline_rounded,
                  obscure: state.obscureConfirm,
                  showStatusDot: true,
                  status: _statusFor(
                    state.confirmPassword,
                    state.confirmPassword.isNotEmpty &&
                        state.confirmPassword == state.newPassword,
                  ),
                  helperText: state.confirmPassword.isNotEmpty &&
                          state.confirmPassword != state.newPassword
                      ? l.change_password_error_mismatch
                      : null,
                  textInputAction: TextInputAction.done,
                  onChanged: cubit.updateConfirmPassword,
                  suffix: _ObscureToggle(
                    obscured: state.obscureConfirm,
                    onTap: cubit.toggleObscureConfirm,
                  ),
                ),
              ],
            ),
          ),
        ),
        Gap(24.h),
        MasrafyStaggerIn(
          index: 1,
          child: _InfoNote(text: l.forgot_password_new_hint),
        ),
        const Spacer(),
        Gap(24.h),
        MasrafyGradientButton(
          label: l.forgot_password_reset_cta,
          isLoading: state.isBusy,
          onPressed: state.canSubmit ? cubit.submit : null,
        ),
      ],
    );
  }
}

/// Sky "good to know" note — info glyph + one short line (the number to
/// use, the code's expiry, the password rule).
class _InfoNote extends StatelessWidget {
  const _InfoNote({required this.text});

  final String text;

  @override
  Widget build(BuildContext context) {
    final colors = MasrafyColorTheme.of(context);
    final texts = MasrafyTextTheme.of(context);
    return Container(
      width: double.infinity,
      padding: EdgeInsets.all(14.r),
      decoration: BoxDecoration(
        color: MasrafyFresh.tint(colors.info.main, alpha: 0.07),
        border: Border.all(
          color: MasrafyFresh.tint(colors.info.main, alpha: 0.18),
        ),
        borderRadius: BorderRadius.circular(16.r),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Icon(
            Icons.info_outline_rounded,
            size: 18.r,
            color: colors.info.main,
          ),
          Gap(10.w),
          Expanded(
            child: Text(
              text,
              style: texts.caption.copyWith(
                fontSize: 13.sp,
                height: 1.5,
                color: colors.text.label,
              ),
            ),
          ),
        ],
      ),
    );
  }
}

/// Eye toggle suffix for a password input.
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
