import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { AccountType } from '@prisma/client';
import {
  IsBoolean,
  IsEnum,
  IsOptional,
  IsString,
  Length,
  Matches,
  MaxLength,
} from 'class-validator';

export class CreateAccountDto {
  @ApiProperty({ example: '5150' })
  @IsString()
  @Length(1, 20)
  @Matches(/^[0-9A-Za-z.-]+$/, {
    message: 'code may only contain letters, numbers, dots and dashes',
  })
  code: string;

  @ApiProperty({ example: 'Insurance' })
  @IsString()
  @Length(2, 100)
  name: string;

  @ApiProperty({ enum: AccountType, example: AccountType.EXPENSE })
  @IsEnum(AccountType)
  type: AccountType;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  @ApiPropertyOptional({ description: 'Include in the cash balance on the dashboard' })
  @IsOptional()
  @IsBoolean()
  isCashAccount?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UpdateAccountDto {
  @ApiPropertyOptional({ example: '5150' })
  @IsOptional()
  @IsString()
  @Length(1, 20)
  @Matches(/^[0-9A-Za-z.-]+$/, {
    message: 'code may only contain letters, numbers, dots and dashes',
  })
  code?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(2, 100)
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isCashAccount?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
