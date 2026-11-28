-- ===== Audit log keeps old and new values =====
alter table public.audit_logs add column if not exists old_value jsonb;
alter table public.audit_logs add column if not exists new_value jsonb;

create or replace function public.audit_row()
returns trigger language plpgsql security definer set search_path = public as $$
declare r jsonb; v_label text;
begin
  -- The website editor writes its own detailed entries.
  if coalesce(current_setting('app.site_editor', true), '') = '1' then return null; end if;
  r := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
  select trim(first_name || ' ' || last_name) into v_label from public.profiles where id = auth.uid();
  insert into public.audit_logs (actor_id, actor_label, action, entity, entity_id, summary, old_value, new_value)
  values (auth.uid(), coalesce(v_label, 'system'), lower(tg_op), tg_table_name,
          coalesce(r ->> 'id', r ->> 'slug', r ->> 'key', r ->> 'user_id', r ->> 'word'),
          left(coalesce(r ->> 'name_ar', r ->> 'title_ar', r ->> 'title', r ->> 'subject_ar', r ->> 'first_name_ar',
                        r ->> 'word', r ->> 'role', r ->> 'label', r ->> 'status', ''), 200),
          case when tg_op = 'INSERT' then null else to_jsonb(old) end,
          case when tg_op = 'DELETE' then null else to_jsonb(new) end);
  return null;
end $$;

-- ===== Version history for site-wide content =====
create table public.site_versions (
  id uuid primary key default gen_random_uuid(),
  entity text not null check (entity in ('setting','text','page','grade','forum_category')),
  entity_key text not null,
  value jsonb,
  created_at timestamptz not null default now(),
  created_by uuid,
  created_by_name text not null default ''
);
create index site_versions_lookup on public.site_versions (entity, entity_key, created_at desc);
grant select on public.site_versions to authenticated;
grant all on public.site_versions to service_role;
alter table public.site_versions enable row level security;
create policy "principal and developer read" on public.site_versions for select to authenticated using (public.is_admin());

-- ===== Seed new editable settings =====
insert into public.site_settings (key, value) values
  ('calendar', '{"week_days":[0,1,2,3,4],"year_start":"2026-09-14","year_end":"2027-06-10"}'::jsonb)
on conflict (key) do nothing;

-- ===== Fresh sign-in check (password or two-step code within the last 30 minutes) =====
create or replace function public.auth_is_recent()
returns boolean language plpgsql stable security definer set search_path = public as $$
declare v_amr jsonb := auth.jwt() -> 'amr'; v_ts bigint;
begin
  if v_amr is null or jsonb_typeof(v_amr) <> 'array' then return false; end if;
  select max((a ->> 'timestamp')::bigint) into v_ts
    from jsonb_array_elements(v_amr) a
    where jsonb_typeof(a) = 'object' and (a ->> 'timestamp') ~ '^[0-9]{1,12}$';
  return v_ts is not null and extract(epoch from now()) - v_ts <= 1800;
end $$;

create or replace function public.can_edit_site()
returns boolean language sql stable security definer set search_path = public as $$
  select public.my_tier() >= 4 and public.auth_is_recent()
$$;

-- ===== The only way to change site-wide content =====
create or replace function public.site_apply_edits(p_changes jsonb)
returns int language plpgsql security definer set search_path = public as $$
declare
  c jsonb; v_type text; v_key text; v_old jsonb; v_new jsonb; v_texts jsonb;
  v_uid uuid := auth.uid(); v_name text; v_id uuid; n int := 0;
