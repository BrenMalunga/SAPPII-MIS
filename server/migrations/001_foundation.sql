-- Stage 1: foundation — offices, users, roles, permissions, audit log,
-- locations (agricultural and customary), seasons and packages.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ---------------------------------------------------------------- offices
CREATE TABLE offices (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code            text NOT NULL UNIQUE,
  name            text NOT NULL,
  donor_name      text NOT NULL DEFAULT '',
  programme_line  text NOT NULL DEFAULT '',
  tagline         text NOT NULL DEFAULT '',
  main_colour     text NOT NULL DEFAULT '#006eb6',
  accent_colour   text NOT NULL DEFAULT '#f9a825',
  donor_logo      text,            -- data URL (image), set from the Branding page
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------- roles & users
CREATE TABLE roles (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name        text NOT NULL UNIQUE,
  description text NOT NULL DEFAULT '',
  is_super    boolean NOT NULL DEFAULT false,
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE users (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  office_id     uuid NOT NULL REFERENCES offices(id),
  name          text NOT NULL,
  email         text NOT NULL,
  phone         text NOT NULL DEFAULT '',
  user_type     text NOT NULL DEFAULT 'internal' CHECK (user_type IN ('internal', 'dealer')),
  password_hash text NOT NULL,
  is_active     boolean NOT NULL DEFAULT true,
  last_login_at timestamptz,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX users_email_uq ON users (lower(email));

CREATE TABLE user_roles (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role_id uuid NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
  PRIMARY KEY (user_id, role_id)
);

-- Module access: none / read / full, per role and module
CREATE TABLE role_module_access (
  role_id uuid NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
  module  text NOT NULL,
  level   text NOT NULL CHECK (level IN ('none', 'read', 'full')),
  PRIMARY KEY (role_id, module)
);

-- Fine-grained action permissions granted to a role
CREATE TABLE role_actions (
  role_id uuid NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
  action  text NOT NULL,
  PRIMARY KEY (role_id, action)
);

CREATE TABLE sessions (
  token_hash  text PRIMARY KEY,
  user_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_ref   text NOT NULL,          -- short public reference shown in the audit log
  ip          text NOT NULL DEFAULT '',
  user_agent  text NOT NULL DEFAULT '',
  created_at  timestamptz NOT NULL DEFAULT now(),
  expires_at  timestamptz NOT NULL
);
CREATE INDEX sessions_user_idx ON sessions (user_id);

-- ---------------------------------------------------------------- audit log (append-only)
CREATE TABLE audit_log (
  id            bigserial PRIMARY KEY,
  at            timestamptz NOT NULL DEFAULT now(),
  actor_id      uuid,
  actor_name    text NOT NULL DEFAULT '',
  actor_email   text NOT NULL DEFAULT '',
  actor_type    text NOT NULL DEFAULT '',
  action        text NOT NULL,
  module        text NOT NULL,
  subject_type  text NOT NULL DEFAULT '',
  subject_id    text NOT NULL DEFAULT '',
  subject_label text NOT NULL DEFAULT '',
  outcome       text NOT NULL CHECK (outcome IN ('success', 'failure')),
  ip            text NOT NULL DEFAULT '',
  token_ref     text NOT NULL DEFAULT '',
  details       jsonb NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX audit_at_idx ON audit_log (at DESC);
CREATE INDEX audit_action_idx ON audit_log (action);
CREATE INDEX audit_module_idx ON audit_log (module);

-- The audit log cannot be edited or deleted, even by the application.
CREATE FUNCTION audit_log_readonly() RETURNS trigger LANGUAGE plpgsql AS $fn$
BEGIN
  RAISE EXCEPTION 'audit_log is append-only';
END
$fn$;
CREATE TRIGGER audit_log_no_update BEFORE UPDATE OR DELETE ON audit_log
  FOR EACH ROW EXECUTE FUNCTION audit_log_readonly();

-- ---------------------------------------------------------------- locations
CREATE TABLE regions (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code       text NOT NULL UNIQUE,
  name       text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX regions_name_uq ON regions (lower(name));

CREATE TABLE districts (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code       text NOT NULL UNIQUE,          -- e.g. BLK, MZS
  name       text NOT NULL,
  vote       text NOT NULL DEFAULT '',      -- government vote number, e.g. 901
  region_id  uuid NOT NULL REFERENCES regions(id),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX districts_name_uq ON districts (lower(name));

CREATE TABLE epas (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code        text NOT NULL UNIQUE,
  name        text NOT NULL,
  district_id uuid NOT NULL REFERENCES districts(id),
  created_at  timestamptz NOT NULL DEFAULT now()
);
-- One spelling per name within a district (prevents "bwengu" / "Bwengu" / "BWENGU")
CREATE UNIQUE INDEX epas_name_uq ON epas (district_id, lower(name));

CREATE TABLE sections (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code       text NOT NULL UNIQUE,
  name       text NOT NULL,
  epa_id     uuid NOT NULL REFERENCES epas(id),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX sections_name_uq ON sections (epa_id, lower(name));

CREATE TABLE tas (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code        text NOT NULL UNIQUE,
  name        text NOT NULL,
  district_id uuid NOT NULL REFERENCES districts(id),
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX tas_name_uq ON tas (district_id, lower(name));

CREATE TABLE gvhs (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code       text NOT NULL UNIQUE,
  name       text NOT NULL,
  ta_id      uuid NOT NULL REFERENCES tas(id),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX gvhs_name_uq ON gvhs (ta_id, lower(name));

CREATE TABLE villages (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code       text NOT NULL UNIQUE,
  name       text NOT NULL,
  gvh_id     uuid NOT NULL REFERENCES gvhs(id),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX villages_name_uq ON villages (gvh_id, lower(name));

-- A section serves one or more villages; a village can be served by sections
CREATE TABLE section_villages (
  section_id uuid NOT NULL REFERENCES sections(id) ON DELETE CASCADE,
  village_id uuid NOT NULL REFERENCES villages(id) ON DELETE CASCADE,
  PRIMARY KEY (section_id, village_id)
);

-- ---------------------------------------------------------------- seasons & packages
CREATE TABLE seasons (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name       text NOT NULL UNIQUE,                  -- e.g. 2026/27
  year       int  NOT NULL,
  start_date date NOT NULL,
  end_date   date NOT NULL,
  status     text NOT NULL DEFAULT 'planned' CHECK (status IN ('planned', 'active', 'closed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (end_date >= start_date)
);
-- Only one season can be active at a time
CREATE UNIQUE INDEX seasons_one_active ON seasons (status) WHERE status = 'active';

CREATE TABLE packages (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name         text NOT NULL,
  season_id    uuid NOT NULL REFERENCES seasons(id),
  package_type text NOT NULL CHECK (package_type IN ('fertilizer', 'seeds', 'combo')),
  status       text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
  created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX packages_name_uq ON packages (season_id, lower(name));

CREATE TABLE package_items (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  package_id uuid NOT NULL REFERENCES packages(id) ON DELETE CASCADE,
  input_name text NOT NULL,           -- e.g. NPK 23:10:5 + 6S + 1Zn
  item_kind  text NOT NULL CHECK (item_kind IN ('fertilizer', 'seeds')),
  quantity   numeric(10,2) NOT NULL CHECK (quantity > 0),
  unit       text NOT NULL DEFAULT 'KG',
  sort_order int NOT NULL DEFAULT 0
);
