import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { ReportsService } from './reports.service';
import { BalanceSheetQuery, GeneralLedgerQuery, ReportRangeQuery } from './dto/report.query';

@ApiTags('Reports')
@ApiBearerAuth()
@Controller('organizations/:orgId/reports')
export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  @Get('profit-loss')
  profitAndLoss(@Param('orgId') orgId: string, @Query() query: ReportRangeQuery) {
    return this.reportsService.profitAndLoss(orgId, query);
  }

  @Get('balance-sheet')
  balanceSheet(@Param('orgId') orgId: string, @Query() query: BalanceSheetQuery) {
    return this.reportsService.balanceSheet(orgId, query);
  }

  @Get('trial-balance')
  trialBalance(@Param('orgId') orgId: string, @Query() query: ReportRangeQuery) {
    return this.reportsService.trialBalance(orgId, query);
  }

  @Get('general-ledger')
  generalLedger(@Param('orgId') orgId: string, @Query() query: GeneralLedgerQuery) {
    return this.reportsService.generalLedger(orgId, query);
  }
}
