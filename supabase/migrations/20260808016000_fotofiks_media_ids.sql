alter table public.trip_follow_media add column fotofiks_id text
  check (fotofiks_id ~ '^[0-9a-f]{32}$'),
  add unique (trip_id, trip_date, fotofiks_id);
grant update (fotofiks_id) on public.trip_follow_media to authenticated;

create or replace function public.replace_trip_album(
  target_trip uuid, target_date date, album_name text, items jsonb, expected_files text[]
) returns text[] language plpgsql security invoker set search_path = '' as $$
declare
  old_files text[];
  entry record;
begin
  -- Serialize replacements for this day and reject matches computed from a stale snapshot.
  insert into public.trip_follow_days (trip_id, trip_date, album_title)
    values (target_trip, target_date, album_name)
    on conflict (trip_id, trip_date) do update set album_title = album_name, album_published = false;
  select coalesce(array_agg(object_name order by position), '{}') into old_files
    from public.trip_follow_media where trip_id = target_trip and trip_date = target_date;
  if old_files is distinct from expected_files then
    raise exception 'Album changed during upload';
  end if;

  -- Reserve positive positions for the incoming order. Retain matched IDs and their comments.
  update public.trip_follow_media set position = -position
    where trip_id = target_trip and trip_date = target_date;
  for entry in select item, n from jsonb_array_elements(items) with ordinality as x(item,n) loop
    if entry.item->>'previousName' is not null then
      update public.trip_follow_media set
        position = entry.n, object_name = entry.item->>'objectName',
        fotofiks_id = entry.item->>'fotofiksId',
        content_hash = entry.item->>'contentHash', title = entry.item->>'title',
        caption = entry.item->>'caption', cover = (entry.item->>'cover')::boolean
      where trip_id = target_trip and trip_date = target_date and position < 0
        and object_name = entry.item->>'previousName'
        and (
          (fotofiks_id is not null and fotofiks_id = entry.item->>'fotofiksId')
          or (fotofiks_id is null and (content_hash is null or content_hash = entry.item->>'contentHash'))
        );
      if not found then raise exception 'Invalid album match'; end if;
    else
      insert into public.trip_follow_media
        (trip_id, trip_date, position, object_name, content_hash, fotofiks_id, title, caption, cover)
      values (target_trip, target_date, entry.n, entry.item->>'objectName',
        entry.item->>'contentHash', entry.item->>'fotofiksId', entry.item->>'title', entry.item->>'caption',
        (entry.item->>'cover')::boolean);
    end if;
  end loop;
  delete from public.trip_follow_media
    where trip_id = target_trip and trip_date = target_date and position < 0;
  return old_files;
end;
$$;
revoke all on function public.replace_trip_album(uuid,date,text,jsonb,text[]) from public, anon;
grant execute on function public.replace_trip_album(uuid,date,text,jsonb,text[]) to authenticated;
