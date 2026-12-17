-- A separate random credential for each password. Deleting the password also
-- revokes remembered access, even if the same password is later created again.
alter table public.trip_follow_passwords
  add column browser_token uuid not null default gen_random_uuid() unique;

-- Keep the existing publication, archive, media and comment checks in one place.
alter function public.follow_trip(uuid,text,uuid,text,text) rename to read_follow_trip;
revoke all on function public.read_follow_trip(uuid,text,uuid,text,text)
  from public, anon, authenticated;

create function public.follow_trip(target_trip uuid, pass text, media uuid default null,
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
  if result is not null and pass is not null and media is null then
    return result || jsonb_build_object('followToken', credential.browser_token);
  end if;
  return result;
end;
$$;
revoke all on function public.follow_trip(uuid,text,uuid,text,text,uuid) from public, authenticated;
grant execute on function public.follow_trip(uuid,text,uuid,text,text,uuid) to anon;
