-- AI获客 schema. Catalog rows are fictional sample prospects, never real people.

create table profiles (
  id text primary key,
  display_name text not null default '',
  email text not null default '',
  is_sample boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table workspaces (
  id text primary key,
  name text not null,
  cursor_team_key text not null unique,
  offer text not null default '',
  icp jsonb not null,
  llm_vendor text not null default 'xai' check (llm_vendor in ('xai', 'openai')),
  seeded_at timestamptz,
  insight_text text,
  insight_mode text,
  insight_at timestamptz,
  created_at timestamptz not null default now()
);

create table workspace_members (
  workspace_id text not null references workspaces (id),
  user_id text not null references profiles (id),
  role text not null check (role in ('owner', 'admin', 'member', 'viewer')),
  created_at timestamptz not null default now(),
  primary key (workspace_id, user_id)
);

create table companies (
  id text primary key,
  workspace_id text references workspaces (id),
  name text not null,
  industry text not null default '',
  city text not null default '',
  state text not null default '',
  country text not null default 'US',
  unit_count integer,
  brand text not null default '',
  description text not null default '',
  keywords text not null default '',
  is_sample boolean not null default false,
  source text not null default 'catalog',
  created_at timestamptz not null default now()
);

create index companies_workspace_idx on companies (workspace_id);

create table people (
  id text primary key,
  workspace_id text references workspaces (id),
  company_id text not null references companies (id),
  name text not null,
  title text not null default '',
  email text not null default '',
  phone text not null default '',
  is_sample boolean not null default false,
  created_at timestamptz not null default now()
);

create index people_company_idx on people (company_id);
create index people_workspace_idx on people (workspace_id);

create table saved_searches (
  id text primary key,
  workspace_id text not null references workspaces (id),
  name text not null,
  criteria_text text not null default '',
  filters jsonb not null,
  created_by text references profiles (id),
  created_at timestamptz not null default now()
);

create table leads (
  id text primary key,
  workspace_id text not null references workspaces (id),
  person_id text not null references people (id),
  company_id text not null references companies (id),
  status text not null default 'new' check (status in ('new', 'contacted', 'replied', 'meeting', 'won', 'lost')),
  owner_id text references profiles (id),
  source text not null default 'catalog',
  score integer,
  score_explanation text not null default '',
  score_mode text,
  score_signals jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (workspace_id, person_id)
);

create index leads_workspace_status_idx on leads (workspace_id, status);
create index leads_owner_idx on leads (workspace_id, owner_id);

create table notes (
  id text primary key,
  workspace_id text not null references workspaces (id),
  lead_id text not null references leads (id) on delete cascade,
  author_id text references profiles (id),
  body text not null,
  created_at timestamptz not null default now()
);

create table tasks (
  id text primary key,
  workspace_id text not null references workspaces (id),
  lead_id text references leads (id) on delete cascade,
  assignee_id text references profiles (id),
  title text not null,
  due_on date,
  status text not null default 'open' check (status in ('open', 'done')),
  created_by text references profiles (id),
  created_at timestamptz not null default now(),
  completed_at timestamptz
);

create index tasks_workspace_idx on tasks (workspace_id, status);

create table activities (
  id text primary key,
  workspace_id text not null references workspaces (id),
  lead_id text references leads (id) on delete cascade,
  actor_id text references profiles (id),
  kind text not null,
  summary text not null,
  created_at timestamptz not null default now()
);

create index activities_workspace_created_idx on activities (workspace_id, created_at);

create table drafts (
  id text primary key,
  workspace_id text not null references workspaces (id),
  lead_id text not null references leads (id) on delete cascade,
  author_id text references profiles (id),
  subject text not null,
  body text not null,
  language text not null,
  mode text not null,
  angle text not null default '',
  created_at timestamptz not null default now()
);

insert into companies (id, name, industry, city, state, unit_count, brand, description, keywords, is_sample, source) values
('co-mesa-verde', $$Mesa Verde Restaurant Group$$, $$快餐$$, $$Phoenix$$, $$AZ$$, 36, $$Taco Bell$$, $$虚构示例。设定为在亚利桑那州凤凰城经营 Taco Bell 的多店加盟公司，约 36 家门店。公司、联系人和联系方式都是虚构的，品牌名只用来说明示例画像。$$, $$franchise,multi-unit,加盟,taco bell$$, true, $$catalog$$),
('co-bluecedar', $$Bluecedar Hospitality$$, $$快餐$$, $$Irvine$$, $$CA$$, 54, $$McDonald's$$, $$虚构示例。设定为在加利福尼亚州尔湾经营 McDonald's 的多店加盟公司，约 54 家门店。公司、联系人和联系方式都是虚构的，品牌名只用来说明示例画像。$$, $$franchise,multi-unit,加盟,mcdonald$$, true, $$catalog$$),
('co-palm-circuit', $$Palm Circuit Foods$$, $$咖啡$$, $$Tampa$$, $$FL$$, 41, $$Dunkin'$$, $$虚构示例。设定为在佛罗里达州坦帕经营 Dunkin 的多店加盟公司，约 41 家门店。公司、联系人和联系方式都是虚构的，品牌名只用来说明示例画像。$$, $$franchise,multi-unit,加盟,dunkin,咖啡$$, true, $$catalog$$),
('co-lakebound', $$Lakebound Pizza Partners$$, $$披萨$$, $$Chicago$$, $$IL$$, 22, $$Pizza Hut$$, $$虚构示例。设定为在伊利诺伊州芝加哥经营 Pizza Hut 的加盟公司，约 22 家门店。公司、联系人和联系方式都是虚构的，品牌名只用来说明示例画像。$$, $$franchise,multi-unit,加盟,pizza$$, true, $$catalog$$),
('co-redbird', $$Redbird Wing Co.$$, $$炸鸡$$, $$Atlanta$$, $$GA$$, 17, $$Wingstop$$, $$虚构示例。设定为在佐治亚州亚特兰大经营 Wingstop 的多店运营商，约 17 家门店。公司、联系人和联系方式都是虚构的，品牌名只用来说明示例画像。$$, $$franchise,multi-unit,加盟,wingstop$$, true, $$catalog$$),
('co-sable', $$Sable Arch Restaurants$$, $$快餐$$, $$Austin$$, $$TX$$, 29, $$Wendy's$$, $$虚构示例。设定为在德克萨斯州奥斯汀经营 Wendy's 的加盟公司，约 29 家门店。公司、联系人和联系方式都是虚构的，品牌名只用来说明示例画像。$$, $$franchise,multi-unit,加盟,wendy,汉堡$$, true, $$catalog$$),
('co-copper', $$Copper Kettle Cafe Group$$, $$咖啡$$, $$Denver$$, $$CO$$, 14, $$Scooter's Coffee$$, $$虚构示例。设定为在科罗拉多州丹佛经营 Scooter's Coffee 的加盟公司，约 14 家门店。公司、联系人和联系方式都是虚构的，品牌名只用来说明示例画像。$$, $$franchise,multi-unit,加盟,coffee$$, true, $$catalog$$),
('co-harborlane', $$Harborlane Subs$$, $$三明治$$, $$Seattle$$, $$WA$$, 11, $$Jersey Mike's$$, $$虚构示例。设定为在华盛顿州西雅图经营 Jersey Mike's 的加盟公司，约 11 家门店。公司、联系人和联系方式都是虚构的，品牌名只用来说明示例画像。$$, $$franchise,multi-unit,加盟,sandwich$$, true, $$catalog$$),
('co-sunridge', $$Sunridge Chicken$$, $$炸鸡$$, $$Las Vegas$$, $$NV$$, 19, $$Popeyes$$, $$虚构示例。设定为在内华达州拉斯维加斯经营 Popeyes 的加盟公司，约 19 家门店。公司、联系人和联系方式都是虚构的，品牌名只用来说明示例画像。$$, $$franchise,multi-unit,加盟,popeyes$$, true, $$catalog$$),
('co-northwharf', $$Northwharf Burger$$, $$快餐$$, $$San Diego$$, $$CA$$, 33, $$Burger King$$, $$虚构示例。设定为在加利福尼亚州圣地亚哥经营 Burger King 的加盟公司，约 33 家门店。公司、联系人和联系方式都是虚构的，品牌名只用来说明示例画像。$$, $$franchise,multi-unit,加盟,burger,汉堡$$, true, $$catalog$$),
('co-maple', $$Maple Street Breakfast$$, $$早餐$$, $$Columbus$$, $$OH$$, 8, $$IHOP$$, $$虚构示例。设定为在俄亥俄州哥伦布经营 IHOP 的加盟公司，约 8 家门店。公司、联系人和联系方式都是虚构的，品牌名只用来说明示例画像。$$, $$franchise,multi-unit,加盟,breakfast$$, true, $$catalog$$),
('co-cinder', $$Cinder and Rye Holdings$$, $$休闲快餐$$, $$Dallas$$, $$TX$$, 15, $$Chili's$$, $$虚构示例。设定为在德克萨斯州达拉斯经营 Chili's 的多店公司，约 15 家门店。公司、联系人和联系方式都是虚构的，品牌名只用来说明示例画像。$$, $$franchise,multi-unit,加盟,chili$$, true, $$catalog$$),
('co-lantern', $$Lantern Inn Hotels$$, $$酒店$$, $$Orlando$$, $$FL$$, 6, $$$$, $$虚构示例。设定为佛罗里达州奥兰多的酒店集团，用来演示低匹配。公司、联系人和联系方式都是虚构的。$$, $$hotel,lodging$$, true, $$catalog$$),
('co-beacon', $$Single Beacon Diner$$, $$独立餐厅$$, $$Albany$$, $$NY$$, 1, $$$$, $$虚构示例。设定为纽约州奥尔巴尼的单店独立餐馆，用来演示门店数不够的情况。公司、联系人和联系方式都是虚构的。$$, $$independent,single-unit$$, true, $$catalog$$),
('co-southport', $$Southport Kitchen Supply$$, $$餐饮设备$$, $$Houston$$, $$TX$$, null, $$$$, $$虚构示例。设定为德克萨斯州休斯顿的厨房设备贸易公司，不是餐厅运营商。公司、联系人和联系方式都是虚构的。$$, $$equipment,supply,设备$$, true, $$catalog$$),
('co-goldfinch', $$Gold Finch Tacos$$, $$墨西哥餐$$, $$Sacramento$$, $$CA$$, 9, $$Qdoba$$, $$虚构示例。设定为在加利福尼亚州萨克拉门托经营 Qdoba 的加盟公司，约 9 家门店。公司、联系人和联系方式都是虚构的，品牌名只用来说明示例画像。$$, $$franchise,multi-unit,加盟,qdoba$$, true, $$catalog$$),
('co-brightloop', $$Brightloop Smoothie$$, $$休闲快餐$$, $$Charlotte$$, $$NC$$, 13, $$Tropical Smoothie Cafe$$, $$虚构示例。设定为在北卡罗来纳州夏洛特经营 Tropical Smoothie 的加盟公司，约 13 家门店。公司、联系人和联系方式都是虚构的，品牌名只用来说明示例画像。$$, $$franchise,multi-unit,加盟,smoothie$$, true, $$catalog$$),
('co-ironwood', $$Ironwood Roast Beef$$, $$快餐$$, $$Minneapolis$$, $$MN$$, 24, $$Arby's$$, $$虚构示例。设定为在明尼苏达州明尼阿波利斯经营 Arby's 的加盟公司，约 24 家门店。公司、联系人和联系方式都是虚构的，品牌名只用来说明示例画像。$$, $$franchise,multi-unit,加盟,arbys$$, true, $$catalog$$),
('co-kindling', $$Kindling Subs of Georgia$$, $$三明治$$, $$Savannah$$, $$GA$$, 7, $$Firehouse Subs$$, $$虚构示例。设定为在佐治亚州萨凡纳经营 Firehouse Subs 的加盟公司，约 7 家门店。公司、联系人和联系方式都是虚构的，品牌名只用来说明示例画像。$$, $$franchise,multi-unit,加盟,firehouse$$, true, $$catalog$$),
('co-westwind', $$Westwind Pizza Routes$$, $$披萨$$, $$Boise$$, $$ID$$, 46, $$Domino's$$, $$虚构示例。设定为在爱达荷州博伊西经营 Domino's 的加盟公司，约 46 家门店。公司、联系人和联系方式都是虚构的，品牌名只用来说明示例画像。$$, $$franchise,multi-unit,加盟,domino,pizza$$, true, $$catalog$$);

insert into people (id, company_id, name, title, email, phone, is_sample) values
('pe-jordan-hale', 'co-mesa-verde', $$Jordan Hale$$, $$Owner$$, $$sample.jordan.hale@example.com$$, $$555-010-1001$$, true),
('pe-priya-shah', 'co-mesa-verde', $$Priya Shah$$, $$VP Operations$$, $$sample.priya.shah@example.com$$, $$555-010-1002$$, true),
('pe-elena-vasquez', 'co-bluecedar', $$Elena Vasquez$$, $$President$$, $$sample.elena.vasquez@example.com$$, $$555-010-1003$$, true),
('pe-chris-dalton', 'co-bluecedar', $$Chris Dalton$$, $$Director of Development$$, $$sample.chris.dalton@example.com$$, $$555-010-1004$$, true),
('pe-andre-williams', 'co-palm-circuit', $$Andre Williams$$, $$Franchisee$$, $$sample.andre.williams@example.com$$, $$555-010-1005$$, true),
('pe-megan-cho', 'co-lakebound', $$Megan Cho$$, $$CEO$$, $$sample.megan.cho@example.com$$, $$555-010-1006$$, true),
('pe-marcus-ellison', 'co-redbird', $$Marcus Ellison$$, $$Multi-Unit Operator$$, $$sample.marcus.ellison@example.com$$, $$555-010-1007$$, true),
('pe-hannah-brooks', 'co-sable', $$Hannah Brooks$$, $$Owner$$, $$sample.hannah.brooks@example.com$$, $$555-010-1008$$, true),
('pe-owen-briggs', 'co-copper', $$Owen Briggs$$, $$Franchisee$$, $$sample.owen.briggs@example.com$$, $$555-010-1009$$, true),
('pe-natalie-okonkwo', 'co-harborlane', $$Natalie Okonkwo$$, $$President$$, $$sample.natalie.okonkwo@example.com$$, $$555-010-1010$$, true),
('pe-diego-morales', 'co-sunridge', $$Diego Morales$$, $$Owner$$, $$sample.diego.morales@example.com$$, $$555-010-1011$$, true),
('pe-claire-nguyen', 'co-northwharf', $$Claire Nguyen$$, $$CEO$$, $$sample.claire.nguyen@example.com$$, $$555-010-1012$$, true),
('pe-ben-adler', 'co-northwharf', $$Ben Adler$$, $$VP Operations$$, $$sample.ben.adler@example.com$$, $$555-010-1013$$, true),
('pe-ruth-keller', 'co-maple', $$Ruth Keller$$, $$Franchisee$$, $$sample.ruth.keller@example.com$$, $$555-010-1014$$, true),
('pe-samuel-ortiz', 'co-cinder', $$Samuel Ortiz$$, $$Director of Operations$$, $$sample.samuel.ortiz@example.com$$, $$555-010-1015$$, true),
('pe-patrice-holm', 'co-lantern', $$Patrice Holm$$, $$Owner$$, $$sample.patrice.holm@example.com$$, $$555-010-1016$$, true),
('pe-eli-fraser', 'co-beacon', $$Eli Fraser$$, $$Owner$$, $$sample.eli.fraser@example.com$$, $$555-010-1017$$, true),
('pe-gavin-holt', 'co-southport', $$Gavin Holt$$, $$Purchasing Manager$$, $$sample.gavin.holt@example.com$$, $$555-010-1018$$, true),
('pe-alicia-romero', 'co-goldfinch', $$Alicia Romero$$, $$Multi-Unit Franchisee$$, $$sample.alicia.romero@example.com$$, $$555-010-1019$$, true),
('pe-tessa-blake', 'co-brightloop', $$Tessa Blake$$, $$Owner$$, $$sample.tessa.blake@example.com$$, $$555-010-1020$$, true),
('pe-cole-erickson', 'co-ironwood', $$Cole Erickson$$, $$President$$, $$sample.cole.erickson@example.com$$, $$555-010-1021$$, true),
('pe-imani-brooks', 'co-kindling', $$Imani Brooks$$, $$Franchisee$$, $$sample.imani.brooks@example.com$$, $$555-010-1022$$, true),
('pe-peter-lang', 'co-westwind', $$Peter Lang$$, $$CEO$$, $$sample.peter.lang@example.com$$, $$555-010-1023$$, true),
('pe-sofia-reyes', 'co-westwind', $$Sofia Reyes$$, $$VP Operations$$, $$sample.sofia.reyes@example.com$$, $$555-010-1024$$, true);
