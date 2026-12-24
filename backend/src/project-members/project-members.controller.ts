import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common';
import { WorkspaceRole } from '@prisma/client';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import type { CurrentUserContext } from '../auth/types/auth-context';
import {
  AddProjectMemberDto,
  AssignProjectManagerDto,
} from './dto/project-members.dto';
import { ProjectMembersService } from './project-members.service';

@Controller('projects/:projectId')
@UseGuards(JwtAuthGuard, RolesGuard)
export class ProjectMembersController {
  constructor(private readonly projectMembersService: ProjectMembersService) {}

  @Get('members')
  listProjectMembers(
    @CurrentUser() user: CurrentUserContext,
    @Param('projectId', ParseUUIDPipe) projectId: string,
  ) {
    return this.projectMembersService.listProjectMembers(user, projectId);
  }

  @Post('members')
  @HttpCode(HttpStatus.CREATED)
  addProjectMember(
    @CurrentUser() user: CurrentUserContext,
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Body() dto: AddProjectMemberDto,
  ) {
    return this.projectMembersService.addProjectMember(user, projectId, dto);
  }

  @Put('manager')
  @Roles(WorkspaceRole.ADMIN)
  assignProjectManager(
    @CurrentUser() user: CurrentUserContext,
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Body() dto: AssignProjectManagerDto,
  ) {
    return this.projectMembersService.assignProjectManager(
      user,
      projectId,
      dto,
    );
  }

  @Delete('members/:workspaceMemberId')
  @HttpCode(HttpStatus.NO_CONTENT)
  async removeProjectMember(
    @CurrentUser() user: CurrentUserContext,
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('workspaceMemberId', ParseUUIDPipe) workspaceMemberId: string,
  ): Promise<void> {
    await this.projectMembersService.removeProjectMember(
      user,
      projectId,
      workspaceMemberId,
    );
  }
}
