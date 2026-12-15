import { beforeEach, describe, expect, it, vi } from 'vitest';

const { getTokenInfo } = vi.hoisted(() => ({ getTokenInfo: vi.fn() }));

vi.mock('google-auth-library', () => ({
  OAuth2Client: vi.fn(function () {
    return { getTokenInfo };
  }),
}));
vi.mock('../src/config/env', () => ({
  env: { GOOGLE_CLIENT_ID: 'client-id', JWT_SECRET: 'test-secret' },
}));
vi.mock('../src/db', () => ({
  sequelize: {
    transaction: vi.fn(async (callback: (t: unknown) => unknown) =>
      callback({ id: 'tx' }),
    ),
  },
}));
vi.mock('../src/models/Usuario', () => ({
  Usuario: { findOne: vi.fn(), create: vi.fn() },
}));
vi.mock('../src/services/cuenta.service', () => ({
  crearCuentaParaUsuario: vi.fn(),
}));
vi.mock('bcrypt', () => ({ default: { hash: vi.fn(async () => 'hashed') } }));

import { UniqueConstraintError } from 'sequelize';
import { Usuario } from '../src/models/Usuario';
import { crearCuentaParaUsuario } from '../src/services/cuenta.service';
import { autenticarUsuarioGoogle } from '../src/services/googleAuth.service';

const profile = { email: 'ana@gmail.com', email_verified: true, name: 'Ana' };

function stubGoogle(body: unknown = profile, ok = true) {
  getTokenInfo.mockResolvedValue({ aud: 'client-id' });
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => ({ ok, json: async () => body })),
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.unstubAllGlobals();
  vi.mocked(Usuario.findOne).mockResolvedValue(null as never);
  vi.mocked(Usuario.create).mockResolvedValue({
    id: 'u1',
    email: 'ana@gmail.com',
  } as never);
});

describe('autenticarUsuarioGoogle', () => {
  it('creates user and account in the same transaction for a new email', async () => {
    stubGoogle();

    const { token, usuario } = await autenticarUsuarioGoogle('access');

    expect(Usuario.create).toHaveBeenCalledWith(
      expect.objectContaining({ nombre: 'Ana', email: 'ana@gmail.com' }),
      { transaction: { id: 'tx' } },
    );
    expect(crearCuentaParaUsuario).toHaveBeenCalledWith('u1', 'Ana', { id: 'tx' });
    expect(usuario.id).toBe('u1');
    expect(token).toEqual(expect.any(String));
  });

  it('does not create anything for an existing user', async () => {
    stubGoogle();
    vi.mocked(Usuario.findOne).mockResolvedValue({
      id: 'u9',
      email: 'ana@gmail.com',
    } as never);

    const { usuario } = await autenticarUsuarioGoogle('access');

    expect(usuario.id).toBe('u9');
    expect(Usuario.create).not.toHaveBeenCalled();
    expect(crearCuentaParaUsuario).not.toHaveBeenCalled();
  });

  it('recovers when a concurrent first login created the user', async () => {
    stubGoogle();
    vi.mocked(Usuario.findOne)
      .mockResolvedValueOnce(null as never)
      .mockResolvedValueOnce({ id: 'u2', email: 'ana@gmail.com' } as never);
    vi.mocked(Usuario.create).mockRejectedValue(
      new UniqueConstraintError({ message: 'unique', fields: { email: 'x' } }),
    );

    const { usuario } = await autenticarUsuarioGoogle('access');

    expect(usuario.id).toBe('u2');
  });

  it('propagates a failure creating the account', async () => {
    stubGoogle();
    vi.mocked(crearCuentaParaUsuario).mockRejectedValue(new Error('db down'));

    await expect(autenticarUsuarioGoogle('access')).rejects.toThrow('db down');
  });

  it('rethrows unique violations that are not about the email', async () => {
    stubGoogle();
    vi.mocked(Usuario.create).mockRejectedValue(
      new UniqueConstraintError({ message: 'unique', fields: { alias: 'x' } }),
    );

    await expect(autenticarUsuarioGoogle('access')).rejects.toBeInstanceOf(
      UniqueConstraintError,
    );
  });

  it('rejects a token issued for another client', async () => {
    getTokenInfo.mockResolvedValue({ aud: 'other-client' });

    await expect(autenticarUsuarioGoogle('access')).rejects.toThrow(
      'Cuenta de Google no válida',
    );
  });

  it('rejects an unverified email', async () => {
    stubGoogle({ ...profile, email_verified: false });

    await expect(autenticarUsuarioGoogle('access')).rejects.toThrow(
      'Cuenta de Google no válida',
    );
    expect(Usuario.create).not.toHaveBeenCalled();
  });
});