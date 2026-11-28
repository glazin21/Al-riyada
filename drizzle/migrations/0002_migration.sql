
create or replace function public.can_edit_class_path(_name text)
returns boolean language plpgsql stable security definer set search_path = public as $$
declare v_id uuid;
begin
  begin
    v_id := split_part(_name, '/', 1)::uuid;
  exception when others then
    return false;
  end;
  return public.can_edit_class(v_id);
end $$;

create policy "site media public read" on storage.objects for select to anon, authenticated
  using (bucket_id = 'site-media');
create policy "site media staff upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'site-media' and public.is_staff()
    and lower(storage.extension(name)) in ('jpg','jpeg','png','webp'));
create policy "site media staff update" on storage.objects for update to authenticated
  using (bucket_id = 'site-media' and public.is_staff()) with check (bucket_id = 'site-media' and public.is_staff());
create policy "site media staff delete" on storage.objects for delete to authenticated
  using (bucket_id = 'site-media' and public.is_staff());

create policy "class files members read" on storage.objects for select to authenticated
  using (bucket_id = 'class-files' and public.is_approved());
create policy "class files teacher upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'class-files' and public.can_edit_class_path(name)
    and lower(storage.extension(name)) in ('pdf','jpg','jpeg','png','webp','doc','docx','ppt','pptx','xls','xlsx'));
create policy "class files teacher delete" on storage.objects for delete to authenticated
  using (bucket_id = 'class-files' and public.can_edit_class_path(name));

-- fix seeded post counts (after-insert trigger also counted seeded posts)
update public.forum_threads t set post_count = (select count(*) from public.forum_posts p where p.thread_id = t.id);
