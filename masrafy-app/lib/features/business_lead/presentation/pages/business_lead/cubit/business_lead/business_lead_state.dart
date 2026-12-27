part of 'business_lead_cubit.dart';

/// The form's steps, in order (`masrafy-business-loan-spec.md` §1).
enum BusinessLeadStep { activity, revenue, contact }

/// The business-loan request form (v37.11.0): what the company does → its
/// yearly revenues → where the team can reach it. A LEAD, not an application:
/// nothing is matched or quoted.
@freezed
class BusinessLeadState with _$BusinessLeadState {
  const factory BusinessLeadState({
    /// The two lists, the team's WhatsApp and the account's contact, from the
    /// server. Null until the first successful read.
    BusinessLeadFormEntity? form,
    @Default(RequestState.initial) RequestState status,
    Failure? failure,

    /// The picked `business_activity` key, or null before step 1 is answered.
    String? activityKey,

    /// The picked `business_revenue` key, or null before step 2 is answered.
    String? revenueKey,

    /// The contact number as typed (starts as the account's mobile).
    @Default('') String phone,

    /// "Your name or company" — optional (starts as the account's name).
    @Default('') String contactName,
    @Default(0) int currentStep,
    @Default(RequestState.initial) RequestState sendStatus,
    Failure? sendFailure,

    /// Bumped on every failed send, so the page toasts each one once.
    @Default(0) int sendFailureSeq,

    /// Set by a send with a number nobody can call: the field says so from
    /// then on, as the customer types.
    @Default(false) bool showErrors,

    /// The saved request — the page swaps to "Our team will contact you".
    BusinessLeadCreatedEntity? sent,
  }) = _BusinessLeadState;

  // ignore: unused_element
  const BusinessLeadState._();

  List<BusinessLeadStep> get steps => BusinessLeadStep.values;
  int get totalSteps => steps.length;
  int get stepIndex => currentStep.clamp(0, totalSteps - 1);
  BusinessLeadStep get step => steps[stepIndex];
  bool get isFirstStep => stepIndex == 0;

  bool get isLoading =>
      status == RequestState.initial || status == RequestState.loading;
  bool get hasError => status == RequestState.error;

  /// Loaded, but the operator has switched every answer of a list off: there
  /// is nothing to pick, and the page says so instead of a dead step.
  bool get isEmpty => status == RequestState.loaded && !(form?.isUsable ?? false);

  bool get isSending => sendStatus == RequestState.loading;
  bool get isSent => sent != null;

  BusinessLeadOptionEntity? get activity => _find(form?.activities, activityKey);
  BusinessLeadOptionEntity? get revenue => _find(form?.revenues, revenueKey);

  /// The number as the team will dial it — digits with the country code — or
  /// null when it is not one. The server applies the same rule and decides.
  String? get normalisedPhone => normaliseBusinessLeadPhone(phone);
  bool get isPhoneValid => normalisedPhone != null;
  bool get showPhoneError => showErrors && !isPhoneValid;

  /// The number the team will call, written the way the customer knows it:
  /// an Egyptian mobile as `010…`, anything else as `+` and its digits. The
  /// server's answer when there is one. Mirrors `localLeadPhone`.
  String? get callbackPhone {
    final digits = normaliseBusinessLeadPhone(sent?.phone ?? phone);
    if (digits == null) return null;
    return RegExp(r'^201\d{9}$').hasMatch(digits)
        ? '0${digits.substring(2)}'
        : '+$digits';
  }

  bool get canSend =>
      activity != null && revenue != null && isPhoneValid && !isSending;

  /// The team's WhatsApp with [message] as the text, or null when no WhatsApp
  /// link is configured. Whatever query the configured link already carries is
  /// kept; `text` is replaced.
  Uri? whatsappUri(String message) {
    final url = form?.contact?.whatsappUrl;
    if (url == null) return null;
    final base = Uri.tryParse(url);
    if (base == null || !base.hasScheme) return null;
    return base.replace(
      queryParameters: {...base.queryParameters, 'text': message},
    );
  }

  static BusinessLeadOptionEntity? _find(
    List<BusinessLeadOptionEntity>? list,
    String? key,
  ) {
    if (list == null || key == null) return null;
    for (final option in list) {
      if (option.key == key) return option;
    }
    return null;
  }
}

/// `010…` → `2010…`, Arabic-Indic digits read as Latin, spaces / dashes / a
/// leading `+` or `00` dropped; null unless 8–15 digits remain. Mirrors
/// `normaliseLeadPhone` in `backend/src/business-leads/business-lead-lists.ts`.
String? normaliseBusinessLeadPhone(String raw) {
  final latin = raw.replaceAllMapped(RegExp('[٠-٩۰-۹]'), (m) {
    final unit = m[0]!.codeUnitAt(0);
    return '${unit >= 0x06F0 ? unit - 0x06F0 : unit - 0x0660}';
  });
  var digits = latin.replaceAll(RegExp(r'\D'), '');
  if (digits.startsWith('00')) digits = digits.substring(2);
  if (RegExp(r'^01\d{9}$').hasMatch(digits)) digits = '2$digits';
  return digits.length >= 8 && digits.length <= 15 ? digits : null;
}
