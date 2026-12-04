import rateLimit, { ipKeyGenerator } from 'express-rate-limit';

// Stricter than the global limiter: every bot call costs Gemini tokens.
// Keyed by user id (the route requires a token); the IP is only a fallback.
// In-memory store: on serverless each instance keeps its own counter.
export const createBotLimiter = (limit = 20) =>
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req) => {
      const userId = (req as { usuario?: { id?: string } }).usuario?.id;
      return userId ? `user:${userId}` : ipKeyGenerator(req.ip ?? '');
    },
    message: {
      success: false,
      error: 'Demasiadas consultas al asistente. Intenta nuevamente más tarde.',
    },
  });

export const botRateLimit = createBotLimiter();