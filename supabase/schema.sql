-- ===== אלבום זיכרון לדורות : מבנה מסד הנתונים (PostgreSQL / Supabase) =====
-- קובץ זה מאפשר להקים את המערכת מחדש בכל שרת Supabase חדש (הרצה אחת בעורך ה-SQL).

create table if not exists public.mem_members (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null, email text, relation text,
  role text not null default 'family' check (role in ('owner','admin','family')),
  status text not null default 'pending' check (status in ('pending','approved','blocked')),
  can_edit_all boolean not null default false,
  created_at timestamptz not null default now(),
  approved_at timestamptz, approved_by uuid
);
create table if not exists public.mem_invites (
  id uuid primary key default gen_random_uuid(),
  token text unique not null default encode(gen_random_bytes(18),'hex'),
  label text,
  role text not null default 'family' check (role in ('owner','admin','family')),
  created_by uuid, created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '30 days',
  used_by uuid, used_at timestamptz,
  revoked boolean not null default false
);
create table if not exists public.mem_settings (
  id int primary key default 1 check (id = 1),
  full_name text, hebrew_name text, subtitle text,
  birth_date date, birth_hebrew text, death_date date, death_hebrew text,
  died_after_sunset boolean not null default false,
  burial_date date,
  yahrzeit_basis text not null default 'death' check (yahrzeit_basis in ('death','burial')),
  adar_custom text not null default 'adar1' check (adar_custom in ('adar1','adar2','both')),
  missing30 text not null default 'next1' check (missing30 in ('next1','day29')),
  portrait_path text,
  inscription text not null default 'תהא נשמתה צרורה בצרור החיים',
  music_path text, music_title text, site_url text,
  updated_at timestamptz not null default now()
);
insert into public.mem_settings (id) values (1) on conflict (id) do nothing;
create table if not exists public.mem_admin_settings (
  id int primary key default 1 check (id = 1),
  domain_name text, domain_renewal date, hosting_notes text, hosting_renewal date,
  last_backup_check date, notes text,
  updated_at timestamptz not null default now()
);
insert into public.mem_admin_settings (id) values (1) on conflict (id) do nothing;
create table if not exists public.mem_albums (
  id uuid primary key default gen_random_uuid(),
  title text not null, category text, description text, cover_media_id uuid,
  is_public boolean not null default false, sort int not null default 0,
  created_by uuid default auth.uid(), created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(), deleted_at timestamptz, deleted_by uuid
);
create table if not exists public.mem_media (
  id uuid primary key default gen_random_uuid(),
  album_id uuid references public.mem_albums(id) on delete set null,
  section text check (section in ('gallery','letters','videos','recordings','eulogy','life')),
  kind text not null check (kind in ('photo','video','audio','document')),
  path_original text not null, path_display text, path_thumb text,
  mime text, size_bytes bigint, width int, height int,
  title text, caption text, taken_on date, taken_on_text text, people text, story text,
  is_public boolean not null default false, sort int not null default 0,
  created_by uuid default auth.uid(), created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(), deleted_at timestamptz, deleted_by uuid
);
create index if not exists mem_media_album_idx on public.mem_media(album_id);
create index if not exists mem_media_orig_idx on public.mem_media(path_original);
create index if not exists mem_media_disp_idx on public.mem_media(path_display);
create index if not exists mem_media_thumb_idx on public.mem_media(path_thumb);
create table if not exists public.mem_stories (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('life_story','memory','eulogy','value','letter')),
  title text, body text, author_name text, story_date text,
  is_public boolean not null default false, sort int not null default 0,
  created_by uuid default auth.uid(), created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(), deleted_at timestamptz, deleted_by uuid
);
create table if not exists public.mem_timeline (
  id uuid primary key default gen_random_uuid(),
  year int, date_text text, title text not null, body text,
  media_id uuid references public.mem_media(id) on delete set null,
  is_public boolean not null default true, sort int not null default 0,
  created_by uuid default auth.uid(), created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(), deleted_at timestamptz, deleted_by uuid
);
create table if not exists public.mem_tree (
  id uuid primary key default gen_random_uuid(),
  parent_id uuid references public.mem_tree(id) on delete set null,
  full_name text not null, relation text, spouse text, born text, notes text,
  is_root boolean not null default false,
  is_public boolean not null default true, sort int not null default 0,
  created_by uuid default auth.uid(), created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(), deleted_at timestamptz, deleted_by uuid
);
create table if not exists public.mem_audit (
  id bigserial primary key, at timestamptz not null default now(),
  actor uuid, actor_name text, action text not null, table_name text, row_id text,
  old_row jsonb, new_row jsonb
);
create index if not exists mem_audit_at_idx on public.mem_audit(at desc);

