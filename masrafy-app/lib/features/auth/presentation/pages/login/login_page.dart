part of 'login.imports.dart';

/// Sign in (Fresh): the brand row, the 30/800 title and its line, two glass
/// fields (email, password with show/hide), "Forgot your password?", the solid
/// blue Sign-in button, "or", Continue with Google, the create-account link,
/// and the terms line at the foot of the screen. Flat on the Mist page — no
/// hero, so A35 does not apply. Wraps the form in [BlocProvider] so
/// [LoginCubit] is available before the fields mount (Principle XXXVI: one
/// route-level widget; private leaf helpers live below).
@RoutePage()
class LoginPage extends StatelessWidget {
  const LoginPage({super.key});

  @override
  Widget build(BuildContext context) {
    return BlocProvider<LoginCubit>(
      create: (_) => getIt<LoginCubit>(),
      child: const _LoginView(),
    );
  }
}

class _LoginView extends StatefulWidget {
  const _LoginView();

  @override
  State<_LoginView> createState() => _LoginViewState();
}

class _LoginViewState extends State<_LoginView> {
  final _identifier = TextEditingController();
  final _password = TextEditingController();

  @override
  void dispose() {
    _identifier.dispose();
    _password.dispose();
    super.dispose();
  }

  String _errorMessage(AppLocalizations l, Failure f) {
    switch (f.code) {
      case 'CUSTOMER_INVALID_CREDENTIALS':
      case 'AUTH_INVALID_CREDENTIALS':
      case 'INVALID_CREDENTIALS':
        return l.error_invalid_credentials;
      case 'NETWORK_UNREACHABLE':
        return l.error_network;
      case 'SOCIAL_SIGN_IN_FAILED':
      case 'SOCIAL_TOKEN_INVALID':
        return l.auth_social_token_invalid;
      default:
        return l.error_generic;
    }
  }

