import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEnum, IsIn, IsOptional, IsString, Length, Matches } from 'class-validator';
import {
  BUSINESS_LEAD_LANGUAGES,
  BUSINESS_LEAD_NAME_MAX,
  BUSINESS_LEAD_SOURCE_PATTERN,
  type BusinessLeadLanguage,
} from '../business-lead-lists';
import { BusinessLeadStatus } from './enums';

/** Same shape rule as a Manage-values key: the form sends back what it was served. */
const LIST_KEY_PATTERN = /^[a-zA-Z0-9_-]{1,64}$/;

const trimmed = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

// ---- Mobile: the form ------------------------------------------------------

/** One answer on the form, in both languages — the app shows the one it is in. */
export class BusinessLeadOptionDto {
  @ApiProperty() key!: string;
  @ApiProperty() labelEn!: string;
  @ApiProperty() labelAr!: string;
}

/** The team's own number, for "Contact our team" (WhatsApp). From the support settings. */
export class BusinessLeadContactDto {
  @ApiProperty() phone!: string;
  @ApiProperty({ description: 'A wa.me link; the app adds the request as `?text=`.' })
  whatsappUrl!: string;
}

/** What the account already knows, offered as the starting value of the two fields. */
export class BusinessLeadPrefillDto {
  @ApiProperty({ type: String, nullable: true }) phone!: string | null;
  @ApiProperty({ type: String, nullable: true }) contactName!: string | null;
}

export class BusinessLeadFormResponseDto {
  @ApiProperty({ type: [BusinessLeadOptionDto] }) activities!: BusinessLeadOptionDto[];
  @ApiProperty({
    type: [BusinessLeadOptionDto],
    description: 'Yearly-revenue bands. The company size each is filed under is NOT sent.',
  })
  revenues!: BusinessLeadOptionDto[];
  @ApiProperty({ type: BusinessLeadContactDto, nullable: true })
  contact!: BusinessLeadContactDto | null;
  @ApiProperty({ type: BusinessLeadPrefillDto }) prefill!: BusinessLeadPrefillDto;
}

export class CreateBusinessLeadDto {
  @ApiProperty({ description: 'A `business_activity` key from the form.' })
  @IsString()
  @Matches(LIST_KEY_PATTERN)
  activityKey!: string;

  @ApiProperty({ description: 'A `business_revenue` key from the form.' })
  @IsString()
  @Matches(LIST_KEY_PATTERN)
  revenueKey!: string;

  @ApiProperty({
    description: 'As typed: local (010…), with +20 / 0020, Arabic digits accepted.',
  })
  @IsString()
  @Length(3, 40)
  phone!: string;

  @ApiPropertyOptional({ maxLength: BUSINESS_LEAD_NAME_MAX })
  @IsOptional()
  @Transform(trimmed)
  @IsString()
  @Length(0, BUSINESS_LEAD_NAME_MAX)
  contactName?: string;

  @ApiProperty({ enum: BUSINESS_LEAD_LANGUAGES })
  @IsIn(BUSINESS_LEAD_LANGUAGES as unknown as string[])
  language!: BusinessLeadLanguage;

  @ApiPropertyOptional({ description: 'Campaign name; `app` when omitted.' })
  @IsOptional()
  @IsString()
  @Matches(BUSINESS_LEAD_SOURCE_PATTERN)
  source?: string;
}

export class BusinessLeadCreatedResponseDto {
  @ApiProperty() id!: string;
  @ApiProperty({ description: 'The number the team will call, digits with the country code.' })
  phone!: string;
  @ApiProperty() createdAt!: string;
}

// ---- Admin -------------------------------------------------------------------

export class BusinessLeadResponseDto {
  @ApiProperty() id!: string;
  @ApiProperty() activityKey!: string;
  @ApiProperty() activityLabelEn!: string;
  @ApiProperty() activityLabelAr!: string;
  @ApiProperty() revenueKey!: string;
  @ApiProperty() revenueLabelEn!: string;
  @ApiProperty() revenueLabelAr!: string;
  @ApiProperty() sizeKey!: string;
  @ApiProperty() phone!: string;
  @ApiProperty({ type: String, nullable: true }) contactName!: string | null;
  @ApiProperty({ enum: BUSINESS_LEAD_LANGUAGES }) language!: string;
  @ApiProperty() source!: string;
  @ApiProperty({ enum: BusinessLeadStatus }) status!: BusinessLeadStatus;
  @ApiProperty({ type: String, nullable: true }) statusChangedAt!: string | null;
  @ApiProperty({ type: String, nullable: true }) customerId!: string | null;
  @ApiProperty() createdAt!: string;
}

/** A size or an activity with how many leads carry it. */
export class BusinessLeadCountDto {
  @ApiProperty() key!: string;
  @ApiProperty() labelEn!: string;
  @ApiProperty() labelAr!: string;
  @ApiProperty() count!: number;
}

export class BusinessLeadStatusCountsDto {
  @ApiProperty() new!: number;
  @ApiProperty() contacted!: number;
  @ApiProperty() closed!: number;
}

export class BusinessLeadSummaryResponseDto {
  @ApiProperty() total!: number;
  @ApiProperty({
    type: [BusinessLeadCountDto],
    description: 'Every size on the list, in its order — a size with no lead counts 0.',
  })
  sizes!: BusinessLeadCountDto[];
  @ApiProperty({ type: [BusinessLeadCountDto] }) activities!: BusinessLeadCountDto[];
  @ApiProperty({ type: BusinessLeadStatusCountsDto }) statuses!: BusinessLeadStatusCountsDto;
}

export class UpdateBusinessLeadStatusDto {
  @ApiProperty({ enum: BusinessLeadStatus })
  @IsEnum(BusinessLeadStatus)
  status!: BusinessLeadStatus;
}
