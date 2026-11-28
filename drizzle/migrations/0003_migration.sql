
update public.subjects set image_url = regexp_replace(image_url, '\.(jpg|png)$', '.webp') where image_url like '/images/%';
update public.staff set photo_url = regexp_replace(photo_url, '\.(jpg|png)$', '.webp') where photo_url like '/images/%';
update public.honor_board set photo_url = regexp_replace(photo_url, '\.(jpg|png)$', '.webp') where photo_url like '/images/%';
update public.gallery set image_url = regexp_replace(image_url, '\.(jpg|png)$', '.webp') where image_url like '/images/%';
update public.site_settings set value = replace(replace(value::text, '.png"', '.webp"'), '.jpg"', '.webp"')::jsonb where key = 'home';
