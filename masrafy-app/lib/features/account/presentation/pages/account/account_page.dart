part of 'account.imports.dart';

/// Account menu (Fresh): the big title, the profile as the lead card, the
/// settings / saved / applications rows grouped in one card, the support card,
/// and Log out on its own red-tinted card. Everything rises in one beat apart.
/// Rendered as the Menu tab of `MainShellPage`, which owns the bottom nav —
/// this is not a route of its own. The rows are static UI data, so no cubit is
/// needed.
class AccountPage extends StatelessWidget {
  const AccountPage({super.key});

  @override
  Widget build(BuildContext context) {
    final colors = MasrafyColorTheme.of(context);
    final l = AppLocalizations.of(context);
    void soon() => MasrafyToast.info(context, l.common_coming_soon);

    Future<void> logout() async {
      final confirmed = await MasrafyConfirmDialog.show(
        context,
        title: l.account_logout_confirm_title,
        message: l.account_logout_confirm_message,
        cancelLabel: l.account_logout_confirm_cancel,
        confirmLabel: l.account_logout_confirm_action,
        isDestructive: true,
      );
      if (!confirmed) return;
      await getIt<AuthUseCase>().logout();
      if (!context.mounted) return;
      await context.router.replaceAll([const LoginRoute()]);
    }

    final rows = <_AccountMenuItem>[
      _AccountMenuItem(
        icon: Icons.verified_user_outlined,
        color: colors.primary.main,
        title: l.account_row_settings_security,
        onTap: () => context.router.push(const SettingsSecurityRoute()),
      ),
      _AccountMenuItem(
        icon: Icons.favorite_border_rounded,
        color: colors.error.main,
        title: l.account_row_saved_offers,
        onTap: () => context.router.push(SavedOffersRoute()),
      ),
      _AccountMenuItem(
        icon: Icons.description_outlined,
        color: colors.success.main,
        title: l.account_row_previous_applications,
        onTap: () => context.router.push(const PreviousApplicationsRoute()),
      ),
    ];

    return Scaffold(
      backgroundColor: colors.bg.layout,
      body: SafeArea(
        bottom: false,
        child: SingleChildScrollView(
          physics: const BouncingScrollPhysics(
            parent: AlwaysScrollableScrollPhysics(),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              MasrafyBackTitleHeader(title: l.account_title),
              Gap(10.h),
              Padding(
                padding: EdgeInsetsDirectional.symmetric(
                  horizontal: MasrafyFresh.screenEdge,
                ),
                child: Column(
                  children: [
                    MasrafyStaggerIn(
                      index: 0,
                      child: _ProfileCard(
                        onTap: () => context.router.push(const ProfileRoute()),
                      ),
                    ),
                    Gap(18.h),
                    MasrafyStaggerIn(
                      index: 1,
                      child: Container(
                        padding: EdgeInsets.symmetric(vertical: 6.h),
                        decoration: MasrafyFresh.card(colors),
                        child: Column(
                          children: [
                            for (var i = 0; i < rows.length; i++) ...[
                              if (i > 0)
                                Padding(
                                  padding: EdgeInsetsDirectional.symmetric(
                                    horizontal: 16.w,
                                  ),
                                  child: Divider(
                                    height: 1,
                                    thickness: 1,
                                    color: colors.border.split,
                                  ),
                                ),
                              AccountMenuTile(
                                icon: rows[i].icon,
                                iconColor: rows[i].color,
                                title: rows[i].title,
                                onTap: rows[i].onTap,
                              ),
                            ],
                          ],
                        ),
                      ),
                    ),
                    Gap(18.h),
                    MasrafyStaggerIn(
                      index: 2,
                      child: MasrafySupportCard(
                        label: l.home_support_label,
                        title: l.home_support_title,
                        onTap: soon,
                      ),
                    ),
                    Gap(18.h),
                    MasrafyStaggerIn(
                      index: 3,
                      child: Container(
                        padding: EdgeInsets.symmetric(vertical: 4.h),
                        decoration: MasrafyFresh.card(colors, radius: 20.r),
                        child: AccountMenuTile(
                          icon: Icons.logout_rounded,
                          iconColor: colors.error.main,
                          title: l.account_row_logout,
                          onTap: logout,
                          destructive: true,
                        ),
                      ),
                    ),
                    Gap(24.h),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// The profile entry as the page's lead card: the Bank-blue person tile, the
/// "Profile" title and what tapping it does, on the blue-tinted plate.
class _ProfileCard extends StatelessWidget {
  const _ProfileCard({required this.onTap});

  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final colors = MasrafyColorTheme.of(context);
    final text = MasrafyTextTheme.of(context);
    final l = AppLocalizations.of(context);
    return MasrafyPressable(
      onTap: onTap,
      semanticLabel: '${l.account_row_profile}, ${l.account_profile_hint}',
      child: Container(
        padding: EdgeInsetsDirectional.all(18.r),
        decoration: MasrafyFresh.card(
          colors,
          radius: 24.r,
          color: colors.primary.bg,
          borderColor: colors.primary.border,
        ),
        child: Row(
          children: [
            Container(
              width: 56.r,
              height: 56.r,
              decoration: BoxDecoration(
                color: colors.primary.main,
                borderRadius: BorderRadius.circular(18.r),
              ),
              child: Icon(
                Icons.person_outline_rounded,
                size: 28.r,
                color: colors.white,
              ),
            ),
            Gap(14.w),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    l.account_row_profile,
                    style: text.heading5.extraBold().copyWith(
                          fontSize: 18.sp,
                          color: colors.text.heading,
                        ),
                  ),
                  Gap(3.h),
                  Text(
                    l.account_profile_hint,
                    style: text.bodySmall.copyWith(
                      fontSize: 13.sp,
                      color: colors.text.secondary,
                    ),
                  ),
                ],
              ),
            ),
            Icon(
              Icons.chevron_right_rounded,
              size: 22.r,
              color: colors.text.secondary,
            ),
          ],
        ),
      ),
    );
  }
}

/// Static description of one [AccountMenuTile] row.
class _AccountMenuItem {
  const _AccountMenuItem({
    required this.icon,
    required this.color,
    required this.title,
    required this.onTap,
  });

  final IconData icon;
  final Color color;
  final String title;
  final VoidCallback onTap;
}
