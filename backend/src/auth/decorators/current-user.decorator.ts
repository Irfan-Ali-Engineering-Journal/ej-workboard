import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import type { CurrentUserContext } from '../types/auth-context';

export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): CurrentUserContext => {
    const request = ctx
      .switchToHttp()
      .getRequest<{ user?: CurrentUserContext }>();
    if (!request.user) {
      throw new Error('CurrentUser decorator used without JwtAuthGuard');
    }
    return request.user;
  },
);
