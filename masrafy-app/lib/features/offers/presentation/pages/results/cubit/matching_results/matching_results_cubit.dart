import 'package:bloc/bloc.dart';
import 'package:freezed_annotation/freezed_annotation.dart';
import 'package:injectable/injectable.dart';

import 'package:app/core/enums/request_state.dart';
import 'package:app/core/result/failure.dart';
import 'package:app/core/services/campaign_source_service.dart';
import 'package:app/features/matching/data/models/request/apply_request.dart';
import 'package:app/features/matching/domain/entities/apply_result_entity.dart';
import 'package:app/features/matching/domain/usecases/matching_usecase.dart';
import 'package:app/features/offers/presentation/models/match_results_args.dart';

part 'matching_results_cubit.freezed.dart';
part 'matching_results_state.dart';

/// Drives the offers-results screen (Figma `2040:1253`). On [submit] it runs
/// `POST /api/v1/apply` and maps the ranked offers to display [MatchOffer]s.
/// Age is NOT sent: the backend derives it from the customer's `birthday` and
/// returns `PROFILE_INCOMPLETE` itself when the profile is unfinished
/// (Principle XXXVII / A31). Shimmer while loading (Principle XXXIV). A no-match
/// is a loaded-but-empty state, not an error. Orchestration only (Principle XXXI).
@injectable
class MatchingResultsCubit extends Cubit<MatchingResultsState> {
  MatchingResultsCubit(this._matching, this._campaignSource)
      : super(const MatchingResultsState());

  final MatchingUseCase _matching;
  final CampaignSourceService _campaignSource;

  Future<void> submit(ApplyRequest request) async {
    emit(state.copyWith(status: RequestState.loading, error: null));

    // Where the customer came from rides on the request (v37.14.0) — read
    // here, at send time, so a retry carries the same campaign.
    final result =
        await _matching.apply(request.withSource(_campaignSource.current));
    result.fold(
      (err) => emit(state.copyWith(status: RequestState.error, error: err)),
      (entity) {
        // The applicant sees their TOP [kMaxOffersShown] — the engine's own order
        // (`rankIndex`, their priority answer first), cut, never re-sorted here.
        final shown = entity.offers.length > kMaxOffersShown
            ? kMaxOffersShown
            : entity.offers.length;
        final offers = <MatchOffer>[
          for (var i = 0; i < shown; i++)
            MatchOffer.fromEntity(
              entity.offers[i],
              applicationId: entity.applicationId,
              isTopPick: i == 0,
              rank: i,
            ),
        ];
        emit(state.copyWith(
          status: RequestState.loaded,
          offers: offers,
          // Carried straight through, in the order the engine returned them —
          // ordering is not this screen's to invent (FR-024).
          unavailablePrograms: entity.unavailablePrograms,
          applicationId: entity.applicationId,
          matched: entity.matched,
          noMatchFailedChecks: entity.noMatchFailedChecks,
          mostYouCanBorrowEGP: entity.mostYouCanBorrowEGP,
          mostLimitedByUnitValue: entity.mostLimitedByUnitValue,
          error: null,
        ));
      },
    );
  }
}
