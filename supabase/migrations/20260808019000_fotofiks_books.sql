-- One optional presentation of the existing trip media. Only the owner
-- can attach it. No file paths, private storage URLs or comments are needed.
create table public.trip_fotofiks_books (
  trip_id uuid primary key references public.trips on delete cascade,
  layout jsonb not null check (
    (layout->>'format' = 'fotofiks-book-v1' and jsonb_typeof(layout->'items') = 'array'
    and jsonb_array_length(layout->'items') > 0) is true
  )
);
alter table public.trip_fotofiks_books enable row level security;
revoke all on public.trip_fotofiks_books from public, anon, authenticated;
grant select, insert, update, delete on public.trip_fotofiks_books to authenticated;
create policy "Trip owner manages the photo book" on public.trip_fotofiks_books
  for all to authenticated using (public.is_trip_owner(trip_id))
  with check (public.is_trip_owner(trip_id));

-- Resolve stable project IDs at read time. Withhold even the introduction
-- if a page is missing, ambiguous or no longer published. Return only the
-- ordinary follower-facing IDs, never local IDs or storage keys.
create function public.read_fotofiks_book(target_trip uuid, remembered_token uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  with book as (
    select b.layout, t.start_date, t.end_date
    from public.trip_fotofiks_books b
    join public.trips t on t.id = b.trip_id
    join public.trip_follow_passwords p on p.trip_id = b.trip_id
    where b.trip_id = target_trip and t.deleted_at is null and p.browser_token = remembered_token
  ), matched as (
    select page, ord, m.id, d.published and d.album_published
      and m.trip_date between b.start_date and b.end_date as visible
    from book b cross join lateral jsonb_array_elements(b.layout->'items') with ordinality as a(page, ord)
    join public.trip_follow_media m on m.trip_id = target_trip and m.fotofiks_id = page->>'id'
    join public.trip_follow_days d on d.trip_id = m.trip_id and d.trip_date = m.trip_date
  )
  select b.layout || jsonb_build_object(
    'items', jsonb_agg(page || jsonb_build_object('id', id) order by ord),
    'cover', max(id::text) filter (where page->>'id' = b.layout->>'cover')
  )
  from book b cross join matched
  group by b.layout
  having bool_and(visible) and count(*) = jsonb_array_length(b.layout->'items')
    and count(distinct ord) = count(*) and count(distinct id) = count(*);
$$;
revoke all on function public.read_fotofiks_book(uuid,uuid) from public, authenticated;
grant execute on function public.read_fotofiks_book(uuid,uuid) to anon;
