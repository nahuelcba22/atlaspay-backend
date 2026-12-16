-- 003_email_verificado.sql
-- Adds usuarios.email_verificado. Existing users are marked as verified,
-- because the schema cannot tell Google users from password users and
-- marking them false would lock current Google users out.
-- The backfill only runs when the column is created, so re-running the
-- script never marks later password signups as verified.

BEGIN;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_name = 'usuarios' AND column_name = 'email_verificado'
  ) THEN
    ALTER TABLE usuarios
      ADD COLUMN email_verificado BOOLEAN NOT NULL DEFAULT false;

    UPDATE usuarios SET email_verificado = true;
  END IF;
END $$;

COMMIT;