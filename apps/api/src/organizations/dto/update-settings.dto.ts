import { ApiProperty } from '@nestjs/swagger';
import { IsOptional, IsString } from 'class-validator';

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
}
