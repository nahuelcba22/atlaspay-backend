import { Router } from 'express';
import { conversarConBot } from '../controllers/bot.controller';
import { botRateLimit } from '../middlewares/botRateLimit';
import { validarToken } from '../middlewares/validarToken';

const router = Router();

// Token first, so the limiter can key by user and anonymous calls never reach Gemini.
router.post('/chat', validarToken, botRateLimit, conversarConBot);

export default router;