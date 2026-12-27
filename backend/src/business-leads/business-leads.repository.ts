import { Injectable } from '@nestjs/common';
import type {
  BusinessLead as PrismaBusinessLead,
  BusinessLeadStatus as PrismaBusinessLeadStatus,
  Prisma,
} from '@prisma/client';
import { PrismaService } from '@/infra/prisma/prisma.service';
import { BusinessLeadStatus } from './dto/enums';

export interface CreateBusinessLeadInput {
  customerId: string | null;
  activityKey: string;
  activityLabelEn: string;
  activityLabelAr: string;
  revenueKey: string;
  revenueLabelEn: string;
  revenueLabelAr: string;
  sizeKey: string;
  phone: string;
  contactName: string | null;
  language: string;
  source: string;
}

export interface ListBusinessLeadsQuery {
  sizeKey?: string;
  activityKey?: string;
  status?: BusinessLeadStatus;
  pageIndex: number;
  pageSize: number;
}

/** A stored lead with the local enum — keeps `@prisma/client` out of the service (Principle X). */
export interface BusinessLeadRow extends CreateBusinessLeadInput {
  id: string;
  status: BusinessLeadStatus;
  statusChangedAt: Date | null;
  statusChangedBy: string | null;
  createdAt: Date;
}

/** How many leads carry each size, activity and status, and how many there are. */
export interface BusinessLeadCounts {
  total: number;
  bySize: Map<string, number>;
  byActivity: Map<string, number>;
  byStatus: Map<BusinessLeadStatus, number>;
}

@Injectable()
export class BusinessLeadsRepository {
  constructor(private readonly prisma: PrismaService) {}

  async create(input: CreateBusinessLeadInput): Promise<BusinessLeadRow> {
    const row = await this.prisma.businessLead.create({ data: input });
    return toRow(row);
  }

  async findById(id: string): Promise<BusinessLeadRow | null> {
    const row = await this.prisma.businessLead.findUnique({ where: { id } });
    return row ? toRow(row) : null;
  }

  /** Newest first — the order the team works the list in. */
  async list(query: ListBusinessLeadsQuery): Promise<{ rows: BusinessLeadRow[]; total: number }> {
    const where: Prisma.BusinessLeadWhereInput = {};
    if (query.sizeKey) where.sizeKey = query.sizeKey;
    if (query.activityKey) where.activityKey = query.activityKey;
    if (query.status) where.status = query.status as unknown as PrismaBusinessLeadStatus;
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.businessLead.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: query.pageIndex * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.businessLead.count({ where }),
    ]);
    return { rows: rows.map(toRow), total };
  }

  async counts(): Promise<BusinessLeadCounts> {
    const [bySize, byActivity, byStatus] = await this.prisma.$transaction([
      this.prisma.businessLead.groupBy({
        by: ['sizeKey'],
        orderBy: { sizeKey: 'asc' },
        _count: { _all: true },
      }),
      this.prisma.businessLead.groupBy({
        by: ['activityKey'],
        orderBy: { activityKey: 'asc' },
        _count: { _all: true },
      }),
      this.prisma.businessLead.groupBy({
        by: ['status'],
        orderBy: { status: 'asc' },
        _count: { _all: true },
      }),
    ]);
    const countOf = (c: unknown): number =>
      typeof c === 'object' && c !== null && '_all' in c ? Number((c as { _all: number })._all) : 0;
    const sizes = new Map(bySize.map((g) => [g.sizeKey, countOf(g._count)]));
    return {
      total: [...sizes.values()].reduce((a, b) => a + b, 0),
      bySize: sizes,
      byActivity: new Map(byActivity.map((g) => [g.activityKey, countOf(g._count)])),
      byStatus: new Map(
        byStatus.map((g) => [g.status as unknown as BusinessLeadStatus, countOf(g._count)]),
      ),
    };
  }

  async updateStatus(
    id: string,
    status: BusinessLeadStatus,
    staffId: string,
  ): Promise<BusinessLeadRow> {
    const row = await this.prisma.businessLead.update({
      where: { id },
      data: {
        status: status as unknown as PrismaBusinessLeadStatus,
        statusChangedAt: new Date(),
        statusChangedBy: staffId,
      },
    });
    return toRow(row);
  }

  async delete(id: string): Promise<void> {
    await this.prisma.businessLead.delete({ where: { id } });
  }
}

function toRow(row: PrismaBusinessLead): BusinessLeadRow {
  return {
    id: row.id,
    customerId: row.customerId,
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
    status: row.status as unknown as BusinessLeadStatus,
    statusChangedAt: row.statusChangedAt,
    statusChangedBy: row.statusChangedBy,
    createdAt: row.createdAt,
  };
}
