import 'package:app/features/business_lead/domain/entities/business_lead_created_entity.dart';

/// `POST /v1/business-leads` response (v37.11.0).
class BusinessLeadCreatedModel {
  const BusinessLeadCreatedModel({required this.id, required this.phone});

  factory BusinessLeadCreatedModel.fromJson(Map<String, dynamic> json) =>
      BusinessLeadCreatedModel(
        id: json['id'] as String? ?? '',
        phone: json['phone'] as String? ?? '',
      );

  final String id;
  final String phone;

  BusinessLeadCreatedEntity toEntity() =>
      BusinessLeadCreatedEntity(id: id, phone: phone);
}
