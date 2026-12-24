import { Router } from 'express';
import { crearUsuario, login } from '../controllers/usuario.controller';
import { loginGoogle } from '../controllers/googleAuth.controller';
import { validarDatos } from '../middlewares/validarDatos';
import {
  googleLoginSchema,
  loginSchema,
  registroSchema,
} from '../schemas/auth.schema';

const router = Router();

router.post('/', validarDatos(registroSchema), crearUsuario);
router.post('/login', validarDatos(loginSchema), login);
router.post('/google', validarDatos(googleLoginSchema), loginGoogle);

export default router;