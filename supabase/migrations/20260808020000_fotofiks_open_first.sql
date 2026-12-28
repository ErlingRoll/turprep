-- Existing trips retain their overview until an owner opts in.
alter table public.trip_fotofiks_books add column open_first boolean not null default false;

create or replace function public.follow_trip(target_trip uuid, pass text, media uuid default null,
  commenter text default null, body text default null, remembered_token uuid default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  credential public.trip_follow_passwords;
  result jsonb;
begin
  if (pass is null) = (remembered_token is null) then return null; end if;
  select p.* into credential from public.trip_follow_passwords p
    where p.trip_id = target_trip and (p.password = pass or p.browser_token = remembered_token);
  if not found then return null; end if;

  result := public.read_follow_trip(target_trip, credential.password, media, commenter, body);
  -- Only a complete published book may override the ordinary trip link.
  if result is not null and media is null and exists (
    select 1 from public.trip_fotofiks_books b where b.trip_id = target_trip and b.open_first
  ) then
    if public.read_fotofiks_book(target_trip, credential.browser_token) is not null then
      result := result || jsonb_build_object('bookFirst', true);
    end if;
  end if;
  if result is not null and pass is not null and media is null then
    return result || jsonb_build_object('followToken', credential.browser_token);
  end if;
  return result;
end;
$$;
