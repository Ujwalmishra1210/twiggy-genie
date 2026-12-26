create table if not exists users(
 id uuid primary key default gen_random_uuid(), email text unique, password_hash text,
 token_hash text unique, diet text not null check(diet in('veg','jain','eggetarian','nonveg')),
 allergens text[] not null default '{}', city text not null, lat float8 not null, lng float8 not null,
 budget int not null default 500);
create table if not exists restaurants(
 id text primary key, name text, city text, cuisine text, description text,
 lat float8, lng float8, rating float8, open_hours text, is_open boolean, price_band int);
create table if not exists dishes(
 id text primary key, restaurant_id text references restaurants, name text, veg_type text,
 jain_friendly boolean, spice_level int, allergens text[], price int, prep_minutes int, rating float8);
create table if not exists cart_items(
 user_id uuid references users, dish_id text references dishes,
 qty int not null check(qty between 1 and 50), primary key(user_id,dish_id));
create table if not exists confirmations(
 id uuid primary key default gen_random_uuid(), user_id uuid references users,
 cart_hash text not null, total int not null, expires_at timestamptz not null, used boolean default false);
create table if not exists orders(
 id uuid primary key default gen_random_uuid(), user_id uuid references users,
 restaurant_id text references restaurants, items jsonb not null, total int not null,
 eta_minutes int not null, cancelled boolean default false, placed_at timestamptz default now());
alter table users add column if not exists address text not null default '';
create table if not exists group_links(code text primary key, user_id uuid references users, expires_at timestamptz not null);
