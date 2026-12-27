import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:flutter_svg/flutter_svg.dart';

import 'package:app/core/theme/colors/masrafy_color_theme.dart';
import 'package:app/core/theme/masrafy_fresh.dart';
import 'package:app/core/theme/typography/masrafy_text_theme.dart';
import 'package:app/core/utils/masrafy_assets.dart';

/// The three customer-app tabs.
enum MasrafyAppNavTab { loans, home, menu }

/// Customer-app bottom navigation — My Loans / Home / Account — as the Fresh
/// floating pill: a white glass bar 20 off the screen edges, 68 tall, 24
/// radius, three equal tabs (glyph over an 11/600 label).
///
/// The active tab sits on a soft Bank-blue wash that SLIDES between tabs
/// rather than jumping, and its glyph turns blue while the others stay slate.
/// Each tap fires `HapticFeedback.selectionClick()`; the host wires callbacks.
/// Shared by the shell and every screen pushed above it (Principle XXXIII).
class MasrafyAppBottomNav extends StatelessWidget {
  const MasrafyAppBottomNav({
    super.key,
    required this.active,
    required this.loansLabel,
    required this.homeLabel,
    required this.menuLabel,
    this.onLoans,
    this.onHome,
    this.onMenu,
  });

  final MasrafyAppNavTab active;
  final String loansLabel;
  final String homeLabel;
  final String menuLabel;
  final VoidCallback? onLoans;
  final VoidCallback? onHome;
  final VoidCallback? onMenu;

  @override
  Widget build(BuildContext context) {
    final colors = MasrafyColorTheme.of(context);
    final tabs = [
      (MasrafyAppNavTab.loans, MasrafyAssets.kNavLoans, loansLabel, onLoans),
      (MasrafyAppNavTab.home, MasrafyAssets.kNavHome, homeLabel, onHome),
      (MasrafyAppNavTab.menu, MasrafyAssets.kNavAccount, menuLabel, onMenu),
    ];
    final index = tabs.indexWhere((t) => t.$1 == active);
    final pad = 8.r;

    return ColoredBox(
      // The strip around the floating pill is the page itself.
      color: colors.bg.layout,
      child: SafeArea(
        top: false,
        minimum: EdgeInsets.only(bottom: 12.h),
        child: Padding(
          padding: EdgeInsetsDirectional.fromSTEB(20.w, 4.h, 20.w, 8.h),
          child: Container(
            height: 68.h,
            padding: EdgeInsets.all(pad),
            decoration: MasrafyFresh.card(colors, radius: 24.r).copyWith(
              boxShadow: [
                ...MasrafyFresh.shadow(colors),
                BoxShadow(
                  color: colors.text.heading.withValues(
                    alpha: colors.brightness == Brightness.dark ? 0 : 0.06,
                  ),
                  blurRadius: 24,
                  offset: const Offset(0, 8),
                ),
              ],
            ),
            child: LayoutBuilder(
              builder: (context, box) {
                final gap = 6.w;
                final tabWidth = (box.maxWidth - gap * (tabs.length - 1)) /
                    tabs.length;
                return Stack(
                  children: [
                    // The sliding wash under the active tab.
                    AnimatedPositionedDirectional(
                      duration: MasrafyFresh.medium,
                      curve: MasrafyFresh.emphasized,
                      start: index * (tabWidth + gap),
                      top: 0,
                      bottom: 0,
                      width: tabWidth,
                      child: DecoratedBox(
                        decoration: BoxDecoration(
                          color: colors.primary.main.withValues(alpha: 0.14),
                          borderRadius: BorderRadius.circular(18.r),
                        ),
                      ),
                    ),
                    Row(
                      children: [
                        for (var i = 0; i < tabs.length; i++) ...[
                          if (i > 0) SizedBox(width: gap),
                          Expanded(
                            child: _NavTab(
                              asset: tabs[i].$2,
                              label: tabs[i].$3,
                              isActive: i == index,
                              onTap: tabs[i].$4,
                            ),
                          ),
                        ],
                      ],
                    ),
                  ],
                );
              },
            ),
          ),
        ),
      ),
    );
  }
}

/// One tab: glyph over label. The active one's glyph turns Bank blue and
/// rises a hair; a press sinks the whole tab.
class _NavTab extends StatefulWidget {
  const _NavTab({
    required this.asset,
    required this.label,
    required this.isActive,
    required this.onTap,
  });

  final String asset;
  final String label;
  final bool isActive;
  final VoidCallback? onTap;

  @override
  State<_NavTab> createState() => _NavTabState();
}

class _NavTabState extends State<_NavTab> {
  bool _pressed = false;

  void _setPressed(bool value) {
    if (_pressed != value) setState(() => _pressed = value);
  }

  void _handleTap() {
    HapticFeedback.selectionClick();
    widget.onTap?.call();
  }

  @override
  Widget build(BuildContext context) {
    final colors = MasrafyColorTheme.of(context);
    final text = MasrafyTextTheme.of(context);
    final isActive = widget.isActive;
    final glyphColor = isActive ? colors.primary.main : colors.text.secondary;

    return Semantics(
      button: true,
      selected: isActive,
      label: widget.label,
      excludeSemantics: true,
      child: GestureDetector(
        behavior: HitTestBehavior.opaque,
        onTap: _handleTap,
        onTapDown: (_) => _setPressed(true),
        onTapUp: (_) => _setPressed(false),
        onTapCancel: () => _setPressed(false),
        child: AnimatedScale(
          scale: _pressed ? 0.92 : 1,
          duration: MasrafyFresh.fast,
          curve: MasrafyFresh.ease,
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              AnimatedSlide(
                offset: Offset(0, isActive ? -0.04 : 0),
                duration: MasrafyFresh.medium,
                curve: MasrafyFresh.ease,
                child: TweenAnimationBuilder<Color?>(
                  tween: ColorTween(end: glyphColor),
                  duration: MasrafyFresh.medium,
                  builder: (_, color, __) => SvgPicture.asset(
                    widget.asset,
                    width: 22.r,
                    height: 22.r,
                    colorFilter: ColorFilter.mode(
                      color ?? glyphColor,
                      BlendMode.srcIn,
                    ),
                  ),
                ),
              ),
              SizedBox(height: 3.h),
              AnimatedDefaultTextStyle(
                duration: MasrafyFresh.medium,
                style: text.caption.semiBold().copyWith(
                      fontSize: 11.sp,
                      height: 1.2,
                      color: isActive
                          ? colors.text.heading
                          : colors.text.secondary,
                    ),
                child: Text(
                  widget.label,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