begin
  if v_uid is null or public.my_tier() < 4 then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if not public.auth_is_recent() then
    raise exception 'reauth_required' using errcode = '42501';
  end if;
  if p_changes is null or jsonb_typeof(p_changes) <> 'array' or jsonb_array_length(p_changes) = 0
     or jsonb_array_length(p_changes) > 800 or octet_length(p_changes::text) > 2000000 then
    raise exception 'invalid_changes' using errcode = '22023';
  end if;

  select trim(first_name || ' ' || last_name) into v_name from public.profiles where id = v_uid;
  perform set_config('app.site_editor', '1', true);

  for c in select value from jsonb_array_elements(p_changes) loop
    if jsonb_typeof(c) <> 'object' then raise exception 'invalid_change' using errcode = '22023'; end if;
    v_type := c ->> 'type';
    v_key := c ->> 'key';
    v_old := null; v_new := null;
    if v_key is null or v_key !~ '^[A-Za-z0-9._-]{1,100}$' then raise exception 'invalid_key' using errcode = '22023'; end if;

    if v_type = 'setting' then
      if v_key not in ('general','social','nav','theme','home','calendar') then
        raise exception 'invalid_key' using errcode = '22023';
      end if;
      v_new := c -> 'value';
      if v_new is null or jsonb_typeof(v_new) <> (case when v_key = 'nav' then 'array' else 'object' end)
         or octet_length(v_new::text) > 200000 then
        raise exception 'invalid_value' using errcode = '22023';
      end if;
      select value into v_old from public.site_settings where key = v_key for update;
      insert into public.site_settings (key, value, updated_at) values (v_key, v_new, now())
        on conflict (key) do update set value = excluded.value, updated_at = now();

    elsif v_type = 'text' then
      if char_length(coalesce(c ->> 'ar', '')) > 20000 or char_length(coalesce(c ->> 'en', '')) > 20000 then
        raise exception 'too_long' using errcode = '22023';
      end if;
      select value into v_texts from public.site_settings where key = 'texts' for update;
      v_texts := coalesce(v_texts, '{}'::jsonb);
      v_old := v_texts -> v_key;
      if coalesce(c ->> 'ar', '') = '' and coalesce(c ->> 'en', '') = '' then
        v_texts := v_texts - v_key;
      else
        v_new := jsonb_build_object('ar', coalesce(c ->> 'ar', ''), 'en', coalesce(c ->> 'en', ''));
        v_texts := jsonb_set(v_texts, array[v_key], v_new, true);
      end if;
      insert into public.site_settings (key, value, updated_at) values ('texts', v_texts, now())
        on conflict (key) do update set value = excluded.value, updated_at = now();

    elsif v_type = 'page' then
      select jsonb_build_object('title_ar', title_ar, 'title_en', title_en, 'body_ar', body_ar, 'body_en', body_en)
        into v_old from public.pages where slug = v_key for update;
      if v_old is null then raise exception 'not_found' using errcode = 'P0002'; end if;
      v_new := jsonb_build_object(
        'title_ar', coalesce(c ->> 'title_ar', v_old ->> 'title_ar'),
        'title_en', coalesce(c ->> 'title_en', v_old ->> 'title_en'),
        'body_ar', coalesce(c ->> 'body_ar', v_old ->> 'body_ar'),
        'body_en', coalesce(c ->> 'body_en', v_old ->> 'body_en'));
      if char_length(v_new ->> 'title_ar') > 200 or char_length(v_new ->> 'title_en') > 200
         or char_length(v_new ->> 'body_ar') > 60000 or char_length(v_new ->> 'body_en') > 60000 then
        raise exception 'too_long' using errcode = '22023';
      end if;
      update public.pages set title_ar = v_new ->> 'title_ar', title_en = v_new ->> 'title_en',
        body_ar = v_new ->> 'body_ar', body_en = v_new ->> 'body_en' where slug = v_key;

    elsif v_type = 'grade' or v_type = 'forum_category' then
      v_id := public.safe_uuid(v_key);
      if v_id is null then raise exception 'invalid_key' using errcode = '22023'; end if;
      if v_type = 'grade' then
        select jsonb_build_object('name_ar', name_ar, 'name_en', name_en, 'description_ar', description_ar, 'description_en', description_en)
          into v_old from public.grades where id = v_id for update;
      else
        select jsonb_build_object('name_ar', name_ar, 'name_en', name_en, 'description_ar', description_ar, 'description_en', description_en)
          into v_old from public.forum_categories where id = v_id for update;
      end if;
      if v_old is null then raise exception 'not_found' using errcode = 'P0002'; end if;
      v_new := jsonb_build_object(
        'name_ar', coalesce(c ->> 'name_ar', v_old ->> 'name_ar'),
        'name_en', coalesce(c ->> 'name_en', v_old ->> 'name_en'),
        'description_ar', coalesce(c ->> 'description_ar', v_old ->> 'description_ar'),
        'description_en', coalesce(c ->> 'description_en', v_old ->> 'description_en'));
      if char_length(v_new ->> 'name_ar') not between 1 and 120 or char_length(v_new ->> 'name_en') > 120
         or char_length(v_new ->> 'description_ar') > 2000 or char_length(v_new ->> 'description_en') > 2000 then
        raise exception 'invalid_value' using errcode = '22023';
      end if;
      if v_type = 'grade' then
        update public.grades set name_ar = v_new ->> 'name_ar', name_en = v_new ->> 'name_en',
          description_ar = v_new ->> 'description_ar', description_en = v_new ->> 'description_en' where id = v_id;
      else
        update public.forum_categories set name_ar = v_new ->> 'name_ar', name_en = v_new ->> 'name_en',
          description_ar = v_new ->> 'description_ar', description_en = v_new ->> 'description_en' where id = v_id;
      end if;

    else
      raise exception 'invalid_type' using errcode = '22023';
    end if;

    if v_old is distinct from v_new then
      insert into public.site_versions (entity, entity_key, value, created_by, created_by_name)
        values (v_type, v_key, v_old, v_uid, coalesce(v_name, ''));
      insert into public.audit_logs (actor_id, actor_label, action, entity, entity_id, summary, old_value, new_value)
        values (v_uid, coalesce(v_name, ''), 'site_edit', v_type, v_key, 'Website editor', v_old, v_new);
      n := n + 1;
    end if;
  end loop;

  perform set_config('app.site_editor', '', true);
  return n;
