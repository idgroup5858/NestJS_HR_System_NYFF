import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { AuthService, TokenPayload } from './auth.service';
import { IS_PUBLIC } from './public.decorator';

export type AuthedRequest = Request & { admin: TokenPayload };

/**
 * Global guard (barcha controllerlar, `@Public()` dan tashqari). Token `Authorization: Bearer` sarlavhasidan
 * yoki `?token=` dan olinadi (`<img src>` sarlavha yubora olmaydi). UI fayllari controller emas — ularga ta'sir qilmaydi.
 */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly auth: AuthService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const request = context.switchToHttp().getRequest<AuthedRequest>();
    const header = request.headers.authorization;
    const token = header?.startsWith('Bearer ')
      ? header.slice(7)
      : typeof request.query?.token === 'string'
        ? request.query.token
        : null;

    const payload = token ? await this.auth.verify(token) : null;
    if (!payload) throw new UnauthorizedException();
    request.admin = payload;
    return true;
  }
}
