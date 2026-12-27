/**
 * Applications module — mobile apply endpoint + admin read endpoints.
 */

import { Module } from '@nestjs/common';
import { ApplicationsController } from './applications.controller';
import { AdminApplicationsController } from './admin-applications.controller';
import { ApplicationsService } from './applications.service';
import { AdminApplicationsService } from './admin-applications.service';
import { ApplicationRepository } from './application.repository';
import { MatchingModule } from '../matching/matching.module';
import { BankProgramsModule } from '../bank-programs/bank-programs.module';
import { AuditModule } from '../audit/audit.module';
import { MobileRateLimitGuard } from './guards/mobile-rate-limit.guard';
import { CustomerAuthModule } from '@/customer-auth/customer-auth.module';
import { QuestionnaireModule } from '@/questionnaire/questionnaire.module';
import { SavedOffersModule } from '../saved-offers/saved-offers.module';
import { PlatformEnumerationsModule } from '@/platform-enumerations/platform-enumerations.module';
import { PushModule } from '@/push/push.module';

/**
 * Imports `CustomerAuthModule` so the apply endpoint can require a valid
 * `CustomerJwtGuard`. Constitution v3.0.0 / Principle XIII: mobile API is
 * JWT-only — HMAC pinning was removed.
 */
@Module({
  imports: [
    MatchingModule,
    BankProgramsModule,
    AuditModule,
    CustomerAuthModule,
    QuestionnaireModule,
    SavedOffersModule,
    PlatformEnumerationsModule,
    // v37.12.0 — a lead-status change is pushed to the applicant.
    PushModule,
  ],
  controllers: [ApplicationsController, AdminApplicationsController],
  providers: [
    ApplicationsService,
    AdminApplicationsService,
    ApplicationRepository,
    MobileRateLimitGuard,
  ],
  exports: [ApplicationRepository],
})
export class ApplicationsModule {}
