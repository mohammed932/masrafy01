import { Injectable, Logger } from '@nestjs/common';
import { AuditEventType } from '@/common/audit/audit-event-types';
import { AuditEventWriter } from '@/audit/audit-event.writer';
import {
  BusinessLeadNotFoundException,
  DomainException,
  SupportConfigNotFoundException,
} from '@/common/errors/domain.exceptions';
import { ERROR_CODES } from '@/common/errors/error-codes';
import { CustomerAccountRepository } from '@/customer-auth/customer-account.repository';
import {
  PlatformEnumerationsRepository,
  type EnumerationMember,
} from '@/platform-enumerations/platform-enumerations.repository';
import { SupportService } from '@/support/support.service';
import {
  BUSINESS_ACTIVITY_TYPE,
  BUSINESS_LEAD_DEFAULT_SOURCE,
  BUSINESS_REVENUE_TYPE,
  BUSINESS_SIZE_TYPE,
  localLeadPhone,
  normaliseLeadPhone,
  type BusinessLeadLanguage,
} from './business-lead-lists';
import { BusinessLeadsRepository, type BusinessLeadRow } from './business-leads.repository';
import { BusinessLeadStatus } from './dto/enums';
import type {
  BusinessLeadContactDto,
  BusinessLeadCountDto,
  BusinessLeadCreatedResponseDto,
  BusinessLeadFormResponseDto,
  BusinessLeadOptionDto,
  BusinessLeadResponseDto,
  BusinessLeadSummaryResponseDto,
} from './dto/business-lead.dto';
import { PushService } from '@/push/push.service';

export interface BusinessLeadRequestContext {
  sourceIp: string | null;
}

/**
 * v37.11.0 — the business-loan request form (`masrafy-business-loan-spec.md`).
 *
 * A business loan is a LEAD, not an application: the company picks what it does and its yearly
 * revenues, leaves a number, and the Masrafy team calls. Nothing is matched, quoted or ranked,
 * so this service never touches the engine, a program or a question.
 *
 * The answers come from three Manage-values lists (`business-lead-lists.ts`), read live; the
 * lead freezes the two answers as they were shown, and the company SIZE — the `business_size`
 * the picked revenue band is filed under — is worked out here, at submit.
 */
@Injectable()
export class BusinessLeadsService {
  private readonly logger = new Logger(BusinessLeadsService.name);

  constructor(
    private readonly repo: BusinessLeadsRepository,
    private readonly lists: PlatformEnumerationsRepository,
    private readonly customers: CustomerAccountRepository,
    private readonly support: SupportService,
    private readonly audit: AuditEventWriter,
    private readonly push: PushService,
  ) {}

  /** What the app draws: the two lists (no size), the team's WhatsApp, and a starting contact. */
  async form(customerId: string): Promise<BusinessLeadFormResponseDto> {
    const [activities, revenues, contact, account] = await Promise.all([
      this.lists.getActiveMembers(BUSINESS_ACTIVITY_TYPE),
      this.lists.getActiveMembers(BUSINESS_REVENUE_TYPE),
      this.teamContact(),
      this.customers.findContact(customerId),
    ]);
    const name = account ? `${account.firstName} ${account.lastName}`.trim() : '';
    return {
      activities: activities.map(toOption),
      // A band filed under no size could not give its lead one, so it is not offered.
      revenues: revenues.filter((r) => r.parentKey !== null).map(toOption),
      contact,
      prefill: {
        phone: localLeadPhone(account?.phone ?? null),
        contactName: name.length > 0 ? name : null,
      },
    };
  }

  async submit(args: {
    customerId: string;
    activityKey: string;
    revenueKey: string;
    phone: string;
    contactName?: string;
    language: BusinessLeadLanguage;
    source?: string;
    ctx: BusinessLeadRequestContext;
  }): Promise<BusinessLeadCreatedResponseDto> {
    const [activities, revenues] = await Promise.all([
      this.lists.getActiveMembers(BUSINESS_ACTIVITY_TYPE),
      this.lists.getActiveMembers(BUSINESS_REVENUE_TYPE),
    ]);
    const activity = activities.find((m) => m.key === args.activityKey);
    if (!activity) {
      throw new DomainException(ERROR_CODES.VALIDATION_FAILED, { field: 'activityKey' });
    }
    const revenue = revenues.find((m) => m.key === args.revenueKey);
    if (!revenue || revenue.parentKey === null) {
      throw new DomainException(ERROR_CODES.VALIDATION_FAILED, { field: 'revenueKey' });
    }
    const phone = normaliseLeadPhone(args.phone);
    if (!phone) throw new DomainException(ERROR_CODES.VALIDATION_FAILED, { field: 'phone' });
    const contactName = args.contactName?.trim() ?? '';

    const row = await this.repo.create({
      customerId: args.customerId,
      activityKey: activity.key,
      activityLabelEn: activity.labelEn,
      activityLabelAr: activity.labelAr,
      revenueKey: revenue.key,
      revenueLabelEn: revenue.labelEn,
      revenueLabelAr: revenue.labelAr,
      sizeKey: revenue.parentKey,
      phone,
      contactName: contactName.length > 0 ? contactName : null,
      language: args.language,
      source: args.source ?? BUSINESS_LEAD_DEFAULT_SOURCE,
    });
    await this.audit.write({
      actorId: null,
      targetId: null,
      eventType: AuditEventType.BUSINESS_LEAD_CREATED,
      sourceIp: args.ctx.sourceIp,
      payload: {
        businessLeadId: row.id,
        customerId: row.customerId,
        activityKey: row.activityKey,
        revenueKey: row.revenueKey,
        sizeKey: row.sizeKey,
        source: row.source,
      },
    });
    // The team's signal that a company is waiting for a call (Principle VII: a discrete
    // business event). Ids and keys only — the number and the name stay in the row.
    this.logger.log({
      msg: 'business_lead_created',
      businessLeadId: row.id,
      sizeKey: row.sizeKey,
      activityKey: row.activityKey,
      source: row.source,
    });
    return { id: row.id, phone: row.phone, createdAt: row.createdAt.toISOString() };
  }

