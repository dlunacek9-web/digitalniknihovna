-- Opravy z auditu 2026-11-29 (docs/audit-2026-11-29.md):
-- 1. Správce aplikace se určuje podle id účtu v tabulce private.app_admins, ne podle emailu.
--    Email jde při vypnutém Confirm email zaregistrovat znovu, například po smazání účtu,
--    a nový účet by se tím stal správcem. Id účtu se znovu použít nedá.
-- 2. Čtenář s nevrácenou knihou si nesmaže účet. Jinak by se výtisk, který má doma,
--    v katalogu ukázal jako volný a knihovna by nevěděla, kdo ho má.
--    Správce aplikace takový účet smazat může, výtisk se ale vyřadí místo uvolnění.
-- create or replace zachová dosavadní granty funkcí.

create table private.app_admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

revoke all on table private.app_admins from public, anon, authenticated;

-- Jednorázový převod: dosavadní správce (podle emailu z migrace 20261104000600) se zapíše
-- podle id. Další správce se přidává ručně v SQL Editoru, postup je v docs/supabase-setup.md.
insert into private.app_admins (user_id)
select u.id from auth.users u
where lower(u.email) = 'daniel@lunacek.cz' and u.email_confirmed_at is not null
on conflict do nothing;

create or replace function private.is_app_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from private.app_admins a where a.user_id = auth.uid());
$$;

create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_user();
  v_name text;
  v_on_loan bigint;
begin
  select l.name into v_name
  from public.library_staff s
  join public.libraries l on l.id = s.library_id
  where s.user_id = v_uid and s.role = 'admin'
    and not exists (
      select 1 from public.library_staff o
      where o.library_id = s.library_id and o.role = 'admin' and o.user_id <> v_uid
    )
  limit 1;
  if v_name is not null then
    raise exception 'Jsi jediný správce knihovny %. Nejdřív jmenuj jiného správce.', v_name;
  end if;

  select count(*) into v_on_loan
  from public.loans l
  where l.reader_id = v_uid and l.status = 'picked_up';
  if v_on_loan > 0 then
    raise exception 'Máš doma % nevrácených knih z knihovny. Nejdřív je vrať, pak můžeš účet smazat.', v_on_loan;
  end if;

  -- Zbývají jen schválené žádosti: výtisk leží v knihovně, takže se uvolní.
  update public.catalog_items i set status = 'available'
  where i.status = 'reserved'
    and exists (
      select 1 from public.loans l
      where l.catalog_item_id = i.id and l.reader_id = v_uid and l.status = 'approved'
    );
  delete from public.loans l where l.reader_id = v_uid;
  delete from auth.users u where u.id = v_uid;
end;
$$;

create or replace function public.admin_delete_user(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text;
begin
  perform private.require_app_admin();
  if not exists (select 1 from auth.users u where u.id = p_user_id) then
    raise exception 'Účet neexistuje.';
  end if;

  select l.name into v_name
  from public.library_staff s
  join public.libraries l on l.id = s.library_id
  where s.user_id = p_user_id and s.role = 'admin'
    and not exists (
      select 1 from public.library_staff o
      where o.library_id = s.library_id and o.role = 'admin' and o.user_id <> p_user_id
    )
  limit 1;
  if v_name is not null then
    raise exception 'Účet je jediný správce knihovny %. Nejdřív smaž knihovnu nebo jmenuj jiného správce.', v_name;
  end if;

  -- Schválený výtisk je v knihovně a uvolní se. Předaný je u čtenáře, takže se vyřadí:
  -- knihovník ho tak v katalogu uvidí jako nedostupný a nepůjčí ho dalšímu.
  update public.catalog_items i set status = 'available'
  where i.status = 'reserved'
    and exists (
      select 1 from public.loans l
      where l.catalog_item_id = i.id and l.reader_id = p_user_id and l.status = 'approved'
    );
  update public.catalog_items i set status = 'unavailable'
  where i.status = 'on_loan'
    and exists (
      select 1 from public.loans l
      where l.catalog_item_id = i.id and l.reader_id = p_user_id and l.status = 'picked_up'
    );
  delete from public.loans l where l.reader_id = p_user_id;
  delete from auth.users u where u.id = p_user_id;
end;
$$;
