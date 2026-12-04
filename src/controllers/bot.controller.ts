import { Request, Response } from 'express';
import { z } from 'zod';
import { procesarMensajeBot } from '../services/gemini.service';

// The message is billed per token, so its size is capped.
const botMessageSchema = z.object({
  mensaje: z
    .string({ error: 'El mensaje debe ser texto' })
    .trim()
    .min(1, 'Debes proporcionar un mensaje')
    .max(500, 'El mensaje no puede superar los 500 caracteres'),
});

export const conversarConBot = async (req: Request, res: Response) => {
  const parsed = botMessageSchema.safeParse(req.body);

  if (!parsed.success) {
    return res
      .status(400)
      .json({ success: false, error: parsed.error.issues[0].message });
  }

  try {
    const respuesta = await procesarMensajeBot(parsed.data.mensaje);
    res.status(200).json({ success: true, data: { respuesta } });
  } catch (error) {
    // Provider errors can carry internal details; log them, do not return them.
    console.error('Error en procesarMensajeBot:', error);
    res.status(500).json({ success: false, error: 'Error en el bot' });
  }
};