  @override
  Widget build(BuildContext context) {
    final colors = MasrafyColorTheme.of(context);
    final text = MasrafyTextTheme.of(context);
    final l = AppLocalizations.of(context);

    return Scaffold(
      backgroundColor: colors.bg.layout,
      resizeToAvoidBottomInset: true,
      body: BlocConsumer<LoginCubit, LoginState>(
        listenWhen: (p, c) => p.status != c.status,
        listener: (ctx, state) {
          if (state.isSuccess) {
            final customer = state.session!.customer;
            // Post-login onboarding gate, checked in this order:
            //   1. mobile not verified (number never entered, or entered and
            //      the OTP abandoned) → phone → OTP flow
            //   2. mobile verified but profile data missing (birthday, names,
            //      password for PHONE) → Complete-Profile
            //   3. both satisfied → Home
            // Order matters even though `profileComplete` already implies a
            // verified mobile: it keeps the two gates independent, so a future
            // completeness field cannot swallow the mobile check.
            if (customer.mobileVerifiedAt == null) {
              ctx.router.replaceAll([
                PhoneVerificationRoute(pendingMobile: customer.pendingMobile),
              ]);
            } else if (!customer.profileComplete) {
              ctx.router.replaceAll([CompleteProfileRoute()]);
            } else {
              ctx.router.replaceAll([MainShellRoute()]);
            }
          } else if (state.isFailure) {
            MasrafyToast.error(ctx, _errorMessage(l, state.error!));
          }
        },
        builder: (ctx, state) {
          final cubit = ctx.read<LoginCubit>();
          final link = text.body.bold().copyWith(color: colors.primary.text);

          return SafeArea(
            child: CustomScrollView(
              physics: const BouncingScrollPhysics(
                parent: AlwaysScrollableScrollPhysics(),
              ),
              keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
              slivers: [
                SliverPadding(
                  padding: EdgeInsetsDirectional.fromSTEB(
                    MasrafyFresh.screenEdge,
                    28.h,
                    MasrafyFresh.screenEdge,
                    24.h,
                  ),
                  // Fills the screen when the form is shorter than it, so the
                  // terms line sits at the foot; scrolls when it is not (small
                  // phones, large text, an open keyboard).
                  sliver: SliverFillRemaining(
                    hasScrollBody: false,
                    child: AutofillGroup(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                          const MasrafyStaggerIn(index: 0, child: _BrandRow()),
                          Gap(26.h),
                          MasrafyStaggerIn(
                            index: 1,
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Semantics(
                                  header: true,
                                  child: Text(
                                    l.login_title,
                                    style: text.display
                                        .copyWith(color: colors.text.heading),
                                  ),
                                ),
                                Gap(8.h),
                                Text(
                                  l.login_subtitle,
                                  style: text.body.copyWith(
                                    fontSize: 15.sp,
                                    color: colors.text.secondary,
                                  ),
                                ),
                              ],
                            ),
                          ),
                          Gap(26.h),
                          MasrafyStaggerIn(
                            index: 2,
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.stretch,
                              children: [
                                _FreshField(
                                  label: l.login_identifier_label,
                                  icon: Icons.mail_outline_rounded,
                                  controller: _identifier,
                                  hint: l.login_identifier_hint,
                                  keyboardType: TextInputType.emailAddress,
                                  textInputAction: TextInputAction.next,
                                  autofillHints: const [
                                    AutofillHints.email,
                                    AutofillHints.username,
                                  ],
                                  onChanged: (v) => cubit.updateField(
                                      LoginField.identifier, v),
                                ),
                                Gap(16.h),
                                _FreshField(
                                  label: l.login_password_label,
                                  icon: Icons.lock_outline_rounded,
                                  controller: _password,
                                  hint: l.login_password_hint,
                                  obscure: state.obscure,
                                  textInputAction: TextInputAction.done,
                                  autofillHints: const [AutofillHints.password],
                                  onSubmitted: (_) {
                                    if (state.canSubmit) cubit.submit();
                                  },
                                  onChanged: (v) =>
                                      cubit.updateField(LoginField.password, v),
                                  suffix: _EyeButton(
                                    obscured: state.obscure,
                                    label: state.obscure
                                        ? l.login_show_password
                                        : l.login_hide_password,
                                    onTap: cubit.toggleObscure,
                                  ),
                                ),
                                Gap(8.h),
                                Align(
                                  alignment: AlignmentDirectional.centerEnd,
                                  child: MasrafyPressable(
                                    onTap: () => ctx.router
                                        .push(const ForgotPasswordRoute()),
                                    scale: 0.95,
                                    child: ConstrainedBox(
                                      constraints:
                                          BoxConstraints(minHeight: 36.h),
                                      child: Center(
                                        widthFactor: 1,
                                        child: Text(l.login_forgot, style: link),
                                      ),
                                    ),
                                  ),
                                ),
                              ],
                            ),
                          ),
                          Gap(22.h),
                          MasrafyStaggerIn(
                            index: 3,
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.stretch,
                              children: [
                                MasrafyGradientButton(
                                  label: l.login_cta,
                                  showChevron: false,
                                  isLoading: state.isBusy,
                                  onPressed:
                                      state.canSubmit ? cubit.submit : null,
                                ),
                                Gap(18.h),
                                MasrafyOrDivider(label: l.login_or_continue),
                                Gap(18.h),
                                // Google is the only social provider
                                // (constitution v11.0.0).
                                MasrafySocialButton(
                                  iconAsset: MasrafyAssets.kSocialGoogle,
                                  label: l.login_google,
                                  onTap: state.isBusy
                                      ? null
                                      : cubit.signInWithGoogle,
                                ),
                                Gap(14.h),
                                Wrap(
                                  alignment: WrapAlignment.center,
                                  crossAxisAlignment: WrapCrossAlignment.center,
                                  spacing: 6.w,
                                  children: [
                                    Text(
                                      l.login_no_account,
                                      style: text.body.copyWith(
                                        color: colors.text.secondary,
                                      ),
                                    ),
                                    MasrafyPressable(
                                      onTap: () =>
                                          ctx.router.push(const SignupRoute()),
                                      scale: 0.95,
                                      child: ConstrainedBox(
                                        constraints:
                                            BoxConstraints(minHeight: 36.h),
                                        child: Center(
                                          widthFactor: 1,
                                          child: Text(
                                            l.login_create_account,
                                            style: link,
                                          ),
                                        ),
                                      ),
                                    ),
                                  ],
                                ),
                              ],
                            ),
                          ),
                          const Spacer(),
                          Gap(20.h),
                          Text(
                            l.login_terms,
                            textAlign: TextAlign.center,
                            style: text.caption.copyWith(
                              color: colors.text.tertiary,
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                ),
              ],
            ),
          );
        },
      ),
    );
  }
}

/// The Masrafy mark: a Bank-blue 40px tile with the spark, then the name.
class _BrandRow extends StatelessWidget {
  const _BrandRow();

  @override
  Widget build(BuildContext context) {
    final colors = MasrafyColorTheme.of(context);
    final text = MasrafyTextTheme.of(context);
    final l = AppLocalizations.of(context);
    return Row(
      children: [
        Container(
          width: 40.r,
          height: 40.r,
          decoration: BoxDecoration(
            color: colors.primary.main,
            borderRadius: BorderRadius.circular(13.r),
          ),
          child: Icon(
            Icons.auto_awesome_rounded,
            size: 20.r,
            color: colors.white,
          ),
        ),
        Gap(10.w),
        Text(
          l.home_brand,
          style: text.heading5.extraBold().copyWith(
                fontSize: 20.sp,
                color: colors.text.heading,
              ),
        ),
      ],
    );
  }
}

