import { Body, Controller, Get, Patch, UseGuards } from '@nestjs/common';
import { WorkspaceRole } from '@prisma/client';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import type { CurrentUserContext } from '../auth/types/auth-context';
import { UpdateWorkspaceDto } from './dto/workspaces.dto';
import { WorkspacesService } from './workspaces.service';

@Controller('workspaces')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(WorkspaceRole.ADMIN)
export class WorkspacesController {
  constructor(private readonly workspacesService: WorkspacesService) {}

  @Get('current')
  getCurrent(@CurrentUser() user: CurrentUserContext) {
    return this.workspacesService.getCurrentWorkspace(user.workspaceId);
  }

  @Patch('current')
  updateCurrent(
    @CurrentUser() user: CurrentUserContext,
    @Body() dto: UpdateWorkspaceDto,
  ) {
    return this.workspacesService.updateCurrentWorkspace(user.workspaceId, dto);
  }
}