-- ===== פונקציות הרשאה =====
create or replace function public.mem_my_role() returns text
language sql stable security definer set search_path = public as $$
  select role from public.mem_members where user_id = auth.uid() and status = 'approved'
$$;
create or replace function public.mem_is_family() returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from public.mem_members where user_id = auth.uid() and status = 'approved')
$$;
create or replace function public.mem_aal2() returns boolean
language sql stable set search_path = public as $$ select coalesce(auth.jwt()->>'aal','') = 'aal2' $$;
create or replace function public.mem_is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from public.mem_members where user_id = auth.uid() and status='approved' and role in ('owner','admin'))
     and coalesce(auth.jwt()->>'aal','') = 'aal2'
$$;
create or replace function public.mem_can_edit_all() returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from public.mem_members where user_id = auth.uid() and status='approved' and can_edit_all)
$$;
create or replace function public.mem_album_public(a uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select a is null or exists(select 1 from public.mem_albums where id = a and is_public and deleted_at is null)
$$;
create or replace function public.mem_object_public(p text) returns boolean
language sql stable security definer set search_path = public as $$
  select p like 'site/%' or exists(
    select 1 from public.mem_media m
    where (m.path_original = p or m.path_display = p or m.path_thumb = p)
      and m.is_public and m.deleted_at is null and public.mem_album_public(m.album_id))
$$;

-- ===== טריגרים: שמירת יוצר, מחיקה רכה, יומן פעולות =====
create or replace function public.mem_guard_row() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    new.created_by := coalesce(auth.uid(), new.created_by);
    new.deleted_at := null; new.deleted_by := null;
    return new;
  end if;
  new.created_by := old.created_by;
  new.created_at := old.created_at;
  new.updated_at := now();
  if new.deleted_at is not null and old.deleted_at is null then
    new.deleted_by := auth.uid();
  end if;
  if old.deleted_at is not null and new.deleted_at is null and auth.uid() is not null and not public.mem_is_admin() then
    raise exception 'רק מנהל יכול לשחזר תוכן שנמחק';
  end if;
  return new;
end $$;

create or replace function public.mem_audit_row() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_name text; v_action text; o jsonb; n jsonb;
begin
  o := case when tg_op <> 'INSERT' then to_jsonb(old) end;
  n := case when tg_op <> 'DELETE' then to_jsonb(new) end;
  select display_name into v_name from public.mem_members where user_id = auth.uid();
  v_action := lower(tg_op);
  if tg_op = 'UPDATE' then
    if (o->>'deleted_at') is null and (n->>'deleted_at') is not null then v_action := 'soft_delete';
    elsif (o->>'deleted_at') is not null and (n->>'deleted_at') is null then v_action := 'restore';
    end if;
  end if;
  insert into public.mem_audit(actor, actor_name, action, table_name, row_id, old_row, new_row)
  values (auth.uid(), v_name, v_action, tg_table_name,
          coalesce(n->>'id', o->>'id', n->>'user_id', o->>'user_id'), o, n);
  return coalesce(new, old);
end $$;

do $$
declare t text;
begin
  foreach t in array array['mem_albums','mem_media','mem_stories','mem_timeline','mem_tree'] loop
    execute format('create trigger %1$s_guard before insert or update on public.%1$s for each row execute function public.mem_guard_row()', t);
  end loop;
  foreach t in array array['mem_albums','mem_media','mem_stories','mem_timeline','mem_tree','mem_settings','mem_members','mem_invites','mem_admin_settings'] loop
    execute format('create trigger %1$s_audit after insert or update or delete on public.%1$s for each row execute function public.mem_audit_row()', t);
  end loop;
end $$;

create or replace function public.mem_members_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if coalesce(current_setting('mem.transfer', true), '') = '1' then return new; end if;
  if auth.uid() is not null then
    if (old.role = 'owner') <> (new.role = 'owner') then
      raise exception 'שינוי מנהל ראשי מתבצע רק דרך "העברת בעלות"';
    end if;
    new.user_id := old.user_id;
    if new.status = 'approved' and old.status <> 'approved' then
      new.approved_at := now(); new.approved_by := auth.uid();
    end if;
  end if;
  return new;
end $$;
create trigger mem_members_guard before update on public.mem_members for each row execute function public.mem_members_guard();

-- ===== RLS – הרשאות בצד השרת =====
alter table public.mem_members enable row level security;
alter table public.mem_invites enable row level security;
alter table public.mem_settings enable row level security;
alter table public.mem_admin_settings enable row level security;
alter table public.mem_albums enable row level security;
alter table public.mem_media enable row level security;
alter table public.mem_stories enable row level security;
alter table public.mem_timeline enable row level security;
alter table public.mem_tree enable row level security;
alter table public.mem_audit enable row level security;

create policy mem_settings_sel on public.mem_settings for select using (true);
create policy mem_settings_upd on public.mem_settings for update using (public.mem_is_admin()) with check (public.mem_is_admin());
create policy mem_admin_settings_all on public.mem_admin_settings for all using (public.mem_is_admin()) with check (public.mem_is_admin());
create policy mem_members_sel on public.mem_members for select using (user_id = auth.uid() or public.mem_is_family());
create policy mem_members_upd on public.mem_members for update using (public.mem_is_admin()) with check (public.mem_is_admin());
create policy mem_members_del on public.mem_members for delete using (public.mem_is_admin() and role <> 'owner');
create policy mem_invites_all on public.mem_invites for all using (public.mem_is_admin()) with check (public.mem_is_admin());
create policy mem_audit_sel on public.mem_audit for select using (public.mem_is_admin());

create policy mem_albums_sel on public.mem_albums for select using (
  (deleted_at is null and (is_public or public.mem_is_family())) or (deleted_by = auth.uid() and public.mem_is_family()) or public.mem_is_admin());
create policy mem_media_sel on public.mem_media for select using (
  (deleted_at is null and ((is_public and public.mem_album_public(album_id)) or public.mem_is_family())) or (deleted_by = auth.uid() and public.mem_is_family()) or public.mem_is_admin());
create policy mem_stories_sel on public.mem_stories for select using (
  (deleted_at is null and (is_public or public.mem_is_family())) or (deleted_by = auth.uid() and public.mem_is_family()) or public.mem_is_admin());
create policy mem_timeline_sel on public.mem_timeline for select using (
  (deleted_at is null and (is_public or public.mem_is_family())) or (deleted_by = auth.uid() and public.mem_is_family()) or public.mem_is_admin());
create policy mem_tree_sel on public.mem_tree for select using (
  (deleted_at is null and (is_public or public.mem_is_family())) or (deleted_by = auth.uid() and public.mem_is_family()) or public.mem_is_admin());

do $$
declare t text;
begin
  foreach t in array array['mem_albums','mem_media','mem_stories','mem_timeline','mem_tree'] loop
    execute format('create policy %1$s_ins on public.%1$s for insert with check (public.mem_is_family())', t);
    execute format('create policy %1$s_upd on public.%1$s for update using (public.mem_is_admin() or (public.mem_is_family() and deleted_at is null and (created_by = auth.uid() or public.mem_can_edit_all()))) with check (public.mem_is_admin() or public.mem_is_family())', t);
    execute format('create policy %1$s_del on public.%1$s for delete using (public.mem_is_admin())', t);
  end loop;
end $$;

-- ===== פעולות =====
create or replace function public.mem_check_invite(p_token text) returns jsonb
language sql stable security definer set search_path = public as $$
  select case when i.id is null then jsonb_build_object('ok', false)
    else jsonb_build_object('ok', not i.revoked and i.used_at is null and i.expires_at > now(), 'role', i.role, 'label', i.label) end
  from (select 1) x left join public.mem_invites i on i.token = p_token
$$;

create or replace function public.mem_redeem_invite(p_token text, p_name text, p_relation text default null)
returns text language plpgsql security definer set search_path = public as $$
declare inv public.mem_invites; v_status text; v_email text;
begin
  if auth.uid() is null then raise exception 'יש להתחבר תחילה'; end if;
  select * into inv from public.mem_invites where token = p_token for update;
  if not found or inv.revoked or inv.used_at is not null or inv.expires_at < now() then
    raise exception 'קישור ההזמנה אינו בתוקף';
  end if;
  if inv.role = 'owner' and exists(select 1 from public.mem_members where role='owner') then
    raise exception 'כבר קיים מנהל ראשי';
  end if;
  if exists(select 1 from public.mem_members where user_id = auth.uid()) then
    raise exception 'כבר הצטרפת לאלבום';
  end if;
  select email into v_email from auth.users where id = auth.uid();
  v_status := case when inv.role = 'owner' then 'approved' else 'pending' end;
  insert into public.mem_members(user_id, display_name, email, relation, role, status, approved_at)
  values (auth.uid(), coalesce(nullif(trim(p_name),''), v_email), v_email, p_relation, inv.role, v_status,
          case when v_status='approved' then now() end);
  update public.mem_invites set used_by = auth.uid(), used_at = now() where id = inv.id;
  return v_status;
end $$;

create or replace function public.mem_transfer_owner(p_user uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not (public.mem_my_role() = 'owner' and public.mem_aal2()) then
    raise exception 'רק המנהל הראשי (עם אימות דו שלבי) יכול להעביר בעלות';
  end if;
  if p_user = auth.uid() then raise exception 'לא ניתן להעביר לעצמך'; end if;
  if not exists(select 1 from public.mem_members where user_id = p_user and status='approved') then
    raise exception 'המשתמש אינו חבר מאושר';
  end if;
  perform set_config('mem.transfer','1', true);
  update public.mem_members set role = 'admin' where user_id = auth.uid();
  update public.mem_members set role = 'owner' where user_id = p_user;
  perform set_config('mem.transfer','0', true);
end $$;

create or replace function public.mem_export_all() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.mem_is_admin() then raise exception 'מנהל בלבד'; end if;
  return jsonb_build_object(
    'exported_at', now(),
    'settings', (select to_jsonb(s) from public.mem_settings s where id=1),
    'albums', coalesce((select jsonb_agg(to_jsonb(a) order by sort, created_at) from public.mem_albums a where deleted_at is null), '[]'::jsonb),
    'media', coalesce((select jsonb_agg(to_jsonb(m) order by sort, created_at) from public.mem_media m where deleted_at is null), '[]'::jsonb),
    'stories', coalesce((select jsonb_agg(to_jsonb(x) order by sort, created_at) from public.mem_stories x where deleted_at is null), '[]'::jsonb),
    'timeline', coalesce((select jsonb_agg(to_jsonb(x) order by year nulls last, sort) from public.mem_timeline x where deleted_at is null), '[]'::jsonb),
    'tree', coalesce((select jsonb_agg(to_jsonb(x) order by sort, created_at) from public.mem_tree x where deleted_at is null), '[]'::jsonb),
    'members', coalesce((select jsonb_agg(jsonb_build_object('display_name',display_name,'relation',relation,'role',role)) from public.mem_members where status='approved'), '[]'::jsonb)
  );
end $$;

revoke execute on function public.mem_redeem_invite(text, text, text) from public, anon;
revoke execute on function public.mem_transfer_owner(uuid) from public, anon;
revoke execute on function public.mem_export_all() from public, anon;
grant execute on function public.mem_check_invite(text) to anon, authenticated;
grant execute on function public.mem_redeem_invite(text, text, text) to authenticated;
grant execute on function public.mem_transfer_owner(uuid) to authenticated;
grant execute on function public.mem_export_all() to authenticated;
revoke execute on function public.mem_guard_row() from public, anon, authenticated;
revoke execute on function public.mem_audit_row() from public, anon, authenticated;
revoke execute on function public.mem_members_guard() from public, anon, authenticated;
revoke execute on function public.mem_my_role() from public, anon;
grant execute on function public.mem_my_role() to authenticated;
revoke execute on function public.mem_can_edit_all() from public, anon;
grant execute on function public.mem_can_edit_all() to authenticated;

-- ===== אחסון קבצים =====
insert into storage.buckets (id, name, public, file_size_limit)
values ('mem-media','mem-media', false, 209715200)
on conflict (id) do nothing;

create policy mem_obj_select on storage.objects for select
  using (bucket_id = 'mem-media' and (public.mem_is_family() or public.mem_object_public(name)));
create policy mem_obj_insert on storage.objects for insert
  with check (bucket_id = 'mem-media' and public.mem_is_family() and (name not like 'site/%' or public.mem_is_admin()));
create policy mem_obj_update on storage.objects for update
  using (bucket_id = 'mem-media' and public.mem_is_admin());
create policy mem_obj_delete on storage.objects for delete
  using (bucket_id = 'mem-media' and public.mem_is_admin());
