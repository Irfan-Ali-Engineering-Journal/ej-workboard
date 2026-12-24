import { ProjectMemberRole } from '@prisma/client';
import { IsEnum, IsOptional, IsUUID } from 'class-validator';

export class AddProjectMemberDto {
  @IsUUID()
  workspaceMemberId!: string;

  @IsOptional()
  @IsEnum(ProjectMemberRole)
  projectRole?: ProjectMemberRole;
}

export class AssignProjectManagerDto {
  @IsUUID()
  workspaceMemberId!: string;
}
