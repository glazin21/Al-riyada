alter type public.app_role add value if not exists 'developer';
alter type public.app_role add value if not exists 'principal';
alter type public.app_role add value if not exists 'vice_principal';
comment on type public.app_role is 'Tiers: developer=5, principal=4 (legacy admin also maps to 4), vice_principal=3, teacher=2, student/parent=1';