import { z } from 'zod';

const BODY_ERROR = 'El cuerpo de la petición no es válido';

// bcrypt only uses the first 72 bytes, so longer passwords are rejected
// instead of being silently truncated.
const MAX_PASSWORD_BYTES = 72;

export const registroSchema = z.object(
  {
    nombre: z
      .string({ error: 'El nombre es obligatorio' })
      .trim()
      .min(1, 'El nombre es obligatorio')
      .max(100, 'El nombre no puede superar los 100 caracteres'),
    email: z
      .string({ error: 'El email es obligatorio' })
      .trim()
      .max(254, 'El email no es válido')
      .pipe(z.email('El email no es válido')),
    password: z
      .string({ error: 'La contraseña es obligatoria' })
      .min(8, 'La contraseña debe tener al menos 8 caracteres')
      .refine(
        (value) => Buffer.byteLength(value, 'utf8') <= MAX_PASSWORD_BYTES,
        'La contraseña no puede superar los 72 bytes',
      ),
  },
  { error: BODY_ERROR },
);

// Login stays lenient on purpose: accounts created before the 8-character
// rule must still be able to sign in.
export const loginSchema = z.object(
  {
    email: z
      .string({ error: 'El email es obligatorio' })
      .trim()
      .min(1, 'El email es obligatorio')
      .max(254, 'Credenciales invalidas'),
    password: z
      .string({ error: 'La contraseña es obligatoria' })
      .min(1, 'La contraseña es obligatoria')
      .max(128, 'Credenciales invalidas'),
  },
  { error: BODY_ERROR },
);

export const googleLoginSchema = z.object(
  {
    accessToken: z
      .string({ error: 'Falta el token de Google' })
      .trim()
      .min(1, 'Falta el token de Google')
      .max(4096, 'Falta el token de Google'),
  },
  { error: 'Falta el token de Google' },
);