import {
  Body,
  Controller,
  Delete,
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
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import type { CurrentUserContext } from '../auth/types/auth-context';
import {
  CreateTaskDto,
  ListTasksQueryDto,
  MoveTaskDto,
  UpdateTaskDto,
  UpdateTaskStatusDto,
} from './dto/tasks.dto';
import { TasksService } from './tasks.service';

@Controller()
@UseGuards(JwtAuthGuard)
export class TasksController {
  constructor(private readonly tasksService: TasksService) {}

  @Post('projects/:projectId/tasks')
  @HttpCode(HttpStatus.CREATED)
  createTask(
    @CurrentUser() user: CurrentUserContext,
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Body() dto: CreateTaskDto,
  ) {
    return this.tasksService.createTask(user, projectId, dto);
  }

  @Get('projects/:projectId/tasks')
  listProjectTasks(
    @CurrentUser() user: CurrentUserContext,
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Query() query: ListTasksQueryDto,
  ) {
    return this.tasksService.listProjectTasks(user, projectId, query);
  }

  @Get('tasks/:taskId')
  getTaskById(
    @CurrentUser() user: CurrentUserContext,
    @Param('taskId', ParseUUIDPipe) taskId: string,
  ) {
    return this.tasksService.getTaskById(user, taskId);
  }

  @Patch('tasks/:taskId')
  updateTask(
    @CurrentUser() user: CurrentUserContext,
    @Param('taskId', ParseUUIDPipe) taskId: string,
    @Body() dto: UpdateTaskDto,
  ) {
    return this.tasksService.updateTask(user, taskId, dto);
  }

  @Patch('tasks/:taskId/status')
  updateTaskStatus(
    @CurrentUser() user: CurrentUserContext,
    @Param('taskId', ParseUUIDPipe) taskId: string,
    @Body() dto: UpdateTaskStatusDto,
  ) {
    return this.tasksService.updateTaskStatus(user, taskId, dto);
  }

  @Patch('tasks/:taskId/move')
  moveTask(
    @CurrentUser() user: CurrentUserContext,
    @Param('taskId', ParseUUIDPipe) taskId: string,
    @Body() dto: MoveTaskDto,
  ) {
    return this.tasksService.moveTask(user, taskId, dto);
  }

  @Delete('tasks/:taskId')
  @HttpCode(HttpStatus.NO_CONTENT)
  async deleteTask(
    @CurrentUser() user: CurrentUserContext,
    @Param('taskId', ParseUUIDPipe) taskId: string,
  ): Promise<void> {
    await this.tasksService.deleteTask(user, taskId);
  }
}
