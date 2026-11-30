-- RATION TOKEN APP: Supabase SQL Editor में पूरा SQL एक बार चलाएँ.
create extension if not exists pgcrypto;

create table if not exists public.profiles(
 id uuid primary key references auth.users(id) on delete restrict,
 ration_card text not null unique,
 full_name text not null,
 dob date not null,
 mobile text,
 recovery_pin_hash text not null,
 role text not null default 'customer' check(role in ('customer','admin')),
 active boolean not null default true,
 created_at timestamptz not null default now()
);
create table if not exists public.shop_settings(
 id int primary key default 1 check(id=1),
 open_time time not null default '05:00',
 close_time time not null default '17:00',
 slot_minutes int not null default 10 check(slot_minutes in (5,10,15,20,30)),
 is_open boolean not null default true
);
insert into public.shop_settings(id) values(1) on conflict do nothing;

create table if not exists public.tokens(
 id uuid primary key default gen_random_uuid(),
 token_date date not null default current_date,
 customer_id uuid not null references public.profiles(id),
 token_no int not null,
 status text not null default 'waiting' check(status in ('waiting','called','completed','missed','cancelled')),
 created_at timestamptz not null default now(),
 unique(token_date,token_no)
);
create unique index if not exists one_active_token_per_customer_day
 on public.tokens(token_date,customer_id) where status in ('waiting','called','completed');

alter table public.profiles enable row level security;
alter table public.shop_settings enable row level security;
alter table public.tokens enable row level security;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path=public as $$
 select exists(select 1 from public.profiles where id=auth.uid() and role='admin' and active=true)
$$;
revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to authenticated;

create policy "profile read self or admin" on public.profiles for select to authenticated
 using (id=auth.uid() or public.is_admin());
create policy "profile insert self" on public.profiles for insert to authenticated with check(id=auth.uid() and role='customer');
create policy "profile update self limited" on public.profiles for update to authenticated using(id=auth.uid()) with check(id=auth.uid() and role='customer');
create policy "settings readable" on public.shop_settings for select to authenticated using(true);
create policy "tokens visible to signed users" on public.tokens for select to authenticated using(true);
-- Direct customer writes are deliberately not allowed. Use the RPC functions below.

create or replace function public.book_token() returns jsonb language plpgsql security definer set search_path=public as $$
declare v_profile profiles%rowtype; v_settings shop_settings%rowtype; v_no int; v_id uuid;
begin
 select * into v_profile from profiles where id=auth.uid() and active=true;
 if not found then raise exception 'सक्रिय ग्राहक अकाउंट नहीं मिला'; end if;
 select * into v_settings from shop_settings where id=1 for update;
 if not v_settings.is_open or localtime < v_settings.open_time or localtime >= v_settings.close_time then raise exception 'अभी दुकान बंद है'; end if;
 if exists(select 1 from tokens where token_date=current_date and customer_id=auth.uid() and status in ('waiting','called','completed')) then raise exception 'आज आपका टोकन पहले से है या राशन मिल चुका है'; end if;
 select coalesce(max(token_no),0)+1 into v_no from tokens where token_date=current_date;
 insert into tokens(customer_id,token_no) values(auth.uid(),v_no) returning id into v_id;
 return jsonb_build_object('id',v_id,'token_no',v_no);
end $$;

create or replace function public.cancel_my_token() returns void language plpgsql security definer set search_path=public as $$
begin
 update tokens set status='cancelled' where customer_id=auth.uid() and token_date=current_date and status='waiting';
 if not found then raise exception 'कैंसिल करने योग्य टोकन नहीं मिला'; end if;
end $$;

create or replace function public.call_next_token() returns jsonb language plpgsql security definer set search_path=public as $$
declare v_id uuid; v_no int; v_role text;
begin
 select role into v_role from profiles where id=auth.uid() and active=true;
 if v_role is distinct from 'admin' then raise exception 'केवल एडमिन यह कर सकता है'; end if;
 select id,token_no into v_id,v_no from tokens where token_date=current_date and status='waiting' order by token_no limit 1 for update;
 if v_id is null then return jsonb_build_object('message','कोई प्रतीक्षा करने वाला ग्राहक नहीं'); end if;
 update tokens set status='called' where id=v_id;
 return jsonb_build_object('message','टोकन '||v_no||' बुलाया गया','token_no',v_no);
end $$;

create or replace function public.admin_set_token_status(p_token_id uuid,p_status text) returns void language plpgsql security definer set search_path=public as $$
begin
 if not exists(select 1 from profiles where id=auth.uid() and role='admin' and active=true) then raise exception 'केवल एडमिन'; end if;
 if p_status not in ('completed','missed','cancelled') then raise exception 'गलत स्टेटस'; end if;
 update tokens set status=p_status where id=p_token_id and token_date=current_date and status in ('waiting','called');
 if not found then raise exception 'टोकन अपडेट नहीं हुआ'; end if;
end $$;

create or replace function public.admin_update_settings(p_open time,p_close time,p_slot int) returns void language plpgsql security definer set search_path=public as $$
begin
 if not exists(select 1 from profiles where id=auth.uid() and role='admin' and active=true) then raise exception 'केवल एडमिन'; end if;
 if p_slot not in (5,10,15,20,30) or p_open>=p_close then raise exception 'समय या स्लॉट गलत है'; end if;
 update shop_settings set open_time=p_open,close_time=p_close,slot_minutes=p_slot where id=1;
end $$;
create or replace function public.admin_toggle_shop() returns void language plpgsql security definer set search_path=public as $$
begin
 if not exists(select 1 from profiles where id=auth.uid() and role='admin' and active=true) then raise exception 'केवल एडमिन'; end if;
 update shop_settings set is_open=not is_open where id=1;
end $$;

grant execute on function public.book_token() to authenticated;
grant execute on function public.cancel_my_token() to authenticated;
grant execute on function public.call_next_token() to authenticated;
grant execute on function public.admin_set_token_status(uuid,text) to authenticated;
grant execute on function public.admin_update_settings(time,time,int) to authenticated;
grant execute on function public.admin_toggle_shop() to authenticated;
grant select on public.profiles,public.tokens,public.shop_settings to authenticated;
grant insert on public.profiles to authenticated;
-- Realtime: Supabase Dashboard > Database > Replication में tokens और shop_settings enable करें.

-- Security: RPC functions केवल logged-in users के लिए।
revoke all on function public.book_token() from public, anon;
revoke all on function public.cancel_my_token() from public, anon;
revoke all on function public.call_next_token() from public, anon;
revoke all on function public.admin_set_token_status(uuid,text) from public, anon;
revoke all on function public.admin_update_settings(time,time,int) from public, anon;
revoke all on function public.admin_toggle_shop() from public, anon;
grant execute on function public.book_token() to authenticated;
grant execute on function public.cancel_my_token() to authenticated;
grant execute on function public.call_next_token() to authenticated;
grant execute on function public.admin_set_token_status(uuid,text) to authenticated;
grant execute on function public.admin_update_settings(time,time,int) to authenticated;
grant execute on function public.admin_toggle_shop() to authenticated;
