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
  Query,
  UseGuards,
} from '@nestjs/common';
import { WorkspaceRole } from '@prisma/client';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import type { CurrentUserContext } from '../auth/types/auth-context';
import {
  ListMembersQueryDto,
  UpdateMemberRoleDto,
} from './dto/members.dto';
import { MembersService } from './members.service';

@Controller('members')
@UseGuards(JwtAuthGuard, RolesGuard)
export class MembersController {
  constructor(private readonly membersService: MembersService) {}

  @Get()
  listMembers(
    @CurrentUser() user: CurrentUserContext,
    @Query() query: ListMembersQueryDto,
  ) {
    return this.membersService.listMembers(user.workspaceId, query);
  }

  @Patch(':memberId/role')
  @Roles(WorkspaceRole.ADMIN)
  updateMemberRole(
    @CurrentUser() user: CurrentUserContext,
    @Param('memberId', ParseUUIDPipe) memberId: string,
    @Body() dto: UpdateMemberRoleDto,
  ) {
    return this.membersService.updateMemberRole(user, memberId, dto);
  }

  @Delete(':memberId')
  @Roles(WorkspaceRole.ADMIN)
  @HttpCode(HttpStatus.NO_CONTENT)
  async removeMember(
    @CurrentUser() user: CurrentUserContext,
    @Param('memberId', ParseUUIDPipe) memberId: string,
  ): Promise<void> {
    await this.membersService.removeMember(user, memberId);
  }
}
