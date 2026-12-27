import { Injectable } from '@nestjs/common';
import type { DevicePlatform as PrismaDevicePlatform } from '@prisma/client';
import { PrismaService } from '@/infra/prisma/prisma.service';

export type DevicePlatform = 'android' | 'ios';

export interface UpsertDeviceInput {
  customerId: string;
  token: string;
  platform: DevicePlatform;
  locale: string;
  appVersion: string | null;
}

/** A stored device with plain types — keeps `@prisma/client` out of the service (Principle X). */
export interface CustomerDeviceRow {
  id: string;
  customerId: string;
  token: string;
  platform: DevicePlatform;
  locale: string;
}

/** v37.12.0 — the installs that receive a customer's push notifications. */
@Injectable()
export class CustomerDeviceRepository {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Upsert on the TOKEN, not on (customer, token): a token belongs to one install, so the same
   * phone signed into another account moves its row there and the previous account stops
   * receiving on it.
   */
  async upsert(input: UpsertDeviceInput): Promise<void> {
    const now = new Date();
    const fields = {
      customerId: input.customerId,
      platform: input.platform as PrismaDevicePlatform,
      locale: input.locale,
      appVersion: input.appVersion,
      lastSeenAt: now,
    };
    await this.prisma.customerDevice.upsert({
      where: { token: input.token },
      create: { token: input.token, ...fields },
      update: fields,
    });
  }

  /** Scoped to the customer: one account can never unregister another's install. */
  async deleteForCustomer(customerId: string, token: string): Promise<number> {
    const { count } = await this.prisma.customerDevice.deleteMany({
      where: { customerId, token },
    });
    return count;
  }

  /** Tokens Firebase reported dead on a send. */
  async deleteByIds(ids: readonly string[]): Promise<number> {
    if (ids.length === 0) return 0;
    const { count } = await this.prisma.customerDevice.deleteMany({
      where: { id: { in: [...ids] } },
    });
    return count;
  }

  async listForCustomer(customerId: string): Promise<CustomerDeviceRow[]> {
    const rows = await this.prisma.customerDevice.findMany({
      where: { customerId },
      orderBy: { lastSeenAt: 'desc' },
      select: { id: true, customerId: true, token: true, platform: true, locale: true },
    });
    return rows.map((r) => ({ ...r, platform: r.platform as DevicePlatform }));
  }

  async customerExists(customerId: string): Promise<boolean> {
    const row = await this.prisma.customerAccount.findUnique({
      where: { id: customerId },
      select: { id: true },
    });
    return row !== null;
  }
}
