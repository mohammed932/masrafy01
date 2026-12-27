import 'dart:async';

import 'package:flutter/foundation.dart' show SynchronousFuture;

import '../cache/shared_prefs_service.dart';
import '../enums/storage_keys.dart';

/// Where the customer came from — the campaign of the link that opened the app.
///
/// The mortgage spec asks every request to carry its source: a lead from a
/// Facebook ad is followed up differently from one that found the app on its
/// own. The link's `utm_source` names it; a bare fragment (`…#facebook`) is
/// read too, as the owners' preview did. The LATEST one is kept, across
/// launches, and sent on `POST /v1/apply` and `POST /v1/business-leads`;
/// with none on file the request says [fallback].
///
/// Every value is normalized to the backend's shape (`^[a-z0-9-]{1,40}$`), so a
/// stored source can never make the server refuse a request: lowercase, every
/// other character a `-`, runs of `-` collapsed, `-` trimmed from both ends, cut
/// to 40. A link whose source normalizes to nothing changes nothing.
///
/// Fed by [observe], the router's deep-link transformer (`main.dart`): every
/// link the platform hands the app passes through it, cold start and warm.
class CampaignSourceService {
  CampaignSourceService(this._prefs);

  final SharedPrefsService _prefs;

  /// What a request says when no link named a campaign.
  static const String fallback = 'app';

  static const int _maxLength = 40;

  static final RegExp _outside = RegExp('[^a-z0-9-]');
  static final RegExp _dashes = RegExp('-{2,}');
  static final RegExp _edgeDashes = RegExp(r'^-+|-+$');

  /// A fragment that is one word (`facebook`, `spring-sale`) rather than a
  /// path, a query or an OAuth payload.
  static final RegExp _bareFragment = RegExp(r'^[^/?&=]+$');

  /// The campaign to send: the last one captured, else [fallback].
  String get current {
    final stored = _prefs.getString(StorageKeys.campaignSource.name);
    return (stored == null || stored.isEmpty) ? fallback : stored;
  }

  /// A `DeepLinkTransformer`: records the link's campaign, if it names one,
  /// and hands the link back untouched — routing is not this service's.
  Future<Uri> observe(Uri uri) {
    unawaited(capture(uri));
    return SynchronousFuture<Uri>(uri);
  }

  /// Keeps [uri]'s campaign as the current one. A link naming none leaves the
  /// stored one in place.
  Future<void> capture(Uri uri) async {
    final source = sourceOf(uri);
    if (source == null) return;
    await _prefs.setString(StorageKeys.campaignSource.name, source);
  }

  /// The normalized campaign [uri] names, or null: `utm_source` in the query,
  /// else in a query-shaped fragment (`#utm_source=…`), else a bare fragment
  /// (`#facebook`).
  static String? sourceOf(Uri uri) {
    final fromQuery = _param(uri.query);
    if (fromQuery != null) {
      final source = normalize(fromQuery);
      if (source != null) return source;
    }
    final fragment = uri.fragment;
    if (fragment.isEmpty) return null;
    if (fragment.contains('=')) {
      final fromFragment = _param(fragment);
      return fromFragment == null ? null : normalize(fromFragment);
    }
    if (!_bareFragment.hasMatch(fragment)) return null;
    return normalize(_decode(fragment));
  }

  /// [raw] in the backend's source shape, or null when nothing is left.
  static String? normalize(String raw) {
    var value = raw
        .trim()
        .toLowerCase()
        .replaceAll(_outside, '-')
        .replaceAll(_dashes, '-')
        .replaceAll(_edgeDashes, '');
    if (value.length > _maxLength) {
      value = value.substring(0, _maxLength).replaceAll(_edgeDashes, '');
    }
    return value.isEmpty ? null : value;
  }

  /// `utm_source` from a query string; null when absent or malformed.
  static String? _param(String query) {
    if (query.isEmpty) return null;
    try {
      return Uri.splitQueryString(query)['utm_source'];
    } on FormatException {
      return null;
    } on ArgumentError {
      return null;
    }
  }

  static String _decode(String value) {
    try {
      return Uri.decodeComponent(value);
    } on ArgumentError {
      return value;
    } on FormatException {
      return value;
    }
  }
}
