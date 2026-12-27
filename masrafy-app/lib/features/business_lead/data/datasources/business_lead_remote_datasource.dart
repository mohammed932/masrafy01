import 'package:injectable/injectable.dart';

import 'package:app/core/architecture/base_remote_data_source.dart';
import 'package:app/core/network/api_strings.dart';
import 'package:app/core/network/endpoint.dart';
import 'package:app/features/business_lead/data/models/request/business_lead_request.dart';
import 'package:app/features/business_lead/data/models/response/business_lead_created_model.dart';
import 'package:app/features/business_lead/data/models/response/business_lead_form_model.dart';

/// The business-loan form (v37.11.0): a LEAD for the Masrafy team to call,
/// not an application — nothing is matched or quoted.
@injectable
class BusinessLeadRemoteDataSource extends BaseRemoteDataSource {
  BusinessLeadRemoteDataSource(super.appNetwork);

  Future<BusinessLeadFormModel> form() async {
    final json = await appNetwork.get(
      MasrafyEndpoint(endpoint: ApiStrings.businessLeadForm),
    );
    final data = json is Map<String, dynamic> ? json['data'] : null;
    return BusinessLeadFormModel.fromJson(
      data is Map<String, dynamic> ? data : const {},
    );
  }

  Future<BusinessLeadCreatedModel> send(BusinessLeadRequest request) async {
    final json = await appNetwork.post(
      MasrafyEndpoint(endpoint: ApiStrings.businessLeads),
      data: request.toJson(),
    );
    final data = json is Map<String, dynamic> ? json['data'] : null;
    return BusinessLeadCreatedModel.fromJson(
      data is Map<String, dynamic> ? data : const {},
    );
  }
}
