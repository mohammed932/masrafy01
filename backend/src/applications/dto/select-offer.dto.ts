/**
 * POST /api/v1/applications/:id/select-offer — mobile request body.
 *
 * Mobile flow: after the matching engine returns offers, the applicant picks
 * one and proceeds. That moment is the user-intent gate that flips the
 * application into the admin triage dashboard.
 *
 * Constitution Principle III: validation errors map to typed codes.
 */
import { IsBoolean, IsOptional, IsString, Length } from 'class-validator';

export class SelectOfferDto {
  @IsString()
  @Length(1, 30)
  bankOfferId!: string;

  /**
   * v37.14.0 — the customer ticked "I agree that Masrafy and the banks may contact me"
   * (`masrafy-mortgage-spec.md` §6). The app requires the tick before it sends; optional here
   * so an older build still proceeds, recorded as no consent (`contactConsentAt` NULL).
   */
  @IsOptional()
  @IsBoolean()
  contactConsent?: boolean;
}
