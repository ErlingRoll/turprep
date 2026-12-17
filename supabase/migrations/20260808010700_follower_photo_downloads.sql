-- Hosted Storage checks object info before serving a private download.
-- Allow both exact-key operations, while keeping bucket listing unavailable.
alter policy "Download published files by exact key only" on storage.objects
  using (
    bucket_id = 'trip-albums'
    and storage.allow_any_operation(array['object.get_authenticated_info', 'object.get_authenticated'])
    and public.published_album_object(name)
  );
