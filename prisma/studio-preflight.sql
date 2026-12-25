-- Optional read-only review for an authorized Supabase staging copy.
-- Skip the last two queries if the project does not use Supabase Storage.
BEGIN TRANSACTION READ ONLY;
SELECT current_user, current_database();
SELECT table_name, column_name, data_type, is_nullable
FROM information_schema.columns
WHERE table_schema = 'public' AND table_name IN
  ('Artwork', 'Order', 'OrderItem', 'PrintVariant', 'Address', 'Commission', 'CommissionRequest')
ORDER BY table_name, ordinal_position;

SELECT relname, pg_get_userbyid(relowner) AS owner, relrowsecurity, relforcerowsecurity
FROM pg_class
WHERE relnamespace = 'public'::regnamespace
  AND relname IN ('Artwork', 'Commission', 'Order', 'Address', 'CommissionRequest');

SELECT schemaname, tablename, policyname, roles, cmd
FROM pg_policies
WHERE (schemaname = 'storage' AND tablename = 'objects')
  OR (schemaname = 'public' AND tablename IN ('Artwork', 'Commission'));

SELECT count(*) AS existing_works FROM "Artwork";
SELECT a.id, a.title, count(oi.id) AS linked_order_items
FROM "Artwork" a LEFT JOIN "OrderItem" oi ON oi."artworkId" = a.id
WHERE a."imageUrl" LIKE 'https://images.unsplash.com/%'
GROUP BY a.id, a.title;

SELECT id, public, file_size_limit, allowed_mime_types FROM storage.buckets
WHERE id IN ('artworks', 'studio-artworks');
-- Old versions and partial uploads are review candidates. Never automatically remove them.
SELECT split_part(o.name, '/', 1) AS private_folder, count(*) AS object_count
FROM storage.objects o LEFT JOIN "Artwork" a ON a."imageUrl" = split_part(o.name, '/', 1)
WHERE o.bucket_id = 'studio-artworks' AND a.id IS NULL
GROUP BY 1;
ROLLBACK;
