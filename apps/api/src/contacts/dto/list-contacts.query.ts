import { ApiPropertyOptional } from '@nestjs/swagger';
import { ContactType } from '@prisma/client';
import { IsEnum, IsOptional, IsString } from 'class-validator';

export class ListContactsQuery {
  @ApiPropertyOptional({ description: 'Search by name, company or email' })
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional({ enum: ContactType })
  @IsOptional()
  @IsEnum(ContactType)
  type?: ContactType;
}
