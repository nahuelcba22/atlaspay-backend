import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { randomUUID } from 'crypto';
import { OAuth2Client } from 'google-auth-library';
import { UniqueConstraintError } from 'sequelize';
import { sequelize } from '../db';
import { Usuario } from '../models/Usuario';
import { crearCuentaParaUsuario } from './cuenta.service';
import { AppError } from '../utils/appError';
import { env } from '../config/env';
import { normalizeEmail } from '../utils/email';

const googleClient = new OAuth2Client();

interface GoogleProfile {
  email?: string;
  email_verified?: boolean;
  name?: string;
}

// Verifica el token de Google y crea o autentica al usuario.
export const autenticarUsuarioGoogle = async (accessToken: string) => {
  if (!env.GOOGLE_CLIENT_ID) {
    throw new Error('Google no está configurado');
  }

  const tokenInfo = await googleClient.getTokenInfo(accessToken);

  if (tokenInfo.aud !== env.GOOGLE_CLIENT_ID) {
    throw new Error('Cuenta de Google no válida');
  }

  const profileResponse = await fetch(
    'https://openidconnect.googleapis.com/v1/userinfo',
    {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    },
  );

  if (!profileResponse.ok) {
    throw new Error('Cuenta de Google no válida');
  }

  const profile = (await profileResponse.json()) as GoogleProfile;

  if (!profile.email || !profile.email_verified) {
    throw new Error('Cuenta de Google no válida');
  }

  const email = profile.email.trim();
  const normalizedEmail = normalizeEmail(email);
  const nombre = profile.name || email.split('@')[0];

  let usuario = await Usuario.findOne({ where: { email } });
  if (!usuario && normalizedEmail !== email) {
    usuario = await Usuario.findOne({ where: { email: normalizedEmail } });
  }

  // An account created with a password has an unverified email: anyone could
  // have registered it. Signing a Google user into it would hand them an
  // account whose password someone else chose.
  if (usuario && !usuario.email_verificado) {
    throw new AppError(
      'Este email ya está registrado con contraseña. Ingresá con tu email y contraseña.',
      409,
    );
  }

  // Crea automáticamente el usuario si todavía no existe.
  if (!usuario) {
    const passwordTemporal = await bcrypt.hash(randomUUID(), 10);

    try {
      // User and account are created atomically.
      usuario = await sequelize.transaction(async (t) => {
        const nuevo = await Usuario.create(
          {
            nombre,
            email: normalizedEmail,
            password_hash: passwordTemporal,
            email_verificado: true,
          },
          { transaction: t },
        );

        await crearCuentaParaUsuario(nuevo.id, nombre, t);

        return nuevo;
      });
    } catch (error) {
      // Two first logins at once: the other request already created the user.
      if (error instanceof UniqueConstraintError && 'email' in error.fields) {
        usuario = await Usuario.findOne({ where: { email: normalizedEmail } });
      }

      if (!usuario) {
        throw error;
      }

      // The other request created it, but the same check applies.
      if (!usuario.email_verificado) {
        throw new AppError(
          'Este email ya está registrado con contraseña. Ingresá con tu email y contraseña.',
          409,
        );
      }
    }
  }

  const token = jwt.sign(
    { id: usuario.id, email: usuario.email, role: usuario.role },
    env.JWT_SECRET,
    { expiresIn: '24h' },
  );

  return { token, usuario };
};
