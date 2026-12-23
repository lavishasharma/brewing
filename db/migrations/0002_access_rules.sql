-- Who can see and change what, enforced by the database itself.
--
-- Every page and action runs its queries as the restricted role brewing_app,
-- with the visitor's id in the transaction-local setting app.user_id
-- (see src/lib/db/index.ts, asUser). A forgotten "where user_id = ..." in
-- application code therefore returns nothing instead of someone else's data.
--
-- Tables with row level security and no policy are closed to brewing_app.

do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'brewing_app') then
    create role brewing_app nologin;
  end if;
  execute format('grant brewing_app to %I', current_user);
end $$;

grant usage on schema public to brewing_app;

-- Supabase can keep extensions in a schema of their own. Visitors' queries call
-- PostGIS, so they need that schema too.
do $$
declare home text;
begin
  for home in
    select distinct extnamespace::regnamespace::text from pg_extension
     where extname in ('postgis', 'pg_trgm')
  loop
    execute format('grant usage on schema %s to brewing_app', home);
  end loop;
end $$;

create function current_user_id() returns uuid
language sql stable as $$
  select nullif(current_setting('app.user_id', true), '')::uuid
$$;

-- security definer, so policies on other tables can ask without recursing into
-- the policies of users.
create function is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from users where id = current_user_id() and role = 'admin')
$$;

-- Reference data: everyone reads, nobody writes through the app.
alter table areas enable row level security;
create policy areas_read on areas for select to brewing_app using (true);
grant select on areas to brewing_app;

alter table users enable row level security;
create policy users_read on users for select to brewing_app using (true);
create policy users_rename_self on users for update to brewing_app
  using (id = current_user_id()) with check (id = current_user_id());
create policy users_delete_self on users for delete to brewing_app
  using (id = current_user_id());
grant select, delete on users to brewing_app;
grant update (display_name) on users to brewing_app; -- never role

alter table events enable row level security;
create policy events_read on events for select to brewing_app using (true);
create policy events_add on events for insert to brewing_app
  with check (created_by = current_user_id() and status = 'unverified' and not is_sample);
grant select on events to brewing_app;
grant insert (name, venue, area_id, lat, lng, grounds_radius_m, starts_on, ends_on,
              opens_at, closes_at, created_by) on events to brewing_app;

alter table vendors enable row level security;
create policy vendors_read on vendors for select to brewing_app using (true);
create policy vendors_add on vendors for insert to brewing_app
  with check (current_user_id() is not null and not is_sample);
grant select on vendors to brewing_app;
grant insert (name) on vendors to brewing_app;

-- Anyone signed in can add a spot. Only its verified owner can publish official
-- details, and column grants keep them away from everything else on the row.
alter table spots enable row level security;
create policy spots_read on spots for select to brewing_app using (true);
create policy spots_add on spots for insert to brewing_app
  with check (created_by = current_user_id() and source = 'community' and claimed_by is null);
create policy spots_owner_update on spots for update to brewing_app
  using (claimed_by = current_user_id()) with check (claimed_by = current_user_id());
grant select on spots to brewing_app;
grant insert (kind, name, category, cuisine, lat, lng, address, area_id, veg,
              event_id, vendor_id, stall_label, created_by) on spots to brewing_app;
grant update (official) on spots to brewing_app;

-- Private trails are visible to their author only. Unlisted ones are readable
-- by anyone who has the link; feeds filter on 'public'.
alter table trails enable row level security;
create policy trails_read on trails for select to brewing_app
  using (visibility in ('public', 'unlisted') or user_id = current_user_id());
create policy trails_add on trails for insert to brewing_app
  with check (user_id = current_user_id());
create policy trails_update_own on trails for update to brewing_app
  using (user_id = current_user_id()) with check (user_id = current_user_id());
create policy trails_delete_own on trails for delete to brewing_app
  using (user_id = current_user_id());
grant select, delete on trails to brewing_app;
grant insert (user_id, title, summary, area_id, walked_on, visibility, origin, forked_from)
  on trails to brewing_app;
grant update (title, summary, area_id, walked_on, visibility, updated_at, published_at)
  on trails to brewing_app; -- never user_id, counters or is_sample

-- Stops and photos follow the trail they belong to. The inner select runs under
-- the policy above, so the visibility rule is written once.
alter table stops enable row level security;
create policy stops_read on stops for select to brewing_app
  using (exists (select 1 from trails t where t.id = stops.trail_id));
create policy stops_write on stops for all to brewing_app
  using (exists (select 1 from trails t
                 where t.id = stops.trail_id and t.user_id = current_user_id()))
  with check (exists (select 1 from trails t
                      where t.id = stops.trail_id and t.user_id = current_user_id()));
grant select, insert, update, delete on stops to brewing_app;

alter table photos enable row level security;
create policy photos_read on photos for select to brewing_app
  using (exists (select 1 from stops s where s.id = photos.stop_id));
create policy photos_write on photos for all to brewing_app
  using (exists (select 1 from stops s join trails t on t.id = s.trail_id
                 where s.id = photos.stop_id and t.user_id = current_user_id()))
  with check (exists (select 1 from stops s join trails t on t.id = s.trail_id
                      where s.id = photos.stop_id and t.user_id = current_user_id()));
grant select, insert, delete on photos to brewing_app;

alter table saves enable row level security;
create policy saves_own on saves for all to brewing_app
  using (user_id = current_user_id()) with check (user_id = current_user_id());
grant select, insert, delete on saves to brewing_app;

alter table claims enable row level security;
create policy claims_read on claims for select to brewing_app
  using (user_id = current_user_id() or is_admin());
create policy claims_add on claims for insert to brewing_app
  with check (user_id = current_user_id() and status = 'pending');
grant select on claims to brewing_app;
grant insert (spot_id, user_id, evidence) on claims to brewing_app;

-- Written and read by the server only: visitors get no grant on either table.
alter table plan_cache enable row level security;
alter table ai_calls enable row level security;

-- The only way to settle a claim. Approving hands over the listing and closes
-- competing claims in the same step.
create function decide_claim(claim uuid, approve boolean) returns void
language plpgsql security definer set search_path = public as $$
declare
  target claims;
begin
  if not is_admin() then
    raise exception 'Only an admin can decide claims' using errcode = '42501';
  end if;

  select * into target from claims where id = claim and status = 'pending' for update;
  if not found then
    raise exception 'This claim was already decided' using errcode = 'P0002';
  end if;

  update claims
     set status = case when approve then 'approved' else 'rejected' end,
         decided_by = current_user_id(), decided_at = now()
   where id = claim;

  if approve then
    update spots set claimed_by = target.user_id where id = target.spot_id;
    update claims set status = 'rejected', decided_by = current_user_id(), decided_at = now()
     where spot_id = target.spot_id and status = 'pending';
  end if;
end $$;

revoke all on function decide_claim(uuid, boolean) from public;
grant execute on function decide_claim(uuid, boolean) to brewing_app;

-- Takes a trail off the public pages without deleting anyone's journal.
create function unpublish_trail(trail uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then
    raise exception 'Only an admin can unpublish trails' using errcode = '42501';
  end if;
  update trails set visibility = 'private' where id = trail and visibility <> 'private';
end $$;

revoke all on function unpublish_trail(uuid) from public;
grant execute on function unpublish_trail(uuid) to brewing_app;
