-- Legacy tables only. The client stores data locally and does not use this schema.
-- Existing installations can run this script to remove the original public policies.
-- Do not grant client access until authenticated wedding membership is implemented.
begin;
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

alter table public.tasks enable row level security;
alter table public.payments enable row level security;
alter table public.activity enable row level security;

drop policy if exists tasks_open on public.tasks;
drop policy if exists payments_open on public.payments;
drop policy if exists activity_open on public.activity;
revoke all on table public.tasks, public.payments, public.activity from public, anon, authenticated;

commit;
