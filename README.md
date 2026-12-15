# West Palm Beach in 3D

**A live, open-data digital twin of West Palm Beach, Florida, from FAU's I-SMART and the SPEED Lab.**

![The West Palm Beach skyline across the Lake Worth Lagoon at sunset, rendered by the twin](assets/img/hero.jpg)

114,454 building footprints around the Lake Worth Lagoon, built from OpenStreetMap data and rendered in the browser with WebGL 2, from sunset to civil dusk. The project site explains how the model is built, shows its coverage on an interactive map and opens eight viewpoints in a full-screen 3D viewer.

- **Project site:** `index.html` (published with GitHub Pages)
- **3D viewer:** `explore/` (deep links such as `explore/?view=1&night=0.5`)
- **Pipeline source:** `source/` (Python scene builder, WebGL viewer, native Metal renderer, bundled tiles)

## Publish on GitHub Pages

1. Create a repository (this one is `aimteaj/WPB-Digital-Twin`) and push the contents of this folder to the `main` branch.
2. In **Settings → Pages**, choose **Deploy from a branch**, branch `main`, folder `/ (root)`.
3. The site appears at `https://<owner>.github.io/<repository>/` within a minute or two.

All links are relative, so the site works under any repository name. Two places hold the absolute URL and should be updated if you use a different owner or repository name: the `og:image` tag near the top of `index.html` and the `howpublished` line in the citation block.

The largest file is `source/portable/city.gz` (18 MB), well under GitHub's 100 MB limit, so Git LFS is not needed. GitHub Pages serves it as raw gzip and the viewer decompresses it in the browser.

## Preview locally

```sh
python -m http.server 8000
# open http://localhost:8000/ and http://localhost:8000/explore/
```

The viewer must be served over HTTP. Opening the HTML file directly will not load the city mesh.

## What's in the site

| Section | What it shows |
| --- | --- |
| Hero | The live twin orbiting the Royal Park Bridge on capable desktops (a still render elsewhere), with the camera's coordinates |
| How it's built | Seven scroll-driven steps, each adding a layer drawn from the same 108 tiles: tile grid, terrain, water, streets, core buildings, expansion, final render |
| Sunset to night | Three real renders at fixed sun heights, blended with a slider, with the sun's altitude |
| Coverage map | Pan and zoom over the modeled area with layer toggles, the 8.8 km core boundary and the eight camera positions and fields of view |
| Viewpoints | Renders of the eight presets, sunset or night, each opening the viewer on that camera |
| Limits | What the model is and is not suitable for |
| Run it | Commands to view, rebuild, render natively and record video |
| About | I-SMART, the SPEED Lab, credits and a citation |

### The 3D viewer (`explore/`)

The viewer reads the scene straight from `source/portable/` (city mesh, sky and ground atlas), so rebuilding the pipeline updates the site. Compared with the bundled single-file page it adds streamed load progress, a viewpoint list (keys 1–8), a sun altitude readout, pinch zoom, a save-image button, a controls dialog and URL parameters:

| Parameter | Effect |
| --- | --- |
| `view=0…7` | Start at a preset viewpoint |
| `night=0…1` | Start with the sun lowered (1 is civil dusk, 6° below the horizon) |
| `cam=x,y,z,r,yaw,pitch` | Start from an exact orbit camera (metres east, up and south of 26.712° N, 80.050° W) |
| `embed=1` | Hide the interface and auto-orbit; used by the hero |

## How the site's images were made

Every image on the site comes from this project's own data:

- **Renders** (`assets/img/`) were captured from the WebGL viewer in headless Chrome at fixed cameras and sun heights.
- **Map layers** (`assets/map/`) were drawn from the bundled OpenFreeMap tiles with the same decoding, local projection and building selection as `source/prepare.py` and `source/selection.py`. The run reproduces the 64,454 core and 50,000 expansion footprints exactly. Summary figures are in `assets/data/meta.json`.

## Rebuild the scene

See [`source/README.md`](source/README.md) for the full pipeline (Python 3.11 or 3.12), the native Metal renderer and browser video capture.

## Limits

Footprints come from OpenStreetMap and include building parts and possible tile seams, so they are not a census of structures. Heights use render height with defaults where nothing is mapped. Façades, lights, rooftop equipment, road widths and vehicles are synthetic. Terrain is clamped to 1–18 m and water is flat at zero. **Do not use the model for surveying, navigation or flood analysis.**

## Credits and licences

- Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright). The adapted geographic database, including the portable city mesh and ground atlas and the map layers in `assets/map/`, is offered under the [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/).
- Vector tiles from [OpenFreeMap](https://openfreemap.org/) and OpenMapTiles.
- Elevation from AWS Terrain Tiles (Mapzen Terrarium, USGS and other sources).
- Sky: Industrial Sunset (Pure Sky) by Sergej Majboroda and Jarod Guest, Poly Haven, CC0.
- Renderer adapted from [Perth Synthetic Reality](https://github.com/elcronos/perth-synthetic-reality) by elcronos and contributors. Code is under the MIT License in [`LICENSE`](LICENSE).
- Overpass typeface, SIL Open Font License (`assets/fonts/OFL.txt`).

## Cite

```bibtex
@misc{wpb_twin_2026,
  title        = {West Palm Beach in 3D: An Open-Data Digital Twin of the Lake Worth Lagoon},
  author       = {{SPEED Lab} and {I-SMART}},
  organization = {Florida Atlantic University},
  year         = {2026},
  howpublished = {\url{https://aimteaj.github.io/WPB-Digital-Twin/}}
}
```

SPEED Lab: [speedlab.network](https://speedlab.network) · I-SMART: [fau.edu/smart](https://www.fau.edu/smart/)
