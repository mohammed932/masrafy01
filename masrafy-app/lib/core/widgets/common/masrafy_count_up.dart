import 'package:flutter/material.dart';

import 'package:app/core/theme/masrafy_fresh.dart';

/// A whole-number figure that counts up from zero when it first appears —
/// the monthly payment, the interest, the total.
///
/// Money is exact (Principle I): the animation only ever paints whole numbers
/// on the way, and its LAST frame is `format(value)` itself, so the figure the
/// customer is left reading is the server's, never a rounded intermediate.
/// Reduced motion paints the final figure at once.
class MasrafyCountUp extends StatelessWidget {
  const MasrafyCountUp({
    super.key,
    required this.value,
    required this.format,
    this.style,
    this.duration,
    this.maxLines = 1,
  });

  final int value;
  final String Function(int value) format;
  final TextStyle? style;
  final Duration? duration;
  final int maxLines;

  @override
  Widget build(BuildContext context) {
    final finalText = format(value);
    if (MasrafyFresh.reduceMotion(context) || value <= 0) {
      return Text(finalText, style: style, maxLines: maxLines);
    }
    return TweenAnimationBuilder<double>(
      tween: Tween<double>(begin: 0, end: 1),
      duration: duration ?? const Duration(milliseconds: 900),
      curve: Curves.easeOutQuart,
      builder: (_, t, __) => Text(
        t >= 1 ? finalText : format((value * t).floor()),
        style: style,
        maxLines: maxLines,
      ),
    );
  }
}
