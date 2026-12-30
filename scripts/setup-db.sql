-- One-time local development database setup for IMS Core.
-- Run as the PostgreSQL superuser:
--   psql -h localhost -U postgres -d postgres -f scripts/setup-db.sql
--
-- Creates two login roles (with local development placeholder passwords matching
-- apps/api/.env.example) and two databases (ims and ims_test) owned by ims_owner.
-- Does not drop or modify any other database or role.

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'ims_owner') THEN
    CREATE ROLE ims_owner LOGIN PASSWORD 'change-me-owner';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'ims_app') THEN
    CREATE ROLE ims_app LOGIN PASSWORD 'change-me-app';
  END IF;
END
$$;

SELECT 'CREATE DATABASE ims OWNER ims_owner'
WHERE NOT EXISTS (SELECT 1 FROM pg_database WHERE datname = 'ims')\gexec

SELECT 'CREATE DATABASE ims_test OWNER ims_owner'
WHERE NOT EXISTS (SELECT 1 FROM pg_database WHERE datname = 'ims_test')\gexec

GRANT CONNECT ON DATABASE ims TO ims_app;
GRANT CONNECT ON DATABASE ims_test TO ims_app;
