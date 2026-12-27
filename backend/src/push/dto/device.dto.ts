import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, Length, Matches, MaxLength } from 'class-validator';

/** `PUT /v1/devices` — the app's Firebase registration token for this install. */
export class RegisterDeviceDto {
  @ApiProperty({ description: 'Firebase Cloud Messaging registration token' })
  @IsString()
  @Length(20, 1024)
  token!: string;

  @ApiProperty({ enum: ['android', 'ios'] })
  @IsIn(['android', 'ios'])
  platform!: 'android' | 'ios';

  @ApiProperty({ description: "The app's language — pushes are written in it", example: 'ar' })
  @IsString()
  @Matches(/^(ar|en)([-_][A-Za-z]{2})?$/u)
  locale!: string;

  @ApiPropertyOptional({ example: '1.0.0+1' })
  @IsOptional()
  @IsString()
  @MaxLength(32)
  appVersion?: string;
}

/** `POST /v1/devices/unregister` — stop pushing to this install (notifications switched off). */
export class UnregisterDeviceDto {
  @ApiProperty()
  @IsString()
  @Length(20, 1024)
  token!: string;
}

export class PushSendSummaryDto {
  @ApiProperty({ description: 'False when the server has no Firebase key: nothing was sent' })
  enabled!: boolean;
  @ApiProperty() devices!: number;
  @ApiProperty() sent!: number;
  @ApiProperty() failed!: number;
  @ApiProperty({ description: 'Devices whose token Firebase reported dead — deleted' })
  removed!: number;
}
