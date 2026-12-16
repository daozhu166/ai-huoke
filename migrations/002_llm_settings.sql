-- Workspace model connection. The API key is ciphertext only.
-- key_material is the server encryption key, generated once, never sent to the browser.

alter table workspaces add column llm_base_url text not null default '';
alter table workspaces add column llm_model text not null default '';
alter table workspaces add column llm_key_ciphertext text not null default '';
alter table workspaces add column llm_key_iv text not null default '';
alter table workspaces add column llm_key_tag text not null default '';
alter table workspaces add column llm_key_hint text not null default '';

create table server_keys (
  id text primary key,
  key_material text not null,
  created_at timestamptz not null default now()
);
