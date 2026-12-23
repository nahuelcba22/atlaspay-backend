import { Router } from 'express';
import { sequelize } from '../db';

const router = Router();

router.get('/', async (_req, res) => {
  try {
    await sequelize.authenticate();
    res
      .status(200)
      .json({ message: 'Servidor de Atlaspay funcionando correctamente' });
  } catch (error) {
    console.error(
      'Error al verificar la conexión con la base de datos:',
      error,
    );
    res.status(503).json({ message: 'Servicio no disponible' });
  }
});

export default router;
