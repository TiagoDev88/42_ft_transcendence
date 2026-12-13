-- Database roles that are not part of the Prisma schema (#64).
--
-- Run by the one-shot `db-roles` service on every `make`, after postgres is
-- healthy, as the owner user (POSTGRES_USER). Idempotent: safe to run again.
-- Roles live in the cluster, not in the schema, so they do not belong in a
-- Prisma migration; and a /docker-entrypoint-initdb.d script would only run
-- on an empty volume, never on the volumes the team already has.
--
-- No secret in this file: the password comes from the environment.

\set ON_ERROR_STOP on

-- postgres-exporter: read-only access to the statistics views, nothing else.
-- pg_monitor is PostgreSQL's built-in role for monitoring tools: it can read
-- pg_stat_* and pg_settings, but no table data, and it cannot write.
\getenv exporter_password POSTGRES_EXPORTER_PASSWORD

-- An empty password would not fail: PostgreSQL only prints a NOTICE and
-- clears the password. docker-compose.yml already refuses an empty value
-- (`:?`); this guard also covers running the file by hand.
\if :{?exporter_password}
\else
\set exporter_password ''
\endif
SELECT :'exporter_password' = '' AS exporter_password_empty \gset
\if :exporter_password_empty
DO $$ BEGIN RAISE EXCEPTION 'POSTGRES_EXPORTER_PASSWORD is empty or unset: run make env'; END $$;
\endif

SELECT 'CREATE ROLE juno_exporter'
WHERE NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'juno_exporter')
\gexec

-- Every run sets the password again, so changing POSTGRES_EXPORTER_PASSWORD
-- in .env takes effect on the next `make` (rotation without `make clean`).
-- The attributes are repeated too: a role edited by hand goes back to this.
ALTER ROLE juno_exporter WITH
    LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS
    CONNECTION LIMIT 3
    PASSWORD :'exporter_password';

GRANT pg_monitor TO juno_exporter;

-- backup (#61): reads every table for pg_dump, writes nothing. The backup
-- container never gets the owner's password. pg_read_all_data (PostgreSQL
-- 14+) is SELECT on every table and sequence, without being superuser; the
-- restore runs as the owner instead (it must drop and recreate tables).
\getenv backup_password POSTGRES_BACKUP_PASSWORD

\if :{?backup_password}
\else
\set backup_password ''
\endif
SELECT :'backup_password' = '' AS backup_password_empty \gset
\if :backup_password_empty
DO $$ BEGIN RAISE EXCEPTION 'POSTGRES_BACKUP_PASSWORD is empty or unset: run make env'; END $$;
\endif

SELECT 'CREATE ROLE juno_backup'
WHERE NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'juno_backup')
\gexec

ALTER ROLE juno_backup WITH
    LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS
    CONNECTION LIMIT 2
    PASSWORD :'backup_password';

GRANT pg_read_all_data TO juno_backup;