/// A Fresh sign-in field: the 13/700 label over a 56-tall glass plate holding
/// a blue line icon, a borderless 16/600 input and an optional [suffix]. The
/// plate's edge turns Bank-blue with a soft glow while the field has focus.
class _FreshField extends StatefulWidget {
  const _FreshField({
    required this.label,
    required this.icon,
    required this.controller,
    required this.onChanged,
    this.hint,
    this.obscure = false,
    this.keyboardType,
    this.textInputAction,
    this.autofillHints,
    this.onSubmitted,
    this.suffix,
  });

  final String label;
  final IconData icon;
  final TextEditingController controller;
  final ValueChanged<String> onChanged;
  final String? hint;
  final bool obscure;
  final TextInputType? keyboardType;
  final TextInputAction? textInputAction;
  final Iterable<String>? autofillHints;
  final ValueChanged<String>? onSubmitted;
  final Widget? suffix;

  @override
  State<_FreshField> createState() => _FreshFieldState();
}

class _FreshFieldState extends State<_FreshField> {
  final FocusNode _focus = FocusNode();

  @override
  void initState() {
    super.initState();
    _focus.addListener(_onFocus);
  }

  void _onFocus() => setState(() {});

  @override
  void dispose() {
    _focus
      ..removeListener(_onFocus)
      ..dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final colors = MasrafyColorTheme.of(context);
    final text = MasrafyTextTheme.of(context);
    final focused = _focus.hasFocus;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text(
          widget.label,
          style: text.body.bold().copyWith(
                fontSize: 13.sp,
                color: colors.text.label,
              ),
        ),
        Gap(8.h),
        GestureDetector(
          behavior: HitTestBehavior.opaque,
          onTap: _focus.requestFocus,
          child: AnimatedContainer(
            duration: MasrafyFresh.fast,
            curve: MasrafyFresh.ease,
            height: MasrafyFresh.ctaHeight,
            padding: EdgeInsetsDirectional.only(
              start: 16.w,
              end: widget.suffix == null ? 16.w : 6.w,
            ),
            decoration: MasrafyFresh.card(
              colors,
              radius: MasrafyFresh.radiusField,
              borderColor: focused ? colors.primary.main : null,
            ).copyWith(
              boxShadow: focused
                  ? [
                      BoxShadow(
                        color: MasrafyFresh.tint(
                          colors.primary.main,
                          alpha: 0.12,
                        ),
                        spreadRadius: 3,
                      ),
                    ]
                  : null,
            ),
            child: Row(
              children: [
                Icon(widget.icon, size: 20.r, color: colors.primary.main),
                Gap(12.w),
                Expanded(
                  child: TextField(
                    controller: widget.controller,
                    focusNode: _focus,
                    onChanged: widget.onChanged,
                    onSubmitted: widget.onSubmitted,
                    obscureText: widget.obscure,
                    keyboardType: widget.keyboardType,
                    textInputAction: widget.textInputAction,
                    autofillHints: widget.autofillHints,
                    autocorrect: false,
                    enableSuggestions: !widget.obscure,
                    cursorColor: colors.primary.main,
                    style: text.bodyLarge.semiBold().copyWith(
                          color: colors.text.heading,
                        ),
                    decoration: InputDecoration(
                      isDense: true,
                      isCollapsed: true,
                      filled: false,
                      hintText: widget.hint,
                      hintStyle: text.bodyLarge.copyWith(
                        color: colors.text.placeholder,
                      ),
                      border: InputBorder.none,
                      enabledBorder: InputBorder.none,
                      focusedBorder: InputBorder.none,
                    ),
                  ),
                ),
                if (widget.suffix != null) widget.suffix!,
              ],
            ),
          ),
        ),
      ],
    );
  }
}

/// Show / hide toggle for the password: a 44px target, the eye crossed out
/// while the password is hidden.
class _EyeButton extends StatelessWidget {
  const _EyeButton({
    required this.obscured,
    required this.label,
    required this.onTap,
  });

  final bool obscured;
  final String label;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final colors = MasrafyColorTheme.of(context);
    return MasrafyPressable(
      onTap: onTap,
      scale: 0.9,
      semanticLabel: label,
      child: SizedBox(
        width: MasrafyFresh.iconButton,
        height: MasrafyFresh.iconButton,
        child: AnimatedSwitcher(
          duration: MasrafyFresh.fast,
          child: Icon(
            obscured
                ? Icons.visibility_off_outlined
                : Icons.visibility_outlined,
            key: ValueKey(obscured),
            size: 20.r,
            color: colors.text.secondary,
          ),
        ),
      ),
    );
  }
}
