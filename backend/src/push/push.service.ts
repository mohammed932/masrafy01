import { Injectable, Logger } from '@nestjs/common';
import { AuditEventWriter } from '@/audit/audit-event.writer';
import { AuditEventType } from '@/common/audit/audit-event-types';
import { CustomerNotFoundException } from '@/common/errors/domain.exceptions';
import { FcmClient } from '@/infra/fcm/fcm.client';
import { CustomerDeviceRepository, type DevicePlatform } from './customer-device.repository';
import {
  ACCOUNT_REACTIVATED_PUSH,
  APPLICATION_STATUS_PUSH,
  BUSINESS_LEAD_STATUS_PUSH,
  PushType,
  SUPPORT_RESOLVED_PUSH,
  TEST_PUSH,
  pushLocaleOf,
  type PushContent,
} from './push-messages';

export interface RegisterDeviceInput {
  token: string;
  platform: DevicePlatform;
  locale: string;
  appVersion: string | null;
}

/** What one send to a customer did, per device. */
export interface PushSendSummary {
  /** False when the server has no Firebase key: nothing was sent. */
  enabled: boolean;
  devices: number;
  sent: number;
  failed: number;
  /** Devices whose token Firebase reported dead — deleted by this send. */
  removed: number;
}

/**
 * v37.12.0 — push notifications. Owns the device list and every send.
 *
 * A send NEVER fails the request that caused it: an admin moving an application's status must
 * not see an error because a phone is off or Firebase is slow. Business sends are fire-and-forget
 * (`notify*`); only the admin's test send waits, because its answer is the point.
 *
 * What the customer is pushed, by the admin action that causes it:
 * - Applications → lead status to In progress / Done / Cancelled (`notifyApplicationStatus`)
 * - Support → a request resolved (`notifySupportResolved`)
 * - Business leads → status to Contacted / Closed (`notifyBusinessLeadStatus`)
 * - Customers → account reactivated (`notifyAccountReactivated`)
 * - Customers → "Send test notification" (`sendTest`)
 * A move back to the starting status (Pending / New) and a deactivation send nothing.
 */
@Injectable()
export class PushService {
  private readonly logger = new Logger(PushService.name);

  constructor(
    private readonly devices: CustomerDeviceRepository,
    private readonly fcm: FcmClient,
    private readonly audit: AuditEventWriter,
  ) {}

  async register(customerId: string, input: RegisterDeviceInput): Promise<void> {
    await this.devices.upsert({
      customerId,
      token: input.token,
      platform: input.platform,
      locale: pushLocaleOf(input.locale),
      appVersion: input.appVersion,
    });
  }

  async unregister(customerId: string, token: string): Promise<void> {
    await this.devices.deleteForCustomer(customerId, token);
  }

  /** The team moved an application: tell its customer. No push for a move back to `pending`. */
  notifyApplicationStatus(customerId: string, applicationId: string, leadStatus: string): void {
    const content = APPLICATION_STATUS_PUSH[leadStatus];
    if (!content) return;
    this.fireAndForget(customerId, content, {
      type: PushType.APPLICATION_STATUS,
      applicationId,
      leadStatus,
    });
  }

  notifySupportResolved(customerId: string, supportRequestId: string): void {
    this.fireAndForget(customerId, SUPPORT_RESOLVED_PUSH, {
      type: PushType.SUPPORT_RESOLVED,
      supportRequestId,
    });
  }

  /** No push for a move back to `new`. */
  notifyBusinessLeadStatus(customerId: string, businessLeadId: string, status: string): void {
    const content = BUSINESS_LEAD_STATUS_PUSH[status];
    if (!content) return;
    this.fireAndForget(customerId, content, {
      type: PushType.BUSINESS_LEAD_STATUS,
      businessLeadId,
      status,
    });
  }

  notifyAccountReactivated(customerId: string): void {
    this.fireAndForget(customerId, ACCOUNT_REACTIVATED_PUSH, {
      type: PushType.ACCOUNT_REACTIVATED,
    });
  }

  private fireAndForget(
    customerId: string,
    content: PushContent,
    data: Record<string, string>,
  ): void {
    void this.sendToCustomer(customerId, content, data).catch((err: unknown) => {
      this.logger.error({
        msg: 'push_send_error',
        customerId,
        type: data['type'] ?? null,
        err: err instanceof Error ? err.message : String(err),
      });
    });
  }

  /** The admin's "Send test notification": waits, and says what happened on each device. */
  async sendTest(
    customerId: string,
    actor: { id: string; sourceIp: string | null },
  ): Promise<PushSendSummary> {
    if (!(await this.devices.customerExists(customerId))) {
      throw new CustomerNotFoundException({ id: customerId });
    }
    const summary = await this.sendToCustomer(customerId, TEST_PUSH, { type: PushType.TEST });
    await this.audit.write({
      actorId: actor.id,
      targetId: null,
      eventType: AuditEventType.CUSTOMER_TEST_PUSH_SENT,
      sourceIp: actor.sourceIp,
      payload: { customerId, ...summary },
    });
    return summary;
  }

  async sendToCustomer(
    customerId: string,
    content: PushContent,
    data: Record<string, string>,
  ): Promise<PushSendSummary> {
    const devices = await this.devices.listForCustomer(customerId);
    const summary: PushSendSummary = {
      enabled: this.fcm.isEnabled,
      devices: devices.length,
      sent: 0,
      failed: 0,
      removed: 0,
    };
    if (devices.length === 0) return summary;
    if (!this.fcm.isEnabled) {
      this.logger.warn({ msg: 'push_disabled', customerId, type: data['type'] ?? null });
      return summary;
    }

    const dead: string[] = [];
    const outcomes = await Promise.all(
      devices.map((d) => {
        const text = content[pushLocaleOf(d.locale)];
        return this.fcm.send({ token: d.token, title: text.title, body: text.body, data });
      }),
    );
    outcomes.forEach((outcome, i) => {
      if (outcome === 'sent') summary.sent += 1;
      else summary.failed += 1;
      const device = devices[i];
      if (outcome === 'dead_token' && device) dead.push(device.id);
    });
    summary.removed = await this.devices.deleteByIds(dead);

    this.logger.log({
      msg: 'push_sent',
      customerId,
      type: data['type'] ?? null,
      devices: summary.devices,
      sent: summary.sent,
      failed: summary.failed,
      removed: summary.removed,
    });
    return summary;
  }
}
