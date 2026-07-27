-- =========================================================
-- ÁRBOL GENEALÓGICO DE VIDEOJUEGOS — ESQUEMA SUPABASE/POSTGRES
-- =========================================================

create extension if not exists pg_trgm;
create extension if not exists "uuid-ossp";

-- ---------------------------------------------------------
-- ENUMS
-- ---------------------------------------------------------
create type node_type as enum ('analog_root', 'arcade', 'digital_game');
create type connection_aspect as enum (
  'mechanics', 'level_design', 'art_style', 'music_sfx', 'narrative', 'ui_ux'
);
create type submission_status as enum ('pending', 'verified', 'rejected');

-- ---------------------------------------------------------
-- SAGAS (franquicias)
-- ---------------------------------------------------------
create table sagas (
  id uuid primary key default uuid_generate_v4(),
  name text not null,                 -- ej. "FIFA", "Mega Man"
  description text,
  created_at timestamptz default now()
);

-- ---------------------------------------------------------
-- NODOS (juegos y raíces analógicas)
-- ---------------------------------------------------------
create table games (
  id text primary key,                       -- slug legible: "earthbound-1994"
  canonical_title text not null,
  node_type node_type not null,
  release_year int,                          -- null permitido para raíces analógicas sin fecha exacta
  developer_name text,
  developer_url text,
  cover_image_url text,
  summary text,

  -- deduplicación externa
  wikidata_qid text unique,                  -- ej. "Q515643", clave de fusión/merge
  rawg_id int,
  igdb_id int,

  -- gestión de sagas
  saga_id uuid references sagas(id) on delete set null,
  is_saga_milestone boolean default false,   -- true = se dibuja como nodo propio en el árbol principal

  -- moderación / procedencia comunitaria
  status submission_status default 'verified',
  submitted_by uuid,                         -- referencia a auth.users si aplica
  verified_at timestamptz,

  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create index idx_games_saga on games(saga_id);
create index idx_games_year on games(release_year);
create index idx_games_title_trgm on games using gin (canonical_title gin_trgm_ops);

-- ---------------------------------------------------------
-- ALIAS (nombres regionales / retitulados)
-- ---------------------------------------------------------
create table game_aliases (
  id uuid primary key default uuid_generate_v4(),
  game_id text not null references games(id) on delete cascade,
  title text not null,
  region text,                               -- ISO-ish: "JP", "EU", "US"...
  unique (game_id, title, region)
);

create index idx_aliases_title_trgm on game_aliases using gin (title gin_trgm_ops);

-- ---------------------------------------------------------
-- CONEXIONES (arcos de causalidad/influencia entre nodos)
-- ---------------------------------------------------------
create table connections (
  id uuid primary key default uuid_generate_v4(),
  predecessor_id text not null references games(id) on delete cascade,
  successor_id   text not null references games(id) on delete cascade,

  aspect connection_aspect not null,
  concepts_transmitted text[] default '{}',   -- ej. {"paddle control","brick destruction"}
  key_innovation text,                        -- hito concreto transmitido
  trivia_note text,

  status submission_status default 'verified',
  submitted_by uuid,
  created_at timestamptz default now(),

  check (predecessor_id <> successor_id),
  unique (predecessor_id, successor_id, aspect)
);

create index idx_conn_predecessor on connections(predecessor_id);
create index idx_conn_successor on connections(successor_id);

-- ---------------------------------------------------------
-- CREADORES CLAVE (por conexión, puede haber varios)
-- ---------------------------------------------------------
create table connection_creators (
  id uuid primary key default uuid_generate_v4(),
  connection_id uuid not null references connections(id) on delete cascade,
  name text not null,
  role text,                                 -- "Diseñador principal", "Programador"...
  external_url text                          -- Wikipedia/wiki personal
);

create index idx_creators_connection on connection_creators(connection_id);

-- ---------------------------------------------------------
-- VISTA: cálculo automático de "hito de saga"
-- (un juego de saga es hito si tiene alguna conexión con un
--  juego que pertenece a una saga distinta, o sin saga)
-- ---------------------------------------------------------
create or replace view v_saga_milestones as
select distinct g.id as game_id
from games g
join connections c
  on c.predecessor_id = g.id or c.successor_id = g.id
join games other
  on other.id = case when c.predecessor_id = g.id then c.successor_id else c.predecessor_id end
where g.saga_id is not null
  and (other.saga_id is distinct from g.saga_id);

-- ---------------------------------------------------------
-- FUNCIÓN: CTE recursiva para "hilo conductor" raíz -> juego
-- Uso: select * from get_lineage('breakout-1976');
-- ---------------------------------------------------------
create or replace function get_lineage(target_id text)
returns table(game_id text, depth int) as $$
  with recursive lineage as (
    select target_id as game_id, 0 as depth
    union all
    select c.predecessor_id, l.depth + 1
    from connections c
    join lineage l on c.successor_id = l.game_id
  )
  select distinct game_id, depth from lineage;
$$ language sql stable;

-- ---------------------------------------------------------
-- ROW LEVEL SECURITY (aportaciones comunitarias)
-- ---------------------------------------------------------
alter table games enable row level security;
alter table connections enable row level security;

create policy "Lectura pública de juegos verificados"
  on games for select
  using (status = 'verified' or auth.uid() = submitted_by);

create policy "Lectura pública de conexiones verificadas"
  on connections for select
  using (status = 'verified' or auth.uid() = submitted_by);

create policy "Usuarios autenticados pueden proponer juegos"
  on games for insert
  with check (auth.uid() is not null and status = 'pending');

create policy "Usuarios autenticados pueden proponer conexiones"
  on connections for insert
  with check (auth.uid() is not null and status = 'pending');
