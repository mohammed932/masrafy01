import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Request } from 'express';
import { ok } from '@/common/pagination/paginated.response.dto';
import { CustomerJwtGuard } from '@/customer-auth/guards/customer-jwt.guard';
import { CustomerProfileCompleteGuard } from '@/customer-auth/guards/customer-profile-complete.guard';
import { BusinessLeadsService } from './business-leads.service';
import {
  BusinessLeadCreatedResponseDto,
  BusinessLeadFormResponseDto,
  CreateBusinessLeadDto,
} from './dto/business-lead.dto';

/**
 * v37.11.0 — the app's business-loan form. Customer-JWT (Principle XIII).
 *
 * The read is a browse and carries no profile gate, like `v1/program-options`; the submit is
 * the commitment and carries it, like apply (Principle XXXVII). Rate-limited on top of the
 * global limit: a form that leaves a number for a call is what a spammer aims at.
 */
@ApiTags('Mobile · Business leads')
@ApiBearerAuth('CustomerBearerAuth')
@UseGuards(CustomerJwtGuard)
@Controller('v1/business-leads')
export class MobileBusinessLeadsController {
  constructor(private readonly svc: BusinessLeadsService) {}

  @Get('form')
  @ApiOperation({
    summary: 'The business-loan form: activities, yearly revenues, the team WhatsApp, a prefill',
  })
  async form(@Req() req: Request): Promise<{ success: true; data: BusinessLeadFormResponseDto }> {
    return ok(await this.svc.form(customerIdOf(req)));
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @UseGuards(CustomerProfileCompleteGuard)
  @Throttle({ default: { limit: 5, ttl: 60 * 1000 } })
  @ApiOperation({
    summary: 'Send a business-loan request (a lead for the team to call)',
    description:
      'Unknown or switched-off answers and a number that is not 8–15 digits after normalising ' +
      'are VALIDATION_FAILED with `meta.field`.',
  })
  async create(
    @Body() body: CreateBusinessLeadDto,
    @Req() req: Request,
  ): Promise<{ success: true; data: BusinessLeadCreatedResponseDto }> {
    const data = await this.svc.submit({
      customerId: customerIdOf(req),
      activityKey: body.activityKey,
      revenueKey: body.revenueKey,
      phone: body.phone,
      contactName: body.contactName,
      language: body.language,
      source: body.source,
      ctx: { sourceIp: req.ip ?? null },
    });
    return ok(data);
  }
}

function customerIdOf(req: Request): string {
  const sub = (req as Request & { user?: { sub?: string } }).user?.sub;
  if (!sub) throw new ForbiddenException();
  return sub;
}
