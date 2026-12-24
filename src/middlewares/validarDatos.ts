import { NextFunction, Request, Response } from 'express';
import type { ZodType } from 'zod';

// Validates req.body against a Zod schema. On success the body is replaced by
// the parsed value, so unknown fields (e.g. a client-sent `role`) are dropped.
export const validarDatos =
  (schema: ZodType) => (req: Request, res: Response, next: NextFunction) => {
    const parsed = schema.safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0].message });
      return;
    }

    req.body = parsed.data;
    next();
  };