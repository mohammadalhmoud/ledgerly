import { Body, Controller, Delete, Get, Param, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentMembership } from '../common/decorators/current-user.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { ADMIN_ROLES, Roles } from '../common/decorators/metadata.decorators';
import { AuthUser, RequestMembership } from '../common/types';
import { OrganizationsService } from './organizations.service';
import { AddMemberDto, CreateOrganizationDto, UpdateMemberDto } from './dto/members.dto';
import { UpdateOrganizationDto } from './dto/update-organization.dto';
import { UpdateSettingsDto } from './dto/update-settings.dto';

@ApiTags('Organizations')
@ApiBearerAuth()
@Controller('organizations')
export class OrganizationsController {
  constructor(private readonly organizationsService: OrganizationsService) {}

  @Get()
  list(@CurrentUser() user: AuthUser) {
    return this.organizationsService.listForUser(user.userId);
  }

  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateOrganizationDto) {
    return this.organizationsService.create(user.userId, dto);
  }

  @Get(':orgId')
  get(@Param('orgId') orgId: string) {
    return this.organizationsService.get(orgId);
  }

  @Roles(...ADMIN_ROLES)
  @Patch(':orgId')
  update(
    @Param('orgId') orgId: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: UpdateOrganizationDto,
  ) {
    return this.organizationsService.update(orgId, dto, user.userId);
  }

  @Get(':orgId/settings')
  getSettings(@Param('orgId') orgId: string) {
    return this.organizationsService.getSettings(orgId);
  }

  @Roles(...ADMIN_ROLES)
  @Patch(':orgId/settings')
  updateSettings(
    @Param('orgId') orgId: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: UpdateSettingsDto,
  ) {
    return this.organizationsService.updateSettings(orgId, dto, user.userId);
  }

  @Get(':orgId/members')
  listMembers(@Param('orgId') orgId: string) {
    return this.organizationsService.listMembers(orgId);
  }

  @Roles(...ADMIN_ROLES)
  @Post(':orgId/members')
  addMember(
    @Param('orgId') orgId: string,
    @CurrentMembership() membership: RequestMembership,
    @CurrentUser() user: AuthUser,
    @Body() dto: AddMemberDto,
  ) {
    return this.organizationsService.addMember(orgId, membership.role, dto, user.userId);
  }

  @Roles(...ADMIN_ROLES)
  @Patch(':orgId/members/:memberId')
  updateMember(
    @Param('orgId') orgId: string,
    @Param('memberId') memberId: string,
    @CurrentMembership() membership: RequestMembership,
    @CurrentUser() user: AuthUser,
    @Body() dto: UpdateMemberDto,
  ) {
    return this.organizationsService.updateMember(
      orgId,
      membership.role,
      memberId,
      dto,
      user.userId,
    );
  }

  @Roles(...ADMIN_ROLES)
  @Delete(':orgId/members/:memberId')
  removeMember(
    @Param('orgId') orgId: string,
    @Param('memberId') memberId: string,
    @CurrentMembership() membership: RequestMembership,
    @CurrentUser() user: AuthUser,
  ) {
    return this.organizationsService.removeMember(orgId, membership.role, memberId, user.userId);
  }
}
