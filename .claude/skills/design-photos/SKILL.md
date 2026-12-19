---
name: design-photos
description: Sourcing and using real photographs in prototypes and the app: licence rules (Unsplash/Pexels vs Pinterest), what to search for, how to fetch, treat (scrim, crop, blur) and record credits. Use whenever a design needs photos of people, places or objects.
argument-hint: "[what the photo must show]"
---

# Photos for designs

> **Focus**: $ARGUMENTS

Owner wants real photographs, not illustrations or silhouettes.

## Source rules

- **Allowed for prototypes and product:** Unsplash (free licence, commercial OK, no attribution required but we record it), Pexels, Pixabay. Never Unsplash+ (paid) items.
- **Not allowed:** Pinterest, Google Images, stock sites behind a watermark. Pinterest only collects other people's copyrighted images; use it for *mood* only and find the equivalent on Unsplash/Pexels.
- **People:** real medical photography of identifiable patients needs a model release. Stock with releases is fine. Do not present photos as our actual patients or staff.
- **Final product:** replace stand-ins by a commissioned or licensed set (Mexican patients, MX clinic setting), decided with Marketing/Legal.

## Workflow

1. Define the shot (subject, mood, crop, where the text sits). Notices need a calm area for text.
2. Search `unsplash.com/s/photos/<term>` and `pexels.com/search/<term>`; open the photo page, confirm the licence line, note photographer and URL.
3. Download at ~900px wide (`?w=900&q=75` on images.unsplash.com), save to `<prototype>/project/assets/photos/` with a descriptive name, 100–150 KB each.
4. Record in `<prototype>/CREDITS.md`: file, photographer, source URL, licence.
5. Treat: crop to the slot, add a 60–70% scrim from the text side, keep faces away from the text, optional slight blur+saturate on the far edge so glass sits on top.
6. Use `loading="lazy"`, set `alt=""` for decorative, a real alt when it carries meaning.

## Subjects this app needs

Dentist and patient in consultation; person sleeping calmly (bedroom, soft light, no medical gear); morning light by a window; hands holding a phone; oral appliance/dental model close-up; clinic reception; person stretching in the morning; pharmacy/delivery parcel.
