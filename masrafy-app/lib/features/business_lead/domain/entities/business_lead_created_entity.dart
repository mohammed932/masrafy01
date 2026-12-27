import 'package:equatable/equatable.dart';

/// The saved request: the server's id and the number the team will call
/// (digits with the country code, as it stored them).
class BusinessLeadCreatedEntity extends Equatable {
  const BusinessLeadCreatedEntity({required this.id, required this.phone});

  final String id;
  final String phone;

  @override
  List<Object?> get props => [id, phone];
}
