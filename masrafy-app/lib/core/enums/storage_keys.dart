/// Secure-storage key names used throughout the app.
enum StorageKeys {
  token,
  locale,
  user,
  csrfToken,
  deviceId,
  onboardingCompleted,
  masrafyColorTheme,
  communityGuidelinesSeen,
  installInitialized,

  /// The campaign of the last link that opened the app (`utm_source`), sent on
  /// apply and business-lead requests — see `CampaignSourceService`.
  campaignSource,
}
