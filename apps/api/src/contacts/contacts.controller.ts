import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles, WRITE_ROLES } from '../common/decorators/metadata.decorators';
import { AuthUser } from '../common/types';
import { ContactsService } from './contacts.service';
import { CreateContactDto, UpdateContactDto } from './dto/contact.dto';
import { ListContactsQuery } from './dto/list-contacts.query';

@ApiTags('Contacts')
@ApiBearerAuth()
@Controller('organizations/:orgId/contacts')
export class ContactsController {
  constructor(private readonly contactsService: ContactsService) {}

  @Get()
  list(@Param('orgId') orgId: string, @Query() query: ListContactsQuery) {
    return this.contactsService.list(orgId, query);
  }

  @Get(':contactId')
  get(@Param('orgId') orgId: string, @Param('contactId') contactId: string) {
    return this.contactsService.get(orgId, contactId);
  }

  @Roles(...WRITE_ROLES)
  @Post()
  create(
    @Param('orgId') orgId: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateContactDto,
  ) {
    return this.contactsService.create(orgId, dto, user.userId);
  }

  @Roles(...WRITE_ROLES)
  @Patch(':contactId')
  update(
    @Param('orgId') orgId: string,
    @Param('contactId') contactId: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: UpdateContactDto,
  ) {
    return this.contactsService.update(orgId, contactId, dto, user.userId);
  }

  @Roles(...WRITE_ROLES)
  @Delete(':contactId')
  remove(
    @Param('orgId') orgId: string,
    @Param('contactId') contactId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.contactsService.remove(orgId, contactId, user.userId);
  }
}
