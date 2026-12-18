/// `upload-url` response: where to PUT the bytes, and the row to confirm after.
class ApplicationDocUploadTicketModel {
  const ApplicationDocUploadTicketModel({
    required this.documentId,
    required this.uploadUrl,
  });

  factory ApplicationDocUploadTicketModel.fromJson(Map<String, dynamic> json) =>
      ApplicationDocUploadTicketModel(
        documentId: json['documentId'] as String? ?? '',
        uploadUrl: json['uploadUrl'] as String? ?? '',
      );

  final String documentId;
  final String uploadUrl;
}
