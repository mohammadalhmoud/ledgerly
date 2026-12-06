import { ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../prisma/prisma.service';
import { createOrganizationWithDefaults } from '../organizations/organization-setup';
import * as bcrypt from 'bcryptjs';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';

const PROFILE_SELECT = {
  id: true,
  name: true,
  email: true,
  createdAt: true,
  memberships: {
    select: {
      id: true,
      role: true,
      organization: {
        select: { id: true, name: true, currency: true, fiscalYearStartMonth: true },
      },
    },
    orderBy: { createdAt: 'asc' as const },
  },
};

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
  ) {}

  async register(dto: RegisterDto) {
    const email = dto.email.trim().toLowerCase();
    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing) {
      throw new ConflictException('An account with this email already exists.');
    }

    const passwordHash = await bcrypt.hash(dto.password, 10);

    const { user } = await this.prisma.$transaction(async (tx) => {
      const createdUser = await tx.user.create({
        data: { name: dto.name.trim(), email, passwordHash },
      });
      await createOrganizationWithDefaults(tx, {
        userId: createdUser.id,
        name: dto.organizationName,
        currency: dto.currency,
      });
      return { user: createdUser };
    });

    const accessToken = await this.signToken(user.id, user.email);
    const profile = await this.getProfile(user.id);
    return { accessToken, user: profile };
  }

  async login(dto: LoginDto) {
    const email = dto.email.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user) throw new UnauthorizedException('Invalid email or password.');

    const valid = await bcrypt.compare(dto.password, user.passwordHash);
    if (!valid) throw new UnauthorizedException('Invalid email or password.');

    const accessToken = await this.signToken(user.id, user.email);
    const profile = await this.getProfile(user.id);
    return { accessToken, user: profile };
  }

  async getProfile(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: PROFILE_SELECT,
    });
    if (!user) throw new UnauthorizedException('Account no longer exists.');
    return user;
  }

  private signToken(userId: string, email: string) {
    return this.jwt.signAsync({ sub: userId, email });
  }
}
