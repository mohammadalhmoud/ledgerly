import { Controller, Delete, Get, Param } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles, WRITE_ROLES } from '../common/decorators/metadata.decorators';
import { AuthUser } from '../common/types';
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
  void(
    @Param('orgId') orgId: string,
    @Param('paymentId') paymentId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.paymentsService.void(orgId, paymentId, user.userId);
  }
}
