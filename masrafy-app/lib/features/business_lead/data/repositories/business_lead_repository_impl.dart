import 'package:dartz/dartz.dart';
import 'package:injectable/injectable.dart';

import 'package:app/core/result/failure.dart';
import 'package:app/core/utils/api_handler.dart';
import 'package:app/features/business_lead/data/models/request/business_lead_request.dart';
import 'package:app/features/business_lead/domain/entities/business_lead_created_entity.dart';
import 'package:app/features/business_lead/domain/entities/business_lead_form_entity.dart';
import 'package:app/features/business_lead/domain/repositories/business_lead_repository.dart';

@Injectable(as: BusinessLeadRepository)
class BusinessLeadRepositoryImpl extends BusinessLeadRepository {
  BusinessLeadRepositoryImpl(super.remoteDataSource);

  @override
  Future<Either<Failure, BusinessLeadFormEntity>> form() async {
    final result = await ApiHandler.callApi(remoteDataSource.form);
    return result.map((model) => model.toEntity());
  }

  @override
  Future<Either<Failure, BusinessLeadCreatedEntity>> send(
    BusinessLeadRequest request,
  ) async {
    final result = await ApiHandler.callApi(
      () => remoteDataSource.send(request),
    );
    return result.map((model) => model.toEntity());
  }
}
