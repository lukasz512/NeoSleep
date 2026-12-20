# neoCRM email flyer (AJM-3)

Animated flyer for the neoCRM outreach email, Spanish (MX) copy, in the neoCRM app palette (cream + green), sans-serif type, one icon per service.

The loop is 15 s (about half the page, half the closing card): the neoCRM title comes first, then the service cards, the free review offer and last the contact block ("Escríbenos"); it then crossfades to a closing card (big logo, one line, QR) and starts over.

| File | What |
|---|---|
| `neocrm-flyer.gif` | 480 px wide, 25 fps, 15 s loop, for pasting into the email |
| `neocrm-flyer.png` / `.jpg` | Still of the full page (2x) |
| `flyer.html` | Live source: CSS animations, real links in the footer and on the QR |
| `export-gif-frames.mjs` | Playwright script that steps the animations and writes frames and stills (adjust the paths at the top) |

## Contact data on the flyer

- WhatsApp: +34 622 43 54 68 (`https://wa.me/34622435468`)
- Email: rosa.ornelas@alfredjan.com
- Web and QR: https://alfredjan.com/neocrm

A GIF, PNG or JPG is not clickable. Put the three links as text under the image in the email body.

## Rebuild the GIF

1. Run the frames script (it writes `frames3/f000.png` ... `f074.png` at 15 fps, plus the two stills).
2. `ffmpeg -framerate 15 -i frames3/f%03d.png -vf "scale=480:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=128[p];[b][p]paletteuse=dither=bayer:bayer_scale=4" -loop 0 neocrm-flyer.gif`

Timing is in percent of the 5 s cycle (1% = 50 ms); the keyframes are generated per element, so the closing card and the build-up never overlap a reset.
