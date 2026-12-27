import { Injectable } from '@nestjs/common';
import { AuditEventType } from '@/common/audit/audit-event-types';
import { AuditEventWriter } from '@/audit/audit-event.writer';
import {
  SupportConfigNotFoundException,
  SupportRequestAlreadyResolvedException,
  SupportRequestNotFoundException,
} from '@/common/errors/domain.exceptions';
import { SupportRepository } from './support.repository';
import { SupportChannel, SupportStatus } from './dto/enums';
import type { SupportContactResponseDto, SupportRequestResponseDto } from './dto/support.dto';
import { PushService } from '@/push/push.service';

export interface SupportRequestContext {
  sourceIp: string | null;
}

@Injectable()
export class SupportService {
  constructor(
    private readonly repo: SupportRepository,
    private readonly audit: AuditEventWriter,
    private readonly push: PushService,
  ) {}

  async getMobileContact(): Promise<SupportContactResponseDto> {
    const cfg = await this.repo.getConfig();
    if (!cfg) throw new SupportConfigNotFoundException();
    return {
      phone: cfg.phone,
      email: cfg.email,
      whatsappUrl: cfg.whatsappUrl,
      hoursAr: cfg.hoursAr,
      hoursEn: cfg.hoursEn,
    };
  }

  async createMobileRequest(args: {
    channel: SupportChannel;
    applicationId?: string;
    note?: string;
    customerId: string;
    ctx: SupportRequestContext;
  }): Promise<SupportRequestResponseDto> {
    const row = await this.repo.createRequest({
      channel: args.channel,
      applicationId: args.applicationId ?? null,
      customerId: args.customerId,
      note: args.note ?? null,
    });
    await this.audit.write({
      actorId: null,
      targetId: null,
      eventType: AuditEventType.SUPPORT_REQUEST_CREATED,
      sourceIp: args.ctx.sourceIp,
      payload: {
        supportRequestId: row.id,
        channel: row.channel,
        applicationId: row.applicationId,
        customerId: row.customerId,
      },
    });
    return this.toDto(row);
  }

  async listAdmin(query: {
    status?: SupportStatus;
    channel?: SupportChannel;
    assignedStaffId?: string;
    pageIndex: number;
    pageSize: number;
  }) {
    const result = await this.repo.list(query);
    return {
      rows: result.rows.map((r) => this.toDto(r)),
      total: result.total,
    };
  }

  async detailAdmin(id: string): Promise<SupportRequestResponseDto> {
    const row = await this.repo.findRequestById(id);
    if (!row) throw new SupportRequestNotFoundException({ id });
    return this.toDto(row);
  }

  async assignAdmin(args: {
    id: string;
    staffId: string;
    actorStaffId: string;
    ctx: SupportRequestContext;
  }): Promise<SupportRequestResponseDto> {
    const existing = await this.repo.findRequestById(args.id);
    if (!existing) throw new SupportRequestNotFoundException({ id: args.id });
    if (existing.status === 'resolved') {
      throw new SupportRequestAlreadyResolvedException({ id: args.id });
    }
    const row = await this.repo.assign(args.id, args.staffId);
    await this.audit.write({
      actorId: args.actorStaffId,
      targetId: null,
      eventType: AuditEventType.SUPPORT_REQUEST_ASSIGNED,
      sourceIp: args.ctx.sourceIp,
      payload: { supportRequestId: args.id, assignedStaffId: args.staffId },
    });
    return this.toDto(row);
  }

  async resolveAdmin(args: {
    id: string;
    actorStaffId: string;
    ctx: SupportRequestContext;
  }): Promise<SupportRequestResponseDto> {
    const existing = await this.repo.findRequestById(args.id);
    if (!existing) throw new SupportRequestNotFoundException({ id: args.id });
    if (existing.status === 'resolved') {
      throw new SupportRequestAlreadyResolvedException({ id: args.id });
    }
    const row = await this.repo.resolve(args.id);
    await this.audit.write({
      actorId: args.actorStaffId,
      targetId: null,
      eventType: AuditEventType.SUPPORT_REQUEST_RESOLVED,
      sourceIp: args.ctx.sourceIp,
      payload: { supportRequestId: args.id, applicationId: existing.applicationId },
    });
    // v37.12.0 — tell the customer who asked (a request from a deleted account has none).
    if (existing.customerId) this.push.notifySupportResolved(existing.customerId, args.id);
    return this.toDto(row);
  }

  async getConfigAdmin(): Promise<SupportContactResponseDto> {
    return this.getMobileContact();
  }

  async updateConfigAdmin(args: {
    actorStaffId: string;
    patch: Partial<{
      phone: string;
      email: string;
      whatsappUrl: string;
      hoursAr: string;
      hoursEn: string;
    }>;
    ctx: SupportRequestContext;
  }): Promise<SupportContactResponseDto> {
    const updated = await this.repo.updateConfig(args.actorStaffId, args.patch);
    await this.audit.write({
      actorId: args.actorStaffId,
      targetId: null,
      eventType: AuditEventType.SUPPORT_CONFIG_UPDATED,
      sourceIp: args.ctx.sourceIp,
      payload: { fields: Object.keys(args.patch) },
    });
    return {
      phone: updated.phone,
      email: updated.email,
      whatsappUrl: updated.whatsappUrl,
      hoursAr: updated.hoursAr,
      hoursEn: updated.hoursEn,
    };
  }

  private toDto(row: {
    id: string;
    channel: SupportChannel;
    status: SupportStatus;
    createdAt: Date;
    resolvedAt: Date | null;
    applicationId: string | null;
    customerId: string | null;
    assignedStaffId: string | null;
    note: string | null;
  }): SupportRequestResponseDto {
    return {
      id: row.id,
      channel: row.channel,
      status: row.status,
      createdAt: row.createdAt.toISOString(),
      resolvedAt: row.resolvedAt?.toISOString(),
      applicationId: row.applicationId ?? undefined,
      customerId: row.customerId ?? undefined,
      assignedStaffId: row.assignedStaffId ?? undefined,
      note: row.note ?? undefined,
    };
  }
}
