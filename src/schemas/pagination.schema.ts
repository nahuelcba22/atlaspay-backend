import { z } from 'zod';

// Query-string pagination. Values arrive as strings, so they are coerced.
export const paginationSchema = z.object({
  limit: z.coerce
    .number({ error: 'limit debe ser un número' })
    .int('limit debe ser un entero')
    .min(1, 'limit debe ser al menos 1')
    .max(100, 'limit no puede superar 100')
    .default(50),
  offset: z.coerce
    .number({ error: 'offset debe ser un número' })
    .int('offset debe ser un entero')
    .min(0, 'offset no puede ser negativo')
    .default(0),
});