import {
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Query,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import type { CurrentUserContext } from '../auth/types/auth-context';
import { ActivityService } from './activity.service';
import { ListActivityQueryDto } from './dto/activity.dto';

@Controller()
@UseGuards(JwtAuthGuard)
export class ActivityController {
  constructor(private readonly activityService: ActivityService) {}

  @Get('tasks/:taskId/activity')
  listTaskActivity(
    @CurrentUser() user: CurrentUserContext,
    @Param('taskId', ParseUUIDPipe) taskId: string,
    @Query() query: ListActivityQueryDto,
  ) {
    return this.activityService.listTaskActivity(user, taskId, query);
  }

  @Get('projects/:projectId/activity')
  listProjectActivity(
    @CurrentUser() user: CurrentUserContext,
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Query() query: ListActivityQueryDto,
  ) {
    return this.activityService.listProjectActivity(user, projectId, query);
  }

  @Get('activity')
  listWorkspaceActivity(
    @CurrentUser() user: CurrentUserContext,
    @Query() query: ListActivityQueryDto,
  ) {
    return this.activityService.listWorkspaceActivity(user, query);
  }
}
