part of 'profile.imports.dart';

/// Profile (Fresh): the glass back button and title, the ringed photo with the
/// name and a National-ID pill under it, then two read-only cards — Personal
/// information and Contact details — each with a blue "Edit" link. Both links
/// open the one Edit profile screen and merge what it saved. The single
/// route-level widget for this file (Principle XXXVI).
@RoutePage()
class ProfilePage extends StatelessWidget {
  const ProfilePage({super.key});

  @override
  Widget build(BuildContext context) {
    return BlocProvider<ProfileCubit>(
      create: (_) => getIt<ProfileCubit>()..load(),
      child: const _ProfileView(),
    );
  }
}

class _ProfileView extends StatelessWidget {
  const _ProfileView();

  @override
  Widget build(BuildContext context) {
    final colors = MasrafyColorTheme.of(context);
    final l = AppLocalizations.of(context);

    return Scaffold(
      backgroundColor: colors.bg.layout,
      bottomNavigationBar:
          const MasrafyShellNavBar(active: MasrafyAppNavTab.menu),
      body: SafeArea(
        bottom: false,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            MasrafyBackTitleHeader(
              title: l.profile_title,
              onBack: () => context.router.maybePop(),
            ),
            Expanded(
              child: BlocBuilder<ProfileCubit, ProfileState>(
                builder: (ctx, state) {
                  final cubit = ctx.read<ProfileCubit>();
                  if (state.isLoading) return const _ProfileShimmer();
                  if (state.isError || state.data == null) {
                    return MasrafyFetchErrorState(onRetry: cubit.load);
                  }
                  return _ProfileBody(
                    data: state.data!,
                    idOnFile: state.idOnFile,
                    onEdit: () => _edit(ctx, cubit, state.data!),
                  );
                },
              ),
            ),
          ],
        ),
      ),
    );
  }

  /// Opens Edit profile; merges what it saved at once, then re-pulls `/me` on
  /// EVERY return, not just after Save: the photo and the National ID upload
  /// the moment they are picked, so leaving by the back button (or a swipe /
  /// system back, which pop no result) has already changed server state.
  Future<void> _edit(
    BuildContext ctx,
    ProfileCubit cubit,
    ProfileData data,
  ) async {
    final updated =
        await ctx.router.push<ProfileData>(ProfileEditRoute(initial: data));
    if (updated != null) cubit.apply(updated);
    await cubit.load(silent: true);
  }
}

/// Loaded profile: photo, name and ID pill, then the two cards. Rows the
/// backend has no source for (National ID number, password-changed date) are
/// left out.
class _ProfileBody extends StatelessWidget {
  const _ProfileBody({
    required this.data,
    required this.idOnFile,
    required this.onEdit,
  });

  final ProfileData data;

  /// `null` while the server has not answered — no pill rather than a guess.
  final bool? idOnFile;
  final VoidCallback onEdit;

