-- Read-only. Run before 003_email_verificado.sql.
-- Returns a row if the column already exists (the script then does nothing).
SELECT column_name
FROM information_schema.columns
WHERE table_name = 'usuarios' AND column_name = 'email_verificado';

-- Informational: how many existing users will be marked as verified.
SELECT COUNT(*) AS usuarios_existentes FROM usuarios;