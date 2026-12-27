import 'package:dartz/dartz.dart';

import 'package:app/core/architecture/base_repository.dart';
import 'package:app/core/features/push/data/datasources/push_remote_datasource.dart';
import 'package:app/core/features/push/data/models/request/register_device_request.dart';
import 'package:app/core/result/failure.dart';

/// This install's push registration on the server. Returns `Either<Failure, T>`; never throws
/// (Principle XXX).
abstract class PushRepository extends BaseRepository<PushRemoteDataSource> {
  PushRepository(super.remoteDataSource);

  Future<Either<Failure, Unit>> register(RegisterDeviceRequest request);

  Future<Either<Failure, Unit>> unregister(String token);
}
