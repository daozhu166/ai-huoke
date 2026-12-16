-- Several model connections per workspace. Exactly one may be active.
-- Keys stay ciphertext. The previous single key, if any, is copied once and then cleared.

create table llm_connections (
  id text primary key,
  workspace_id text not null references workspaces (id) on delete cascade,
  provider text not null,
  model text not null default '',
  base_url text not null default '',
  key_ciphertext text not null default '',
  key_iv text not null default '',
  key_tag text not null default '',
  key_hint text not null default '',
  is_active boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index llm_connections_one_active on llm_connections (workspace_id) where is_active;
create index llm_connections_workspace_idx on llm_connections (workspace_id, created_at);

insert into llm_connections (
  id, workspace_id, provider, model, base_url, key_ciphertext, key_iv, key_tag, key_hint, is_active
)
select
  'migrated-' || id,
  id,
  case when llm_vendor in ('openai', 'xai') then llm_vendor else 'xai' end,
  llm_model,
  llm_base_url,
  llm_key_ciphertext,
  llm_key_iv,
  llm_key_tag,
  llm_key_hint,
  true
from workspaces
where llm_key_ciphertext <> '';

update workspaces
set llm_key_ciphertext = '', llm_key_iv = '', llm_key_tag = '', llm_key_hint = ''
where llm_key_ciphertext <> '';

alter table leads add column score_provider text not null default '';
alter table drafts add column provider text not null default '';
alter table workspaces add column insight_provider text not null default '';
