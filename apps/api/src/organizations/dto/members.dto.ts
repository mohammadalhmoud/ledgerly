import { ApiProperty } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { IsEmail, IsEnum, IsOptional, IsString } from 'class-validator';

export class AddMemberDto {
  @ApiProperty({ example: 'teammate@example.com' })
  @IsEmail()
  email: string;

  @ApiProperty({ enum: Role, example: Role.ACCOUNTANT })
  @IsEnum(Role)
  role: Role;
}

export class UpdateMemberDto {
  @ApiProperty({ enum: Role, example: Role.ADMIN })
  @IsEnum(Role)
  role: Role;
}

export class CreateOrganizationDto {
  @ApiProperty({ example: 'Second Company' })
  @IsString()
  name: string;

  @ApiProperty({ required: false, example: 'USD' })
  @IsString()
  @IsOptional()
  currency?: string;
}
