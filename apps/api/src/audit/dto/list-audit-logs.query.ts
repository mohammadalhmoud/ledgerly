import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Max, Min } from 'class-validator';

export const AUDIT_ENTITY_TYPES = [
  'ORGANIZATION',
  'SETTINGS',
  'MEMBERSHIP',
  'ACCOUNT',
  'CONTACT',
  'INVOICE',
  'BILL',
  'PAYMENT',
  'JOURNAL_ENTRY',
] as const;

export class ListAuditLogsQuery {
  @ApiPropertyOptional({ enum: AUDIT_ENTITY_TYPES })
  @IsOptional()
  @IsIn(AUDIT_ENTITY_TYPES)
  entityType?: (typeof AUDIT_ENTITY_TYPES)[number];

  @ApiPropertyOptional({ description: 'Filter by action, for example invoice.voided' })
  @IsOptional()
  @IsString()
  action?: string;

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({ default: 25, maximum: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  pageSize?: number;
}
