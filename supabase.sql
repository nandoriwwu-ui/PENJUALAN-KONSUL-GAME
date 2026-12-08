
create table if not exists public.profiles (
    id uuid primary key references auth.users(id) on delete cascade,
    email text not null unique,
    role text not null check (role in ('admin', 'customer'))
);

alter table public.profiles enable row level security;

drop policy if exists "read own profile" on public.profiles;

create policy "read own profile"
on public.profiles
for select
to authenticated
using (auth.uid() = id);

grant select on public.profiles to authenticated;

insert into public.profiles (id, email, role)
select
    id,
    email,
    case
        when lower(email) = 'marioriwu4@gmail.com' then 'admin'
        when lower(email) = 'user@gmail.com' then 'customer'
    end
from auth.users
where lower(email) in (
    'marioriwu4@gmail.com',
    'user@gmail.com'
)
on conflict (id) do update
set email = excluded.email,
    role = excluded.role;
