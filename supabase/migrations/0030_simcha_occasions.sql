-- Two occasions for the photo designs in Simcha Studio. Safe to run more than once.
-- The designs already show without this; it lets the admin edit them and rename, hide or reorder the occasions.
insert into public.simcha_categories (id, name, name_he, sort) values
  ('simcha', 'Any Simcha', 'שמחה', 25),
  ('sympathy', 'Shiva & Condolence', 'ניחום אבלים', 26)
on conflict (id) do nothing;
