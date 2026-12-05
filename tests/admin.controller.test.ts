import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/models/Transferencia', () => ({
  Transferencia: { findAndCountAll: vi.fn() },
}));
vi.mock('../src/models/Cuenta', () => ({ Cuenta: {} }));
vi.mock('../src/models/Usuario', () => ({ Usuario: {} }));

import { Op } from 'sequelize';
import {
  obtenerHistorialGlobal,
  obtenerOperacionesCambio,
} from '../src/controllers/admin.controller';
import { Transferencia } from '../src/models/Transferencia';

function fakeRes() {
  const res: any = {};
  res.status = vi.fn().mockReturnValue(res);
  res.json = vi.fn().mockReturnValue(res);
  return res;
}

const fakeReq = (query: Record<string, unknown> = {}) => ({ query }) as any;

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  vi.mocked(Transferencia.findAndCountAll).mockResolvedValue({
    rows: [{ id: 't1' }],
    count: 120,
  } as never);
});

describe.each([
  ['obtenerHistorialGlobal', obtenerHistorialGlobal],
  ['obtenerOperacionesCambio', obtenerOperacionesCambio],
])('%s pagination', (_name, handler) => {
  it('defaults to limit 50 and offset 0 and reports the total', async () => {
    const res = fakeRes();

    await handler(fakeReq(), res);

    expect(Transferencia.findAndCountAll).toHaveBeenCalledWith(
      expect.objectContaining({ limit: 50, offset: 0 }),
    );
    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({ total: 120, limit: 50, offset: 0 }),
    );
  });

  it('accepts limit and offset from the query string', async () => {
    const res = fakeRes();

    await handler(fakeReq({ limit: '10', offset: '20' }), res);

    expect(Transferencia.findAndCountAll).toHaveBeenCalledWith(
      expect.objectContaining({ limit: 10, offset: 20 }),
    );
  });

  it('orders by date with id as tie-breaker', async () => {
    await handler(fakeReq(), fakeRes());

    expect(Transferencia.findAndCountAll).toHaveBeenCalledWith(
      expect.objectContaining({
        order: [
          ['fecha', 'DESC'],
          ['id', 'ASC'],
        ],
      }),
    );
  });

  it.each([
    ['limit 0', { limit: '0' }],
    ['limit above the maximum', { limit: '101' }],
    ['non-numeric limit', { limit: 'abc' }],
    ['decimal limit', { limit: '1.5' }],
    ['negative offset', { offset: '-1' }],
  ])('answers 400 for %s without querying', async (_label, query) => {
    const res = fakeRes();

    await handler(fakeReq(query), res);

    expect(res.status).toHaveBeenCalledWith(400);
    expect(Transferencia.findAndCountAll).not.toHaveBeenCalled();
  });

  it('hides database errors behind a generic 500', async () => {
    vi.mocked(Transferencia.findAndCountAll).mockRejectedValue(
      new Error('connection to db-host refused'),
    );
    const res = fakeRes();

    await handler(fakeReq(), res);

    expect(res.status).toHaveBeenCalledWith(500);
    expect(JSON.stringify(res.json.mock.calls[0][0])).not.toContain('db-host');
  });
});

describe('obtenerOperacionesCambio', () => {
  it('filters by tipo instead of matching the motivo text', async () => {
    await obtenerOperacionesCambio(fakeReq(), fakeRes());

    expect(Transferencia.findAndCountAll).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { tipo: { [Op.in]: ['CAMBIO', 'COMPRA', 'VENTA'] } },
      }),
    );
  });
});

describe('obtenerHistorialGlobal', () => {
  it('does not filter by type', async () => {
    await obtenerHistorialGlobal(fakeReq(), fakeRes());

    const options = vi.mocked(Transferencia.findAndCountAll).mock
      .calls[0][0] as Record<string, unknown>;
    expect(options).not.toHaveProperty('where');
  });
});