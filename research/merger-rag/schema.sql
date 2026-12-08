create extension if not exists vector;
create schema if not exists merger_pilot;
revoke all on schema merger_pilot from public;

create table if not exists merger_pilot.snapshot (
  singleton boolean primary key default true check (singleton),
  fingerprint text not null
);

create table if not exists merger_pilot.node (
  id text primary key,
  kind text not null check (kind in ('condition', 'rule', 'filing', 'guidance', 'case', 'reference')),
  era text not null check (era in ('both', 'old', 'new')),
  title text not null,
  body text not null,
  terms text[] not null,
  search_text text not null,
  source_label text not null,
  source_url text not null check (source_url like 'https://%'),
  location text not null,
  embedding vector(384) not null,
  unique (id, kind)
);

create table if not exists merger_pilot.edge (
  head text not null,
  head_kind text not null,
  predicate text not null,
  tail text not null,
  tail_kind text not null,
  reason text not null,
  primary key (head, predicate, tail),
  foreign key (head, head_kind) references merger_pilot.node (id, kind),
  foreign key (tail, tail_kind) references merger_pilot.node (id, kind),
  check (head <> tail),
  check (
    (predicate = 'triggers' and head_kind = 'condition' and tail_kind = 'rule') or
    (predicate = 'requires' and head_kind = 'rule' and tail_kind = 'rule') or
    (predicate = 'excepts' and head_kind = 'rule' and tail_kind = 'condition') or
    (predicate = 'documents' and head_kind = 'rule' and tail_kind in ('filing', 'guidance')) or
    (predicate = 'illustrated_by' and head_kind = 'rule' and tail_kind = 'case')
  )
);