  async listAdmin(query: {
    sizeKey?: string;
    activityKey?: string;
    status?: BusinessLeadStatus;
    pageIndex: number;
    pageSize: number;
  }): Promise<{ rows: BusinessLeadResponseDto[]; total: number }> {
    const result = await this.repo.list(query);
    return { rows: result.rows.map(toDto), total: result.total };
  }

  /**
   * The counts the lead screen filters by. Every size and activity on its list, in the list's
   * order, a 0 included; a key leads carry that the list no longer has comes after, under its
   * key — a count is never dropped because an operator switched its value off.
   */
  async summaryAdmin(): Promise<BusinessLeadSummaryResponseDto> {
    const [counts, sizes, activities] = await Promise.all([
      this.repo.counts(),
      this.lists.getActiveMembers(BUSINESS_SIZE_TYPE),
      this.lists.getActiveMembers(BUSINESS_ACTIVITY_TYPE),
    ]);
    return {
      total: counts.total,
      sizes: withCounts(sizes, counts.bySize),
      activities: withCounts(activities, counts.byActivity),
      statuses: {
        new: counts.byStatus.get(BusinessLeadStatus.new) ?? 0,
        contacted: counts.byStatus.get(BusinessLeadStatus.contacted) ?? 0,
        closed: counts.byStatus.get(BusinessLeadStatus.closed) ?? 0,
      },
    };
  }

  async updateStatusAdmin(args: {
    id: string;
    status: BusinessLeadStatus;
    actorStaffId: string;
    ctx: BusinessLeadRequestContext;
  }): Promise<BusinessLeadResponseDto> {
    const existing = await this.repo.findById(args.id);
    if (!existing) throw new BusinessLeadNotFoundException({ id: args.id });
    if (existing.status === args.status) return toDto(existing);
    const row = await this.repo.updateStatus(args.id, args.status, args.actorStaffId);
    await this.audit.write({
      actorId: args.actorStaffId,
      targetId: null,
      eventType: AuditEventType.BUSINESS_LEAD_STATUS_CHANGED,
      sourceIp: args.ctx.sourceIp,
      payload: { businessLeadId: args.id, from: existing.status, to: args.status },
    });
    // v37.12.0 — tell the company's contact, when the lead came from a signed-in app.
    if (existing.customerId) {
      this.push.notifyBusinessLeadStatus(existing.customerId, args.id, args.status);
    }
    return toDto(row);
  }

  async deleteAdmin(args: {
    id: string;
    actorStaffId: string;
    ctx: BusinessLeadRequestContext;
  }): Promise<void> {
    const existing = await this.repo.findById(args.id);
    if (!existing) throw new BusinessLeadNotFoundException({ id: args.id });
    await this.repo.delete(args.id);
    // The audit row is all that is left of the lead, so it says what the lead was — without
    // the number or the name, which left with it.
    await this.audit.write({
      actorId: args.actorStaffId,
      targetId: null,
      eventType: AuditEventType.BUSINESS_LEAD_DELETED,
      sourceIp: args.ctx.sourceIp,
      payload: {
        businessLeadId: existing.id,
        activityKey: existing.activityKey,
        revenueKey: existing.revenueKey,
        sizeKey: existing.sizeKey,
        status: existing.status,
        createdAt: existing.createdAt.toISOString(),
      },
    });
  }

  /** The support settings' number, or null while none are set — the form still works without. */
  private async teamContact(): Promise<BusinessLeadContactDto | null> {
    try {
      const cfg = await this.support.getMobileContact();
      return cfg.whatsappUrl ? { phone: cfg.phone, whatsappUrl: cfg.whatsappUrl } : null;
    } catch (err) {
      if (err instanceof SupportConfigNotFoundException) return null;
      throw err;
    }
  }
}

function toOption(m: EnumerationMember): BusinessLeadOptionDto {
  return { key: m.key, labelEn: m.labelEn, labelAr: m.labelAr };
}

function withCounts(
  members: readonly EnumerationMember[],
  counts: ReadonlyMap<string, number>,
): BusinessLeadCountDto[] {
  const listed = new Set(members.map((m) => m.key));
  return [
    ...members.map((m) => ({ ...toOption(m), count: counts.get(m.key) ?? 0 })),
    ...[...counts.entries()]
      .filter(([key]) => !listed.has(key))
      .map(([key, count]) => ({ key, labelEn: key, labelAr: key, count })),
  ];
}

function toDto(row: BusinessLeadRow): BusinessLeadResponseDto {
  return {
    id: row.id,
    activityKey: row.activityKey,
    activityLabelEn: row.activityLabelEn,
    activityLabelAr: row.activityLabelAr,
    revenueKey: row.revenueKey,
    revenueLabelEn: row.revenueLabelEn,
    revenueLabelAr: row.revenueLabelAr,
    sizeKey: row.sizeKey,
    phone: row.phone,
    contactName: row.contactName,
    language: row.language,
    source: row.source,
    status: row.status,
    statusChangedAt: row.statusChangedAt?.toISOString() ?? null,
    customerId: row.customerId,
    createdAt: row.createdAt.toISOString(),
  };
}
