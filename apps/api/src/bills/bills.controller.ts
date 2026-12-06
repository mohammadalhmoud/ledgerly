import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles, WRITE_ROLES } from '../common/decorators/metadata.decorators';
import { AuthUser } from '../common/types';
import { RecordPaymentDto } from '../payments/dto/record-payment.dto';
import { PaymentsService } from '../payments/payments.service';
import { CreateBillDto } from './dto/bill.dto';
import { ListBillsQuery } from './dto/list-bills.query';
import { BillsService } from './bills.service';

@ApiTags('Bills')
@ApiBearerAuth()
@Controller('organizations/:orgId/bills')
export class BillsController {
  constructor(
    private readonly billsService: BillsService,
    private readonly paymentsService: PaymentsService,
  ) {}

  @Get()
  list(@Param('orgId') orgId: string, @Query() query: ListBillsQuery) {
    return this.billsService.list(orgId, query);
  }

  @Get(':billId')
  get(@Param('orgId') orgId: string, @Param('billId') billId: string) {
    return this.billsService.get(orgId, billId);
  }

  @Roles(...WRITE_ROLES)
  @Post()
  create(@Param('orgId') orgId: string, @CurrentUser() user: AuthUser, @Body() dto: CreateBillDto) {
    return this.billsService.create(orgId, dto, user.userId);
  }

  @Roles(...WRITE_ROLES)
  @Patch(':billId')
  update(
    @Param('orgId') orgId: string,
    @Param('billId') billId: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateBillDto,
  ) {
    return this.billsService.update(orgId, billId, dto, user.userId);
  }

  @Roles(...WRITE_ROLES)
  @Post(':billId/receive')
  receive(
    @Param('orgId') orgId: string,
    @Param('billId') billId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.billsService.receive(orgId, billId, user.userId);
  }

  @Roles(...WRITE_ROLES)
  @Post(':billId/void')
  void(
    @Param('orgId') orgId: string,
    @Param('billId') billId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.billsService.void(orgId, billId, user.userId);
  }

  @Roles(...WRITE_ROLES)
  @Delete(':billId')
  remove(
    @Param('orgId') orgId: string,
    @Param('billId') billId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.billsService.remove(orgId, billId, user.userId);
  }

  @Roles(...WRITE_ROLES)
  @Post(':billId/payments')
  recordPayment(
    @Param('orgId') orgId: string,
    @Param('billId') billId: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: RecordPaymentDto,
  ) {
    return this.paymentsService.recordForBill(orgId, billId, dto, user.userId);
  }
}
