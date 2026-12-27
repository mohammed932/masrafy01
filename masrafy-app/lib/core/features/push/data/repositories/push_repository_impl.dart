import 'package:dartz/dartz.dart';

import 'package:app/core/features/push/data/models/request/register_device_request.dart';
import 'package:app/core/features/push/domain/repositories/push_repository.dart';
import 'package:app/core/result/failure.dart';
import 'package:app/core/utils/api_handler.dart';

class PushRepositoryImpl extends PushRepository {
  PushRepositoryImpl(super.remoteDataSource);

  @override
  Future<Either<Failure, Unit>> register(RegisterDeviceRequest request) async {
    final result =
        await ApiHandler.callApi(() => remoteDataSource.register(request));
    return result.map((_) => unit);
  }

  @override
  Future<Either<Failure, Unit>> unregister(String token) async {
    final result =
        await ApiHandler.callApi(() => remoteDataSource.unregister(token));
    return result.map((_) => unit);
  }
}
