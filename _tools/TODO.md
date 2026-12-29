# Site to-do

Things set aside to finish later. Each line says what is waiting and how to pick it up.

## Teaching page (archived 26 December 2026)

The page at /teaching/ was too bare to show: a short list of experience, two course cards, and two "in preparation"
notes where the statement on teaching and the list of workshops should be. It is switched off, not deleted.

- What is off: the Teaching link in the menu, the Teaching door on the homepage, and the page itself. /teaching/ and
  /he/teaching/ send visitors to About. The two course pages are still online; their back link goes to About.
- To finish: write the statement on how Yarden teaches and the list of workshops he offers (`teaching()` in
  `_tools/site2_build.py`), then the Hebrew (through yarden-hebrew-humanizer).
- To bring it back: set `TEACHING = True` in `_tools/site2_build.py` and rebuild. The menu, the homepage door, and the
  page come back together.

## Site build inputs (noted 29 December 2026)

The scripts that rebuild the site from its sources (`build_v3.sh`, `build_he.sh`, `rebuild.sh`) and their inputs (the old
site's pictures in `site_img1600`, the portfolio crops and full pictures, the review page's Hebrew store, the muddler toolpaths
`cura_nosupport.json` and `vase.json`) lived in a working folder outside the repo and were lost when the working machine was
replaced. The built pages and the `_tools/` scripts are all here. Until the inputs are gathered again, small fixes go into both
the `_tools/` source and the built pages by hand (as the 28 December muddler fix did). `rebuild.sh` also lent the Digital Tools
step the research page's frame and moved its menu link after Research: see the notes in `_tools/site2_build.py`.
