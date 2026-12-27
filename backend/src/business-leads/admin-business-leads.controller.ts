import {
  Body,
  Controller,
  DefaultValuePipe,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  Patch,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { JwtAuthGuard } from '@/auth/guards/jwt-auth.guard';
import { CurrentUser, type JwtPayload } from '@/common/decorators/current-user.decorator';
import { Roles } from '@/common/decorators/roles.decorator';
import { DomainException } from '@/common/errors/domain.exceptions';
import { ERROR_CODES } from '@/common/errors/error-codes';
import { RolesGuard } from '@/common/guards/roles.guard';
import { ok } from '@/common/pagination/paginated.response.dto';
import { BusinessLeadsService } from './business-leads.service';
import {
  BusinessLeadResponseDto,
  BusinessLeadSummaryResponseDto,
  UpdateBusinessLeadStatusDto,
} from './dto/business-lead.dto';
import { BusinessLeadStatus } from './dto/enums';

/** v37.11.0 — the team's list of business-loan leads. Staff JWT, role-gated. */
@ApiTags('Admin · Business leads')
@ApiBearerAuth('BearerAuth')
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('admin/business-leads')
export class AdminBusinessLeadsController {
  constructor(private readonly svc: BusinessLeadsService) {}

  @Get()
  @Roles('super_admin', 'sales_manager', 'sales_agent', 'analyst')
  @ApiOperation({ summary: 'List business leads, newest first (filter by size, activity, status)' })
  @ApiQuery({ name: 'status', enum: BusinessLeadStatus, required: false })
  async list(
    @Query('sizeKey') sizeKey?: string,
    @Query('activityKey') activityKey?: string,
    @Query('status') status?: string,
    @Query('pageSize', new DefaultValuePipe(25), ParseIntPipe) pageSize = 25,
    @Query('pageIndex', new DefaultValuePipe(0), ParseIntPipe) pageIndex = 0,
  ) {
    if (status !== undefined && !isLeadStatus(status)) {
      throw new DomainException(ERROR_CODES.VALIDATION_FAILED, { field: 'status' });
    }
    const size = Math.min(Math.max(pageSize, 1), 100);
    const page = Math.max(pageIndex, 0);
    const result = await this.svc.listAdmin({
      sizeKey: sizeKey || undefined,
      activityKey: activityKey || undefined,
      status,
      pageIndex: page,
      pageSize: size,
    });
    return {
      success: true as const,
      data: result.rows,
      pagination: { pageIndex: page, pageSize: size, total: result.total },
    };
  }

  // Literal path before `:id`.
  @Get('summary')
  @Roles('super_admin', 'sales_manager', 'sales_agent', 'analyst')
  @ApiOperation({ summary: 'Lead counts by company size, activity and status' })
  async summary(): Promise<{ success: true; data: BusinessLeadSummaryResponseDto }> {
    return ok(await this.svc.summaryAdmin());
  }

  @Patch(':id/status')
  @Roles('super_admin', 'sales_manager', 'sales_agent')
  @ApiOperation({ summary: 'Set where the team is with a lead (new / contacted / closed)' })
  async updateStatus(
    @Param('id') id: string,
    @Body() body: UpdateBusinessLeadStatusDto,
    @CurrentUser() user: JwtPayload,
    @Req() req: Request,
  ): Promise<{ success: true; data: BusinessLeadResponseDto }> {
    const data = await this.svc.updateStatusAdmin({
      id,
      status: body.status,
      actorStaffId: user.sub,
      ctx: { sourceIp: req.ip ?? null },
    });
    return ok(data);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @Roles('super_admin', 'sales_manager')
  @ApiOperation({ summary: 'Delete a lead for good (spam, a duplicate)' })
  async remove(
    @Param('id') id: string,
    @CurrentUser() user: JwtPayload,
    @Req() req: Request,
  ): Promise<void> {
    await this.svc.deleteAdmin({ id, actorStaffId: user.sub, ctx: { sourceIp: req.ip ?? null } });
  }
}

function isLeadStatus(value: string): value is BusinessLeadStatus {
  return (Object.values(BusinessLeadStatus) as string[]).includes(value);
}
