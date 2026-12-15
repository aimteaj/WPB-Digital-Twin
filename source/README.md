# West Palm Beach | Lake Worth Lagoon

This is a geographic visualization adapted from elcronos and contributors’ [Perth Synthetic Reality](https://github.com/elcronos/perth-synthetic-reality). Its MIT license is included. See portable/credits.txt for the sky, ODbL map data and elevation credits. Original Perth prompt included as PROMPT.md for context.

## Explore

Run `python portable/bundle.py` from this directory and open `build/release/WPB-Expanded.html` in a current desktop browser with WebGL 2 and hardware acceleration. Python 3 alone is enough for this step. The page is self-contained. The browser uses a planar reflection pass for the lagoon, environment reflections for glass, and shadow maps. Render size follows the window and device scale up to 3840 × 2160.

Drag to orbit, scroll for distance and press Space to stop or resume the orbit. WASD translates the camera relative to the view. Q lowers the camera and E raises it. The eight presets reset the viewpoint. Move the slider from sunset to night. Position and altitude are approximate. The viewer allows travel through geometry.

## Rebuild the scene or run Metal

The 108 OpenFreeMap vector tiles and nine AWS Terrarium tiles are included for an offline rebuild. Install Python 3.11 or 3.12, then run from the project root in a virtual environment.

```sh
python -m pip install -r requirements.txt
mkdir -p data
python prepare.py
python bake.py
python sky.py
python portable/bundle.py
```

The intermediate layers file is a Python pickle. Generate it locally with prepare.py before running bake.py. The baked files in data take roughly 500 MB. Sky radiance is approximated from the bundled panorama. To fetch the original tile set again, tiles/fetch.py runs inside tiles and skips existing files. The snapshot URL may expire.

For a Mac supporting Metal ray tracing, install Xcode command line tools and Homebrew. After rebuilding the scene, run the following.

```sh
brew install sdl2-compat jpeg-turbo ffmpeg
bash build.sh
./build/perth view
./build/perth 3840 2160 4 0 959 film/frames
ffmpeg -framerate 24 -i film/frames/%04d.jpg -c:v libx264 -crf 17 -pix_fmt yuv420p WPB-Metal.mp4
```

The upstream binary name is retained. The 40-second camera path in src/camera.hpp has been replaced. The offline Metal shader traces reflections against the static geometry. The native target has not been compiled or tested on macOS for this adaptation.

## Browser video

For a short 4K orbit, first bundle the page. Install FFmpeg and use an empty frames directory. The script skips existing frames.

```sh
python -m pip install playwright
python -m playwright install chromium
python film.py 144
ffmpeg -framerate 24 -i frames/%04d.jpg -c:v libx264 -crf 17 -pix_fmt yuv420p WPB.mp4
```

## Coverage and assumptions

The local origin is near 26.712° N, 80.050° W. East, elevation and south correspond to X, Y and Z in metres. The local planar projection uses a rounded tile width of 2,184 metres. The modeled area extends approximately 12.4 km north and 12.7 km south and west of downtown and east across Palm Beach to the ocean. It includes parts of neighboring municipalities and excludes western portions of the city.

The November 2026 OpenFreeMap snapshot produced 114,454 rendered building polygons after filtering hidden features, invalid geometry and footprints below six square metres. The count includes parts and possible tile seams. It is not a census of unique structures. Heights use render_height, including defaults. Façades, rooftop equipment, lights, road widths and vehicles are synthetic. Cars loop on selected road segments without routing. Bridge decks use an approximate height. Terrain samples are clamped to 1–18 m, all water is at zero, and small elevation mismatches can leave roads or buildings partly buried or floating. Do not use for surveying, navigation or flood analysis.

## Expanded coverage

The original 64,454 polygons remain. The selection.py script takes the nearest 50,000 additional valid polygons outside the original 8.8 km square radius, ordered by maximum absolute east or south coordinate. It rejects exact normalized geometry duplicates among the additions and against the original set. The new presets show residential areas in each direction. The browser groups triangles into 1 km cells and skips distant geometry beyond the haze. Horizontal coordinates are quantized to half a metre. Building coverage stops at the selected boundary. The packaged camera recording script still follows the downtown orbit.
