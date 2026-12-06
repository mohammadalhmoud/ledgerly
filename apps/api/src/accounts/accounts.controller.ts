import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles, WRITE_ROLES } from '../common/decorators/metadata.decorators';
import { AuthUser } from '../common/types';
import { AccountsService } from './accounts.service';
import { CreateAccountDto, UpdateAccountDto } from './dto/account.dto';
import { ListAccountsQuery } from './dto/list-accounts.query';

@ApiTags('Accounts')
@ApiBearerAuth()
@Controller('organizations/:orgId/accounts')
export class AccountsController {
  constructor(private readonly accountsService: AccountsService) {}

  @Get()
  list(@Param('orgId') orgId: string, @Query() query: ListAccountsQuery) {
    return this.accountsService.list(orgId, query);
  }

  @Get(':accountId')
  get(@Param('orgId') orgId: string, @Param('accountId') accountId: string) {
    return this.accountsService.get(orgId, accountId);
  }

  @Roles(...WRITE_ROLES)
  @Post()
  create(
    @Param('orgId') orgId: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateAccountDto,
  ) {
    return this.accountsService.create(orgId, dto, user.userId);
  }

  @Roles(...WRITE_ROLES)
  @Patch(':accountId')
  update(
    @Param('orgId') orgId: string,
    @Param('accountId') accountId: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: UpdateAccountDto,
  ) {
    return this.accountsService.update(orgId, accountId, dto, user.userId);
  }

  @Roles(...WRITE_ROLES)
  @Delete(':accountId')
  remove(
    @Param('orgId') orgId: string,
    @Param('accountId') accountId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.accountsService.remove(orgId, accountId, user.userId);
  }
}
