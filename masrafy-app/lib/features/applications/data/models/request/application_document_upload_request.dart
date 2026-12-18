import 'dart:typed_data';

/// One document for an application, as the offer's documents screen hands it
/// to the repository (Principle XXX / A28 — a typed request, not five params).
///
/// [documentType] is a `required_document` registry key — the same keys the
/// bank program lists in `requiredDocuments` — so the admin's document review
/// files the upload under the line the offer asked for.
class UploadApplicationDocumentRequest {
  const UploadApplicationDocumentRequest({
    required this.applicationId,
    required this.documentType,
    required this.bytes,
    required this.contentType,
    required this.filename,
  });

  final String applicationId;
  final String documentType;
  final Uint8List bytes;
  final String contentType;
  final String filename;
}

/// `POST /api/v1/applications/:applicationId/documents/upload-url` body.
/// Mirrors the backend's `MobileRequestUploadUrlDto`.
class ApplicationDocUploadUrlRequest {
  const ApplicationDocUploadUrlRequest({
    required this.documentType,
    required this.mimeType,
    required this.sizeBytes,
    required this.originalFilename,
  });

  final String documentType;
  final String mimeType;
  final int sizeBytes;
  final String originalFilename;

  Map<String, dynamic> toJson() => {
        'documentType': documentType,
        'mimeType': mimeType,
        'sizeBytes': sizeBytes,
        'originalFilename': originalFilename,
      };
}
