import {
  Body,
  Controller,
  ForbiddenException,
  HttpCode,
  HttpStatus,
  Post,
  Put,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { CustomerJwtGuard } from '@/customer-auth/guards/customer-jwt.guard';
import { RegisterDeviceDto, UnregisterDeviceDto } from './dto/device.dto';
import { PushService } from './push.service';

/**
 * v37.12.0 — the app tells the server where to push. Customer-JWT (Principle XIII); no profile
 * gate — a half-finished profile still gets told about its application.
 *
 * Sign-out removes the install through `POST /v1/auth/logout` (`pushToken`), in the same request
 * that revokes the session, so the two can never race.
 */
@ApiTags('Mobile · Push notifications')
@ApiBearerAuth('CustomerBearerAuth')
@UseGuards(CustomerJwtGuard)
@Controller('v1/devices')
export class MobileDevicesController {
  constructor(private readonly push: PushService) {}

  @Put()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: "Register this install's push token (idempotent; moves it from another account)",
  })
  async register(@Body() body: RegisterDeviceDto, @Req() req: Request): Promise<void> {
    await this.push.register(customerIdOf(req), {
      token: body.token,
      platform: body.platform,
      locale: body.locale,
      appVersion: body.appVersion ?? null,
    });
  }

  @Post('unregister')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Stop pushing to this install (the app switched notifications off)' })
  async unregister(@Body() body: UnregisterDeviceDto, @Req() req: Request): Promise<void> {
    await this.push.unregister(customerIdOf(req), body.token);
  }
}

function customerIdOf(req: Request): string {
  const sub = (req as Request & { user?: { sub?: string } }).user?.sub;
  if (!sub) throw new ForbiddenException();
  return sub;
}
