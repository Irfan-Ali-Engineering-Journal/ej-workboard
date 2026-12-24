import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ProjectStatus, WorkspaceRole } from '@prisma/client';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import type { CurrentUserContext } from '../auth/types/auth-context';
import {
  CreateProjectDto,
  ListProjectsQueryDto,
  UpdateProjectDto,
} from './dto/projects.dto';
import { ProjectsService } from './projects.service';

@Controller('projects')
@UseGuards(JwtAuthGuard, RolesGuard)
export class ProjectsController {
  constructor(private readonly projectsService: ProjectsService) {}

  @Post()
  @Roles(WorkspaceRole.ADMIN)
  @HttpCode(HttpStatus.CREATED)
  createProject(
    @CurrentUser() user: CurrentUserContext,
    @Body() dto: CreateProjectDto,
  ) {
    return this.projectsService.createProject(user, dto);
  }

  @Get()
  listProjects(
    @CurrentUser() user: CurrentUserContext,
    @Query() query: ListProjectsQueryDto,
  ) {
    return this.projectsService.listProjects(user, query);
  }

  @Get(':projectId')
  getProjectById(
    @CurrentUser() user: CurrentUserContext,
    @Param('projectId', ParseUUIDPipe) projectId: string,
  ) {
    return this.projectsService.getProjectById(user, projectId);
  }

  @Patch(':projectId')
  @Roles(WorkspaceRole.ADMIN)
  updateProject(
    @CurrentUser() user: CurrentUserContext,
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Body() dto: UpdateProjectDto,
  ) {
    return this.projectsService.updateProject(user, projectId, dto);
  }

  @Post(':projectId/archive')
  @Roles(WorkspaceRole.ADMIN)
  @HttpCode(HttpStatus.OK)
  archiveProject(
    @CurrentUser() user: CurrentUserContext,
    @Param('projectId', ParseUUIDPipe) projectId: string,
  ) {
    return this.projectsService.setArchiveStatus(
      user,
      projectId,
      ProjectStatus.ARCHIVED,
    );
  }

  @Post(':projectId/unarchive')
  @Roles(WorkspaceRole.ADMIN)
  @HttpCode(HttpStatus.OK)
  unarchiveProject(
    @CurrentUser() user: CurrentUserContext,
    @Param('projectId', ParseUUIDPipe) projectId: string,
  ) {
    return this.projectsService.setArchiveStatus(
      user,
      projectId,
      ProjectStatus.ACTIVE,
    );
  }
}
