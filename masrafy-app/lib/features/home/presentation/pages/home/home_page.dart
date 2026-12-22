part of 'home.imports.dart';

/// Home / loan-type selection (Fresh): the brand row with support and saved
/// offers shortcuts, "Your loan advisor is ready" over the big question, the
/// four loan-type tiles in a 2 × 2 grid, and the "Your choice · Continue" bar
/// held above the shell's floating nav. Rendered as the Home tab of
/// `MainShellPage`, which owns the bottom nav — this is not a route of its own.
///
/// The four tiles are the constitution-locked categories (Principle II). Each
/// says what it is FOR, never a rate or a ceiling: those are bank data, and a
/// figure printed here could only be invented.
///
/// Everything rises in on first paint, one beat apart; the tab stays mounted,
/// so it does not replay on every tab switch.
class HomePage extends StatelessWidget {
  const HomePage({super.key});

  @override
  Widget build(BuildContext context) {
    return BlocProvider<HomeCubit>(
      create: (_) => getIt<HomeCubit>(),
      child: const _HomeView(),
    );
  }
}

class _HomeView extends StatelessWidget {
  const _HomeView();

  List<_LoanCardData> _cards(AppLocalizations l, MasrafyColorTheme colors) => [
        _LoanCardData(HomeLoanCategory.personal, Icons.toll_outlined,
            colors.primary.main, l.home_cat_personal, l.home_cat_personal_hint),
        _LoanCardData(HomeLoanCategory.mortgage, Icons.home_outlined,
            colors.info.main, l.home_cat_mortgage, l.home_cat_mortgage_hint),
        _LoanCardData(HomeLoanCategory.car, Icons.directions_car_outlined,
            colors.warning.main, l.home_cat_car, l.home_cat_car_hint),
        _LoanCardData(HomeLoanCategory.business, Icons.business_center_outlined,
            colors.success.main, l.home_cat_business, l.home_cat_business_hint),
      ];

  /// The picked loan's full name, for the "Your choice" bar.
  String _choiceName(AppLocalizations l, HomeLoanCategory c) => switch (c) {
        HomeLoanCategory.personal => l.home_choice_personal,
        HomeLoanCategory.mortgage => l.home_choice_mortgage,
        HomeLoanCategory.car => l.home_choice_car,
        HomeLoanCategory.business => l.home_choice_business,
      };

  @override
  Widget build(BuildContext context) {
    final colors = MasrafyColorTheme.of(context);
    final text = MasrafyTextTheme.of(context);
    final l = AppLocalizations.of(context);
    final cards = _cards(l, colors);
    void soon() => MasrafyToast.info(context, l.common_coming_soon);

    return BlocBuilder<HomeCubit, HomeState>(
      builder: (ctx, state) {
        final cubit = ctx.read<HomeCubit>();
        Widget card(int i) {
          final c = cards[i];
          return MasrafyStaggerIn(
            index: 2 + i,
            child: HomeLoanCard(
              icon: c.icon,
              hue: c.hue,
              title: c.title,
              hint: c.hint,
              selected: state.selected == c.category,
              onTap: () => cubit.selectCategory(c.category),
            ),
          );
        }

        return Scaffold(
          backgroundColor: colors.bg.layout,
          // The CTA rides above the shell's floating nav, never under content.
          bottomNavigationBar: Padding(
            padding: EdgeInsetsDirectional.fromSTEB(20.w, 8.h, 20.w, 4.h),
            child: MasrafyStaggerIn(
              index: 6,
              child: HomeChoiceBar(
                label: l.home_choice_label,
                choice: _choiceName(l, state.selected),
                continueLabel: l.home_continue,
                // Hands the category to the loan-setup wizard, which asks the
                // two questions this screen cannot answer: whether the customer
                // has a payslip, and which catalog names have a live bank
                // program under that answer.
                onContinue: !state.canContinue
                    ? null
                    : () => ctx.router.push(
                          LoanSetupRoute(categoryCode: state.selected.code),
                        ),
              ),
            ),
          ),
          body: SafeArea(
            bottom: false,
            child: SingleChildScrollView(
              physics: const BouncingScrollPhysics(
                parent: AlwaysScrollableScrollPhysics(),
              ),
              padding: EdgeInsetsDirectional.fromSTEB(
                MasrafyFresh.screenEdge,
                20.h,
                MasrafyFresh.screenEdge,
                24.h,
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  MasrafyStaggerIn(
                    index: 0,
                    child: Row(
                      children: [
                        Container(
                          width: 36.r,
                          height: 36.r,
                          decoration: BoxDecoration(
                            color: colors.primary.main,
                            borderRadius: BorderRadius.circular(12.r),
                          ),
                          child: Icon(
                            Icons.auto_awesome_rounded,
                            size: 18.r,
                            color: colors.white,
                          ),
                        ),
                        Gap(10.w),
                        Expanded(
                          child: Text(
                            l.home_brand,
                            style: text.heading5.extraBold().copyWith(
                                  fontSize: 19.sp,
                                  color: colors.text.heading,
                                ),
                          ),
                        ),
                        MasrafySquareIconButton(
                          icon: Icons.headset_mic_outlined,
                          color: colors.info.main,
                          semanticLabel: l.home_support_title,
                          onTap: soon,
                        ),
                        Gap(8.w),
                        MasrafySquareIconButton(
                          icon: Icons.favorite_border_rounded,
                          semanticLabel: l.account_row_saved_offers,
                          onTap: () =>
                              mainShellTab.value = MasrafyAppNavTab.loans,
                        ),
                      ],
                    ),
                  ),
                  Gap(22.h),
                  MasrafyStaggerIn(
                    index: 1,
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          l.home_subtitle,
                          style: text.bodySmall.bold().copyWith(
                                fontSize: 13.sp,
                                letterSpacing: 0.5.sp,
                                color: colors.primary.text,
                              ),
                        ),
                        Gap(8.h),
                        Text(
                          l.home_title,
                          style: text.display.copyWith(
                            height: 1.15,
                            color: colors.text.heading,
                          ),
                        ),
                      ],
                    ),
                  ),
                  Gap(22.h),
                  Row(
                    children: [
                      Expanded(child: card(0)),
                      Gap(12.w),
                      Expanded(child: card(1)),
                    ],
                  ),
                  Gap(12.h),
                  Row(
                    children: [
                      Expanded(child: card(2)),
                      Gap(12.w),
                      Expanded(child: card(3)),
                    ],
                  ),
                ],
              ),
            ),
          ),
        );
      },
    );
  }
}

class _LoanCardData {
  const _LoanCardData(this.category, this.icon, this.hue, this.title, this.hint);
  final HomeLoanCategory category;
  final IconData icon;
  final Color hue;
  final String title;
  final String hint;
}
