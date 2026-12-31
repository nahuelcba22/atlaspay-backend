import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/db', () => ({
  sequelize: {
    // Handles both signatures: transaction(cb) and transaction(options, cb).
    transaction: vi.fn(async (a: unknown, b?: unknown) => {
      const callback = (typeof a === 'function' ? a : b) as (t: unknown) => unknown;
      return callback({ id: 'tx' });
    }),
  },
}));
vi.mock('../src/models/Cuenta', () => ({ Cuenta: { create: vi.fn(), findOne: vi.fn() } }));
vi.mock('../src/models/Usuario', () => ({ Usuario: { create: vi.fn(), findOne: vi.fn() } }));
vi.mock('bcrypt', () => ({
  default: { hash: vi.fn(async () => 'hashed'), compare: vi.fn() },
}));

import { UniqueConstraintError } from 'sequelize';
import bcrypt from 'bcrypt';
import { sequelize } from '../src/db';
import { Cuenta } from '../src/models/Cuenta';
import { Usuario } from '../src/models/Usuario';
import { crearCuentaParaUsuario } from '../src/services/cuenta.service';
import {
  autenticarUsuario,
  registrarNuevoUsuario,
} from '../src/services/usuario.service';

const uniqueError = (field: string) =>
  new UniqueConstraintError({ message: 'unique', fields: { [field]: 'x' } });

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(Cuenta.create).mockResolvedValue({ id: 'c1' } as never);
  vi.mocked(Usuario.create).mockResolvedValue({ id: 'u1' } as never);
});

describe('crearCuentaParaUsuario', () => {
  it('generates a 22-digit CVU and an ASCII alias', async () => {
    await crearCuentaParaUsuario('u1', 'José Ñandú Pérez!');

    const [values] = vi.mocked(Cuenta.create).mock.calls[0] as [
      { cvu: string; alias: string },
    ];
    expect(values.cvu).toMatch(/^\d{22}$/);
    expect(values.alias).toMatch(/^josenanduperez\.\d{1,6}\.atlas$/);
  });

  it('falls back to a default slug for names with no usable characters', async () => {
    await crearCuentaParaUsuario('u1', '😀 !!');

    const [values] = vi.mocked(Cuenta.create).mock.calls[0] as [{ alias: string }];
    expect(values.alias).toMatch(/^user\.\d{1,6}\.atlas$/);
  });

  it('runs inside the given transaction through a savepoint', async () => {
    const outer = { id: 'outer' } as never;

    await crearCuentaParaUsuario('u1', 'ana', outer);

    expect(sequelize.transaction).toHaveBeenCalledWith(
      { transaction: outer },
      expect.any(Function),
    );
  });

  it('retries when the generated alias or CVU collides', async () => {
    vi.mocked(Cuenta.create)
      .mockRejectedValueOnce(uniqueError('alias'))
      .mockRejectedValueOnce(uniqueError('cvu'))
      .mockResolvedValueOnce({ id: 'c1' } as never);

    await expect(crearCuentaParaUsuario('u1', 'ana')).resolves.toEqual({ id: 'c1' });
    expect(Cuenta.create).toHaveBeenCalledTimes(3);
  });

  it('does not retry when the user already has an account', async () => {
    vi.mocked(Cuenta.create).mockRejectedValue(uniqueError('usuario_id'));

    await expect(crearCuentaParaUsuario('u1', 'ana')).rejects.toBeInstanceOf(
      UniqueConstraintError,
    );
    expect(Cuenta.create).toHaveBeenCalledTimes(1);
  });

  it('gives up after 5 collisions', async () => {
    vi.mocked(Cuenta.create).mockRejectedValue(uniqueError('alias'));

    await expect(crearCuentaParaUsuario('u1', 'ana')).rejects.toBeInstanceOf(
      UniqueConstraintError,
    );
    expect(Cuenta.create).toHaveBeenCalledTimes(5);
  });
});

describe('registrarNuevoUsuario', () => {
  it('creates user and account in the same transaction', async () => {
    const result = await registrarNuevoUsuario('Ana', 'ana@x.com', 'secret123');

    expect(Usuario.create).toHaveBeenCalledWith(
      { nombre: 'Ana', email: 'ana@x.com', password_hash: 'hashed' },
      { transaction: { id: 'tx' } },
    );
    expect(Cuenta.create).toHaveBeenCalledWith(
      expect.objectContaining({ usuario_id: 'u1' }),
      expect.anything(),
    );
    expect(result.nuevoUsuario).toEqual({ id: 'u1' });
    expect(result.nuevaCuenta).toEqual({ id: 'c1' });
  });

  it('does not create an account when the user insert fails', async () => {
    vi.mocked(Usuario.create).mockRejectedValue(uniqueError('email'));

    await expect(
      registrarNuevoUsuario('Ana', 'ana@x.com', 'secret123'),
    ).rejects.toBeInstanceOf(UniqueConstraintError);
    expect(Cuenta.create).not.toHaveBeenCalled();
  });

  it('stores the email trimmed and lowercase', async () => {
    await registrarNuevoUsuario('Ana', '  ANA@X.COM  ', 'secret123');

    expect(Usuario.create).toHaveBeenCalledWith(
      { nombre: 'Ana', email: 'ana@x.com', password_hash: 'hashed' },
      { transaction: { id: 'tx' } },
    );
  });
});

describe('autenticarUsuario', () => {
  it('finds a normalized account when the login email uses uppercase', async () => {
    const usuario = {
      id: 'u1',
      email: 'ana@x.com',
      password_hash: 'hashed',
      role: 'user',
    };
    vi.mocked(Usuario.findOne)
      .mockResolvedValueOnce(null as never)
      .mockResolvedValueOnce(usuario as never);
    vi.mocked(bcrypt.compare).mockResolvedValue(true as never);

    const result = await autenticarUsuario(' ANA@X.COM ', 'secret123');

    expect(Usuario.findOne).toHaveBeenNthCalledWith(1, {
      where: { email: 'ANA@X.COM' },
    });
    expect(Usuario.findOne).toHaveBeenNthCalledWith(2, {
      where: { email: 'ana@x.com' },
    });
    expect(result.usuario).toBe(usuario);
  });
});
