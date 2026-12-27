part of 'business_lead.imports.dart';

/// The business-loan request (v37.11.0): what the company does → its yearly
/// revenues → where the team can reach it → "Our team will contact you".
///
/// A LEAD, not an application: a business loan is priced by a bank's credit
/// team on the company's own papers, so nothing is matched or quoted here. Both
/// lists are the operator's (Manage values); the company SIZE a revenue band
/// is filed under is worked out on the server and never shown.
///
/// Pushed from Home (and from the loan-setup wizard) when the customer picks
/// Business. One public widget in its own file (Principle XXXVI).
@RoutePage()
class BusinessLeadPage extends StatelessWidget {
  const BusinessLeadPage({super.key});

  @override
  Widget build(BuildContext context) {
    return BlocProvider<BusinessLeadCubit>(
      create: (_) => getIt<BusinessLeadCubit>()..load(),
      // Above the Scaffold, where the keyboard inset is still visible: the
      // contact step's header collapses with the keyboard, as the
      // questionnaire's does.
      child: const MasrafyKeyboardInset(child: _BusinessLeadBody()),
    );
  }
}

class _BusinessLeadBody extends StatefulWidget {
  const _BusinessLeadBody();

  @override
  State<_BusinessLeadBody> createState() => _BusinessLeadBodyState();
}

class _BusinessLeadBodyState extends State<_BusinessLeadBody> {
  final PageController _controller = PageController();

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final colors = MasrafyColorTheme.of(context);

    return BlocConsumer<BusinessLeadCubit, BusinessLeadState>(
      listenWhen: (prev, curr) =>
          prev.currentStep != curr.currentStep ||
          prev.sendFailureSeq != curr.sendFailureSeq,
      listener: (ctx, state) {
        final l = AppLocalizations.of(ctx);
        final failure = state.sendFailure;
        if (failure != null && state.sendStatus == RequestState.error) {
          MasrafyToast.error(ctx, switch (failure.code) {
            'NETWORK_UNREACHABLE' => l.error_network,
            'RATE_LIMITED' => l.error_rate_limited,
            // The number itself was refused: the field already says so.
            'VALIDATION_FAILED' when failure.meta?['field'] == 'phone' =>
              l.business_lead_phone_error,
            _ => l.business_lead_send_failed,
          });
        }
        if (_controller.hasClients &&
            _controller.page?.round() != state.stepIndex) {
          _controller.animateToPage(
            state.stepIndex,
            duration: const Duration(milliseconds: 380),
            curve: Curves.easeOutCubic,
          );
        }
      },
      builder: (ctx, state) {
        final cubit = ctx.read<BusinessLeadCubit>();
        // A remounted PageView re-attaches at page 0 (after a retry, say);
        // put it back where the form is.
        WidgetsBinding.instance.addPostFrameCallback((_) {
          if (!mounted || !_controller.hasClients) return;
          if (_controller.page?.round() == state.stepIndex) return;
          _controller.jumpToPage(state.stepIndex);
        });

        return Scaffold(
          backgroundColor: colors.bg.layout,
          body: switch (state) {
            _ when state.isSent => BusinessLeadDoneView(state: state),
            _ when state.isLoading => const BusinessLeadShimmer(),
            _ when state.hasError => _MessageView(onRetry: cubit.load),
            _ when state.isEmpty => _MessageView(
                onContact: state.form?.contact == null
                    ? null
                    : () => openBusinessLeadWhatsApp(ctx, state),
              ),
            _ => _StepsView(state: state, controller: _controller),
          },
        );
      },
    );
  }
}

class _StepsView extends StatelessWidget {
  const _StepsView({required this.state, required this.controller});

  final BusinessLeadState state;
  final PageController controller;

  @override
  Widget build(BuildContext context) {
    final cubit = context.read<BusinessLeadCubit>();

    return PopScope(
      // The system back gesture walks the form backwards; only the first step
      // leaves it.
      canPop: state.isFirstStep,
      onPopInvokedWithResult: (didPop, _) {
        if (!didPop) cubit.back();
      },
      child: PageView(
        controller: controller,
        physics: const NeverScrollableScrollPhysics(),
        children: [
          // Keyed by step so each one's staggered entrance replays on arrival,
          // not under the finger when a tap rebuilds the step.
          for (final step in state.steps)
            switch (step) {
              BusinessLeadStep.activity => BusinessLeadActivityStep(
                  key: const ValueKey('activity'),
                  state: state,
                  onBack: () => context.router.maybePop(),
                ),
              BusinessLeadStep.revenue => BusinessLeadRevenueStep(
                  key: const ValueKey('revenue'), state: state),
              BusinessLeadStep.contact => BusinessLeadContactStep(
                  key: const ValueKey('contact'), state: state),
            },
        ],
      ),
    );
  }
}

/// Full-screen error / empty state. A retry when [onRetry] is set (the read
/// failed); otherwise the operator has switched every answer of a list off,
/// and [onContact] still reaches the team on WhatsApp when it has a link.
class _MessageView extends StatelessWidget {
  const _MessageView({this.onRetry, this.onContact});

  final VoidCallback? onRetry;
  final VoidCallback? onContact;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final colors = MasrafyColorTheme.of(context);
    final text = MasrafyTextTheme.of(context);
    final isError = onRetry != null;

    return SafeArea(
      child: Center(
        child: Padding(
          padding: EdgeInsetsDirectional.symmetric(horizontal: 32.w),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              if (isError) ...[
                Text(
                  l.business_lead_error_title,
                  textAlign: TextAlign.center,
                  style: text.heading4.semiBold().copyWith(
                        color: colors.text.heading,
                      ),
                ),
                Gap(8.h),
              ],
              Text(
                isError ? l.error_generic : l.business_lead_unavailable,
                textAlign: TextAlign.center,
                style: text.body.regular().copyWith(color: colors.text.secondary),
              ),
              Gap(24.h),
              MasrafyGradientButton(
                label: isError ? l.loan_setup_retry : l.business_lead_back_home,
                showChevron: false,
                onPressed: isError ? onRetry : () => context.router.maybePop(),
              ),
              if (!isError && onContact != null) ...[
                Gap(12.h),
                MasrafySecondaryButton(
                  label: l.business_lead_contact_team,
                  icon: Icon(
                    Icons.chat_outlined,
                    size: 20.r,
                    color: colors.success.main,
                  ),
                  onPressed: onContact,
                ),
              ],
            ],
          ),
        ),
      ),
    );
  }
}
