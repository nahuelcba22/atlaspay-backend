import { Request, Response } from 'express';
import { Op } from 'sequelize';
import { Transferencia } from '../models/Transferencia';
import { Cuenta } from '../models/Cuenta';
import { Usuario } from '../models/Usuario';
import { paginationSchema } from '../schemas/pagination.schema';

// Exchanges are identified by the `tipo` column, not by the free-text motivo.
const EXCHANGE_TIPOS = ['CAMBIO', 'COMPRA', 'VENTA'];

export const obtenerHistorialGlobal = async (req: Request, res: Response) => {
  const pagination = paginationSchema.safeParse(req.query);

  if (!pagination.success) {
    res.status(400).json({ error: pagination.error.issues[0].message });
    return;
  }

  const { limit, offset } = pagination.data;

  try {
    const { rows, count } = await Transferencia.findAndCountAll({
      // `id` breaks ties so pages are stable when dates repeat.
      order: [
        ['fecha', 'DESC'],
        ['id', 'ASC'],
      ],
      limit,
      offset,
      include: [
        {
          model: Cuenta,
          as: 'cuentaOrigen',
          include: [{ model: Usuario, attributes: ['id', 'nombre', 'email'] }],
        },
        {
          model: Cuenta,
          as: 'cuentaDestino',
          include: [{ model: Usuario, attributes: ['id', 'nombre', 'email'] }],
        },
      ],
    });

    res.status(200).json({
      message: 'Historial global recuperado',
      total: count,
      limit,
      offset,
      data: rows,
    });
  } catch (error) {
    console.error('Error al obtener historial:', error);
    res.status(500).json({ error: 'Error al consultar las transferencias' });
  }
};

export const obtenerOperacionesCambio = async (req: Request, res: Response) => {
  const pagination = paginationSchema.safeParse(req.query);

  if (!pagination.success) {
    res.status(400).json({ error: pagination.error.issues[0].message });
    return;
  }

  const { limit, offset } = pagination.data;

  try {
    const { rows, count } = await Transferencia.findAndCountAll({
      where: { tipo: { [Op.in]: EXCHANGE_TIPOS } },
      order: [
        ['fecha', 'DESC'],
        ['id', 'ASC'],
      ],
      limit,
      offset,
      include: [
        {
          model: Cuenta,
          as: 'cuentaOrigen',
          include: [{ model: Usuario, attributes: ['id', 'nombre', 'email'] }],
        },
      ],
    });

    res.status(200).json({
      message: 'Operaciones de exchange recuperadas con éxito',
      total: count,
      limit,
      offset,
      data: rows,
    });
  } catch (error) {
    console.error('Error al obtener operaciones de cambio:', error);
    res.status(500).json({
      error: 'Hubo un problema al consultar las operaciones de exchange',
    });
  }
};