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

## Site build inputs (noted 29 December 2026, updated 2 January 2027)

What happened: the build scripts (`build_v3.sh`, `build_he.sh`, `rebuild.sh`) and their inputs (the old site's text and
picture lists from Cargo, `site_content.json` and `site_media.json`; the review page's Hebrew store; the muddler toolpaths)
were kept in the working session's scratch folder, not in this repo. That folder lives on the session's cloud machine, which
is temporary: after the session sat idle from 26 to 28 December the machine was replaced, and only what had been pushed to
GitHub came back. Nothing was moved elsewhere: a search of the new machine, the studio's GitHub code and Google Drive found
no copies (Drive has the vase toolpath exports from the reel work, under names like `s-vase vessel ... sim 1.4 ...json`).

Archived (2 January 2027) in the private repository github.com/studioya/yardenamir-site-archive: a catalog of where
every part of the site lives and how to get it back (its README), the build scripts recovered from the session's log, the
review store, the muddler recordings and videos, and the bowl toolpath files.

Still here: every built page, all the pictures (`img/`), the PDFs, and the `_tools/` scripts. Until the inputs are
gathered again, small fixes go into both the `_tools/` source and the built pages by hand. From now on, anything the build
needs is kept in the repo.

The Digital Tools step no longer needs a workaround: since 2 January 2027 (PR 7) `site2_tools.py` takes its frame from the
research page and places its menu link after Research and Documents.

## End-of-rebrand updates (after the site changes go live; agreed 2 January 2027)

Once the held changes are live and settled: bring the "Yarden Amir" design system in line with the site as built; add
this month's rules to the yarden-design skill (layout before smaller text on phones, Hebrew mirroring of credits, arrows
and labels); add Yarden's word choices to yarden-hebrew-humanizer (מחקר יוצר, מייקינג, כלים, and the like); write the
yarden-voice skill from the approved English texts. Drafts go to Yarden before anything is replaced.
