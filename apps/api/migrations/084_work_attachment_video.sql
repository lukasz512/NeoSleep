-- 084: screen recordings on work items (CORE-590, decision D3 of docs/foundation/core-584-phone-task-flow.md).
--
-- A ticket can carry a video up to 100 MB. The bytes go straight to the private bucket (Cloud Run caps a
-- request at 32 MiB), the row records it. `frame` rows are still images cut from a video: they point at
-- their video with parent_id and are what Claude reads. Retention: the video is deleted when its ticket
-- closes, its frames 30 days after that (commands/workMediaPurge.ts).

ALTER TABLE platform.work_item_attachment DROP CONSTRAINT IF EXISTS work_item_attachment_mime_type_check;
ALTER TABLE platform.work_item_attachment ADD CONSTRAINT work_item_attachment_mime_type_check
  CHECK (mime_type ~ '^image/[a-z0-9.+-]+$' OR mime_type = 'application/pdf' OR mime_type ~ '^video/[a-z0-9.+-]+$');

ALTER TABLE platform.work_item_attachment DROP CONSTRAINT IF EXISTS work_item_attachment_size_bytes_check;
ALTER TABLE platform.work_item_attachment ADD CONSTRAINT work_item_attachment_size_bytes_check
  CHECK (size_bytes BETWEEN 1 AND 104857600);

ALTER TABLE platform.work_item_attachment ADD COLUMN IF NOT EXISTS kind TEXT NOT NULL DEFAULT 'file'
  CHECK (kind IN ('file', 'video', 'frame'));
ALTER TABLE platform.work_item_attachment ADD COLUMN IF NOT EXISTS parent_id UUID
  REFERENCES platform.work_item_attachment (id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_platform_work_item_attachment_kind
  ON platform.work_item_attachment (kind) WHERE kind <> 'file';
