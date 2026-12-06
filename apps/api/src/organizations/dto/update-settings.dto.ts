import { ApiProperty } from '@nestjs/swagger';
import { IsDateString, IsOptional, IsString } from 'class-validator';

export class UpdateSettingsDto {
  @ApiProperty({
    required: false,
    nullable: true,
    description: 'Asset account used for receivables',
  })
  @IsOptional()
  @IsString()
  defaultArAccountId?: string | null;

  @ApiProperty({
    required: false,
    nullable: true,
    description: 'Liability account used for payables',
  })
  @IsOptional()
  @IsString()
  defaultApAccountId?: string | null;

  @ApiProperty({
    required: false,
    nullable: true,
    example: '2026-06-30',
    description: 'No journal entry dated on or before this date can be posted',
  })
  @IsOptional()
  @IsDateString()
  booksLockedThrough?: string | null;
}