  @override
  Widget build(BuildContext context) {
    final colors = MasrafyColorTheme.of(context);
    final text = MasrafyTextTheme.of(context);
    final l = AppLocalizations.of(context);
    final locale = Localizations.localeOf(context).toString();
    final dob = DateFormat('d MMMM y', locale).format(data.birthday);
    final phone = '${data.dialCode} ${data.phone}'.trim();

    return SingleChildScrollView(
      physics: const BouncingScrollPhysics(
        parent: AlwaysScrollableScrollPhysics(),
      ),
      padding: EdgeInsetsDirectional.fromSTEB(
        MasrafyFresh.screenEdge,
        10.h,
        MasrafyFresh.screenEdge,
        28.h,
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          MasrafyStaggerIn(
            index: 0,
            child: Column(
              children: [
                ProfileAvatar(size: 104.r, fallbackUrl: data.photoUrl),
                Gap(10.h),
                Text(
                  data.fullName,
                  textAlign: TextAlign.center,
                  style: text.heading4.extraBold().copyWith(
                        fontSize: 20.sp,
                        color: colors.text.heading,
                      ),
                ),
                // Fixed slot so the cards below do not jump when the status
                // read lands a beat after `/me`.
                SizedBox(
                  height: 36.h,
                  child: Center(
                    child: AnimatedSwitcher(
                      duration: MasrafyFresh.medium,
                      child: switch (idOnFile) {
                        null => const SizedBox.shrink(),
                        true => ProfileStatusPill(
                            key: const ValueKey('id-on-file'),
                            label: l.profile_id_on_file,
                            done: true,
                          ),
                        false => MasrafyPressable(
                            key: const ValueKey('id-missing'),
                            onTap: onEdit,
                            scale: 0.95,
                            semanticLabel: l.profile_id_missing,
                            child: ProfileStatusPill(
                              label: l.profile_id_missing,
                              done: false,
                            ),
                          ),
                      },
                    ),
                  ),
                ),
              ],
            ),
          ),
          Gap(6.h),
          MasrafyStaggerIn(
            index: 1,
            child: ProfileInfoCard(
              title: l.profile_section_personal,
              editLabel: l.profile_edit,
              onEdit: onEdit,
              rows: [
                ProfileFieldRow(
                  icon: Icons.person_outline_rounded,
                  label: l.profile_first_name,
                  value: data.firstName,
                ),
                ProfileFieldRow(
                  icon: Icons.person_outline_rounded,
                  label: l.profile_last_name,
                  value: data.lastName,
                ),
                ProfileFieldRow(
                  icon: Icons.calendar_today_outlined,
                  label: l.profile_dob,
                  value: dob,
                  showDivider: false,
                  trailing: Tooltip(
                    message: l.profile_dob_locked,
                    child: Icon(
                      Icons.lock_outline_rounded,
                      size: 18.r,
                      color: colors.text.tertiary,
                    ),
                  ),
                ),
              ],
            ),
          ),
          Gap(18.h),
          MasrafyStaggerIn(
            index: 2,
            child: ProfileInfoCard(
              title: l.profile_section_contact,
              editLabel: l.profile_edit,
              onEdit: onEdit,
              rows: [
                ProfileFieldRow(
                  icon: Icons.phone_outlined,
                  label: l.profile_phone,
                  value: phone,
                  showDivider: data.email.isNotEmpty,
                ),
                if (data.email.isNotEmpty)
                  ProfileFieldRow(
                    icon: Icons.mail_outline_rounded,
                    label: l.profile_email,
                    value: data.email,
                    showDivider: false,
                  ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

/// Shape-matched loading skeleton (Principle XXXIV): the photo, name and pill,
/// then two cards of icon rows — the same rhythm as the loaded screen.
class _ProfileShimmer extends StatelessWidget {
  const _ProfileShimmer();

  @override
  Widget build(BuildContext context) {
    return MasrafyShimmer(
      child: SingleChildScrollView(
        physics: const NeverScrollableScrollPhysics(),
        padding: EdgeInsetsDirectional.fromSTEB(
          MasrafyFresh.screenEdge,
          10.h,
          MasrafyFresh.screenEdge,
          28.h,
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Center(child: MasrafyShimmerCircle(diameter: 104)),
            Gap(12.h),
            Center(child: MasrafyShimmerBox(width: 150, height: 20, radius: 8)),
            Gap(10.h),
            Center(child: MasrafyShimmerBox(width: 160, height: 24, radius: 12)),
            Gap(18.h),
            const _ShimmerCard(rows: 3),
            Gap(18.h),
            const _ShimmerCard(rows: 2),
          ],
        ),
      ),
    );
  }
}

class _ShimmerCard extends StatelessWidget {
  const _ShimmerCard({required this.rows});

  final int rows;

  /// Per-row value widths so the skeleton reads as varied content rather than
  /// identical bars.
  static const _valueWidths = <double>[132, 110, 150, 170];

  @override
  Widget build(BuildContext context) {
    final colors = MasrafyColorTheme.of(context);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Row(
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [
            MasrafyShimmerBox(width: 150, height: 12, radius: 6),
            MasrafyShimmerBox(width: 44, height: 14, radius: 7),
          ],
        ),
        Gap(14.h),
        // Transparent fill: `Shimmer.fromColors` masks every opaque pixel of
        // its subtree, so a filled card would sweep as one solid blob. Only the
        // edge and the placeholder boxes stay opaque.
        Container(
          decoration: BoxDecoration(
            color: Colors.transparent,
            borderRadius: BorderRadius.circular(20.r),
            border: Border.all(color: colors.border.main),
          ),
          child: Column(
            children: [
              for (var i = 0; i < rows; i++)
                Padding(
                  padding: EdgeInsetsDirectional.symmetric(
                    horizontal: 16.w,
                    vertical: 14.h,
                  ),
                  child: Row(
                    children: [
                      MasrafyShimmerBox(width: 40, height: 40, radius: 12),
                      Gap(14.w),
                      Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          MasrafyShimmerBox(width: 70, height: 10, radius: 5),
                          Gap(8.h),
                          MasrafyShimmerBox(
                            width: _valueWidths[i % _valueWidths.length],
                            height: 14,
                            radius: 7,
                          ),
                        ],
                      ),
                    ],
                  ),
                ),
            ],
          ),
        ),
      ],
    );
  }
}
