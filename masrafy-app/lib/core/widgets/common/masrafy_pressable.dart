import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import 'package:app/core/theme/masrafy_fresh.dart';

/// Tap target that sinks a fraction while the finger is down — the Fresh press
/// feedback shared by cards, tiles, chips and header buttons, so every
/// tappable surface answers the touch before its state has had time to change.
///
/// No ripple: the cards are white plates on a Mist page, where an ink splash
/// reads as a smudge. The scale is the whole acknowledgement. A null [onTap]
/// renders the child inert (no scale, no semantics button).
class MasrafyPressable extends StatefulWidget {
  const MasrafyPressable({
    super.key,
    required this.child,
    required this.onTap,
    this.scale = 0.97,
    this.haptic = false,
    this.semanticLabel,
    this.selected,
  });

  final Widget child;
  final VoidCallback? onTap;

  /// Size while pressed. 0.97 for cards; smaller targets press deeper.
  final double scale;

  /// Fire a selection click on tap — for choices, not for navigation.
  final bool haptic;

  final String? semanticLabel;
  final bool? selected;

  @override
  State<MasrafyPressable> createState() => _MasrafyPressableState();
}

class _MasrafyPressableState extends State<MasrafyPressable> {
  bool _pressed = false;

  void _set(bool value) {
    if (_pressed != value) setState(() => _pressed = value);
  }

  @override
  Widget build(BuildContext context) {
    final enabled = widget.onTap != null;
    return Semantics(
      button: enabled,
      enabled: enabled,
      selected: widget.selected,
      label: widget.semanticLabel,
      child: GestureDetector(
        behavior: HitTestBehavior.opaque,
        onTap: enabled
            ? () {
                if (widget.haptic) HapticFeedback.selectionClick();
                widget.onTap!();
              }
            : null,
        onTapDown: enabled ? (_) => _set(true) : null,
        onTapUp: enabled ? (_) => _set(false) : null,
        onTapCancel: enabled ? () => _set(false) : null,
        child: AnimatedScale(
          scale: _pressed ? widget.scale : 1,
          duration: MasrafyFresh.fast,
          curve: MasrafyFresh.ease,
          // A semantic label REPLACES what the child would read, so a card
          // is announced once ("Profile, button"), not label + its texts.
          child: widget.semanticLabel == null
              ? widget.child
              : ExcludeSemantics(child: widget.child),
        ),
      ),
    );
  }
}
