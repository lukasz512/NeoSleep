# neoCRM email flyer (AJM-3)

Animated flyer for the neoCRM outreach email, Spanish (MX) copy, in the neoCRM app palette (cream + green).

| File | What |
|---|---|
| `neocrm-flyer.gif` | 480 px wide, 9 s loop, for pasting into the email |
| `neocrm-flyer.png` | Still image (2x) |
| `flyer.html` | Live source: CSS animations, three real links in the footer |
| `export-gif-frames.mjs` | Playwright script that steps the animations and writes frames (adjust the two paths at the top) |

## Contact data on the flyer

- WhatsApp: +34 622 43 54 68 (`https://wa.me/34622435468`)
- Email: rosa.ornelas@alfredjan.com
- Web and QR: https://alfredjan.com/neocrm

A GIF or PNG is not clickable. Put the three links as text under the image in the email body.

## Rebuild the GIF

1. Run the frames script (it writes `frames/f000.png` ... `f134.png` at 15 fps).
2. `ffmpeg -framerate 15 -i frames/f%03d.png -vf "scale=480:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=96[p];[b][p]paletteuse=dither=bayer:bayer_scale=4" -loop 0 neocrm-flyer.gif`

For the still PNG, pause all animations at `currentTime = 14500` ms and take a 2x screenshot.
