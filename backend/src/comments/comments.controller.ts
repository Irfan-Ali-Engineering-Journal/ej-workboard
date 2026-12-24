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
  Query,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import type { CurrentUserContext } from '../auth/types/auth-context';
import { CommentsService } from './comments.service';
import { CreateCommentDto, ListCommentsQueryDto } from './dto/comments.dto';

@Controller()
@UseGuards(JwtAuthGuard)
export class CommentsController {
  constructor(private readonly commentsService: CommentsService) {}

  @Get('tasks/:taskId/comments')
  listComments(
    @CurrentUser() user: CurrentUserContext,
    @Param('taskId', ParseUUIDPipe) taskId: string,
    @Query() query: ListCommentsQueryDto,
  ) {
    return this.commentsService.listComments(user, taskId, query);
  }

  @Post('tasks/:taskId/comments')
  @HttpCode(HttpStatus.CREATED)
  createComment(
    @CurrentUser() user: CurrentUserContext,
    @Param('taskId', ParseUUIDPipe) taskId: string,
    @Body() dto: CreateCommentDto,
  ) {
    return this.commentsService.createComment(user, taskId, dto);
  }

  @Delete('comments/:commentId')
  @HttpCode(HttpStatus.NO_CONTENT)
  async deleteComment(
    @CurrentUser() user: CurrentUserContext,
    @Param('commentId', ParseUUIDPipe) commentId: string,
  ): Promise<void> {
    await this.commentsService.deleteComment(user, commentId);
  }
}
