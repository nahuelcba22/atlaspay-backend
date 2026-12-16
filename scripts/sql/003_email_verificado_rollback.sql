-- Rollback for 003_email_verificado.sql. Deploy the code revert first.

BEGIN;

ALTER TABLE usuarios DROP COLUMN IF EXISTS email_verificado;

COMMIT;