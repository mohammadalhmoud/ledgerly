import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsString, MaxLength } from 'class-validator';

export class LoginDto {
  @ApiProperty({ example: 'demo@ledgerly.dev' })
  @IsEmail()
  @MaxLength(255)
  email: string;

  @ApiProperty({ example: 'demo1234' })
  @IsString()
  password: string;
}
