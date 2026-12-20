# CORE-673: Dictation in New item leads with one big mic

Builds on CORE-588. The dictation box was a plain text area with a small Draft button; there was no mic in the app, only the keyboard's. On a phone the first thing in New item is now one big centered mic.

## Acceptance criteria

- AC1: In New item the admin sees one big mic button above the note box, with a line saying what to do; when the server has no transcription the mic is hidden and the text box stays.
- AC2: Tapping the mic records, tapping again stops; the transcript goes to the AI draft and the title and fields are filled in.
- AC3: When the microphone is blocked the admin is told so in their language and can still type the note.
- AC4: At phone width the mic is centered in a glass panel (real browser).

## Notes

- Reuses `useVoiceInput` (CORE-484): the clip is sent to our API for transcription and dropped.
- Decided by default: the mic pulses while listening, and the pulse stops under reduced motion.
