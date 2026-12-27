import 'package:equatable/equatable.dart';

/// One answer on the business-loan form, in both languages (the operator's
/// Manage-values list, read live by the server).
class BusinessLeadOptionEntity extends Equatable {
  const BusinessLeadOptionEntity({
    required this.key,
    required this.labelEn,
    required this.labelAr,
  });

  final String key;
  final String labelEn;
  final String labelAr;

  String label({required bool isAr}) => isAr ? labelAr : labelEn;

  @override
  List<Object?> get props => [key, labelEn, labelAr];
}

/// The Masrafy team's own number, for "Contact our team" on WhatsApp.
class BusinessLeadContactEntity extends Equatable {
  const BusinessLeadContactEntity({
    required this.phone,
    required this.whatsappUrl,
  });

  final String phone;

  /// A `wa.me` link; the request is added to it as `?text=`.
  final String whatsappUrl;

  @override
  List<Object?> get props => [phone, whatsappUrl];
}

/// `GET /v1/business-leads/form` (v37.11.0): what the business-loan form
/// offers, and what the account already knows to start the contact fields with.
///
/// The company SIZE each revenue band is filed under is not here — the server
/// works it out from the band and never sends it (spec: never shown to the
/// customer).
class BusinessLeadFormEntity extends Equatable {
  const BusinessLeadFormEntity({
    required this.activities,
    required this.revenues,
    required this.contact,
    required this.prefillPhone,
    required this.prefillName,
  });

  final List<BusinessLeadOptionEntity> activities;
  final List<BusinessLeadOptionEntity> revenues;

  /// Null while the team's support settings hold no WhatsApp link: the form
  /// then offers "Request a call" alone.
  final BusinessLeadContactEntity? contact;

  /// The account's mobile, as typed at home (`010…`), or null.
  final String? prefillPhone;

  /// The account holder's name, or null.
  final String? prefillName;

  bool get isUsable => activities.isNotEmpty && revenues.isNotEmpty;

  @override
  List<Object?> get props =>
      [activities, revenues, contact, prefillPhone, prefillName];
}
