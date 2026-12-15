# studioya.github.io

Yarden Amir's website, served at https://yardenamir.com by GitHub Pages. The flyer lives at https://job.yardenamir.com.

## What it holds

- The site itself: the homepage (an animated 3D print of the G-code muddler), Work and a page per project, Research, Teaching, Digital Tools, About, and Documents.
- The CV (`cv/`) and three portfolios (`lasers-ceramics/`, `parametric-objects/`, `aumbry-2.0/`), each as a web page with its PDF in `pdf/`.
- Redirects from the old Cargo site's addresses (`about-me/`, `craft/`, and so on) to their new pages.

English only for now; the Hebrew site will go under `he/`.

## Build scripts

The pages are generated, not written by hand. The scripts live here, in `_tools/` (the underscore keeps GitHub Pages from serving them). They moved from the flyer repo's `site-build-tools` branch in December 2026.

- `site2_data.py` reads the old site's content into one record per project.
- `site2_build.py` writes the pages (with `site_build.py`, the old site's parser, and `archived.json`, the projects archived on the review page).
- `site2_nest.py` adds the homepage animation (`site2_motion.py` was its prototype page).
- `site2_he.py`, `site2_he_cards.py`, `site2_he_strings.py` and `he_strings.py` make the Hebrew pages under `he/`.
- `slice_bowl.py` and `gcode_to_moves.py` turn the muddler bowl into the moves the homepage animation draws.
- `site2_tools.py` makes the Digital Tools section (`tools/`) and adds its link to the nav of every English page. It works on this repo itself, after the deploy, borrowing the page shell from the Documents page; its `TOOLS` list says which tools are shown and which are open. It also writes the muddler's page, `tools/muddler/`: the bench there (`bench.css`, `bench.js`, `bench-worker.js`, and `slicers.js`, which adds layer marks, straightens arcs, and reads the bead size for files from slicers the engine doesn't know) is kept by hand, and `muddle-engine.js` is the U1 viewer's own muddler, copied unchanged with `--engine <the viewer's index.html>` whenever the viewer's changes.
- `site2_deploy.py` copies the build into this repo, dropping the test copy's `noindex`. It only adds and overwrites files, so `_tools/` is left alone.

Each script's first lines say what it takes. To rebuild, run the build steps, then `python3 _tools/site2_deploy.py <build folder> .`, then `python3 _tools/site2_tools.py .`, and commit.
