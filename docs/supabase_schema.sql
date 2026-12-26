-- =====================================================================
-- RCE Digital Library — Supabase / PostgreSQL schema (migration kit)
-- =====================================================================
-- Run in the Supabase SQL editor of YOUR project. Mirrors the live app's
-- data model (currently served from MongoDB) with foreign keys,
-- constraints, indexes and Row Level Security.
--
-- Security model:
--   * Students read the catalogue and ONLY their own requests/loans.
--   * Students can never change inventory or their own role.
--   * Inventory moves only inside SECURITY DEFINER functions that
--     verify the caller is an admin and lock the book row.
-- =====================================================================

create extension if not exists "pgcrypto";

-- ---------- profiles (1:1 with auth.users) ----------
create table if not exists public.profiles (
  id             uuid primary key references auth.users(id) on delete cascade,
  full_name      text not null check (char_length(full_name) between 2 and 120),
  student_id     text not null unique check (char_length(student_id) between 3 and 24),
  email          text not null unique,
  department     text not null,
  year_of_study  text not null,
  role           text not null default 'student' check (role in ('student','admin')),
  created_at     timestamptz not null default now()
);

-- ---------- categories ----------
create table if not exists public.categories (
  slug         text primary key,
  name         text not null unique,
  description  text not null default '',
  color        text not null default '#38BDF8'
);

-- ---------- books ----------
create table if not exists public.books (
  id                uuid primary key default gen_random_uuid(),
  book_code         text not null unique,
  isbn              text,
  title             text not null check (char_length(title) between 2 and 250),
  author            text not null,
  publisher         text,
  edition           text,
  publication_year  int check (publication_year between 1500 and 2100),
  category          text not null references public.categories(slug) on update cascade,
  description       text not null default '',
  cover_path        text,
  total_copies      int not null check (total_copies >= 1),
  available_copies  int not null check (available_copies >= 0),
  shelf_number      text,
  rack_number       text,
  floor             text,
  featured          boolean not null default false,
  times_borrowed    int not null default 0,
  created_at        timestamptz not null default now(),
  constraint available_lte_total check (available_copies <= total_copies)
);
create index if not exists books_category_idx on public.books(category);
create index if not exists books_created_idx  on public.books(created_at desc);
create index if not exists books_search_idx   on public.books
  using gin (to_tsvector('simple', coalesce(title,'') || ' ' || coalesce(author,'') || ' ' || coalesce(isbn,'') || ' ' || coalesce(description,'')));

-- ---------- borrowing_requests ----------
create table if not exists public.borrowing_requests (
  id                uuid primary key default gen_random_uuid(),
  book_id           uuid not null references public.books(id) on delete cascade,
  student_id        uuid not null references public.profiles(id) on delete cascade,
  status            text not null default 'pending' check (status in ('pending','approved','rejected')),
  note              text check (char_length(note) <= 500),
  rejection_reason  text,
  created_at        timestamptz not null default now(),
  decided_at        timestamptz
);
-- No duplicate pending request for the same book by the same student.
create unique index if not exists one_pending_request_per_book
  on public.borrowing_requests(book_id, student_id) where status = 'pending';
create index if not exists requests_status_idx on public.borrowing_requests(status, created_at desc);

-- ---------- borrow_transactions ----------
create table if not exists public.borrow_transactions (
  id           uuid primary key default gen_random_uuid(),
  request_id   uuid unique references public.borrowing_requests(id),
  book_id      uuid not null references public.books(id),
  student_id   uuid not null references public.profiles(id) on delete cascade,
  borrow_date  timestamptz not null default now(),
  due_date     timestamptz not null,
  return_date  timestamptz,
  status       text not null default 'active' check (status in ('active','returned')),
  constraint returned_has_date check ((status = 'returned') = (return_date is not null))
);
create unique index if not exists one_active_loan_per_book
  on public.borrow_transactions(book_id, student_id) where status = 'active';
create index if not exists txn_student_idx on public.borrow_transactions(student_id, borrow_date desc);
create index if not exists txn_due_idx     on public.borrow_transactions(due_date) where status = 'active';

-- ---------- feedback ----------
create table if not exists public.feedback (
  id               uuid primary key default gen_random_uuid(),
  student_id       uuid references public.profiles(id) on delete set null,
  rating           int not null check (rating between 1 and 5),
  category         text not null check (category in ('experience','usability','availability','suggestion','general')),
  message          text not null check (char_length(message) between 5 and 2000),
  book_suggestion  text,
  name             text,
  email            text,
  created_at       timestamptz not null default now()
);

-- ---------- chatbot_conversations ----------
create table if not exists public.chatbot_conversations (
  id          uuid primary key default gen_random_uuid(),
  session_id  uuid not null,
  student_id  uuid references public.profiles(id) on delete set null,
  role        text not null check (role in ('user','assistant')),
  content     text not null,
  created_at  timestamptz not null default now()
);
create index if not exists chat_session_idx on public.chatbot_conversations(session_id, created_at);

