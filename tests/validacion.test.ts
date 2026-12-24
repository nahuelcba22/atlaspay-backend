import express from 'express';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';

// Handlers only echo what the validation layer let through.
vi.mock('../src/controllers/usuario.controller', () => ({
  crearUsuario: (req: any, res: any) => res.status(201).json({ body: req.body }),
  login: (req: any, res: any) => res.status(200).json({ body: req.body }),
}));
vi.mock('../src/controllers/googleAuth.controller', () => ({
  loginGoogle: (req: any, res: any) => res.status(200).json({ body: req.body }),
}));

import usuariosRoutes from '../src/routes/usuarios.routes';

const app = express();
app.use(express.json());
app.use('/api/usuarios', usuariosRoutes);

const valid = {
  nombre: 'Ana Pérez',
  email: 'ana@atlaspay.com',
  password: 'Password123',
};

describe('POST /api/usuarios (registro)', () => {
  it('accepts valid data and trims name and email', async () => {
    const res = await request(app)
      .post('/api/usuarios')
      .send({ ...valid, nombre: '  Ana Pérez  ', email: '  ana@atlaspay.com ' });

    expect(res.status).toBe(201);
    expect(res.body.body).toEqual(valid);
  });

  it('drops unknown fields such as role', async () => {
    const res = await request(app)
      .post('/api/usuarios')
      .send({ ...valid, role: 'admin', email_verificado: true });

    expect(res.status).toBe(201);
    expect(res.body.body).not.toHaveProperty('role');
    expect(res.body.body).not.toHaveProperty('email_verificado');
  });

  it.each([
    ['missing name', { ...valid, nombre: undefined }, 'El nombre es obligatorio'],
    ['blank name', { ...valid, nombre: '   ' }, 'El nombre es obligatorio'],
    ['long name', { ...valid, nombre: 'a'.repeat(101) }, 'El nombre no puede superar los 100 caracteres'],
    ['missing email', { ...valid, email: undefined }, 'El email es obligatorio'],
    ['malformed email', { ...valid, email: 'ana@' }, 'El email no es válido'],
    ['long email', { ...valid, email: `${'a'.repeat(250)}@x.com` }, 'El email no es válido'],
    ['missing password', { ...valid, password: undefined }, 'La contraseña es obligatoria'],
    ['numeric password', { ...valid, password: 12345678 }, 'La contraseña es obligatoria'],
    ['short password', { ...valid, password: '1234567' }, 'La contraseña debe tener al menos 8 caracteres'],
    ['password over 72 bytes', { ...valid, password: 'a'.repeat(73) }, 'La contraseña no puede superar los 72 bytes'],
    ['multibyte password over 72 bytes', { ...valid, password: 'ñ'.repeat(40) }, 'La contraseña no puede superar los 72 bytes'],
  ])('answers 400 for %s', async (_label, body, message) => {
    const res = await request(app).post('/api/usuarios').send(body);

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: message });
  });

  it('answers 400 when the body is not an object', async () => {
    const res = await request(app)
      .post('/api/usuarios')
      .set('Content-Type', 'application/json')
      .send('"texto"');

    expect(res.status).toBe(400);
  });

  it('accepts a password of exactly 72 bytes', async () => {
    const res = await request(app)
      .post('/api/usuarios')
      .send({ ...valid, password: 'a'.repeat(72) });

    expect(res.status).toBe(201);
  });
});

describe('POST /api/usuarios/login', () => {
  it('accepts legacy short passwords', async () => {
    const res = await request(app)
      .post('/api/usuarios/login')
      .send({ email: 'viejo@atlaspay.com', password: '123' });

    expect(res.status).toBe(200);
  });

  it.each([
    ['missing email', { password: 'x' }],
    ['empty password', { email: 'a@b.com', password: '' }],
    ['non-string password', { email: 'a@b.com', password: { $ne: null } }],
    ['huge password', { email: 'a@b.com', password: 'a'.repeat(129) }],
  ])('answers 400 for %s', async (_label, body) => {
    const res = await request(app).post('/api/usuarios/login').send(body);

    expect(res.status).toBe(400);
  });
});

describe('POST /api/usuarios/google', () => {
  it('accepts a token', async () => {
    const res = await request(app)
      .post('/api/usuarios/google')
      .send({ accessToken: 'ya29.token' });

    expect(res.status).toBe(200);
  });

  it.each([{}, { accessToken: '' }, { accessToken: 123 }])(
    'answers 400 with the original message for %j',
    async (body) => {
      const res = await request(app).post('/api/usuarios/google').send(body);

      expect(res.status).toBe(400);
      expect(res.body).toEqual({ error: 'Falta el token de Google' });
    },
  );
});