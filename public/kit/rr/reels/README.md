# Refresh Revive reel kit

The engine that made the approved Refresh Revive reels (reel1.py to reel6.py). Every new reel must be built with it, in the same style: 1080x1920, 30fps, 28 seconds, RR mark top left, gold progress bar, Archivo bold headline with a gold Cormorant italic line, BEFORE/AFTER wipes with counters, labelled clip scenes with a soft flash in, the 5.0 Google proof card, and the black CTA end card with the gold emblem.

## Setup

1. Download every file listed in `files.txt` from `https://app.ascdev.tech/kit/rr/reels/<path>` into one folder (keep `fonts/` and `ba/`).
2. `pip install --break-system-packages numpy pillow scipy` and make sure `ffmpeg` is installed. Pillow must open `.woff2` fonts (it does with a normal FreeType build; if not, `pip install --break-system-packages fonttools brotli` and convert the fonts to `.ttf` with fontTools).
3. Data folder (env `RR_DATA`, default `/tmp/rr/data/`): copy the kit's `ba/` into it, and make subfolders `vid/`, `big/` and `big2/`.
4. Footage: `footage.json` maps each name the templates use (`v67.mp4`, `v12.mov` ...) to its Google Drive file id in Paul's Drive. Download only the clips you use with the Google Drive connector (`download_file_content`), into `vid/` for `.mp4` and into both `big/` and `big2/` for `.mov`. Prefer clips under about 60 MB; most `.mp4` phone clips are 3 to 20 MB. If a large file will not download, pick another clip.

## Making a reel

- Copy the closest template (`reel4.py` before/after wipes, `reel5.py` explainer with a statement card, `reel6.py` sequence of clips) to a new file. Change only the clips, the start times, the words, the before/after pairs and the scene list. Keep scene lengths adding up to 28.0.
- `Clip(path, start_seconds, duration, speed, fx=horizontal focus 0-1, zoom, zoom_end)`. Do not use `framed=True` on portrait phone clips (it renders sideways).
- `pair(n, 'none'|'top'|'bottom')` splits `ba/<n>.jpg` (a side by side before and after) and trims a label strip. `photo(path)` loads a single image.
- `python3 reelN.py stills` writes a contact sheet to `/tmp/rNs.jpg`. LOOK AT IT before rendering. Reject any frame with: someone else's watermark or caption burned in, a house number, a visible street address, a customer's face, text over a busy area that is hard to read, a sideways or badly cropped clip, or a label that claims something the footage does not show.
- `python3 reelN.py render` renders scenes to `$RR_OUT/rN/` (default `/tmp/rr/out/rN/`) and writes `list.txt`.

## Music

Copy a `mN.json` and set: `seed` (new number each time), `style` (`house` upbeat, `cine` serious explainer, `lofi` relaxed day in the life), `drop` (seconds when the hook ends), `hits` (scene changes to accent) and `whoosh` (`[start, length]` on wipes). Then `python3 music_rr.py mN.json musicN.wav` (always exactly 28 s). Music is generated, so there are no copyright issues.

## Final file

```
ffmpeg -f concat -safe 0 -i rN/list.txt -i musicN.wav -map 0:v -map 1:a -c:v copy -af "loudnorm=I=-14:TP=-1.5:LRA=11" -c:a aac -b:a 192k -shortest -movflags +faststart out.mp4
```

A silent version (no `-i musicN.wav`, `-an`) is fine for one reel in three.
