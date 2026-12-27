/// `POST /v1/business-leads` body (v37.11.0) — a typed request, as every
/// method taking more than two values (A28).
///
/// [phone] goes as typed: the server reads Arabic digits, `+20` / `0020` and a
/// local `010…` itself, and is the one that decides what is a callable number.
/// No company size: the server works it out from [revenueKey].
class BusinessLeadRequest {
  const BusinessLeadRequest({
    required this.activityKey,
    required this.revenueKey,
    required this.phone,
    required this.contactName,
    required this.language,
    required this.source,
  });

  final String activityKey;
  final String revenueKey;
  final String phone;

  /// "Your name or company" — optional; blank is left out.
  final String contactName;

  /// `ar` | `en` — the language the form was filled in.
  final String language;

  /// v37.14.0 — the campaign the customer came from (`utm_source` of the link
  /// that opened the app, else `app`; `CampaignSourceService`).
  final String source;

  Map<String, dynamic> toJson() => {
        'activityKey': activityKey,
        'revenueKey': revenueKey,
        'phone': phone,
        if (contactName.trim().isNotEmpty) 'contactName': contactName.trim(),
        'language': language,
        'source': source,
      };
}
