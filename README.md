# studioya.github.io

Yarden Amir's website, served at https://yardenamir.com by GitHub Pages. The flyer lives at https://job.yardenamir.com.

## What it holds

- The site itself: the homepage (an animated 3D print of the G-code muddler), Work and a page per project, Research, Teaching, About, and Documents.
- The CV (`cv/`) and three portfolios (`lasers-ceramics/`, `parametric-objects/`, `aumbry-2.0/`), each as a web page with its PDF in `pdf/`.
- Redirects from the old Cargo site's addresses (`about-me/`, `craft/`, and so on) to their new pages.

English only for now; the Hebrew site will go under `he/`.

## Build scripts

The pages are generated, not written by hand. The scripts are in the flyer repo's `tools/` folder:

- `site2_data.py` reads the old site's content into one record per project.
- `site2_build.py` writes the pages.
- `site2_nest.py` adds the homepage animation.
- `site2_deploy.py` copies the build into this repo, dropping the test copy's `noindex`.

To rebuild, run the three build steps, then `site2_deploy.py <build folder> <this repo>`, and commit.
