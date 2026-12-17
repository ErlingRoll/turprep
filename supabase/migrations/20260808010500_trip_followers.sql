-- The planner's invitations and membership policies are deliberately unchanged.
create table public.trip_follow_passwords (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips on delete cascade,
  password text not null default left(replace(gen_random_uuid()::text, '-', ''), 12)
    check (password ~ '^[a-f0-9]{12}$'),
  created_at timestamptz not null default now(),
  unique (trip_id, password)
);

create table public.trip_follow_days (
  trip_id uuid not null references public.trips on delete cascade,
  trip_date date not null,
  published boolean not null default false,
  album_published boolean not null default false,
  album_title text,
  primary key (trip_id, trip_date),
  check (not album_published or (published and album_title is not null))
);

create table public.trip_follow_media (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null,
  trip_date date not null,
  position integer not null,
  object_name text unique not null,
  title text not null,
  caption text not null,
  cover boolean not null,
  foreign key (trip_id, trip_date) references public.trip_follow_days on delete cascade,
  unique (trip_id, trip_date, position),
  check (object_name ~ ('^' || trip_id::text || '/[0-9a-f-]{36}\.(jpg|png|mp4)$'))
);

create table public.trip_photo_comments (
  id uuid primary key default gen_random_uuid(),
  media_id uuid not null references public.trip_follow_media on delete cascade,
  username text not null check (char_length(btrim(username)) between 1 and 40),
  message text not null check (char_length(btrim(message)) between 1 and 1000),
  created_at timestamptz not null default now()
);
create index trip_photo_comments_media on public.trip_photo_comments (media_id, created_at);

alter table public.trip_follow_passwords enable row level security;
alter table public.trip_follow_days enable row level security;
alter table public.trip_follow_media enable row level security;
alter table public.trip_photo_comments enable row level security;

revoke all on public.trip_follow_passwords, public.trip_follow_days, public.trip_follow_media,
  public.trip_photo_comments from anon, authenticated;
grant select, delete, insert (trip_id) on public.trip_follow_passwords to authenticated;
grant select, insert, update on public.trip_follow_days to authenticated;
grant select, insert, delete on public.trip_follow_media to authenticated;

create policy "Owners manage follower passwords" on public.trip_follow_passwords
  for all to authenticated using (public.is_trip_owner(trip_id)) with check (public.is_trip_owner(trip_id));
create policy "Owners publish days in their trip" on public.trip_follow_days
  for all to authenticated using (public.is_trip_owner(trip_id))
  with check (public.is_trip_owner(trip_id) and exists (
    select 1 from public.trips t where t.id = trip_id and trip_date between t.start_date and t.end_date
  ));
create policy "Owners manage album items" on public.trip_follow_media
  for all to authenticated using (public.is_trip_owner(trip_id)) with check (public.is_trip_owner(trip_id));

insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
  values ('trip-albums', 'trip-albums', false, 52428800, array['image/jpeg','image/png','video/mp4']);

create policy "Owners upload album files" on storage.objects for insert to authenticated
  with check (bucket_id = 'trip-albums' and exists (
    select 1 from public.trips t where t.id::text = split_part(storage.objects.name, '/', 1) and public.is_trip_owner(t.id)
  ));
create policy "Owners read album files" on storage.objects for select to authenticated
  using (bucket_id = 'trip-albums' and owner_id = auth.uid()::text);
create policy "Owners remove album files" on storage.objects for delete to authenticated
  using (bucket_id = 'trip-albums' and owner_id = auth.uid()::text);

-- Object keys are independent random capabilities. Never include them in a feed.
create function public.published_album_object(object_key text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.trip_follow_media m
    join public.trip_follow_days d using (trip_id, trip_date)
    join public.trips t on t.id = m.trip_id
    where m.object_name = object_key and d.album_published and d.published
      and t.deleted_at is null and m.trip_date between t.start_date and t.end_date
      and exists (select 1 from public.trip_follow_passwords p where p.trip_id = t.id)
  );
$$;
revoke all on function public.published_album_object(text) from public, authenticated;
grant execute on function public.published_album_object(text) to anon;
create policy "Download published files by exact key only" on storage.objects for select to anon
  using (bucket_id = 'trip-albums' and storage.allow_only_operation('object.get_authenticated')
    and public.published_album_object(name));

