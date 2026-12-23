part of 'splash.imports.dart';

/// Startup gate screen — the animated splash of the "Fresh" design (Masrafy —
/// Fresh › Splash screen), played from the Lottie
/// [MasrafyAssets.splashAnimation]: on the brand navy the eye's halves slide
/// together, the spark spins up with a ring pulse, the mark lifts, the
/// bilingual wordmark rises under it, the tagline fades in and a bar sweeps
/// full. It plays once while [SplashCubit] resolves the destination, and the
/// screen leaves when BOTH are done — never mid-animation, never before the
/// session is known. Under reduced motion it shows the last frame and leaves
/// as soon as the cubit has decided. UI-only (Principle XXXVI); decision
/// logic lives in the cubit.
@RoutePage()
class SplashPage extends StatelessWidget {
  const SplashPage({super.key});

  @override
  Widget build(BuildContext context) {
    return BlocProvider<SplashCubit>(
      create: (_) => getIt<SplashCubit>()..decide(),
      child: const _SplashView(),
    );
  }
}

class _SplashView extends StatefulWidget {
  const _SplashView();

  @override
  State<_SplashView> createState() => _SplashViewState();
}

class _SplashViewState extends State<_SplashView>
    with SingleTickerProviderStateMixin {
  /// The Lottie's own frame, in design px; the tagline is placed in it.
  static const _frame = Size(390, 844);

  /// The Lottie's tagline is English drawn as shapes, so it is hidden and the
  /// localized line is drawn in its place, on the same timing: frames
  /// 138 → 164 of 216, eased `(.2, .8) (.2, 1)`.
  static const _taglineLayer = 'Tagline';
  static const _taglineIn = (start: 138 / 216, end: 164 / 216);
  static const Curve _taglineCurve = Cubic(0.2, 0.8, 0.2, 1);
  static const _taglineCentreY = 804.0;

  late final AnimationController _motion = AnimationController(vsync: this)
    ..addStatusListener((status) {
      if (status == AnimationStatus.completed) _onPlayed();
    });

  bool _played = false;
  bool _left = false;
  SplashDestination? _destination;

  @override
  void dispose() {
    _motion.dispose();
    super.dispose();
  }

  void _onLoaded(LottieComposition composition) {
    if (!mounted) return;
    _motion.duration = composition.duration;
    if (MasrafyFresh.reduceMotion(context)) {
      _motion.value = 1;
      _onPlayed();
    } else {
      _motion.forward();
    }
  }

  void _onPlayed() {
    _played = true;
    _leave();
  }

  void _onResolved(SplashDestination destination) {
    _destination = destination;
    _leave();
  }

  /// Leaves once — after the animation has played and the cubit has decided.
  void _leave() {
    final destination = _destination;
    if (!mounted || _left || !_played || destination == null) return;
    _left = true;
    switch (destination) {
      case SplashDestination.onboarding:
        context.router.replaceAll([const OnboardingRoute()]);
      case SplashDestination.login:
        context.router.replaceAll([const LoginRoute()]);
      case SplashDestination.home:
        context.router.replaceAll([MainShellRoute()]);
    }
  }

  double _taglineOpacity(double t) {
    final (:start, :end) = _taglineIn;
    if (t <= start) return 0;
    if (t >= end) return 1;
    return _taglineCurve.transform((t - start) / (end - start));
  }

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    // Sized in the Lottie's own px: the FittedBox below scales both together.
    final tagline = MasrafyTextTheme.of(context).bodySmall.copyWith(
          fontSize: 13,
          height: 1.2,
          fontWeight: FontWeight.w500,
          letterSpacing: 0.02 * 13,
          color: MasrafySplashColors.tagline,
        );

    return AnnotatedRegion<SystemUiOverlayStyle>(
      value: SystemUiOverlayStyle.light,
      child: Scaffold(
        // The Lottie is contained, not cropped; the same navy fills whatever
        // a screen of another shape leaves around it.
        backgroundColor: MasrafySplashColors.ground,
        body: BlocListener<SplashCubit, SplashState>(
          listenWhen: (p, c) => !p.resolved && c.resolved,
          listener: (_, state) => _onResolved(state.destination!),
          child: SizedBox.expand(
            child: FittedBox(
              child: SizedBox.fromSize(
                size: _frame,
                child: Stack(
                  children: [
                    Positioned.fill(
                      child: Semantics(
                        image: true,
                        label: l.splash_brand_label,
                        child: Lottie.asset(
                          MasrafyAssets.splashAnimation,
                          controller: _motion,
                          fit: BoxFit.fill,
                          frameRate: FrameRate.max,
                          delegates: LottieDelegates(
                            values: [
                              ValueDelegate.transformOpacity(
                                const [_taglineLayer],
                                value: 0,
                              ),
                            ],
                          ),
                          onLoaded: _onLoaded,
                          // An animation that cannot load must not hold the
                          // app on the splash: count it as played.
                          errorBuilder: (_, __, ___) {
                            WidgetsBinding.instance
                                .addPostFrameCallback((_) => _onPlayed());
                            return const SizedBox.shrink();
                          },
                        ),
                      ),
                    ),
                    Positioned(
                      left: 0,
                      right: 0,
                      top: _taglineCentreY - 10,
                      height: 20,
                      child: Center(
                        child: AnimatedBuilder(
                          animation: _motion,
                          builder: (_, child) => Opacity(
                            opacity: _taglineOpacity(_motion.value),
                            child: child,
                          ),
                          child: Text(l.splash_tagline, style: tagline),
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
