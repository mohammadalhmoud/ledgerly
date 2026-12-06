import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Roles, WRITE_ROLES } from '../common/decorators/metadata.decorators';
import { PaymentsService } from '../payments/payments.service';
import { RecordPaymentDto } from '../payments/dto/record-payment.dto';
import { CreateInvoiceDto } from './dto/invoice.dto';
import { ListInvoicesQuery } from './dto/list-invoices.query';
import { InvoicesService } from './invoices.service';

@ApiTags('Invoices')
@ApiBearerAuth()
@Controller('organizations/:orgId/invoices')
export class InvoicesController {
  constructor(
    private readonly invoicesService: InvoicesService,
    private readonly paymentsService: PaymentsService,
  ) {}

  @Get()
  list(@Param('orgId') orgId: string, @Query() query: ListInvoicesQuery) {
    return this.invoicesService.list(orgId, query);
  }

  @Get(':invoiceId')
  get(@Param('orgId') orgId: string, @Param('invoiceId') invoiceId: string) {
    return this.invoicesService.get(orgId, invoiceId);
  }

  @Roles(...WRITE_ROLES)
  @Post()
  create(@Param('orgId') orgId: string, @Body() dto: CreateInvoiceDto) {
    return this.invoicesService.create(orgId, dto);
  }

  @Roles(...WRITE_ROLES)
  @Patch(':invoiceId')
  update(
    @Param('orgId') orgId: string,
    @Param('invoiceId') invoiceId: string,
    @Body() dto: CreateInvoiceDto,
  ) {
    return this.invoicesService.update(orgId, invoiceId, dto);
  }

  @Roles(...WRITE_ROLES)
  @Post(':invoiceId/send')
  send(@Param('orgId') orgId: string, @Param('invoiceId') invoiceId: string) {
    return this.invoicesService.send(orgId, invoiceId);
  }

  @Roles(...WRITE_ROLES)
  @Post(':invoiceId/void')
  void(@Param('orgId') orgId: string, @Param('invoiceId') invoiceId: string) {
    return this.invoicesService.void(orgId, invoiceId);
  }

  @Roles(...WRITE_ROLES)
  @Delete(':invoiceId')
  remove(@Param('orgId') orgId: string, @Param('invoiceId') invoiceId: string) {
    return this.invoicesService.remove(orgId, invoiceId);
  }

  @Roles(...WRITE_ROLES)
  @Post(':invoiceId/payments')
  recordPayment(
    @Param('orgId') orgId: string,
    @Param('invoiceId') invoiceId: string,
    @Body() dto: RecordPaymentDto,
  ) {
    return this.paymentsService.recordForInvoice(orgId, invoiceId, dto);
  }
}
