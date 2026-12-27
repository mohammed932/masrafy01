import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import type { SuccessEnvelope } from '@core/auth/auth.types';

/** Mirrors the backend `BusinessLeadStatus` (business-leads/dto/enums.ts). */
export const BUSINESS_LEAD_STATUSES = ['new', 'contacted', 'closed'] as const;
export type BusinessLeadStatus = (typeof BUSINESS_LEAD_STATUSES)[number];

/** One business-loan lead, its two answers frozen as the company saw them (v37.11.0). */
export interface BusinessLeadRow {
  id: string;
  activityKey: string;
  activityLabelEn: string;
  activityLabelAr: string;
  revenueKey: string;
  revenueLabelEn: string;
  revenueLabelAr: string;
  sizeKey: string;
  /** Digits with the country code, e.g. `201017342777`. */
  phone: string;
  contactName: string | null;
  language: string;
  source: string;
  status: BusinessLeadStatus;
  statusChangedAt: string | null;
  customerId: string | null;
  createdAt: string;
}

/** A company size or an activity, with how many leads carry it. */
export interface BusinessLeadCount {
  key: string;
  labelEn: string;
  labelAr: string;
  count: number;
}

export interface BusinessLeadSummary {
  total: number;
  sizes: BusinessLeadCount[];
  activities: BusinessLeadCount[];
  statuses: Record<BusinessLeadStatus, number>;
}

export interface BusinessLeadQuery {
  sizeKey?: string | null;
  activityKey?: string | null;
  status?: BusinessLeadStatus | null;
  pageIndex?: number;
  pageSize?: number;
}

export interface BusinessLeadPage {
  data: BusinessLeadRow[];
  pagination: { pageIndex: number; pageSize: number; total: number };
}

/** Admin adapter for `/api/admin/business-leads` (v37.11.0). Newest first, server-side. */
@Injectable({ providedIn: 'root' })
export class BusinessLeadsApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/business-leads`;

  async list(query: BusinessLeadQuery): Promise<BusinessLeadPage> {
    let params = new HttpParams()
      .set('pageIndex', String(query.pageIndex ?? 0))
      .set('pageSize', String(query.pageSize ?? 25));
    if (query.sizeKey) params = params.set('sizeKey', query.sizeKey);
    if (query.activityKey) params = params.set('activityKey', query.activityKey);
    if (query.status) params = params.set('status', query.status);
    return firstValueFrom(this.http.get<BusinessLeadPage>(this.base, { params }));
  }

  async summary(): Promise<BusinessLeadSummary> {
    const res = await firstValueFrom(
      this.http.get<SuccessEnvelope<BusinessLeadSummary>>(`${this.base}/summary`),
    );
    return res.data;
  }

  async setStatus(id: string, status: BusinessLeadStatus): Promise<BusinessLeadRow> {
    const res = await firstValueFrom(
      this.http.patch<SuccessEnvelope<BusinessLeadRow>>(
        `${this.base}/${encodeURIComponent(id)}/status`,
        { status },
      ),
    );
    return res.data;
  }

  async remove(id: string): Promise<void> {
    await firstValueFrom(this.http.delete<void>(`${this.base}/${encodeURIComponent(id)}`));
  }
}