-- =====================================================================
-- Helpers + Row Level Security
-- =====================================================================
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin');
$$;

alter table public.profiles              enable row level security;
alter table public.categories            enable row level security;
alter table public.books                 enable row level security;
alter table public.borrowing_requests    enable row level security;
alter table public.borrow_transactions   enable row level security;
alter table public.feedback              enable row level security;
alter table public.chatbot_conversations enable row level security;

-- profiles: read self (admins read all); a student may update their own
-- profile but NEVER their role (enforced by the trigger below).
create policy profiles_self_read   on public.profiles for select using (id = auth.uid() or public.is_admin());
create policy profiles_self_insert on public.profiles for insert with check (id = auth.uid() and role = 'student');
create policy profiles_self_update on public.profiles for update using (id = auth.uid() or public.is_admin());

create or replace function public.prevent_role_escalation() returns trigger
language plpgsql as $$
begin
  if new.role is distinct from old.role and not public.is_admin() then
    raise exception 'Only a librarian can change roles';
  end if;
  return new;
end $$;
drop trigger if exists profiles_role_guard on public.profiles;
create trigger profiles_role_guard before update on public.profiles
  for each row execute function public.prevent_role_escalation();

-- catalogue: public read; admin-only writes.
create policy categories_read  on public.categories for select using (true);
create policy categories_admin on public.categories for all using (public.is_admin()) with check (public.is_admin());
create policy books_read       on public.books for select using (true);
create policy books_admin      on public.books for all using (public.is_admin()) with check (public.is_admin());

-- requests: students see + create their own; admins see all. Status changes
-- go through approve_request()/reject_request() only.
create policy requests_read   on public.borrowing_requests for select using (student_id = auth.uid() or public.is_admin());
create policy requests_create on public.borrowing_requests for insert
  with check (student_id = auth.uid() and status = 'pending');

-- loans: students read their own; no direct writes for anyone (functions only).
create policy txn_read on public.borrow_transactions for select using (student_id = auth.uid() or public.is_admin());

-- feedback: anyone may submit; only admins read.
create policy feedback_insert on public.feedback for insert with check (true);
create policy feedback_admin  on public.feedback for select using (public.is_admin());

-- chatbot: users read their own conversation rows.
create policy chat_read on public.chatbot_conversations for select using (student_id = auth.uid() or public.is_admin());

-- =====================================================================
-- Server-side inventory operations (atomic, admin-verified)
-- =====================================================================
create or replace function public.approve_request(p_request uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare r public.borrowing_requests; b public.books; t_id uuid;
begin
  if not public.is_admin() then raise exception 'Librarian access required'; end if;
  select * into r from public.borrowing_requests where id = p_request for update;
  if r.id is null then raise exception 'Request not found'; end if;
  if r.status <> 'pending' then raise exception 'This request was already decided'; end if;
  select * into b from public.books where id = r.book_id for update;   -- row lock
  if b.available_copies <= 0 then raise exception 'No available copies left for this book'; end if;
  update public.books set available_copies = available_copies - 1, times_borrowed = times_borrowed + 1 where id = b.id;
  insert into public.borrow_transactions(request_id, book_id, student_id, due_date)
    values (r.id, r.book_id, r.student_id, now() + interval '14 days') returning id into t_id;
  update public.borrowing_requests set status = 'approved', decided_at = now() where id = r.id;
  return t_id;
end $$;

create or replace function public.reject_request(p_request uuid, p_reason text default '') returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Librarian access required'; end if;
  update public.borrowing_requests
     set status = 'rejected', decided_at = now(), rejection_reason = nullif(p_reason, '')
   where id = p_request and status = 'pending';
  if not found then raise exception 'Request not found or already decided'; end if;
end $$;

create or replace function public.record_return(p_txn uuid) returns void
language plpgsql security definer set search_path = public as $$
declare t public.borrow_transactions;
begin
  if not public.is_admin() then raise exception 'Librarian access required'; end if;
  select * into t from public.borrow_transactions where id = p_txn for update;
  if t.id is null then raise exception 'Transaction not found'; end if;
  if t.status = 'returned' then raise exception 'This book was already returned'; end if;
  update public.borrow_transactions set status = 'returned', return_date = now() where id = t.id;
  update public.books set available_copies = least(available_copies + 1, total_copies) where id = t.book_id;
end $$;

revoke all on function public.approve_request(uuid)      from public, anon;
revoke all on function public.reject_request(uuid, text) from public, anon;
revoke all on function public.record_return(uuid)        from public, anon;
grant execute on function public.approve_request(uuid)      to authenticated;
grant execute on function public.reject_request(uuid, text) to authenticated;
grant execute on function public.record_return(uuid)        to authenticated;

-- Promote your first librarian AFTER they sign up (run once, by hand):
--   update public.profiles set role = 'admin' where email = 'librarian@rce.edu.in';
