import 'package:app/core/architecture/base_remote_data_source.dart';
import 'package:app/core/features/push/data/models/request/register_device_request.dart';
import 'package:app/core/network/api_strings.dart';
import 'package:app/core/network/endpoint.dart';

/// Where the server pushes to (v37.12.0). Sign-out removes the install through
/// `POST /v1/auth/logout` instead, so the two requests can never race.
class PushRemoteDataSource extends BaseRemoteDataSource {
  PushRemoteDataSource(super.appNetwork);

  Future<void> register(RegisterDeviceRequest request) async {
    await appNetwork.put(
      MasrafyEndpoint(endpoint: ApiStrings.devices),
      data: request.toJson(),
    );
  }

  Future<void> unregister(String token) async {
    await appNetwork.post(
      MasrafyEndpoint(endpoint: ApiStrings.devicesUnregister),
      data: {'token': token},
    );
  }
}
