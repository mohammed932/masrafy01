import { Module } from '@nestjs/common';
import { AuditModule } from '@/audit/audit.module';
import { AuthModule } from '@/auth/auth.module';
import { CustomerAuthModule } from '@/customer-auth/customer-auth.module';
import { InfraModule } from '@/infra/infra.module';
import { PlatformEnumerationsModule } from '@/platform-enumerations/platform-enumerations.module';
import { SupportModule } from '@/support/support.module';
import { PushModule } from '@/push/push.module';
import { AdminBusinessLeadsController } from './admin-business-leads.controller';
import { BusinessLeadsRepository } from './business-leads.repository';
import { BusinessLeadsService } from './business-leads.service';
import { MobileBusinessLeadsController } from './mobile-business-leads.controller';

/**
 * v37.11.0 — the business-loan request form.
 * - Mobile: the form (lists from Manage values, the team's WhatsApp) and the submit.
 * - Admin: the team's lead list — counts by company size, status, delete.
 */
@Module({
  imports: [
    AuditModule,
    AuthModule,
    CustomerAuthModule,
    InfraModule,
    PlatformEnumerationsModule,
    SupportModule,
    // v37.12.0 — a status change is pushed to the lead's customer.
    PushModule,
  ],
  controllers: [MobileBusinessLeadsController, AdminBusinessLeadsController],
  providers: [BusinessLeadsRepository, BusinessLeadsService],
})
export class BusinessLeadsModule {}