end $$;

create or replace function public.site_restore_version(p_id uuid)
returns int language plpgsql security definer set search_path = public as $$
declare v public.site_versions%rowtype; ch jsonb;
begin
  if auth.uid() is null or public.my_tier() < 4 then raise exception 'forbidden' using errcode = '42501'; end if;
  select * into v from public.site_versions where id = p_id;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  if v.entity = 'setting' then
    if v.value is null then raise exception 'nothing_to_restore' using errcode = '22023'; end if;
    ch := jsonb_build_object('type', 'setting', 'key', v.entity_key, 'value', v.value);
  elsif v.entity = 'text' then
    ch := jsonb_build_object('type', 'text', 'key', v.entity_key,
      'ar', coalesce(v.value ->> 'ar', ''), 'en', coalesce(v.value ->> 'en', ''));
  else
    if v.value is null then raise exception 'nothing_to_restore' using errcode = '22023'; end if;
    ch := coalesce(v.value, '{}'::jsonb) || jsonb_build_object('type', v.entity, 'key', v.entity_key);
  end if;
  return public.site_apply_edits(jsonb_build_array(ch));
end $$;

revoke all on function public.site_apply_edits(jsonb) from public, anon;
revoke all on function public.site_restore_version(uuid) from public, anon;
revoke all on function public.can_edit_site() from public, anon;
revoke all on function public.auth_is_recent() from public, anon;
grant execute on function public.site_apply_edits(jsonb), public.site_restore_version(uuid), public.can_edit_site(), public.auth_is_recent() to authenticated;

-- ===== Remove direct writes: the editor action is the only way in =====
drop policy if exists "admin write" on public.site_settings;
drop policy if exists "admin write" on public.grades;
drop policy if exists "admin write" on public.forum_categories;
drop policy if exists "admin pages" on public.pages;