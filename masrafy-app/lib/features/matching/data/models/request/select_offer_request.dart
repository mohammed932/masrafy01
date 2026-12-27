/// Request DTO for `POST /api/v1/applications/{applicationId}/select-offer`.
/// The customer proceeds with one returned offer (Feature 008 user-intent gate).
class SelectOfferRequest {
  const SelectOfferRequest({
    required this.bankOfferId,
    required this.contactConsent,
  });

  final String bankOfferId;

  /// v37.14.0 — the customer ticked "I agree that Masrafy and the banks may
  /// contact me about this request". The screens do not enable sending without
  /// it, so this build always sends `true`; the field stays a value rather than
  /// a constant so the request says what the customer did.
  final bool contactConsent;

  Map<String, dynamic> toJson() => {
        'bankOfferId': bankOfferId,
        'contactConsent': contactConsent,
      };
}
