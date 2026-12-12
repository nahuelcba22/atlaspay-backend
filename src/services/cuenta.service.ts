import { randomInt } from 'node:crypto';
import { UniqueConstraintError } from 'sequelize';
import type { Transaction } from 'sequelize';
import { sequelize } from '../db';
import { Cuenta } from '../models/Cuenta';

const MAX_ATTEMPTS = 5;

// 22-digit CVU from a CSPRNG. Uniqueness is enforced by the DB, see below.
const generarCvu = () =>
  Array.from({ length: 22 }, () => randomInt(0, 10)).join('');

// Lowercase ASCII slug of the name; falls back to "user" when nothing is left.
const slugNombre = (nombre: string) =>
  nombre
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .slice(0, 20) || 'user';

const generarAlias = (nombre: string) =>
  `${slugNombre(nombre)}.${randomInt(0, 1_000_000)}.atlas`;

// Creates an account with a generated CVU and alias.
// Each attempt runs in a savepoint: a unique violation aborts the enclosing
// Postgres transaction, so retrying without one would fail.
export const crearCuentaParaUsuario = async (
  usuarioId: string,
  nombre: string,
  transaction?: Transaction,
) => {
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    try {
      return await sequelize.transaction({ transaction }, (savepoint) =>
        Cuenta.create(
          {
            usuario_id: usuarioId,
            cvu: generarCvu(),
            alias: generarAlias(nombre),
          },
          { transaction: savepoint },
        ),
      );
    } catch (error) {
      const retryable =
        error instanceof UniqueConstraintError &&
        ('cvu' in error.fields || 'alias' in error.fields);

      // Anything else (including a second account for the user) is not a
      // generated-value collision, so retrying would not help.
      if (!retryable || attempt === MAX_ATTEMPTS) {
        throw error;
      }
    }
  }

  throw new Error('No se pudo generar una cuenta única');
};

// Obtiene la cuenta asociada a un usuario.
export const obtenerCuentaPorUsuario = async (usuarioId: string) => {
  const cuenta = await Cuenta.findOne({ where: { usuario_id: usuarioId } });

  if (!cuenta) {
    throw new Error('Cuenta no encontrada');
  }

  return cuenta;
};