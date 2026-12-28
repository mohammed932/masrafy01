import 'package:dartz/dartz.dart';
import 'package:injectable/injectable.dart';

import 'package:app/core/result/failure.dart';
import 'package:app/core/utils/api_handler.dart';
import 'package:app/features/applications/data/models/request/application_document_upload_request.dart';
import 'package:app/features/applications/domain/entities/application_summary_entity.dart';
import 'package:app/features/applications/domain/repositories/applications_repository.dart';

/// Thin network-mapping forwarder for [ApplicationsRepository]
/// (Principles X + XXX). Routes through [ApiHandler.callApi]; maps the wire
/// model to entities.
@Injectable(as: ApplicationsRepository)
class ApplicationsRepositoryImpl extends ApplicationsRepository {
  ApplicationsRepositoryImpl(super.remoteDataSource);

  @override
  Future<Either<Failure, List<ApplicationSummaryEntity>>> list() async {
    final result =
        await ApiHandler.callApi(() => remoteDataSource.getApplications());
    return result.map((m) => m.toEntities());
  }

  @override
  Future<Either<Failure, ApplicationSummaryEntity>> get(
    String applicationId,
  ) async {
    final result = await ApiHandler.callApi(
      () => remoteDataSource.getApplication(applicationId),
    );
    return result.map((m) => m.toEntity());
  }

  @override
  Future<Either<Failure, String>> uploadDocument(
    UploadApplicationDocumentRequest request,
  ) async {
    final sent = await ApiHandler.callApi(() async {
      final ticket = await remoteDataSource.requestDocumentUploadUrl(
        request.applicationId,
        ApplicationDocUploadUrlRequest(
          documentType: request.documentType,
          mimeType: request.contentType,
          sizeBytes: request.bytes.length,
          originalFilename: request.filename,
        ),
      );
      await remoteDataSource.uploadDocumentBytes(
        ticket.uploadUrl,
        request.bytes,
        contentType: request.contentType,
      );
      return ticket.documentId;
    });
    return sent.fold(
      (failure) async => Left(failure),
      (documentId) => _confirm(request.applicationId, documentId),
    );
  }

  /// The bytes are in the bucket; only the server's "it landed" is left. A
  /// confirm whose answer never came (a dropped connection, the server slow on
  /// storage) is asked once more rather than failing a document that is
  /// already uploaded — the server answers a repeat the same (v37.14.1).
  Future<Either<Failure, String>> _confirm(
    String applicationId,
    String documentId,
  ) async {
    for (var attempt = 1;; attempt++) {
      final result = await ApiHandler.callApi(
        () => remoteDataSource.confirmDocumentUpload(applicationId, documentId),
      );
      final retry = attempt < _confirmAttempts &&
          result.fold((f) => f is NetworkFailure, (_) => false);
      if (!retry) return result.map((_) => documentId);
      await Future<void>.delayed(const Duration(seconds: 1));
    }
  }
}

/// A confirm is asked at most this many times.
const int _confirmAttempts = 2;
