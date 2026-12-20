# CORE-590: screen recordings up to 100 MB on a board ticket

Decision round core-584-r1, D3 (docs/foundation/core-584-phone-task-flow.md). A phone recording explains a bug faster
than words. The video goes straight to the private bucket (Cloud Run caps a request at 32 MiB); stills cut from it are
what Claude reads.

## Acceptance criteria

- AC1: A recording (mp4, MOV, WebM) up to 100 MB is accepted for upload; a larger one or a non-video type is refused before any signed upload URL is issued.
- AC2: After the browser uploaded the file to the signed URL, the API records it as a `video` attachment on the ticket (stored size checked); a path the ticket did not issue is refused.
- AC3: A still image can be attached as a `frame` of a recording; the ticket detail lists it with `parent_id`.
- AC4: When the ticket closes, the retention job deletes the video (object and row); the frames stay until 30 days after the close, then they are deleted too. A ticket still open keeps everything.
- AC5: On a phone the attachment picker offers video files and the size limit text matches (images and PDF stay at 10 MB).

## Notes

- Transcript: needs a speech-to-text service we do not run; not part of this slice (the frames are readable by Claude as images).
- Frames are cut in the browser (canvas) after the upload and sent through the existing image endpoint with `parent`.
- Retention runs daily from `.github/workflows/work-media-purge.yml` (`/api/v1/internal/jobs/work-media/purge`).
