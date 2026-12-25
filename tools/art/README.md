# The app's 3D pictures

`render.py` models and renders every picture in `assets/art` with [Blender](https://www.blender.org), in
NaukriSwitch's blue and orange. They are our own drawings: nothing is copied from another app or a stock site.
The app never runs this script; it only ships the finished `.webp` files.

To change a picture or add one (Python 3.13; Blender comes with the `bpy` package):

```bash
python3 -m venv .venv && .venv/bin/pip install bpy==5.3.1 pillow
```

```bash
.venv/bin/python tools/art/render.py assets/art rocket trophy
```

Leave out the names to draw them all (about 4 minutes). A new picture is a function in `render.py`, its
name in `ART` there, and a line in `src/components/ui/art-images.ts`.
