-- Lets each creative piece, experiment and project choose its video shape (vertical, square, wide).
alter table public.content_items add column if not exists media_aspect text check (media_aspect in ('auto', '9:16', '4:5', '1:1', '16:9'));
alter table public.projects add column if not exists media_aspect text check (media_aspect in ('auto', '9:16', '4:5', '1:1', '16:9'));
