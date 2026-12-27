import 'package:dartz/dartz.dart';

import 'package:app/core/architecture/base_repository.dart';
import 'package:app/core/result/failure.dart';
import 'package:app/features/business_lead/data/datasources/business_lead_remote_datasource.dart';
import 'package:app/features/business_lead/data/models/request/business_lead_request.dart';
import 'package:app/features/business_lead/domain/entities/business_lead_created_entity.dart';
import 'package:app/features/business_lead/domain/entities/business_lead_form_entity.dart';

/// Reads the business-loan form and sends a request. Returns
/// `Either<Failure, T>`; never throws (Principle XXX).
abstract class BusinessLeadRepository
    extends BaseRepository<BusinessLeadRemoteDataSource> {
  BusinessLeadRepository(super.remoteDataSource);

  Future<Either<Failure, BusinessLeadFormEntity>> form();

  Future<Either<Failure, BusinessLeadCreatedEntity>> send(
    BusinessLeadRequest request,
  );
}
