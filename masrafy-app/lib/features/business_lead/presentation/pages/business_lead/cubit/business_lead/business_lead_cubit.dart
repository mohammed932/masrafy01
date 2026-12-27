import 'package:bloc/bloc.dart';
import 'package:freezed_annotation/freezed_annotation.dart';
import 'package:injectable/injectable.dart';

import 'package:app/core/enums/request_state.dart';
import 'package:app/core/result/failure.dart';
import 'package:app/core/services/campaign_source_service.dart';
import 'package:app/features/business_lead/data/models/request/business_lead_request.dart';
import 'package:app/features/business_lead/domain/entities/business_lead_created_entity.dart';
import 'package:app/features/business_lead/domain/entities/business_lead_form_entity.dart';
import 'package:app/features/business_lead/domain/usecases/business_lead_usecase.dart';

part 'business_lead_cubit.freezed.dart';
part 'business_lead_state.dart';

/// Orchestrates the business-loan request form (v37.11.0): activity → yearly
/// revenues → contact → sent. Each choice is one tap and moves straight on, as
/// the spec asks; the contact step sends.
///
/// Pure orchestration — every derivation lives on [BusinessLeadState]
/// (Principle XXXI). The `PageView` animation is owned by the view.
@injectable
class BusinessLeadCubit extends Cubit<BusinessLeadState> {
  BusinessLeadCubit(this._useCase, this._campaignSource)
      : super(const BusinessLeadState());

  final BusinessLeadUseCase _useCase;

  /// Where the customer came from, sent with the lead (v37.14.0).
  final CampaignSourceService _campaignSource;

  /// Read the form. The contact fields start as what the account knows, unless
  /// the customer has already typed something (a retry after a failure).
  Future<void> load() async {
    emit(state.copyWith(status: RequestState.loading, failure: null));
    final result = await _useCase.form();
    result.fold(
      (failure) =>
          emit(state.copyWith(status: RequestState.error, failure: failure)),
      (form) => emit(state.copyWith(
        status: RequestState.loaded,
        form: form,
        failure: null,
        phone: state.phone.isEmpty ? (form.prefillPhone ?? '') : state.phone,
        contactName: state.contactName.isEmpty
            ? (form.prefillName ?? '')
            : state.contactName,
      )),
    );
  }

  /// Step 1: what the company does. One tap, then the revenues.
  void selectActivity(String key) => emit(state.copyWith(
        activityKey: key,
        currentStep: BusinessLeadStep.revenue.index,
      ));

  /// Step 2: yearly revenues. One tap, then the contact step.
  void selectRevenue(String key) => emit(state.copyWith(
        revenueKey: key,
        currentStep: BusinessLeadStep.contact.index,
      ));

  void setPhone(String value) => emit(state.copyWith(phone: value));

  void setContactName(String value) =>
      emit(state.copyWith(contactName: value));

  /// "Request a call": saves the lead. [language] is the app's (`ar` / `en`),
  /// stored so the team calls in it.
  Future<void> send(String language) async {
    if (state.isSending) return;
    final activity = state.activity;
    final revenue = state.revenue;
    if (activity == null || revenue == null) return;
    if (!state.isPhoneValid) {
      emit(state.copyWith(showErrors: true));
      return;
    }
    emit(state.copyWith(sendStatus: RequestState.loading, sendFailure: null));
    final result = await _useCase.send(BusinessLeadRequest(
      activityKey: activity.key,
      revenueKey: revenue.key,
      phone: state.phone,
      contactName: state.contactName,
      language: language,
      source: _campaignSource.current,
    ));
    result.fold(
      (failure) => emit(state.copyWith(
        sendStatus: RequestState.error,
        sendFailure: failure,
        sendFailureSeq: state.sendFailureSeq + 1,
        showErrors: state.showErrors || _isPhoneRefusal(failure),
      )),
      (created) => emit(state.copyWith(
        sendStatus: RequestState.loaded,
        sent: created,
      )),
    );
  }

  /// Step backward. Returns `false` on the first step so the page pops.
  bool back() {
    if (state.isFirstStep) return false;
    emit(state.copyWith(currentStep: state.stepIndex - 1));
    return true;
  }

  static bool _isPhoneRefusal(Failure failure) =>
      failure.code == 'VALIDATION_FAILED' && failure.meta?['field'] == 'phone';
}
