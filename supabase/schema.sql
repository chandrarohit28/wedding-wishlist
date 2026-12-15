-- Supabase (Postgres) schema for shared, real-time wedding planning.
-- Free tier: 500 MB DB, 50,000 rows/mo realtime, 100k MAU. Plenty for one wedding.
--
-- Every row carries updated_by + updated_at so the UI can show "last changed by <name>".
-- Run this once in the Supabase SQL editor, then point the app's sync layer at it.

create table if not exists tasks (
  id text primary key,
  title text not null,
  notes text,
  done boolean not null default false,
  category text not null,
  assignee text,
  due_date date,
  important boolean not null default false,
  updated_at timestamptz not null default now(),
  updated_by text not null default 'Import',
  completed_at timestamptz,
  completed_by text,
  -- soft delete so realtime clients can remove cleanly
  deleted_at timestamptz
);

create table if not exists payments (
  id text primary key,
  name text not null,
  vendor text,
  amount numeric,
  paid_amount numeric not null default 0,
  currency text not null default '€',
  due_date date,
  status text not null default 'open' check (status in ('open','partial','paid')),
  notes text,
  updated_at timestamptz not null default now(),
  updated_by text not null default 'Import',
  deleted_at timestamptz
);

-- Audit trail (who did what, when) — mirrored to every client.
create table if not exists activity (
  id text primary key,
  ts timestamptz not null default now(),
  user_name text not null,
  message text not null,
  kind text not null default 'task' check (kind in ('task','payment','system'))
);

-- Enable realtime for the three tables.
alter publication realtime_publication add table tasks, payments, activity;
-- (If the publication does not exist yet:  create publication realtime_publication;
--  then add the tables as above.)

-- Row Level Security: open to the shared link. No anonymous auth for a wedding
-- is intentional — anyone with the link can read/write. Set anon policies.
alter table tasks enable row level security;
alter table payments enable row level security;
alter table activity enable row level security;

create policy tasks_open on tasks for all to anon using (true) with check (true);
create policy payments_open on payments for all to anon using (true) with check (true);
create policy activity_open on activity for all to anon using (true) with check (true);

-- Helpful index: list activity newest first.
create index if not exists activity_ts_idx on activity (ts desc);
