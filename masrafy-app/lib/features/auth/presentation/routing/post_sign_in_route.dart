import 'package:auto_route/auto_route.dart';

import 'package:app/core/router/router.gr.dart';
import 'package:app/features/auth/domain/entities/customer_entity.dart';

/// Where a customer lands after signing in — email + password or Google, from
/// the sign-in screen or the onboarding carousel. One gate, so every sign-in
/// entry point routes the same way. Checked in this order:
///   1. mobile not verified (number never entered, or entered and the OTP
///      abandoned) → phone → OTP flow
///   2. mobile verified but profile data missing (birthday, names, password
///      for PHONE) → Complete-Profile
///   3. both satisfied → Home
/// Order matters even though `profileComplete` already implies a verified
/// mobile: it keeps the two gates independent, so a future completeness field
/// cannot swallow the mobile check.
PageRouteInfo<dynamic> postSignInRoute(CustomerEntity customer) {
  if (customer.mobileVerifiedAt == null) {
    return PhoneVerificationRoute(pendingMobile: customer.pendingMobile);
  }
  if (!customer.profileComplete) return CompleteProfileRoute();
  return MainShellRoute();
}
