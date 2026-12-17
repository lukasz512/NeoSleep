# CORE-540: footer social icons keep their size in Apple Mail

## Problem

Apple Mail on macOS showed the footer social icons at about 170 px. The `<img>` set its size only with `width`/`height` attributes, which any client stylesheet overrides.

## Change

The footer icons also set their size in inline CSS. All emails share this footer.

## Acceptance criteria

- AC1: Every footer social icon in an email carries a 36 px CSS width and height, so the reader sees small icons.
