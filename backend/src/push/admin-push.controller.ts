import { Controller, HttpCode, HttpStatus, Param, Post, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { JwtAuthGuard } from '@/auth/guards/jwt-auth.guard';
import { CurrentUser, type JwtPayload } from '@/common/decorators/current-user.decorator';
import { Roles } from '@/common/decorators/roles.decorator';
import { RolesGuard } from '@/common/guards/roles.guard';
import { ok } from '@/common/pagination/paginated.response.dto';
import { PushSendSummaryDto } from './dto/device.dto';
import { PushService } from './push.service';

/**
 * v37.12.0 — "Send test notification" on a customer: proves, from the dashboard, that pushes
 * reach that customer's phones. Not analyst (read-only role): it puts something on a phone.
 */
@ApiTags('Admin · Customers')
@ApiBearerAuth('BearerAuth')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('super_admin', 'sales_manager')
@Controller('admin/customers')
export class AdminPushController {
  constructor(private readonly push: PushService) {}

  @Post(':id/test-push')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Send a test push to every device the customer is signed in on',
    description:
      'Answers what happened per device: `enabled` false = the server has no Firebase key; ' +
      '`devices` 0 = the customer is signed in on no phone with notifications on.',
  })
  async testPush(
    @Param('id') id: string,
    @CurrentUser() actor: JwtPayload,
    @Req() req: Request,
  ): Promise<{ success: true; data: PushSendSummaryDto }> {
    return ok(await this.push.sendTest(id, { id: actor.sub, sourceIp: clientIp(req) }));
  }
}

function clientIp(req: Request): string | null {
  const xff = req.headers['x-forwarded-for'];
  if (typeof xff === 'string' && xff.length > 0) {
    const first = xff.split(',')[0]?.trim();
    if (first) return first;
  }
  return req.ip ?? null;
}
