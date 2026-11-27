CAR KITS - laser-cut car generator
==================================

A web generator for the Atomm platform. The user picks a car, its length, the
material (plywood, MDF or acrylic, with its finish), the kerf and the sheet
size, and exports ready-to-cut SVG sheets (1:1 in mm) with a fit test and, when
"Instruction manual" is on, the assembly manual as a PDF (cover, sheets, parts
list, one page per step). The manual comes only with the exported files. The kit
is made for 3 mm sheets only.

Cut lines: stroke #FE0002     Engraving: stroke #2366FF


RUN IT ON THIS COMPUTER
-----------------------
1. Install Node.js (version 18 or newer).
2. In this folder run once:      npm install
3. Start it:                     npm run dev
4. Open:                         http://localhost:5173

Outside Atomm the Export button downloads the files directly.


TEST IT INSIDE ATOMM
--------------------
1. Keep "npm run dev" running.
2. In the Atomm developer console create a generator (example name: car-kits).
3. Open:
   https://www.atomm.com/creativetools/community/generator/car-kits?local=http://localhost:5173/
   Inside Atomm the Export button is the platform button (Download / Open in Studio).


PUBLISH
-------
1. npm run build
2. Zip the CONTENTS of the "dist" folder (index.html must be at the top of the zip).
3. Upload the zip in the Atomm developer console with a title, a short description
   and a 4:3 cover image.


CHECKS
------
npm run check                             every car at several lengths:
                                          part overlaps, sheet packing, timing
npm run check -- bug 200 --svg         one size, writes the sheets to tools/out
npm run check:cuts                        no window, arch or opening touches a joint
npm run check:holes                       openings never meet or leave less than 0.8 mm between them
npm run typecheck                         TypeScript check of the whole project (also part of npm run build)


FOLDERS
-------
src/cars         one file per car, plus body.ts (sides, skin, floor, axles, wheels)
src/geom         shared parts: joints and slots, plates, lattice, splitting,
                 sheet packing, SVG export
src/view3d       3D preview and material textures
src/manual       the assembly manual (PDF), pictures taken from the 3D preview
src/materials.ts materials, finishes and their starting kerf
src/types.ts     the shared geometry types (parts, sheets, cars)
src/ui           controls, 2D sheets view, export view, tips
