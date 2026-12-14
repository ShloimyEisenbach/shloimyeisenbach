-- Remove names that earlier versions recorded from shares and downloads in tools
-- (the share title and file name could contain what visitors typed, like the names on a countdown).
update public.visit_events set label = null where kind in ('share', 'download');
