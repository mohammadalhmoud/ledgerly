import { Controller, Get } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Public } from './common/decorators/metadata.decorators';

@ApiTags('Health')
@Controller()
export class AppController {
  @Public()
  @Get('health')
  health() {
    return {
      status: 'ok',
      service: 'ledgerly-api',
      timestamp: new Date().toISOString(),
    };
  }
}
