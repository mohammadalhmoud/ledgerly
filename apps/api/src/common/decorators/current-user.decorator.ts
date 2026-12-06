import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { AuthUser, RequestMembership } from '../types';

export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthUser => {
    return ctx.switchToHttp().getRequest().user;
  },
);

export const CurrentMembership = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): RequestMembership => {
    return ctx.switchToHttp().getRequest().membership;
  },
);
