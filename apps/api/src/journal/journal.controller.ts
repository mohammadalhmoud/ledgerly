import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles, WRITE_ROLES } from '../common/decorators/metadata.decorators';
import { AuthUser } from '../common/types';
import { CreateJournalEntryDto } from './dto/journal.dto';
import { ListJournalQuery } from './dto/list-journal.query';
import { JournalService } from './journal.service';

@ApiTags('Journal')
@ApiBearerAuth()
@Controller('organizations/:orgId/journal-entries')
export class JournalController {
  constructor(private readonly journalService: JournalService) {}

  @Get()
  list(@Param('orgId') orgId: string, @Query() query: ListJournalQuery) {
    return this.journalService.list(orgId, query);
  }

  @Get(':entryId')
  get(@Param('orgId') orgId: string, @Param('entryId') entryId: string) {
    return this.journalService.get(orgId, entryId);
  }

  @Roles(...WRITE_ROLES)
  @Post()
  create(
    @Param('orgId') orgId: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateJournalEntryDto,
  ) {
    return this.journalService.create(orgId, dto, user.userId);
  }

  @Roles(...WRITE_ROLES)
  @Patch(':entryId')
  update(
    @Param('orgId') orgId: string,
    @Param('entryId') entryId: string,
    @Body() dto: CreateJournalEntryDto,
  ) {
    return this.journalService.update(orgId, entryId, dto);
  }

  @Roles(...WRITE_ROLES)
  @Post(':entryId/post')
  post(@Param('orgId') orgId: string, @Param('entryId') entryId: string) {
    return this.journalService.post(orgId, entryId);
  }

  @Roles(...WRITE_ROLES)
  @Post(':entryId/void')
  void(@Param('orgId') orgId: string, @Param('entryId') entryId: string) {
    return this.journalService.void(orgId, entryId);
  }

  @Roles(...WRITE_ROLES)
  @Delete(':entryId')
  remove(@Param('orgId') orgId: string, @Param('entryId') entryId: string) {
    return this.journalService.remove(orgId, entryId);
  }
}
