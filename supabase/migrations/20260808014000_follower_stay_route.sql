-- Check the password and current publication on every read and comment. No membership is created.
create or replace function public.read_follow_trip(target_trip uuid, pass text, media uuid default null,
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
    -- A multi-night stay contributes one pin, only on its published arrival day.
    'stayLocation', (
      select jsonb_build_object('latitude', h.latitude, 'longitude', h.longitude,
        'name', coalesce(nullif(btrim(h.name), ''), nullif(btrim(h.place_name), '')))
      from public.housing_stays h
      where h.trip_id = trip.id and h.check_in = d.trip_date and not h.is_backup
        and h.latitude between -90 and 90 and h.longitude between -180 and 180
      order by h.id limit 1
    ),
    'activities', coalesce((
      select jsonb_agg(jsonb_build_object('title', a.title, 'allDay', a.all_day,
        -- Share only approximate stops from the same published, planned activities.
        'location', case when a.latitude between -90 and 90 and a.longitude between -180 and 180
          then jsonb_build_object('latitude', round(a.latitude::numeric, 2),
            'longitude', round(a.longitude::numeric, 2)) end,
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
  from (
    select trip.start_date + n as trip_date, visibility.album_title, visibility.album_published
    from generate_series(0, trip.end_date - trip.start_date) as days(n)
    left join public.trip_follow_days visibility
      on visibility.trip_id = trip.id and visibility.trip_date = trip.start_date + n
    where coalesce(visibility.published, true)
  ) d
  left join public.trip_days td on td.trip_id = trip.id and td.trip_date = d.trip_date;
  return result;
end;
$$;
revoke all on function public.read_follow_trip(uuid,text,uuid,text,text) from public, anon, authenticated;
