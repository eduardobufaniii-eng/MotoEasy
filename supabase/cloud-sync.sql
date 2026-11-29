-- ============================================================
-- No Corre! — sincronização completa na nuvem (v2)
-- Cole tudo no SQL Editor do Supabase e clique em "Run".
-- Pode rodar mais de uma vez: não quebra nada.
-- ============================================================
-- Antes, só motos, ganhos/gastos, turnos e peças subiam.
-- Agora contas fixas, abastecimentos, viagens, documentos,
-- manutenção por tempo, serviços e ajustes também sobem.
-- ============================================================

create table if not exists public.user_data (
  user_id uuid not null references auth.users (id) on delete cascade,
  key text not null,
  value text,
  updated_at timestamptz not null default now(),
  primary key (user_id, key)
);

create index if not exists idx_user_data_user_updated
  on public.user_data (user_id, updated_at);

alter table public.user_data enable row level security;

drop policy if exists "user_data_select_own" on public.user_data;
create policy "user_data_select_own" on public.user_data
  for select using (auth.uid() = user_id);

drop policy if exists "user_data_insert_own" on public.user_data;
create policy "user_data_insert_own" on public.user_data
  for insert with check (auth.uid() = user_id);

drop policy if exists "user_data_update_own" on public.user_data;
create policy "user_data_update_own" on public.user_data
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "user_data_delete_own" on public.user_data;
create policy "user_data_delete_own" on public.user_data
  for delete using (auth.uid() = user_id);

grant select, insert, update, delete on public.user_data to authenticated;

-- O updated_at vem do aparelho (last-write-wins), então este
-- trigger não deve sobrescrever com a hora do servidor.
drop trigger if exists trg_touch_user_data on public.user_data;

-- ---------- conferência (opcional) ----------
-- select key, updated_at from public.user_data order by updated_at desc;