-- Replace the album and its old comment threads atomically. The new album starts hidden.
create function public.replace_trip_album(target_trip uuid, target_date date, album_name text, items jsonb)
returns text[] language plpgsql security invoker set search_path = '' as $$
declare old_files text[];
begin
  insert into public.trip_follow_days (trip_id, trip_date, album_title)
    values (target_trip, target_date, album_name)
    on conflict (trip_id, trip_date) do update set album_title = album_name, album_published = false;
  with removed as (
    delete from public.trip_follow_media where trip_id = target_trip and trip_date = target_date
    returning object_name
  ) select coalesce(array_agg(object_name), '{}') into old_files from removed;
  insert into public.trip_follow_media(trip_id, trip_date, position, object_name, title, caption, cover)
    select target_trip, target_date, n, item->>'objectName', item->>'title', item->>'caption',
      (item->>'cover')::boolean
    from jsonb_array_elements(items) with ordinality as x(item,n);
  return old_files;
end;
$$;
revoke all on function public.replace_trip_album(uuid,date,text,jsonb) from public, anon;
grant execute on function public.replace_trip_album(uuid,date,text,jsonb) to authenticated;

-- Check the password and current publication on every read and comment. No membership is created.
create function public.follow_trip(target_trip uuid, pass text, media uuid default null,
  commenter text default null, body text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  trip public.trips;
  file_key text;
  result jsonb;
begin
  select t.* into trip from public.trips t join public.trip_follow_passwords p on p.trip_id = t.id
    where t.id = target_trip and t.deleted_at is null and p.password = pass;
  if not found then return null; end if;

  if media is not null then
    select m.object_name into file_key from public.trip_follow_media m
      join public.trip_follow_days d using (trip_id, trip_date)
      where m.id = media and m.trip_id = trip.id and d.published and d.album_published
        and m.trip_date between trip.start_date and trip.end_date;
    if not found then return null; end if;
    if body is null then return to_jsonb(file_key); end if;
    insert into public.trip_photo_comments(media_id, username, message)
      values (media, btrim(commenter), btrim(body))
      returning jsonb_build_object('id', id, 'username', username, 'message', message,
        'createdAt', created_at) into result;
    return result;
  end if;

  select jsonb_build_object('name', trip.name, 'days', coalesce(jsonb_agg(jsonb_build_object(
    'date', d.trip_date, 'title', td.title,
    'activities', coalesce((
      select jsonb_agg(jsonb_build_object('title', a.title, 'allDay', a.all_day,
        'startTime', to_char(a.start_time, 'HH24:MI'), 'endTime', to_char(a.end_time, 'HH24:MI'))
        order by a.sort_order, a.id)
      from public.activities a where a.trip_id = trip.id and a.trip_date = d.trip_date and not a.is_backup
    ), '[]'::jsonb),
    'albumTitle', case when d.album_published then d.album_title end,
    'media', coalesce((
      select jsonb_agg(jsonb_build_object('id', m.id, 'title', m.title, 'caption', m.caption,
        'cover', m.cover, 'kind', case when m.object_name like '%.mp4' then 'video' else 'photo' end,
        'comments', coalesce((
          select jsonb_agg(jsonb_build_object('id', c.id, 'username', c.username,
            'message', c.message, 'createdAt', c.created_at) order by c.created_at)
          from public.trip_photo_comments c where c.media_id = m.id
        ), '[]'::jsonb)) order by m.position)
      from public.trip_follow_media m where d.album_published and m.trip_id = trip.id and m.trip_date = d.trip_date
    ), '[]'::jsonb)
  ) order by d.trip_date), '[]'::jsonb)) into result
  from public.trip_follow_days d left join public.trip_days td using (trip_id, trip_date)
  where d.trip_id = trip.id and d.published and d.trip_date between trip.start_date and trip.end_date;
  return result;
end;
$$;
revoke all on function public.follow_trip(uuid,text,uuid,text,text) from public, authenticated;
grant execute on function public.follow_trip(uuid,text,uuid,text,text) to anon;
