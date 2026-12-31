import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:get_it/get_it.dart';
import 'package:local_auth/local_auth.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../cache/shared_prefs_service.dart';
import '../enums/storage_keys.dart';
import '../environments/app_env.dart';
import '../environments/base_environment.dart';
import '../environments/dev_environment.dart';
import '../features/biometric/data/biometric_storage.dart';
import '../features/customer_photo/customer_photo_store.dart';
import '../features/push/data/datasources/push_remote_datasource.dart';
import '../features/push/data/repositories/push_repository_impl.dart';
import '../features/push/domain/repositories/push_repository.dart';
import '../features/push/push_notification_service.dart';
import '../features/platform_enumerations/data/datasources/platform_enumerations_remote_datasource.dart';
import '../features/platform_enumerations/data/repositories/platform_enumerations_repository_impl.dart';
import '../features/platform_enumerations/domain/repositories/platform_enumerations_repository.dart';
import '../features/platform_enumerations/domain/usecases/platform_enumerations_usecase.dart';
import '../features/biometric/domain/biometric_service.dart';
import '../features/biometric/presentation/cubit/biometric_gate_cubit.dart';
import '../locale/locale_cubit/locale_cubit.dart';
import '../network/app_network.dart';
import '../network/dio_factory.dart';
import '../network/network_interface.dart';
import '../router/router.dart';
import '../services/campaign_source_service.dart';
import '../services/google_signin_service.dart';
import '../storage/customer_session_storage.dart';
import '../theme/theme_bloc/theme_bloc.dart';

import 'package:app/features/auth/data/datasources/auth_remote_datasource.dart';
import 'package:app/features/auth/data/repositories/auth_repository_impl.dart';
import 'package:app/features/auth/data/repositories/customer_auth_repository_impl.dart';
import 'package:app/features/auth/domain/repositories/auth_repository.dart';
import 'package:app/features/auth/domain/repositories/customer_auth_repository.dart';
import 'package:app/features/auth/domain/usecases/auth_usecase.dart';
import 'package:app/features/auth/domain/usecases/customer_auth_usecase.dart';
import 'package:app/features/auth/presentation/pages/apply_documents/cubit/apply_documents/apply_documents_cubit.dart';
import 'package:app/features/auth/presentation/pages/change_password/cubit/change_password/change_password_cubit.dart';
import 'package:app/features/auth/presentation/pages/complete_profile/cubit/complete_profile/complete_profile_cubit.dart';
import 'package:app/features/auth/presentation/pages/forgot_password/cubit/forgot_password/forgot_password_cubit.dart';
import 'package:app/features/auth/presentation/pages/login/cubit/login/login_cubit.dart';
import 'package:app/features/auth/presentation/pages/otp/cubit/otp/otp_cubit.dart';
import 'package:app/features/auth/presentation/pages/signup/cubit/signup/signup_cubit.dart';
import 'package:app/features/auth/presentation/pages/phone_verification/cubit/phone_verification/phone_verification_cubit.dart';
import 'package:app/features/home/presentation/pages/home/cubit/home/home_cubit.dart';
import 'package:app/features/loan_setup/data/datasources/program_options_remote_datasource.dart';
import 'package:app/features/loan_setup/data/repositories/program_options_repository_impl.dart';
import 'package:app/features/loan_setup/domain/repositories/program_options_repository.dart';
import 'package:app/features/loan_setup/domain/usecases/program_options_usecase.dart';
import 'package:app/features/loan_setup/presentation/pages/loan_setup/cubit/loan_setup/loan_setup_cubit.dart';
import 'package:app/features/questionnaire/data/datasources/questionnaire_remote_datasource.dart';
import 'package:app/features/questionnaire/data/repositories/questionnaire_repository_impl.dart';
import 'package:app/features/questionnaire/domain/repositories/questionnaire_repository.dart';
import 'package:app/features/questionnaire/domain/usecases/questionnaire_usecase.dart';
import 'package:app/features/questionnaire/presentation/pages/dynamic/questionnaire_cubit.dart';
import 'package:app/features/onboarding/presentation/pages/onboarding/cubit/onboarding/onboarding_cubit.dart';
import 'package:app/features/profile/data/datasources/profile_remote_datasource.dart';
import 'package:app/features/profile/data/repositories/profile_repository_impl.dart';
import 'package:app/features/profile/domain/repositories/profile_repository.dart';
import 'package:app/features/profile/domain/usecases/profile_usecase.dart';
import 'package:app/features/profile/presentation/pages/profile/cubit/profile/profile_cubit.dart';
import 'package:app/features/applications/data/datasources/applications_remote_datasource.dart';
import 'package:app/features/applications/data/repositories/applications_repository_impl.dart';
import 'package:app/features/applications/domain/repositories/applications_repository.dart';
import 'package:app/features/applications/domain/usecases/applications_usecase.dart';
import 'package:app/features/applications/presentation/pages/previous_applications/cubit/previous_applications/previous_applications_cubit.dart';
import 'package:app/features/saved_offers/data/datasources/saved_offers_remote_datasource.dart';
import 'package:app/features/saved_offers/data/repositories/saved_offers_repository_impl.dart';
import 'package:app/features/saved_offers/domain/repositories/saved_offers_repository.dart';
import 'package:app/features/saved_offers/domain/usecases/saved_offers_usecase.dart';
import 'package:app/features/saved_offers/presentation/pages/saved_offers/cubit/saved_offers/saved_offers_cubit.dart';
import 'package:app/features/matching/data/datasources/matching_remote_datasource.dart';
import 'package:app/features/matching/data/repositories/matching_repository_impl.dart';
import 'package:app/features/matching/domain/repositories/matching_repository.dart';
import 'package:app/features/matching/domain/usecases/matching_usecase.dart';
import 'package:app/features/offers/presentation/pages/results/cubit/matching_results/matching_results_cubit.dart';
import 'package:app/features/offers/presentation/pages/offer_details/cubit/application_offer/application_offer_cubit.dart';
import 'package:app/features/offers/presentation/pages/offer_details/cubit/national_id_status/national_id_status_cubit.dart';
import 'package:app/features/offers/presentation/pages/offer_details/cubit/save_offer/save_offer_cubit.dart';
import 'package:app/features/offers/presentation/pages/offer_details/cubit/select_offer/select_offer_cubit.dart';
import 'package:app/features/offers/presentation/pages/offer_documents/cubit/offer_documents/offer_documents_cubit.dart';
import 'package:app/features/profile/presentation/pages/profile/cubit/profile_edit/profile_edit_cubit.dart';
import 'package:app/features/splash/presentation/pages/splash/cubit/splash/splash_cubit.dart';
import 'package:app/features/business_lead/data/datasources/business_lead_remote_datasource.dart';
import 'package:app/features/business_lead/data/repositories/business_lead_repository_impl.dart';
import 'package:app/features/business_lead/domain/repositories/business_lead_repository.dart';
import 'package:app/features/business_lead/domain/usecases/business_lead_usecase.dart';
import 'package:app/features/business_lead/presentation/pages/business_lead/cubit/business_lead/business_lead_cubit.dart';
import 'package:app/features/account/presentation/pages/settings_security/cubit/settings_security/settings_security_cubit.dart';

