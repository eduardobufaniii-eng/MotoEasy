-- ============================================================
-- No Corre! — schema Supabase (v1)
-- rode uma vez no SQL Editor do projeto svyuxvipbblkeiqdmhgg
-- idempotente: pode rodar de novo sem quebrar
-- ============================================================

-- ---------- perfis ----------
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text,
  name text,
  plan text not null default 'free' check (plan in ('free', 'pro', 'turbo')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------- motos ----------
create table if not exists public.vehicles (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null,
  alias text not null default 'Principal',
  model text not null default '',
  year integer not null default 0,
  km double precision not null default 0,
  fuel_type text not null default 'flex',
  gas_price double precision not null default 0,
  gas_km double precision not null default 0,
  alc_price double precision not null default 0,
  alc_km double precision not null default 0,
  oil_last_km double precision not null default 0,
  oil_interval double precision not null default 1000,
  active boolean not null default true,
  deleted boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

alter table public.vehicles add column if not exists fuel_type text not null default 'flex';
alter table public.vehicles add column if not exists installment_amount double precision not null default 0;
alter table public.vehicles add column if not exists installment_total integer not null default 0;
alter table public.vehicles add column if not exists installment_paid integer not null default 0;
alter table public.vehicles add column if not exists installment_day integer not null default 10;
alter table public.vehicles add column if not exists installment_last_paid text;

-- ---------- turnos ----------
create table if not exists public.shifts (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null,
  vehicle_id text not null default '',
  start timestamptz not null,
  "end" timestamptz not null,
  km_start double precision not null default 0,
  km_end double precision not null default 0,
  estimated boolean not null default false,
  source text,
  app text,
  deleted boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

-- ---------- lançamentos ----------
create table if not exists public.transactions (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null,
  type text not null check (type in ('in', 'out')),
  amount numeric(12, 2) not null,
  tag text not null,
  ts timestamptz not null,
  note text,
  deleted boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

-- ---------- peças ----------
create table if not exists public.parts (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null,
  vehicle_id text not null default '',
  key text not null,
  name text not null,
  category text not null default 'other',
  interval_km double precision not null default 0,
  last_km double precision not null default 0,
  brand text,
  model text,
  deleted boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

alter table public.parts add column if not exists brand text;
alter table public.parts add column if not exists model text;

-- ---------- ajustes ----------
create table if not exists public.settings (
  user_id uuid primary key references auth.users (id) on delete cascade,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- ---------- dados que antes ficavam só no aparelho ----------
-- contas fixas, abastecimentos, viagens, documentos, manutenção e serviços
create table if not exists public.user_data (
  user_id uuid not null references auth.users (id) on delete cascade,
  key text not null,
  value text,
  updated_at timestamptz not null default now(),
  primary key (user_id, key)
);

create index if not exists idx_user_data_user_updated on public.user_data (user_id, updated_at);

-- ---------- assinatura ----------
create table if not exists public.subscriptions (
  user_id uuid primary key references auth.users (id) on delete cascade,
  plan text not null default 'free' check (plan in ('free', 'pro', 'turbo')),
  status text not null default 'inactive',
  provider text,
  provider_ref text,
  current_period_end timestamptz,
  updated_at timestamptz not null default now()
);

-- ---------- índices ----------
create index if not exists idx_tx_user_ts on public.transactions (user_id, ts desc);
create index if not exists idx_shifts_user_start on public.shifts (user_id, start desc);
create index if not exists idx_parts_user_vehicle on public.parts (user_id, vehicle_id);
create index if not exists idx_tx_updated on public.transactions (user_id, updated_at);
create index if not exists idx_shifts_updated on public.shifts (user_id, updated_at);
create index if not exists idx_vehicles_updated on public.vehicles (user_id, updated_at);
create index if not exists idx_parts_updated on public.parts (user_id, updated_at);

-- ---------- updated_at automático ----------
create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

do $$
declare
  t text;
begin
  foreach t in array array['profiles', 'settings', 'subscriptions']
  loop
    execute format('drop trigger if exists trg_touch_%1$s on public.%1$s', t);
    execute format(
      'create trigger trg_touch_%1$s before update on public.%1$s for each row execute function public.touch_updated_at()',
      t
    );
  end loop;
end;
$$;

-- dados sincronizados guardam o updated_at do aparelho (last-write-wins)
drop trigger if exists trg_touch_vehicles on public.vehicles;
drop trigger if exists trg_touch_shifts on public.shifts;
drop trigger if exists trg_touch_transactions on public.transactions;
drop trigger if exists trg_touch_parts on public.parts;

-- ---------- perfil criado no signup ----------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, name)
  values (new.id, new.email, coalesce(new.raw_user_meta_data ->> 'name', ''))
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

-- ---------- RLS ----------
alter table public.profiles enable row level security;
alter table public.vehicles enable row level security;
alter table public.shifts enable row level security;
alter table public.transactions enable row level security;
alter table public.parts enable row level security;
alter table public.settings enable row level security;
alter table public.subscriptions enable row level security;
alter table public.user_data enable row level security;

-- profiles: cada um vê e edita só o seu
drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own" on public.profiles
  for select using (auth.uid() = id);

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own" on public.profiles
  for update using (auth.uid() = id) with check (auth.uid() = id);

-- tabelas com user_id
do $$
declare
  t text;
begin
  foreach t in array array['vehicles', 'shifts', 'transactions', 'parts']
  loop
    execute format('drop policy if exists "%1$s_select_own" on public.%1$s', t);
    execute format(
      'create policy "%1$s_select_own" on public.%1$s for select using (auth.uid() = user_id)',
      t
    );

    execute format('drop policy if exists "%1$s_insert_own" on public.%1$s', t);
    execute format(
      'create policy "%1$s_insert_own" on public.%1$s for insert with check (auth.uid() = user_id)',
      t
    );

    execute format('drop policy if exists "%1$s_update_own" on public.%1$s', t);
    execute format(
      'create policy "%1$s_update_own" on public.%1$s for update using (auth.uid() = user_id) with check (auth.uid() = user_id)',
      t
    );

    execute format('drop policy if exists "%1$s_delete_own" on public.%1$s', t);
    execute format(
      'create policy "%1$s_delete_own" on public.%1$s for delete using (auth.uid() = user_id)',
      t
    );
  end loop;
end;
$$;

-- settings e subscriptions: linha única por usuário
do $$
declare
  t text;
begin
  foreach t in array array['settings', 'subscriptions']
  loop
    execute format('drop policy if exists "%1$s_select_own" on public.%1$s', t);
    execute format(
      'create policy "%1$s_select_own" on public.%1$s for select using (auth.uid() = user_id)',
      t
    );

    execute format('drop policy if exists "%1$s_insert_own" on public.%1$s', t);
    execute format(
      'create policy "%1$s_insert_own" on public.%1$s for insert with check (auth.uid() = user_id)',
      t
    );

    execute format('drop policy if exists "%1$s_update_own" on public.%1$s', t);
    execute format(
      'create policy "%1$s_update_own" on public.%1$s for update using (auth.uid() = user_id) with check (auth.uid() = user_id)',
      t
    );

    execute format('drop policy if exists "%1$s_delete_own" on public.%1$s', t);
    execute format(
      'create policy "%1$s_delete_own" on public.%1$s for delete using (auth.uid() = user_id)',
      t
    );
  end loop;
end;
$$;

-- user_data: chave/valor por usuário
do $$
declare
  op text;
begin
  foreach op in array array['select', 'insert', 'update', 'delete']
  loop
    execute format('drop policy if exists "user_data_%1$s_own" on public.user_data', op);
  end loop;

  create policy "user_data_select_own" on public.user_data
    for select using (auth.uid() = user_id);
  create policy "user_data_insert_own" on public.user_data
    for insert with check (auth.uid() = user_id);
  create policy "user_data_update_own" on public.user_data
    for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
  create policy "user_data_delete_own" on public.user_data
    for delete using (auth.uid() = user_id);
end;
$$;

-- ---------- permissões ----------
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on
  public.profiles,
  public.vehicles,
  public.shifts,
  public.transactions,
  public.parts,
  public.settings,
  public.subscriptions,
  public.user_data
to authenticated;

grant select on public.profiles to anon;
