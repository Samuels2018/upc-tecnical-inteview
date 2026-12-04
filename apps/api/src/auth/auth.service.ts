import { Injectable, UnauthorizedException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import type { JwtPayload, LoginResponse } from '@upc/contracts';
import { jwtPayloadSchema } from '@upc/contracts';
import * as jwt from 'jsonwebtoken';
import { Repository } from 'typeorm';
import { User } from '../users/user.entity';

/**
 * Login and token lifecycle.
 *
 * The secret is never fixed on the server: the caller sends it in `X-Jwt-Secret`
 * and the same value is used to sign (login) and verify (guard) the token
 * (brief requirement / ADR-005). Tokens do not expire.
 *
 * `jsonwebtoken` is used directly (instead of JwtService) so the secret can be
 * provided per request without a module-level configuration.
 */
@Injectable()
export class AuthService {
  constructor(@InjectRepository(User) private readonly users: Repository<User>) {}

  async login(username: string, password: string, secret: string): Promise<LoginResponse> {
    const user = await this.users.findOne({ where: { username } });

    if (!user) {
      throw new UnauthorizedException('Usuario no encontrado');
    }

    if (user.password !== password) {
      throw new UnauthorizedException('Contraseña incorrecta');
    }

    const payload: JwtPayload = {
      sub: user.id,
      username: user.username,
      role: user.role,
    };

    // No `expiresIn`: the brief requires a non-expiring token.
    const accessToken = jwt.sign(payload, secret, { algorithm: 'HS256' });

    return { accessToken };
  }

  verify(token: string, secret: string): JwtPayload {
    try {
      const raw = jwt.verify(token, secret, { algorithms: ['HS256'] });

      if (typeof raw === 'string') {
        throw new UnauthorizedException('Token inválido: payload malformado');
      }

      const parsed = jwtPayloadSchema.safeParse(raw);

      if (!parsed.success) {
        throw new UnauthorizedException('Token inválido: payload malformado');
      }

      return parsed.data;
    } catch (error) {
      if (error instanceof UnauthorizedException) {
        throw error;
      }

      throw new UnauthorizedException('Token inválido o firmado con otro secreto');
    }
  }
}
