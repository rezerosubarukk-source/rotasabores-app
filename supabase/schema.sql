-- ============================================================================
-- RotaSabores · Estrutura de Tabelas e Segurança (RLS) para Supabase
-- Cole e execute este script no SQL Editor do seu projeto Supabase.
-- ============================================================================

-- 1. Tabela de Usuários (perfis vinculados ao auth.users)
create table if not exists public.usuarios (
  id uuid primary key references auth.users(id) on delete cascade,
  nome text not null,
  email text not null default '',
  telefone_whatsapp text not null default '',
  avaliacao numeric(3,2) not null default 5.00 check (avaliacao >= 0 and avaliacao <= 5),
  total_avaliacoes integer not null default 0,
  tem_bolsa_termica boolean not null default false,
  veiculo text not null default '',
  created_at timestamptz not null default now()
);

alter table public.usuarios add column if not exists email text not null default '';

-- 2. Tabela de Viagens cadastradas pelos entregadores/viajantes
create table if not exists public.viagens (
  id uuid primary key default gen_random_uuid(),
  motorista_id uuid not null references public.usuarios(id) on delete cascade,
  route_id text not null default 'sp-sbs',
  origem text not null,
  destino text not null,
  data_viagem timestamptz not null default now(),
  horario_saida text not null default '14:00',
  horario_chegada text not null default '20:00',
  espaco_disponivel integer not null default 2 check (espaco_disponivel >= 0),
  ajuda_combustivel numeric(10,2) not null default 30.00 check (ajuda_combustivel >= 0),
  status text not null default 'online'
    check (status in ('online', 'agendada', 'em_rota', 'concluida', 'cancelada')),
  created_at timestamptz not null default now()
);

-- 3. Tabela de Pedidos na rota
create table if not exists public.pedidos (
  id uuid primary key default gen_random_uuid(),
  codigo_pedido text not null unique,
  comprador_id uuid not null references public.usuarios(id) on delete cascade,
  viagem_id uuid references public.viagens(id) on delete set null,
  motorista_id uuid references public.usuarios(id) on delete set null,
  route_id text not null default 'sp-sbs',
  item_comida text not null,
  itens_json jsonb not null default '[]'::jsonb,
  local_retirada text not null,
  endereco_entrega text not null,
  valor_produto numeric(10,2) not null check (valor_produto >= 0),
  taxa_entregador numeric(10,2) not null check (taxa_entregador >= 0),
  taxa_app numeric(10,2) not null check (taxa_app >= 0),
  valor_total numeric(10,2) not null check (valor_total >= 0),
  distancia_desvio_km numeric(4,1) not null default 1.8,
  status_entrega text not null default 'aguardando_viajante'
    check (status_entrega in (
      'aguardando_viajante',
      'pedido_aceito',
      'retirado_local',
      'na_estrada',
      'chegando_destino',
      'entregue'
    )),
  codigo_4_digitos text,
  progresso_rodovia numeric(5,2) not null default 0,
  gps_ativo boolean not null default false,
  created_at timestamptz not null default now()
);

-- Índices para consultas rápidas no feed
create index if not exists idx_viagens_motorista on public.viagens(motorista_id);
create index if not exists idx_viagens_status on public.viagens(status);
create index if not exists idx_pedidos_comprador on public.pedidos(comprador_id);
create index if not exists idx_pedidos_motorista on public.pedidos(motorista_id);
create index if not exists idx_pedidos_status on public.pedidos(status_entrega);

-- ============================================================================
-- Segurança: Row Level Security (RLS)
-- ============================================================================
alter table public.usuarios enable row level security;
alter table public.viagens enable row level security;
alter table public.pedidos enable row level security;

-- Políticas de public.usuarios
drop policy if exists "Usuarios autenticados podem ler perfis" on public.usuarios;
create policy "Usuarios autenticados podem ler perfis"
  on public.usuarios for select
  to authenticated
  using (true);

drop policy if exists "Usuario insere proprio perfil" on public.usuarios;
create policy "Usuario insere proprio perfil"
  on public.usuarios for insert
  to authenticated
  with check (auth.uid() = id);

drop policy if exists "Usuario atualiza proprio perfil" on public.usuarios;
create policy "Usuario atualiza proprio perfil"
  on public.usuarios for update
  to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- Políticas de public.viagens
drop policy if exists "Usuarios autenticados podem ver viagens" on public.viagens;
create policy "Usuarios autenticados podem ver viagens"
  on public.viagens for select
  to authenticated
  using (true);

drop policy if exists "Motorista cria propria viagem" on public.viagens;
create policy "Motorista cria propria viagem"
  on public.viagens for insert
  to authenticated
  with check (auth.uid() = motorista_id);

drop policy if exists "Motorista atualiza propria viagem" on public.viagens;
create policy "Motorista atualiza propria viagem"
  on public.viagens for update
  to authenticated
  using (auth.uid() = motorista_id)
  with check (auth.uid() = motorista_id);

drop policy if exists "Motorista remove propria viagem" on public.viagens;
create policy "Motorista remove propria viagem"
  on public.viagens for delete
  to authenticated
  using (auth.uid() = motorista_id);

-- Políticas de public.pedidos
drop policy if exists "Ver pedidos proprios ou disponiveis na rota" on public.pedidos;
create policy "Ver pedidos proprios ou disponiveis na rota"
  on public.pedidos for select
  to authenticated
  using (
    auth.uid() = comprador_id
    or auth.uid() = motorista_id
    or status_entrega = 'aguardando_viajante'
  );

drop policy if exists "Comprador cria proprio pedido" on public.pedidos;
create policy "Comprador cria proprio pedido"
  on public.pedidos for insert
  to authenticated
  with check (auth.uid() = comprador_id);

drop policy if exists "Participantes atualizam pedido ou motorista aceita da fila" on public.pedidos;
create policy "Participantes atualizam pedido ou motorista aceita da fila"
  on public.pedidos for update
  to authenticated
  using (
    auth.uid() = comprador_id
    or auth.uid() = motorista_id
    or status_entrega = 'aguardando_viajante'
  )
  with check (
    auth.uid() = comprador_id
    or auth.uid() = motorista_id
  );

-- ============================================================================
-- Trigger automático: cria registro em public.usuarios ao cadastrar no Auth
-- ============================================================================
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.usuarios (id, nome, email, telefone_whatsapp, tem_bolsa_termica, veiculo)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'nome', split_part(new.email, '@', 1)),
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data->>'telefone_whatsapp', ''),
    coalesce((new.raw_user_meta_data->>'tem_bolsa_termica')::boolean, false),
    coalesce(new.raw_user_meta_data->>'veiculo', '')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- ============================================================================
-- Habilitar Realtime para atualizações ao vivo
-- ============================================================================
do $$
begin
  alter publication supabase_realtime add table public.viagens;
exception when duplicate_object then
  null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.pedidos;
exception when duplicate_object then
  null;
end $$;
