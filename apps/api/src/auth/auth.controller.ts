import {
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Query,
  UnauthorizedException,
} from '@nestjs/common';
import { type LoginResponse, loginQuerySchema } from '@upc/contracts';
import { Public } from '../common/decorators/public.decorator';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { AuthService } from './auth.service';

/**
 * `GET /auth/login?username=&password=` with the `X-Jwt-Secret` header.
 * Signs a non-expiring HS256 JWT with the received secret.
 */
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Public()
  @Get('login')
  @HttpCode(HttpStatus.OK)
  login(
    @Query(new ZodValidationPipe(loginQuerySchema))
    query: { username: string; password: string },
    @Headers('x-jwt-secret') secret?: string,
  ): Promise<LoginResponse> {
    if (!secret) {
      throw new UnauthorizedException('Falta el header X-Jwt-Secret');
    }

    return this.auth.login(query.username, query.password, secret);
  }
}
