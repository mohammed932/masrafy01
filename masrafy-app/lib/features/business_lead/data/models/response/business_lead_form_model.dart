import 'package:app/features/business_lead/domain/entities/business_lead_form_entity.dart';

/// `GET /v1/business-leads/form` response (v37.11.0). An answer with no key
/// is dropped rather than drawn as a blank card.
class BusinessLeadFormModel {
  const BusinessLeadFormModel({
    required this.activities,
    required this.revenues,
    required this.contact,
    required this.prefillPhone,
    required this.prefillName,
  });

  factory BusinessLeadFormModel.fromJson(Map<String, dynamic> json) {
    final contact = json['contact'];
    final prefill = json['prefill'];
    return BusinessLeadFormModel(
      activities: _options(json['activities']),
      revenues: _options(json['revenues']),
      contact: contact is Map<String, dynamic> &&
              (contact['whatsappUrl'] as String? ?? '').isNotEmpty
          ? BusinessLeadContactEntity(
              phone: contact['phone'] as String? ?? '',
              whatsappUrl: contact['whatsappUrl'] as String,
            )
          : null,
      prefillPhone:
          prefill is Map<String, dynamic> ? prefill['phone'] as String? : null,
      prefillName: prefill is Map<String, dynamic>
          ? prefill['contactName'] as String?
          : null,
    );
  }

  final List<BusinessLeadOptionEntity> activities;
  final List<BusinessLeadOptionEntity> revenues;
  final BusinessLeadContactEntity? contact;
  final String? prefillPhone;
  final String? prefillName;

  BusinessLeadFormEntity toEntity() => BusinessLeadFormEntity(
        activities: activities,
        revenues: revenues,
        contact: contact,
        prefillPhone: prefillPhone,
        prefillName: prefillName,
      );

  static List<BusinessLeadOptionEntity> _options(Object? raw) => [
        for (final item in raw is List ? raw : const [])
          if (item is Map<String, dynamic> &&
              (item['key'] as String? ?? '').isNotEmpty)
            BusinessLeadOptionEntity(
              key: item['key'] as String,
              labelEn: item['labelEn'] as String? ?? '',
              labelAr: item['labelAr'] as String? ?? '',
            ),
      ];
}
