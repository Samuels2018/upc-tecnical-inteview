import { UnauthorizedException } from '@nestjs/common';
import type { Repository } from 'typeorm';
import type { User } from '../users/user.entity';
import { AuthService } from './auth.service';

jest.mock('@nestjs/typeorm', () => ({
  InjectRepository: () => () => undefined,
}));

describe('AuthService', () => {
  const secret = 'test-secret';
  const username = 'admin@prueba.local';
  const password = 'Admin123!';
  const userId = '11111111-1111-1111-1111-111111111111';

  let service: AuthService;
  let users: jest.Mocked<Pick<Repository<User>, 'findOne'>>;

  const admin = {
    id: userId,
    username,
    password,
    role: 'admin',
  } as User;

  beforeEach(() => {
    users = {
      findOne: jest.fn(),
    } as unknown as typeof users;

    service = new AuthService(users as unknown as Repository<User>);
  });

  it('returns a non-expiring HS256 token for valid credentials', async () => {
    users.findOne.mockResolvedValue(admin);

    const result = await service.login(username, password, secret);

    expect(result.accessToken).toEqual(expect.any(String));

    const payload = service.verify(result.accessToken, secret);
    expect(payload.sub).toBe(userId);
    expect(payload.username).toBe(username);
    expect(payload.role).toBe('admin');

    // No exp claim: the brief requires a non-expiring token.
    const parts = result.accessToken.split('.');
    const payloadPart = parts[1];
    if (!payloadPart) {
      throw new Error('JWT payload segment missing');
    }
    const decoded = JSON.parse(Buffer.from(payloadPart, 'base64url').toString()) as {
      exp?: number;
      alg?: string;
    };
    expect(decoded.exp).toBeUndefined();
  });

  it('rejects an unknown user with a distinct message', async () => {
    users.findOne.mockResolvedValue(null);

    await expect(service.login('nobody@prueba.local', 'x', secret)).rejects.toThrow(
      UnauthorizedException,
    );
    await expect(service.login('nobody@prueba.local', 'x', secret)).rejects.toThrow(
      'Usuario no encontrado',
    );
  });

  it('rejects a wrong password with a different message than unknown user', async () => {
    let unknownMessage = '';
    let wrongMessage = '';

    users.findOne.mockResolvedValue(null);
    try {
      await service.login(username, 'bad', secret);
    } catch (error) {
      unknownMessage = (error as Error).message;
    }

    users.findOne.mockResolvedValue(admin);
    try {
      await service.login(username, 'bad', secret);
    } catch (error) {
      wrongMessage = (error as Error).message;
    }

    expect(unknownMessage).toBe('Usuario no encontrado');
    expect(wrongMessage).toBe('Contraseña incorrecta');
    expect(unknownMessage).not.toBe(wrongMessage);
  });

  it('rejects a token signed with a different secret', async () => {
    users.findOne.mockResolvedValue(admin);
    const { accessToken } = await service.login(username, password, secret);

    expect(() => service.verify(accessToken, 'other-secret')).toThrow(UnauthorizedException);
    expect(() => service.verify(accessToken, 'other-secret')).toThrow(
      'Token inválido o firmado con otro secreto',
    );
  });

  it('rejects a garbage token', () => {
    expect(() => service.verify('not-a-jwt', secret)).toThrow(UnauthorizedException);
  });
});
