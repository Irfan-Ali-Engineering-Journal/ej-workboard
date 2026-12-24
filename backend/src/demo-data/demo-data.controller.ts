import {
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  UseGuards,
} from '@nestjs/common';
import { WorkspaceRole } from '@prisma/client';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import type { CurrentUserContext } from '../auth/types/auth-context';
import { DemoDataService } from './demo-data.service';

@Controller('demo')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(WorkspaceRole.ADMIN)
export class DemoDataController {
  constructor(private readonly demoDataService: DemoDataService) {}

  @Post('load')
  @HttpCode(HttpStatus.CREATED)
  loadDemoData(@CurrentUser() user: CurrentUserContext) {
    return this.demoDataService.loadDemoData(user);
  }

  @Post('reset')
  @HttpCode(HttpStatus.OK)
  resetDemoData(@CurrentUser() user: CurrentUserContext) {
    return this.demoDataService.resetDemoData(user);
  }
}
