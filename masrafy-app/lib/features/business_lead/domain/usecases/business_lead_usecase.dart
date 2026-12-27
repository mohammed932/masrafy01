import 'package:dartz/dartz.dart';
import 'package:injectable/injectable.dart';

import 'package:app/core/architecture/base_usecase.dart';
import 'package:app/core/result/failure.dart';
import 'package:app/features/business_lead/data/models/request/business_lead_request.dart';
import 'package:app/features/business_lead/domain/entities/business_lead_created_entity.dart';
import 'package:app/features/business_lead/domain/entities/business_lead_form_entity.dart';
import 'package:app/features/business_lead/domain/repositories/business_lead_repository.dart';

/// The business-loan form's two calls. Pure passthrough — orchestration lives
/// on the cubit (Principle XXXI).
@injectable
class BusinessLeadUseCase extends BaseUseCase<BusinessLeadRepository> {
  BusinessLeadUseCase(super.repository);

  Future<Either<Failure, BusinessLeadFormEntity>> form() => repository.form();

  Future<Either<Failure, BusinessLeadCreatedEntity>> send(
    BusinessLeadRequest request,
  ) =>
      repository.send(request);
}
