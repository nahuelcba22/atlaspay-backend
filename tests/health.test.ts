import express from 'express';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';

const { authenticate } = vi.hoisted(() => ({ authenticate: vi.fn() }));

vi.mock('../src/db', () => ({
  sequelize: { authenticate },
}));

import healthRoutes from '../src/routes/health.routes';

afterEach(() => {
  vi.clearAllMocks();
  vi.restoreAllMocks();
});

function buildApp() {
  const app = express();
  app.use('/api/health', healthRoutes);
  return app;
}

describe('GET /api/health', () => {
  it('confirma disponibilidad cuando la base de datos responde', async () => {
    authenticate.mockResolvedValue(undefined);

    const response = await request(buildApp()).get('/api/health');

    expect(response.statusCode).toBe(200);
    expect(response.body.message).toBe(
      'Servidor de Atlaspay funcionando correctamente',
    );
    expect(authenticate).toHaveBeenCalledOnce();
  });

  it('responde 503 y registra el error si falla la conexión a la base', async () => {
    const error = new Error('connection refused');
    authenticate.mockRejectedValue(error);
    const logger = vi.spyOn(console, 'error').mockImplementation(() => {});

    const response = await request(buildApp()).get('/api/health');

    expect(response.statusCode).toBe(503);
    expect(response.body).toEqual({ message: 'Servicio no disponible' });
    expect(logger).toHaveBeenCalledWith(
      'Error al verificar la conexión con la base de datos:',
      error,
    );
  });
});
