import { Module } from '@nestjs/common';
import { AuditModule } from '@/audit/audit.module';
import { AuthModule } from '@/auth/auth.module';
import { AdminPushController } from './admin-push.controller';
import { CustomerDeviceRepository } from './customer-device.repository';
import { MobileDevicesController } from './mobile-devices.controller';
import { PushService } from './push.service';

/**
 * v37.12.0 — push notifications (Firebase Cloud Messaging).
 * - Mobile: register / unregister this install's token.
 * - Admin: send a customer a test notification.
 * - `PushService` is exported: applications push a status change, customer-auth removes the
 *   install on sign-out. It imports NO feature module that imports it back — `CustomerJwtGuard`
 *   has no dependencies, so it needs no `CustomerAuthModule` here.
 */
@Module({
  imports: [AuditModule, AuthModule],
  controllers: [MobileDevicesController, AdminPushController],
  providers: [CustomerDeviceRepository, PushService],
  exports: [PushService],
})
export class PushModule {}
