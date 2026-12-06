import { Controller, Delete, Get, Param } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Roles, WRITE_ROLES } from '../common/decorators/metadata.decorators';
import { PaymentsService } from './payments.service';

@ApiTags('Payments')
@ApiBearerAuth()
@Controller('organizations/:orgId/payments')
export class PaymentsController {
  constructor(private readonly paymentsService: PaymentsService) {}

  @Get()
  list(@Param('orgId') orgId: string) {
    return this.paymentsService.list(orgId);
  }

  @Roles(...WRITE_ROLES)
  @Delete(':paymentId')
  void(@Param('orgId') orgId: string, @Param('paymentId') paymentId: string) {
    return this.paymentsService.void(orgId, paymentId);
  }
}