final GetIt getIt = GetIt.instance;

/// Manual DI graph. Wires env / network / storage infrastructure only —
/// the feature layer (`auth`, `questionnaire`) is an empty scaffold awaiting
/// a clean rebuild against the finalized backend, so no feature bindings are
/// registered here yet. Re-add data/domain registrations (and switch to
/// `injectable` codegen) as each feature is rebuilt.
///
/// [environment] is selected at the flavor entrypoint (`main_dev.dart` /
/// `main_prod.dart`). When called from the default `main.dart` (no flavor),
/// falls back to [DevEnvironment].
Future<void> configureDependencies({BaseEnvironment? environment}) async {
  // -- Env + router + storage --------------------------------------------
  final env = environment ?? DevEnvironment();
  if (env is DevEnvironment) await env.resolveHost();
  getIt.registerSingleton<AppEnv>(AppEnv(env));
  getIt.registerLazySingleton<AppRouter>(AppRouter.new);
  getIt.registerLazySingleton<FlutterSecureStorage>(
    () => const FlutterSecureStorage(
      aOptions: AndroidOptions(encryptedSharedPreferences: true),
      // Device-bound so customer JWTs are excluded from iCloud sync and
      // encrypted backups — a restored / new device won't inherit a prior
      // user's session. Matches SecureStorage (device-id) accessibility.
      iOptions: IOSOptions(
        accessibility: KeychainAccessibility.first_unlock_this_device,
      ),
    ),
  );
  getIt.registerLazySingleton<CustomerSessionStorage>(
    () => CustomerSessionStorage(
      getIt<FlutterSecureStorage>(),
      getIt<CustomerPhotoStore>(),
    ),
  );

  // -- Biometric login (Face ID / fingerprint) ----------------------------
  getIt.registerLazySingleton<LocalAuthentication>(() => LocalAuthentication());
  getIt.registerLazySingleton<BiometricStorage>(
    () => BiometricStorage(getIt<FlutterSecureStorage>()),
  );
  getIt.registerLazySingleton<BiometricService>(
    () => BiometricService(getIt<LocalAuthentication>(), getIt<BiometricStorage>()),
  );
  getIt.registerLazySingleton<BiometricGateCubit>(
    () => BiometricGateCubit(
      getIt<BiometricService>(),
      getIt<CustomerSessionStorage>(),
    ),
  );

  // -- Customer avatar broadcast -----------------------------------------
  // Singleton on purpose: it is the one place every screen showing the
  // customer's photo reads from, so an upload anywhere repaints everywhere.
  getIt.registerLazySingleton<CustomerPhotoStore>(() => CustomerPhotoStore());

  // -- Network -----------------------------------------------------------
  getIt.registerLazySingleton(() => DioFactory.create(
        env: getIt<AppEnv>().environment,
        sessionStorage: getIt<CustomerSessionStorage>(),
      ));
  getIt.registerLazySingleton<BaseNetwork>(() => AppNetwork(getIt()));

  // -- Theme -------------------------------------------------------------
  final prefs = await SharedPreferences.getInstance();
  getIt.registerSingleton<SharedPrefsService>(SharedPrefsService(prefs));

  // Fresh-install guard: the iOS keychain survives app uninstall, so a
  // reinstall (or a backup-restored device) can still hold a previous user's
  // customer JWTs and silently drop them onto Home. SharedPreferences IS
  // cleared on uninstall, so its emptiness marks a genuine first run — wipe
  // the stale session + biometric opt-in once so a first launch starts clean
  // at the Splash → Login gate.
  final prefsService = getIt<SharedPrefsService>();
  if (prefsService.getString(StorageKeys.installInitialized.name) != 'true') {
    await getIt<CustomerSessionStorage>().clear();
    await getIt<BiometricStorage>().setEnabled(false);
    await prefsService.setString(StorageKeys.installInitialized.name, 'true');
  }

  getIt.registerFactory<ThemeBloc>(() => ThemeBloc(getIt<SharedPrefsService>()));

  // -- Locale (app-wide UI language; same instance feeds MaterialApp + settings)
  getIt.registerLazySingleton<LocaleCubit>(
    () => LocaleCubit(getIt<SharedPrefsService>()),
  );

  // -- Campaign source (v37.14.0) — the `utm_source` of the link that opened
  // the app, kept across launches and sent on apply + business-lead requests.
  getIt.registerLazySingleton<CampaignSourceService>(
    () => CampaignSourceService(getIt<SharedPrefsService>()),
  );

  // -- Push notifications (v37.12.0) — one app-wide owner of the token ----
  getIt.registerLazySingleton(() => PushRemoteDataSource(getIt<BaseNetwork>()));
  getIt.registerLazySingleton<PushRepository>(
    () => PushRepositoryImpl(getIt<PushRemoteDataSource>()),
  );
  getIt.registerLazySingleton<PushNotificationService>(
    () => PushNotificationService(
      getIt<PushRepository>(),
      getIt<SharedPrefsService>(),
      getIt<AppRouter>(),
      getIt<LocaleCubit>(),
    ),
  );

  // -- Features (bottom-up: datasource → repo → usecase → cubit) ---------
  // auth
  getIt.registerLazySingleton(
    () => AuthRemoteDataSource(getIt<BaseNetwork>()),
  );
  getIt.registerLazySingleton<AuthRepository>(
    () => AuthRepositoryImpl(getIt<AuthRemoteDataSource>()),
  );
  getIt.registerLazySingleton(
    () => AuthUseCase(
      getIt<AuthRepository>(),
      getIt<CustomerSessionStorage>(),
      getIt<PushNotificationService>(),
    ),
  );
  getIt.registerLazySingleton<GoogleSignInService>(
    () => GoogleSignInService(
      serverClientId: getIt<AppEnv>().environment.googleServerClientId,
    ),
  );
  getIt.registerFactory(
    () => LoginCubit(
      getIt<AuthUseCase>(),
      getIt<CustomerAuthUseCase>(),
      getIt<GoogleSignInService>(),
    ),
  );

  // customer auth (PHONE two-path registration: start → OTP → complete)
  getIt.registerLazySingleton<CustomerAuthRepository>(
    () => CustomerAuthRepositoryImpl(getIt<AuthRemoteDataSource>()),
  );
  getIt.registerLazySingleton(
    () => CustomerAuthUseCase(
      getIt<CustomerAuthRepository>(),
      getIt<CustomerSessionStorage>(),
    ),
  );
  getIt.registerFactory(() => SignupCubit(getIt<CustomerAuthUseCase>()));
  getIt.registerFactory(() => PhoneVerificationCubit(getIt<CustomerAuthUseCase>()));
  getIt.registerFactory(() => OtpCubit(getIt<CustomerAuthUseCase>()));
  getIt.registerFactory(() => ChangePasswordCubit(getIt<CustomerAuthUseCase>()));
  getIt.registerFactory(
      () => ForgotPasswordCubit(getIt<CustomerAuthUseCase>()));
  getIt.registerFactory(
    () => CompleteProfileCubit(
      getIt<AuthUseCase>(),
      getIt<CustomerAuthUseCase>(),
      getIt<CustomerPhotoStore>(),
    ),
  );
  getIt.registerFactory(
    () => ApplyDocumentsCubit(getIt<CustomerAuthUseCase>()),
  );

  // splash gate + onboarding
  getIt.registerFactory(
    () => SplashCubit(
      getIt<CustomerSessionStorage>(),
      getIt<SharedPrefsService>(),
      getIt<AppEnv>(),
      getIt<AuthUseCase>(),
    ),
  );
  getIt.registerFactory(
    () => OnboardingCubit(
      getIt<SharedPrefsService>(),
      getIt<CustomerAuthUseCase>(),
      getIt<GoogleSignInService>(),
    ),
  );

  // home — the four loan-category cards and nothing else. The catalog picker
  // that used to sit beside them moved into the loan-setup wizard, which asks
  // the income basis first and can therefore offer only names a bank actually
  // sells that way.
  getIt.registerFactory(() => HomeCubit());

  // loan setup — the three-step wizard between Home and the questionnaire.
  // Reads `GET /v1/program-options`, which derives the pickable income bases and
  // catalog names from live bank programs. Screen-scoped cubit (Principle XXXI).
  getIt.registerLazySingleton(
    () => ProgramOptionsRemoteDataSource(getIt<BaseNetwork>()),
  );
  getIt.registerLazySingleton<ProgramOptionsRepository>(
    () => ProgramOptionsRepositoryImpl(getIt<ProgramOptionsRemoteDataSource>()),
  );
  getIt.registerLazySingleton(
    () => ProgramOptionsUseCase(getIt<ProgramOptionsRepository>()),
  );
  getIt.registerFactory(() => LoanSetupCubit(getIt<ProgramOptionsUseCase>()));

  // business lead — a business loan is a request for a call, not a quote
  // (v37.11.0): activity → yearly revenues → contact, read from and sent to
  // `/v1/business-leads`. Screen-scoped cubit (Principle XXXI).
  getIt.registerLazySingleton(
    () => BusinessLeadRemoteDataSource(getIt<BaseNetwork>()),
  );
  getIt.registerLazySingleton<BusinessLeadRepository>(
    () => BusinessLeadRepositoryImpl(getIt<BusinessLeadRemoteDataSource>()),
  );
  getIt.registerLazySingleton(
    () => BusinessLeadUseCase(getIt<BusinessLeadRepository>()),
  );
  getIt.registerFactory(
    () => BusinessLeadCubit(
      getIt<BusinessLeadUseCase>(),
      getIt<CampaignSourceService>(),
    ),
  );

  // questionnaire — personal + mortgage + car are backend-driven via the generic
  // dynamic renderer (QuestionnaireCubit fetches the published snapshot);
  // business has no questionnaire — it is the lead form above.
  // Screen-scoped cubits (Principle XXXI).
  getIt.registerLazySingleton(
    () => QuestionnaireRemoteDataSource(getIt<BaseNetwork>()),
  );
  getIt.registerLazySingleton<QuestionnaireRepository>(
    () => QuestionnaireRepositoryImpl(getIt<QuestionnaireRemoteDataSource>()),
  );
  getIt.registerLazySingleton(
    () => QuestionnaireUseCase(getIt<QuestionnaireRepository>()),
  );
  getIt.registerFactory(() => QuestionnaireCubit(getIt<QuestionnaireUseCase>()));

  // platform enumerations — operator-managed lookup lists (governorates,
  // required documents). Singleton so the per-type cache is shared app-wide.
  getIt.registerLazySingleton(
    () => PlatformEnumerationsRemoteDataSource(getIt<BaseNetwork>()),
  );
  getIt.registerLazySingleton<PlatformEnumerationsRepository>(
    () => PlatformEnumerationsRepositoryImpl(
      getIt<PlatformEnumerationsRemoteDataSource>(),
    ),
  );
  getIt.registerLazySingleton(
    () => PlatformEnumerationsUseCase(getIt<PlatformEnumerationsRepository>()),
  );

  // profile — view (backend-wired via GET /api/v1/auth/me) + two edit screens.
  // Screen-scoped (Principle XXXI).
  getIt.registerLazySingleton(
    () => ProfileRemoteDataSource(getIt<BaseNetwork>()),
  );
  getIt.registerLazySingleton<ProfileRepository>(
    () => ProfileRepositoryImpl(getIt<ProfileRemoteDataSource>()),
  );
  getIt.registerLazySingleton(
    () => ProfileUseCase(getIt<ProfileRepository>()),
  );
  getIt.registerFactory(
    () => ProfileCubit(
      getIt<ProfileUseCase>(),
      getIt<CustomerAuthUseCase>(),
      getIt<CustomerPhotoStore>(),
    ),
  );
  getIt.registerFactory(() => ProfileEditCubit(
        getIt<CustomerAuthUseCase>(),
        getIt<ProfileUseCase>(),
        getIt<CustomerPhotoStore>(),
      ));

  // saved offers — list + save + unsave (backend-wired). Screen-scoped cubits.
  getIt.registerLazySingleton(
    () => SavedOffersRemoteDataSource(getIt<BaseNetwork>()),
  );
  getIt.registerLazySingleton<SavedOffersRepository>(
    () => SavedOffersRepositoryImpl(getIt<SavedOffersRemoteDataSource>()),
  );
  getIt.registerLazySingleton(
    () => SavedOffersUseCase(getIt<SavedOffersRepository>()),
  );
  getIt.registerFactory(() => SavedOffersCubit(getIt<SavedOffersUseCase>()));
  getIt.registerFactory(() => SaveOfferCubit(getIt<SavedOffersUseCase>()));

  // applications — "Applications" screen list (backend-wired). Screen-scoped cubit.
  getIt.registerLazySingleton(
    () => ApplicationsRemoteDataSource(getIt<BaseNetwork>()),
  );
  getIt.registerLazySingleton<ApplicationsRepository>(
    () => ApplicationsRepositoryImpl(getIt<ApplicationsRemoteDataSource>()),
  );
  getIt.registerLazySingleton(
    () => ApplicationsUseCase(getIt<ApplicationsRepository>()),
  );
  getIt.registerFactory(
    () => PreviousApplicationsCubit(getIt<ApplicationsUseCase>()),
  );
  // Offer details opened from an application reads that ONE application back
  // (GET /v1/applications/:id) instead of trusting the list row it came from.
  getIt.registerFactory(
    () => ApplicationOfferCubit(getIt<ApplicationsUseCase>()),
  );

  // matching — apply (real offers) + select-offer (proceed). Data-layer
  // lazySingletons; screen-scoped cubits (Principle XXXI). The applicant age is
  // derived server-side from the customer's birthday (Principle XXXVII / A31),
  // so the results cubit calls /apply directly — no profile read first.
  getIt.registerLazySingleton(
    () => MatchingRemoteDataSource(getIt<BaseNetwork>()),
  );
  getIt.registerLazySingleton<MatchingRepository>(
    () => MatchingRepositoryImpl(getIt<MatchingRemoteDataSource>()),
  );
  getIt.registerLazySingleton(
    () => MatchingUseCase(getIt<MatchingRepository>()),
  );
  getIt.registerFactory(
    () => MatchingResultsCubit(
      getIt<MatchingUseCase>(),
      getIt<CampaignSourceService>(),
    ),
  );
  getIt.registerFactory(() => SelectOfferCubit(getIt<MatchingUseCase>()));
  // The bank's documents for a chosen offer, uploaded against the application
  // before select-offer sends it; labels from the required-document registry.
  getIt.registerFactory(
    () => OfferDocumentsCubit(
      getIt<ApplicationsUseCase>(),
      getIt<PlatformEnumerationsUseCase>(),
    ),
  );
  // Offer-details pre-check for the select-offer document gate (v9.1.0) —
  // reads the customer's own document status, hence the auth usecase.
  getIt.registerFactory(
    () => NationalIdStatusCubit(getIt<CustomerAuthUseCase>()),
  );

  // account — settings & security (UI-only mock; toggles flip local state).
  // Screen-scoped (Principle XXXI).
  getIt.registerFactory(
    () => SettingsSecurityCubit(
      getIt<BiometricService>(),
      getIt<PushNotificationService>(),
    ),
  );
}
