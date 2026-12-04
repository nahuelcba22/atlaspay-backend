import express from 'express';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/services/gemini.service', () => ({
  procesarMensajeBot: vi.fn(),
}));

import { env } from '../src/config/env';
import { createBotLimiter } from '../src/middlewares/botRateLimit';
import botRoutes from '../src/routes/bot.routes';
import { procesarMensajeBot } from '../src/services/gemini.service';

const token = jwt.sign({ id: 'user-1', role: 'user' }, env.JWT_SECRET);
const auth = { Authorization: `Bearer ${token}` };

function buildApp() {
  const app = express();
  app.use(express.json());
  app.use('/api/bot', botRoutes);
  return app;
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});

describe('POST /api/bot/chat', () => {
  it('rejects requests without a token and never calls the model', async () => {
    const res = await request(buildApp())
      .post('/api/bot/chat')
      .send({ mensaje: 'hola' });

    expect(res.status).toBe(401);
    expect(procesarMensajeBot).not.toHaveBeenCalled();
  });

  it('rejects an invalid token', async () => {
    const res = await request(buildApp())
      .post('/api/bot/chat')
      .set('Authorization', 'Bearer not-a-token')
      .send({ mensaje: 'hola' });

    expect(res.status).toBe(403);
    expect(procesarMensajeBot).not.toHaveBeenCalled();
  });

  it.each([
    ['missing', {}],
    ['empty', { mensaje: '   ' }],
    ['not a string', { mensaje: { a: 1 } }],
    ['too long', { mensaje: 'a'.repeat(501) }],
  ])('answers 400 for a %s message', async (_label, body) => {
    const res = await request(buildApp())
      .post('/api/bot/chat')
      .set(auth)
      .send(body);

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(procesarMensajeBot).not.toHaveBeenCalled();
  });

  it('forwards the trimmed message and returns the answer', async () => {
    vi.mocked(procesarMensajeBot).mockResolvedValue('respuesta');

    const res = await request(buildApp())
      .post('/api/bot/chat')
      .set(auth)
      .send({ mensaje: '  ¿Qué es el CVU?  ' });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ success: true, data: { respuesta: 'respuesta' } });
    expect(procesarMensajeBot).toHaveBeenCalledWith('¿Qué es el CVU?');
  });

  it('hides provider error details from the client', async () => {
    vi.mocked(procesarMensajeBot).mockRejectedValue(
      new Error('API key AIza-secret rejected by upstream'),
    );

    const res = await request(buildApp())
      .post('/api/bot/chat')
      .set(auth)
      .send({ mensaje: 'hola' });

    expect(res.status).toBe(500);
    expect(res.body).toEqual({ success: false, error: 'Error en el bot' });
  });
});

describe('createBotLimiter', () => {
  it('answers 429 after the limit, per user', async () => {
    const app = express();
    app.use((req, _res, next) => {
      (req as any).usuario = { id: req.header('x-user') };
      next();
    });
    app.get('/ping', createBotLimiter(2), (_req, res) => {
      res.sendStatus(200);
    });

    const call = (user: string) => request(app).get('/ping').set('x-user', user);

    expect((await call('a')).status).toBe(200);
    expect((await call('a')).status).toBe(200);
    expect((await call('a')).status).toBe(429);
    // Another user has their own counter.
    expect((await call('b')).status).toBe(200);
  });
});