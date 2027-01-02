#!/usr/bin/env python3
"""Website 2.0, step 2: the English site sorted by role (Work, Research, Teaching, About) instead of by material,
built from projects.json (site2_data.py) with the same skin as v1: tape labels, hang tags, hand-ruled lines, grain.

Pages: / · /work/ (one index, filtered by strand and material) · /work/<project>/ for every project · /research/ ·
/teaching/ · /about/ · and the old Cargo addresses (/craft/, /furniture/, ...) as redirects into the new ones.

Usage: site2_build.py <folder with site_content.json, site_media.json, mark.svg, no-orphans.js, site_img1600/>
                      <projects.json> <studioya.github.io checkout, for the portfolio covers> <out folder>"""
import html, json, os, re, shutil, sys
from PIL import Image as PILImage
SRC, DATA, SITE, OUT = sys.argv[1:5]
sys.argv = [sys.argv[0], SRC, OUT]
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import site_build as sb

# a credit on one photo rather than on the project's whole gallery
# photo credits, as the old site gave them. A caption under one photo there credits that photo only; a "Photos: X"
# line in a project's text credits all of its photos, so the page credits them in its facts (Photography) and no
# photo carries a corner credit. Taken from the old site's pages (site_old/), not from memory
PAGE_CREDITS = {'arms-race': 'Nadav Goren', 'jerusalem-design-week-2022': 'Dor Kedmi', 'hansen-10': 'Dor Kedmi',
                'display-case-for-guy-goldstein': 'Tal Nissim', 'wrapping-memory-pop-up': 'Ricky Rachman', 'produce-crate-trays': 'Ohad Kabri'}   # the whole page, contact sheet included (Yarden)
PHOTO_CREDITS = {
    'V1449692872591088195224513480662': 'Photo: Niv Vaknin',    # laser-glazed tiles: Yarden beside the wall
    'D1449703327965821500840145258454': 'Photo: Dor Kedmi',     # porcelain dishes
    'X1449703328002714988987564361686': 'Photo: Niv Vaknin',
    'S1449703328039608477134983464918': 'Photo: Niv Vaknin',
    'R1449703328021161733061273913302': 'Photo: Niv Vaknin',
    'W1475151394996298590328750802902': 'Photo: Dor Kedmi',     # terracotta centrepiece
    'J1475151395014745334402460354518': 'Photo: Dor Kedmi',
    'G1475195462128068369897253439446': 'Photo: Ohad Kabri',    # what makes you think this shit is easy
    'L1475195462201855346192091645910': 'Photo: Ohad Kabri',
    'E1475195462238748834339510749142': 'Photo: Dana Morag',
    'E1475195462220302090265801197526': 'Photo: Dana Morag',
    'M1444878273845142784075792058326': 'Photo: Dor Kedmi',     # M.Des graduate exhibition
    'V1495467462551765965946797098966': 'Photo: Yom Omer',      # seven species (hidden for now)
}
HIDE = {'the-digital-labour-of-a-thesis', 'seven-species', 'sailing-boat-jewellery-box', 'hamsas-for-naama-agasi', 'bicycle-gear-clocks', 'plaster-postcard-frames', 'geodesic-bowl'}   # projects kept in the data but left off the site
# process pictures from the thesis catch-all gallery, moved to the project they belong to
MOVE_PHOTOS = {'Y1522876075275604889405975627734': 'laser-glazed-tiles',   # the Midjourney illustrations behind the tiles
               'Q1513378160955443648773689903062': 'laser-glazed-tiles',   # a tile illustration traced into colour-separated vectors
               'P1522876075294051633479685179350': 'porcelain-dishes',     # Illustrator sheet of six plate designs
               'M1522881311402356955935911380950': 'terracotta-centrepiece'}   # Rhino, the tower's pattern on two tapered strips
# pictures shown twice: dropped where they are a copy of another project's photo
DROP_PHOTOS = {'ai-totems': {'I1513386243931315122751307450326'},   # the orange render: the red 3D print stays (Yarden)
               'bench-for-valeri-bolutin': {'Y1446485078410020458254781319126'},   # Naama Agasi's Fresh Paint exhibit: shared the old site's gallery, not the bench (Yarden)
               'assorted-bowls': {'F1471737709971562594149446125526'},   # the oak bowl with black and white middle rings (Yarden)
               'produce-crate-trays': {'O1484703428189755839306472032214'},   # the green-lined tray: a different crate from the floral trio (Yarden)
               'the-digital-labour-of-a-thesis': {'G1522876348305863924381049096150',    # = porcelain dishes
                                                  'W1513381367516072493557628209110',    # = laser-glazed tiles
                                                  'O1522881188251893519850944792534',    # = terracotta centrepiece
                                                  'O1522868674312755308617900427222',    # Illustrator, orange circle and patterns: removed (Yarden)
                                                  'W1522882511787334064437563688918',    # Grasshopper definition: removed (Yarden)
                                                  'R1522868674331202052691609978838',    # to Creative research, below
                                                  'K1522869742028749039000457512918'}}   # to Creative research, below
def about_fix(t):
    """About text as Yarden has since corrected it on the canvas"""
    return re.sub(r'a weekend gamer, I collect vinyl records, and I am especially fond of my pet\s+cat\s+Spinach\.',
                  'a weekend gamer, and a collector of vinyl records. I live with my talented partner, Yael Rasner, and I am especially fond of our cat, Spinach.', t)
# projects in the wrong category on the old site
STRAND_FIX = {'ai-totems': 'code'}   # Yarden's own AI-to-STL generator; he didn't teach it (canvas comment)
# wording on the old site that has dated
TEXT_FIX = {'what-makes-you-think-this-shit-is-easy': [('<i>WHAT MAKES YOU THINK THIS SHIT IS EASY</i>', 'WHAT MAKES YOU THINK THIS SHIT IS EASY')],   # work titles are not italic
            'laser-glazed-tiles': [('<i>Young adult operating a soldering iron</i>', 'Young adult operating a soldering iron')],
            'jewish-or-democratic': [('the attempted judicial overhaul by the current Israeli government', 'the Israeli government\'s attempted judicial overhaul of 2023')]}
# the review page (Yarden's checked cards), when its store is given: REVIEW_STORE=<folder of <slug>.json>. It overrides
# titles, texts, facts, categories, filters, named works, nesting, and archiving; see the import below
REVIEW = {}
if os.environ.get('REVIEW_STORE'):
    for _f in sorted(os.listdir(os.environ['REVIEW_STORE'])):
        if _f.endswith('.json'): REVIEW[_f[:-5]] = json.load(open(os.path.join(os.environ['REVIEW_STORE'], _f)))
    HIDE = HIDE | {k for k, d in REVIEW.items() if d.get('archived')}   # archived on the review page: off the site
ARCHIVED = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'archived.json')   # projects archived on the review page, copied from its store before each build
if os.path.exists(ARCHIVED): HIDE = HIDE | set(json.load(open(ARCHIVED)))
P = [p for p in json.load(open(DATA)) if p['slug'] not in HIDE]
for p in P:
    p['credit'] = ''   # the old site's gallery-wide line is replaced by PAGE_CREDITS and PHOTO_CREDITS above
    p['items'] = [i for i in p['items'] if i not in DROP_PHOTOS.get(p['slug'], ())]
    for i, to in MOVE_PHOTOS.items():
        if i in p['items'] and p['slug'] != to:
            p['items'].remove(i)
    for i, to in MOVE_PHOTOS.items():
        if p['slug'] == to and i not in p['items']:
            p['items'].append(i)   # process pictures after the finished piece
    p['strand'] = STRAND_FIX.get(p['slug'], p['strand'])
    for a, b in TEXT_FIX.get(p['slug'], []):
        p['text'] = [t.replace(a, b) for t in p['text']]
# how each piece was made, split out of the old materials line: slug -> (materials, methods)
METHODS = {'laser-glazed-tiles': ('ceramic tiles', 'laser glazing'),
           'seven-species': ('ceramic tiles, plates, and cups', 'laser glazing'),
           'the-laser-at-work': ('', 'video projection'),
           'what-makes-you-think-this-shit-is-easy': ('plywood', 'CNC'),
           'geodesic-bowl': ('laser-cut parts, string', 'laser cutting, parametric design'),
           'handmade-dovetail': ('3D prints', '3D printing, parametric design'),
           'woven-in-code': ('pine', 'CNC milling, parametric design'),
           'cave-painting-to-cnc': ('clay tablet', 'CNC milling from a bitmap height map'),
           'g-code-muddler': ('3D print', 'G-code programming, 3D printing'),
           'gallery-benches': ('pine, walnut varnish', 'parametric programming'),
           'coral-candelabra': ('PLA', '3D printing'),
           'bar-mitzvah-gift': ('cherry, 3D-printed inlay, walnut splines', '3D printing')}
for p in P:
    p['materials'], p['methods'] = METHODS.get(p['slug'], (p['materials'], ''))
    if p['slug'] == 'coral-candelabra':   # shown as the first of the two iterations on the merged page
        p['title'] = 'First iteration, in PLA'
# projects that never were on the old site, with pictures added to site_img1600 under these names
NEW = [dict(slug='clay-candelabra', title='Second iteration, in clay', own_title='', strand='experiments', tags=[], year='2026',
            materials='clay', methods='3D printing (3D Potterbot 10 XL), G-code generated in Python', client='', credit='',
            items=['CLAYCAND%02d' % i for i in range(1, 9)], old_page='',
            text=['This is the coral candelabra in clay, with nine branching tubes, printed on the 3D Potterbot 10 XL in Bezalel\'s workshop from G-code I wrote myself. '
                  'Cura kept leaving strings and blobs, because a ram pushes clay that compresses and answers late. So I wrote a small slicer in Python. '
                  'It finds each tube in every slice, props the crotches with hidden corbels that step out 1.5mm per layer, and draws each layer as one '
                  'continuous line, so the nozzle rarely has to stop. When it does stop, it pulls the clay back while still moving along the wall, and pushes '
                  'it out again while already moving on. Six short test prints set the numbers. The retraction, for example, is 2500 units, halfway between '
                  'the two best of four tested values: 1500, 2000, 3000, and 4000.']),
       dict(slug='jubilee-clip-rings', title='Jubilee clip rings', own_title='', strand='experiments', tags=[], year='2025',
            materials='jubilee clips, gold', methods='media blasting, gold plating', client='', credit='',
            items=['G2502120000000000000000000000001', 'G2502120000000000000000000000002', 'G2502120000000000000000000000003'], old_page='',
            text=['Jubilee clips turned into gold rings, simply by media blasting and then gold plating. '
                  'The design keeps the clip\'s own adjustment, so each ring is sized to the finger it is made for.']),
       dict(slug='seat-numbers-for-the-karon-theatre', title='Seat numbers for the Karon Theatre', own_title='', strand='commissions', tags=[], year='2022',
            materials='brass', methods='photochemical etching', client='', credit='',
            items=['K2203160000000000000000000000001'], old_page='',
            text=['Row and seat numbers for the Karon Theatre, a children\'s theatre in Jerusalem. Karon means carriage, '
                  'and the theatre asked me to produce its numbers. I made them by photochemical etching on brass.'])]
# photos added to an existing project after the old site (each file in site_img1600/ and full/, by its made-up hash)
ADD_PHOTOS = {'bench-for-valeri-bolutin': ['V2612130000000000000000000000001'],
              'produce-crate-trays': ['C2612130000000000000000000000001'],   # the A3 contact sheet of every crate collected and photographed (M.Des, November 2021), in the gallery (Yarden)
              'ai-totems': ['Z1513397775821139081908952434646']}   # ten inputs and their totems: in the old page's media library (student-totems.png) but never placed, though its text points to it
# a picture that needs room of its own (a contact sheet, a chart): a full-width figure under the text, with a caption
FIGURES = {}   # the A3 contact sheet of every crate collected and photographed (M.Des, November 2021), from Yarden's email to the print shop
# old-site photos swapped for a crop of themselves (the crop in site_img1600/ under a made-up hash)
CROPPED = {'Q1475202043963247357612689131478': 'Q2612130000000000000000000000001',   # Throwing Stones: closer on the window and the rolls (Yarden)
           'X1475202043852566893170431821782': 'X2612130000000000000000000000001'}
for p in P:
    for old, new in CROPPED.items():
        if old in p['items']:
            w, h = PILImage.open(os.path.join(sb.IMG_DIR, sb.FILES[new])).size
            sb.media[new] = dict(w=w, h=h); p['items'] = [new if i == old else i for i in p['items']]
            if old in PHOTO_CREDITS: PHOTO_CREDITS[new] = PHOTO_CREDITS[old]   # the bench during installation, from Yarden's Google Photos, colour-matched to the old site's photo
for p in P:
    for i in ADD_PHOTOS.get(p['slug'], []):
        w, h = PILImage.open(os.path.join(sb.IMG_DIR, sb.FILES[i])).size
        sb.media[i] = dict(w=w, h=h); p['items'] = p['items'] + [i]
for n in NEW:
    for i in n['items']:
        w, h = PILImage.open(os.path.join(sb.IMG_DIR, sb.FILES[i])).size
        sb.media[i] = dict(w=w, h=h)
    P.append(n)
# the Work page's filters. Material: what a piece is made of. Method: how it was made. Each project's tags below were
# checked one by one against its own text (and, for the thesis pieces, the Lasers x Ceramics portfolio); "?" notes
# mark a guess for Yarden to confirm
MATS = [('wood', 'Wood'), ('clay', 'Clay'), ('metal', 'Metal'), ('plastic', 'Plastic'), ('plaster', 'Plaster'), ('textile', 'Leather & textile'), ('digital', 'Digital'), ('mixed', 'Mixed')]
METHS = [('woodworking', 'Woodworking'), ('turning', 'Turning'), ('metalwork', 'Metalwork'), ('casting', 'Casting'), ('cnc', 'CNC milling'),
         ('laser', 'Laser'), ('etching', 'Etching'), ('plating', 'Plating'), ('3d-printing', '3D printing'), ('parametric', 'Parametric design'), ('ai', 'AI'), ('reuse', 'Reuse'), ('video', 'Video')]
TAGS = {   # slug: (materials, methods)
    'laser-glazed-tiles': ('clay', 'laser ai'),
    'porcelain-dishes': ('clay', 'laser parametric'),                 # "generative art and laser etching"
    'terracotta-centrepiece': ('clay', 'laser parametric'),           # "a parametric model", laser etched
    'the-laser-at-work': ('clay', 'video laser'),
    'what-makes-you-think-this-shit-is-easy': ('wood', 'cnc video'),  # carved by CNC, the CAD and CAM screen recording
    'two-lack-tables': ('wood', 'woodworking video reuse'),
    'haggadah-pot-holders': ('clay', 'laser'),                        # the retail series in the Lasers x Ceramics portfolio
    'laser-cutting-for-visual-communication': ('', 'laser'),
    'geodesic-bowl': ('mixed', 'laser parametric'),
    'handmade-dovetail': ('plastic', '3d-printing parametric'),
    'woven-in-code': ('wood', 'cnc parametric'),
    'cave-painting-to-cnc': ('clay', 'cnc parametric'),
    'g-code-muddler': ('plastic', '3d-printing parametric'),
    'ai-totems': ('plastic', 'ai parametric 3d-printing'),
    'jewish-or-democratic': ('clay', 'laser'),                        # the portfolio: the same method on earthenware
    'an-expedited-naturalization-kit-for-entry-into-t': ('mixed', ''),   # ? method not in the text
    'throwing-stones': ('mixed', ''),                                  # ?
    'arms-race': ('mixed', ''),                                        # ?
    'jerusalem-design-week-2022': ('metal mixed', 'reuse'),
    'hansen-10': ('wood', 'parametric cnc laser'),
    'm-des-graduate-exhibition': ('mixed', ''),
    'display-case-for-guy-goldstein': ('wood metal plastic', 'woodworking 3d-printing cnc'),
    'wrapping-memory-pop-up': ('mixed', ''),                           # ?
    'bench-for-valeri-bolutin': ('wood', 'woodworking'),
    'oak-desk-revisited': ('wood', 'woodworking'),                     # ? the new legs' material is not named
    'meditation-seat': ('wood textile', 'woodworking reuse'),          # an old leather apron
    'gallery-benches': ('wood', 'cnc parametric'),
    'television-console': ('wood plastic', 'woodworking'),
    'reception-desk-for-hansen-house': ('wood', 'woodworking'),
    'turntable-console': ('wood metal', 'woodworking metalwork'),
    'floating-television-console': ('wood metal', 'woodworking metalwork'),
    'walnut-coffee-table': ('wood', 'woodworking'),
    'round-dinner-table': ('wood metal', 'woodworking metalwork'),
    'leftover-butcher-block': ('wood', 'woodworking reuse'),
    'album-holder-for-5-vinyl-records': ('wood', 'woodworking reuse'),
    'produce-crate-trays': ('wood textile', 'woodworking'),
    'aromatherapy-case': ('wood textile', 'woodworking'),
    'beech-butcher-block': ('wood', 'woodworking reuse'),              # offcuts
    'bar-mitzvah-gift': ('wood plastic', 'woodworking 3d-printing'),
    'sapele-chopping-board': ('wood metal plastic', 'woodworking 3d-printing'),
    'stash-case': ('wood plastic plaster textile', 'woodworking 3d-printing casting'),
    'assorted-bowls': ('wood plastic', 'turning'),
    'walnut-picture-frame': ('wood', 'woodworking'),
    'bits-and-bobs': ('wood plaster', 'woodworking casting'),
    'brass-seat-chair': ('metal wood', 'reuse metalwork'),
    'junkyard-steel-pedestals': ('metal', 'metalwork reuse'),
    'coral-candelabra': ('plastic', '3d-printing parametric'),
    'clay-candelabra': ('clay', '3d-printing parametric'),
    'jubilee-clip-rings': ('metal', 'plating reuse'),                    # hardware turned jewellery
    'seat-numbers-for-the-karon-theatre': ('metal', 'etching'),
}
for p in P:
    if p['slug'] in TAGS:
        m, h = TAGS[p['slug']]
        p['tags'], p['mtags'] = m.split(), h.split()
    else:
        p.setdefault('mtags', [])
# the review page's cards over the old site's data. A card holds what the site said when it was seeded, as Yarden
# corrected it, so its fields win; "newtext" is the rewritten text (paragraphs split by a blank line, *name* in italics)
REVIEW_CATS = ['research', 'code', 'commissions', 'retail', 'spaces', 'statements', 'experiments', 'teaching']
def review_cats(d):
    cats = [c for c in REVIEW_CATS if c in (d.get('categories') or [])] or ([d['category']] if d.get('category') else [])
    if d.get('category') in cats: cats.remove(d['category']); cats.insert(0, d['category'])   # the old category stays the main one
    return cats
for p in P:
    p['cats'] = [p['strand']]
    d = REVIEW.get(p['slug'])
    if not d or p['slug'] == 'coral-candelabra': continue   # that card is the whole merged page's: it is read with MERGE below
    if (d.get('title') or '').strip(): p['title'] = p['own_title'] = d['title'].strip()
    cats = review_cats(d)
    if cats: p['strand'], p['cats'] = cats[0], cats
    p['tags'], p['mtags'] = list(d.get('mat_tags') or []), list(d.get('method_tags') or [])
    p['year'] = (d.get('year') or '').strip()
    p['materials'], p['methods'] = (d.get('materials') or '').strip(), (d.get('methods') or '').strip()
    nt = (d.get('newtext') or '').strip()
    if nt:
        p['text'] = [html.escape(re.sub(r'\s*\n\s*', ' ', x.strip()), quote=False) for x in re.split(r'\n\s*\n', nt) if x.strip()]
# projects shown together on one page, each kept as its own section (pictures, text, materials)
MERGE = [dict(slug='coral-candelabra', title='Coral candelabra', parts=['coral-candelabra', 'clay-candelabra'],
              lead='One coral candelabra, 3D printed twice: first in PLA, as a finalist in Bezalel Academy\'s annual candelabra contest, then in clay, for a candelabra exhibition at Bezalel where it was shown.'),
         dict(slug='creative-research', title='Creative research', parts=['handmade-dovetail', 'woven-in-code', 'cave-painting-to-cnc', 'ai-totems'],
              lead='Four studies from teaching myself parametric design: a dovetail, a weave, a cave painting carried into clay, and a generator of AI totems. Each was made in code, then by machine.')]
for m in MERGE:
    nested = sorted((d.get('n', 0), k) for k, d in REVIEW.items() if d.get('part_of') == m['slug'] and not d.get('archived'))
    if nested: m['parts'] = [k for _, k in nested]
    md = REVIEW.get(m['slug'], {})
    if (md.get('newtext') or '').strip() and m['slug'] != 'coral-candelabra': m['lead'] = md['newtext'].strip()
    if (md.get('title') or '').strip(): m['title'] = md['title'].strip()
    parts = [p for s in m['parts'] for p in P if p['slug'] == s]   # an archived part simply drops out
    if not parts: continue
    at = P.index(parts[0])
    tags = []
    mtags = []
    for x in parts:
        tags += [t for t in x['tags'] if t not in tags]
        mtags += [t for t in x.get('mtags', []) if t not in mtags]
    merged = dict(slug=m['slug'], title=m['title'], own_title='', strand=parts[0]['strand'], tags=tags, mtags=mtags, year='',
                  materials=m.get('materials') or ', '.join(x['materials'] for x in parts if x['materials']),
                  methods=', '.join(dict.fromkeys(t.strip() for x in parts for t in x['methods'].split(',') if t.strip())), client='', credit='',
                  items=parts[0]['items'], text=[m['lead']], old_page=parts[0]['old_page'], parts=parts, process=m.get('process', []))
    merged['cats'] = [merged['strand']]
    if md:   # the merged page's own card: its categories and filters
        cats = review_cats(md)
        if cats: merged['strand'], merged['cats'] = cats[0], cats
        if md.get('mat_tags'): merged['tags'] = list(md['mat_tags'])
        if md.get('method_tags'): merged['mtags'] = list(md['method_tags'])
    P = [x for x in P if x not in parts]
    P.insert(at, merged)
BY = {p['slug']: p for p in P}
STRANDS = [('research', 'Research'), ('code', 'Code'), ('commissions', 'Commissions'), ('retail', 'Retail'), ('spaces', 'Spaces'),
           ('statements', 'Statements'), ('experiments', 'Experiments'), ('teaching', 'Teaching')]
SNAME = dict(STRANDS)
THESIS_PDF = '/pdf/the-craft-of-crafting.pdf'   # the MDes thesis, copied from the old site's file server
PORTFOLIOS = [dict(slug='lasers-ceramics', title='Lasers × Ceramics', strand='research', tags=['clay'], cover='eccb84eb79c9abdf3abbe1850363e982.jpg',
                   line='Glazing clay with a laser, using nothing but the clay itself, then carrying the method into wall pieces, tableware, and a retail series.'),
              dict(slug='parametric-objects', title='Parametric Objects', strand='code', tags=['digital'], cover='f4b931c7b4fbd2fe755cb6af756c3696.jpg',
                   line='Grasshopper and Python scripts that encode pattern, randomness, and meaning into made things, shown step by step.'),
              dict(slug='aumbry-2.0', title='Aumbry 2.0', strand='code', tags=['wood', 'digital'], cover='crop/aumbry-card.jpg', facts='(2025; three-ply oak & anodised aluminium T-tracks)',
                   line='A late-medieval food cupboard, redesigned for digital fabrication: each hand-made feature of the original answered by its machine-age counterpart.')]
# The teaching page is archived (26 December 2026): too bare to show yet. Its code stays here; with TEACHING off it is not built,
# nothing links to it, and /teaching/ sends visitors to /about/. To bring it back: finish teaching() below, set TEACHING = True,
# rebuild. Reminder in _tools/TODO.md
TEACHING = False
SIX = ['laser-glazed-tiles', 'what-makes-you-think-this-shit-is-easy', 'g-code-muddler', 'aumbry-2.0', 'gallery-benches', 'porcelain-dishes']
VALUES = [('machine-made', 'Machine-made can be crafted', 'In the M.Des research I developed a means to selectively glaze ceramic material, “in a bid to create digital art that can be evaluated as if it were crafted by traditional means.”', '/work/laser-glazed-tiles/', 'Laser-glazed tiles'),
          ('labour', 'Show the labour', 'A machine-made piece hides the work behind it. “A small project that seeks to protest the transparency of digital crafts” led to the thesis.', '/work/what-makes-you-think-this-shit-is-easy/', 'What makes you think this shit is easy'),
          ('say', 'Design should say something', '“I believe that design is a platform that should be used to effect change.”', '/work/?strand=statements', 'Statements'),
          ('teach', 'Craft is an approach, not a genre', '“It is important for me to demonstrate how important it is to educate to digital craftsmanship.”', '/teaching/' if TEACHING else '/about/', 'Teaching' if TEACHING else 'About me')]
EMAIL, INSTAGRAM = sb.EMAIL, sb.INSTAGRAM
WHATSAPP = 'https://wa.me/972524251299'   # the number on the portfolio PDFs
# the site's fonts plus IBM Plex Sans Hebrew, for the Hebrew link in the nav
FONTS = sb.FONTS.replace('&amp;display=swap', '&amp;family=IBM+Plex+Sans+Hebrew:wght@500&amp;display=swap')
ROLE = sb.ROLE
REDIRECTS = {'craft': '/research/', 'digital-ceramics': '/work/?strand=research', 'digital-crafts': '/work/?strand=code',
             'critical-design': '/work/?strand=statements', 'designing-spaces': '/work/?strand=spaces', 'furniture': '/work/?strand=commissions',
             'woodworking': '/work/?material=wood', 'mixed-materials': '/work/?strand=experiments', 'about-me': '/about/',
             'work/cave-painting-to-cnc': '/work/creative-research/#cave-painting-to-cnc', 'work/ai-totems': '/work/creative-research/#ai-totems'}   # moved into Creative research, December 2026

MENU_JS = r"""
(() => {   /* the phone's carousel: a count under each strip of pictures, "2 / 5", following the picture nearest the middle */
  if (!matchMedia('(max-width: 700px)').matches) return;
  document.querySelectorAll('.gallery').forEach((g) => {
    const figs = [].slice.call(g.querySelectorAll('figure')); if (figs.length < 2) return;
    const n = document.createElement('p'); n.className = 'carn'; n.setAttribute('aria-hidden', 'true'); g.after(n);
    g.setAttribute('role', 'group'); g.setAttribute('aria-roledescription', 'carousel'); g.tabIndex = 0;
    let wait = 0;
    const say = () => { wait = 0; const r = g.getBoundingClientRect(), mid = r.left + r.width / 2; let best = 0, bd = Infinity;
      figs.forEach((f, i) => { const q = f.getBoundingClientRect(), d = Math.abs(q.left + q.width / 2 - mid); if (d < bd) { bd = d; best = i; } });
      n.textContent = (best + 1) + ' / ' + figs.length; };
    g.addEventListener('scroll', () => { if (!wait) wait = requestAnimationFrame(say); }, { passive: true });
    /* a swipe that is not a real finger (the phone preview turns a mouse drag into touch events and scrolls the strip itself, a little at a time)
       would be pulled back to the same picture after every step by the snapping: so the snap lets go while such a swipe lasts, and once the strip
       has come to rest it settles on the nearest picture. Real fingers scroll natively and are left alone */
    let settle = 0;
    const nearest = () => { const r = g.getBoundingClientRect(), mid = r.left + r.width / 2; let best = figs[0], bd = Infinity;
      figs.forEach((f) => { const q = f.getBoundingClientRect(), d = Math.abs(q.left + q.width / 2 - mid); if (d < bd) { bd = d; best = f; } }); return best; };
    const land = () => { const f = nearest(), r = g.getBoundingClientRect(), q = f.getBoundingClientRect();
      g.scrollBy({ left: (q.left + q.width / 2) - (r.left + r.width / 2), behavior: 'smooth' });
      setTimeout(() => { g.style.scrollSnapType = ''; }, 450); };
    g.addEventListener('touchstart', (e) => { if (e.isTrusted) return; clearTimeout(settle); g.style.scrollSnapType = 'none'; }, { passive: true });
    g.addEventListener('touchend', (e) => { if (e.isTrusted) return;
      const wait2 = () => { clearTimeout(settle); settle = setTimeout(() => { g.removeEventListener('scroll', wait2); land(); }, 160); };
      g.addEventListener('scroll', wait2, { passive: true }); wait2(); }, { passive: true });
    say();
  });
})();
(() => {   /* a picture that has not arrived shows as an empty hatched frame, never as a broken-picture icon (Yarden, 20 December 2026: phones on
     bad coverage). A picture that fails is asked for again a few times, further apart each time, and at once when the connection returns */
  const blank = (im) => 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + (+im.getAttribute('width') || 3) + ' ' + (+im.getAttribute('height') || 2) + '"/>');
  const watch = (im) => {
    if (im.dataset.w) return; im.dataset.w = '1';
    const src = im.getAttribute('src'); if (!src || src.indexOf('data:') === 0) return;
    if (im.complete && im.naturalWidth) return;
    let tries = 0, out = false;
    const fail = () => { out = true; im.src = blank(im); if (tries++ < 5) setTimeout(() => { if (out && im.isConnected) { out = false; im.src = src; } }, 1500 * tries * tries); };
    im.classList.add('wait');
    im.addEventListener('load', () => { if (!out) im.classList.remove('wait'); });
    im.addEventListener('error', () => { if (!out) fail(); });
    addEventListener('online', () => { if (out) { tries = 0; out = false; im.src = src; } });
    if (im.complete && !im.naturalWidth) fail();   /* it had already failed before this script ran */
  };
  document.querySelectorAll('img').forEach(watch);
})();
(() => {   /* on a phone the links fold into a menu behind a three-line button (Yarden, 19 December 2026); without this script they stay as they were */
  const top = document.querySelector('header.top'), b = top && top.querySelector('.navtoggle'), n = top && top.querySelector('.nav');
  if (!b || !n) return;
  top.classList.add('hasmenu');
  const set = (o) => { b.setAttribute('aria-expanded', o); n.classList.toggle('open', o); };
  b.addEventListener('click', () => set(b.getAttribute('aria-expanded') !== 'true'));
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && b.getAttribute('aria-expanded') === 'true') { set(false); b.focus(); } });
  document.addEventListener('click', (e) => { if (!top.contains(e.target)) set(false); });
})();
document.querySelectorAll('.cmenu').forEach((m) => {   /* the Contact menu: opens on click, closes on Escape or a click elsewhere */
  const b = m.querySelector('button'), l = m.querySelector('.menu');
  const set = (o) => { b.setAttribute('aria-expanded', o); l.hidden = !o; };
  b.addEventListener('click', () => { const o = l.hidden; set(o); if (o) l.querySelector('a').focus({ preventScroll: true }); });
  document.addEventListener('click', (e) => { if (!m.contains(e.target)) set(false); });
  m.addEventListener('keydown', (e) => { if (e.key === 'Escape') { set(false); b.focus(); } });
});
"""

CSS2 = """
html { scrollbar-gutter: stable; }   /* keep room for the scroll bar on every page, so the layout does not jump when it appears */
.nav .lang { font: 500 16px/1.2 'IBM Plex Sans Hebrew', var(--mono); position: relative; top: -2px; }   /* onto the English items' baseline */
.foot-ask h2 { margin: 0 0 18px; font-size: 28px; font-weight: 500; }
/* a project page that asks "Something like this, for you?" does not ask again in its footer (Yarden, 20 December 2026, phones and desktop): one call to action, one button */
body:has(.cta) .foot-ask { display: none; }
.foot-go { display: flex; flex-wrap: wrap; align-items: center; gap: 14px 22px; margin: 0; }   /* Hebrew one size up, in its own face */
/* Contact: a secondary button that opens a short menu */
.cmenu { position: relative; }
.nav .contact { display: inline-flex; align-items: center; gap: 8px; border: 1px solid var(--ink); padding: 6px 12px; text-decoration: none;
  font: inherit; color: var(--ink); background: transparent; border-radius: 0; cursor: pointer; }
.nav .contact svg { transition: transform .15s; }
.nav .contact[aria-expanded="true"] { background: var(--ink); color: var(--on-ink, #fff); }
.nav .contact[aria-expanded="true"] svg { transform: rotate(180deg); }
.nav .contact:focus-visible, .menu a:focus-visible { outline: 2px solid var(--ink); outline-offset: 2px; }
.menu { position: absolute; right: 0; top: calc(100% + 6px); z-index: 30; min-width: 100%; margin: 0; padding: 0; list-style: none; background: #ffffff; border: 1px solid var(--ink); }
.menu[hidden] { display: none; }
.nav .menu a { display: block; padding: 10px 14px; white-space: nowrap; text-decoration: none; }
.menu li + li a { border-top: 1px solid rgba(38,36,34,.18); }
/* phones: the links behind a three-line button, opening as a list under the header */
.navtoggle { display: none; }
.carn { display: none; }
@media (max-width: 1000px) {   /* the menu folds behind the three-line button up to 1000px wide: between 900 and 1000 the links did not fit on one row and Contact dropped (2 January 2027) */
  .top.hasmenu { position: relative; z-index: 30; flex-direction: row; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0; }
  .top.hasmenu .navtoggle { display: inline-flex; align-items: center; justify-content: center; width: 44px; height: 44px; padding: 0; border: 1px solid var(--ink); border-radius: 0; background: #ffffff; color: var(--ink); cursor: pointer; }
  .top.hasmenu .navtoggle[aria-expanded="true"] { background: var(--ink); color: #ffffff; }
  .navtoggle path { transition: transform .15s, opacity .15s; transform-origin: 11px 11px; }
  .navtoggle[aria-expanded="true"] .l1 { transform: translateY(5px) rotate(45deg); } .navtoggle[aria-expanded="true"] .l2 { opacity: 0; } .navtoggle[aria-expanded="true"] .l3 { transform: translateY(-5px) rotate(-45deg); }
  .navtoggle:focus-visible { outline: 2px solid var(--ink); outline-offset: 2px; }
  /* the open menu lies over the page instead of pushing it down (Yarden, 19 December 2026) */
  .top.hasmenu .nav { display: none; position: absolute; top: 100%; left: 0; right: 0; z-index: 30; box-sizing: border-box; padding: 0 16px 14px; flex-direction: column; flex-wrap: nowrap; gap: 0; font-size: 16px; background: #ffffff; border-top: 1px solid var(--ink); border-bottom: 1px solid var(--ink); box-shadow: 0 14px 24px rgba(38,36,34,.16); max-height: calc(100vh - 100%); max-height: calc(100dvh - 80px); overflow-y: auto; }
  .top.hasmenu .nav.open { display: flex; }
  .top.hasmenu .nav > a { padding: 13px 2px; border-bottom: 1px solid rgba(38,36,34,.18); }
  .top.hasmenu .nav .lang { top: 0; font-size: 18px; }
  .top.hasmenu .cmenu { padding: 12px 0 2px; }
  .top.hasmenu .nav .contact { padding: 9px 12px; font-size: 15px; }
  .top.hasmenu .menu { position: static; margin-top: 8px; }
}
@media (min-width: 901px) and (max-width: 1000px) { .top.hasmenu .nav { padding-left: 44px; padding-right: 44px; } }   /* the open menu lines up with the header, which has 48px sides from 901px */
@media (max-width: 700px) { .carn { display: block; } }
img { color: transparent; }   /* the alt text is for readers and screen readers, not drawn in the frame while a picture loads */
img.wait { background: repeating-linear-gradient(45deg, rgba(38,36,34,.07) 0 1.5px, transparent 1.5px 7px) #efebe4 !important; }   /* the empty frame: paper, lightly hatched */
.fclear { display: none; }   /* phones only, beside the count, while a filter is chosen */
@media (max-width: 700px) {
  /* phones (Yarden, 20 December 2026): half the space above a page's heading, and the Work page's three rows of filter tags fold into three
     drop-downs on one row (the script adds .drops; without it the rows stay as they were), so the gallery starts on the first screen */
  .page-head { padding-top: 24px; }
  /* a project page on a phone, tighter (Yarden, 20 December 2026): the facts' rows closer together, a little less under the text,
     and far less between the closing question and the footer */
  main dl.facts, .wrap dl.facts { row-gap: 2px; }
  .ptitle ~ .two { padding-bottom: 24px !important; }
  .wrap div.cta { padding: 24px 0; }
  body footer.foot { margin-top: 24px; }
  /* a project page's pictures are a carousel on phones (Yarden, 20 December 2026): one strip to swipe sideways, so the facts and the text stay close
     under whichever picture is showing. Each picture keeps its own shape, as wide as the screen or as tall as 60% of it, whichever comes first */
  .gallery { flex-direction: row; align-items: center; gap: 10px; overflow-x: auto; overflow-y: hidden; scroll-snap-type: x mandatory; overscroll-behavior-x: contain; scrollbar-width: none; margin-bottom: 10px; }
  .gallery::-webkit-scrollbar { display: none; }
  .gallery .row { display: contents; }
  /* one height for the whole strip, that of a landscape (3:2) picture across the screen; an upright picture is scaled down to it, so the facts and text always start at the same place (Yarden, 20 December 2026) */
  .gallery { --ch: min(60svh, calc((100vw - 40px) / 1.5)); height: var(--ch); }
  .gallery .row figure { flex: 0 0 auto !important; height: var(--ch); width: min(100%, calc(var(--ch) * var(--a, 1.5))); aspect-ratio: auto; scroll-snap-align: center; }
  .gallery .row figure img { width: 100%; height: 100%; object-fit: cover; }
  .carn { margin: 0 0 18px; font: 500 12px/1 var(--mono); color: var(--muted); font-variant-numeric: tabular-nums; text-align: center; direction: ltr; }
  body nav.pager { display: none; }   /* a project page's previous / all / next links are left out on phones (Yarden, 20 December 2026) */
  /* and a page's heading and the paragraph under it come down two points (Yarden, 20 December 2026); the gallery cards keep their size */
  .page-head h1 { font-size: 30px; }
  .page-head .prose p:first-child { font-size: 20px; }
  .wrap .cards, .wrap .cards.three { grid-template-columns: minmax(0, 1fr); }   /* one card per row on phones (2 January 2027: two across left lone words in the captions); minmax(0): a long word in a title must not widen the page */
  .filters.drops { position: relative; z-index: 5; display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; margin: 4px 0 8px; }
  .filters.drops > [role=group] { display: contents; }
  .filters.drops > [role=group] .label { order: 0; display: flex; align-items: center; justify-content: space-between; gap: 6px; min-width: 0; min-height: 40px; margin: 0; padding: 0 10px; align-self: stretch; border: 1px solid var(--ink); background: #ffffff; color: var(--ink); font: 500 12px/1.2 var(--mono); cursor: pointer; text-align: start; }
  .filters.drops .label .what { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .filters.drops .label::after { content: ""; flex: none; width: 7px; height: 7px; margin-top: -4px; border-right: 1.5px solid currentColor; border-bottom: 1.5px solid currentColor; transform: rotate(45deg); transition: transform .15s; }
  .filters.drops .open > .label::after { transform: rotate(-135deg); margin-top: 4px; }
  .filters.drops .open > .label, .filters.drops .chosen > .label { background: var(--ink); color: var(--on-ink); }
  .filters.drops .label:focus-visible { outline: 2px solid var(--ink); outline-offset: 2px; }
  /* an open list lies over the gallery; it does not push it down */
  .filters.drops ul.tags { display: none; position: absolute; z-index: 6; left: 0; right: 0; top: calc(100% + 6px); margin: 0; padding: 10px; background: #ffffff; border: 1px solid var(--ink); box-shadow: 0 12px 22px rgba(38,36,34,.16); }
  .filters.drops .open > ul.tags { display: flex; }
  .page-head + .filters.drops + .count { margin-top: 0; }
  /* the count and the Clear link share one row of a fixed height, so the gallery stays put whether the link shows or not */
  .filters.drops + .count { display: inline-flex; align-items: center; height: 36px; margin: 0 14px 6px 0; vertical-align: top; }
  .fclear { display: inline-flex; align-items: center; height: 36px; margin: 0 0 6px; vertical-align: top; padding: 0; border: 0; background: none; color: var(--ink); font: 500 12px/1 var(--mono); text-decoration: underline; text-underline-offset: 3px; cursor: pointer; }
  .fclear[hidden] { display: none; }
  .fclear:focus-visible { outline: 2px solid var(--ink); outline-offset: 2px; }
}
.nav .menu a:hover { background: var(--ink); color: #ffffff; text-decoration: none; }
.lead { margin: 0; }
.status { font: 500 13px/1.4 var(--mono); color: var(--muted); margin-top: 18px; display: flex; align-items: center; gap: 8px; }
.status i { width: 8px; height: 8px; border-radius: 50%; background: #E5322B; display: inline-block; }
.doors { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(3, 1fr); gap: 24px; }
@media (min-width: 901px) { .doors:has(> li:nth-child(2):last-child) { grid-template-columns: repeat(2, 1fr); } }   /* two doors while the teaching page is archived */
.doors a { display: block; text-decoration: none; }
.doors .ph { aspect-ratio: 3 / 2; overflow: hidden; background: #ece7df; position: relative; }
html[dir=rtl] .doors .credit, html[dir=rtl] .credit { left: auto; right: 0; }   /* on Hebrew pages photo credits sit in the right corner (2 January 2027) */
.doors .ph img { width: 100%; height: 100%; object-fit: cover; }
.doors h3 { margin: 14px 0 4px; font-size: 24px; font-weight: 500; }
.doors p { margin: 0; color: var(--muted); font-size: 16px; }
.cards .cap { margin: 0; }
.cards.three { grid-template-columns: repeat(3, 1fr); }
/* skin: hang tags, as links and filter buttons */
.tags { display: flex; flex-wrap: wrap; gap: 10px; list-style: none; margin: 0; padding: 0; }
.tag { position: relative; display: inline-flex; align-items: center; min-height: 36px; padding: 0 14px 0 26px; border: 1px solid var(--ink);
  background: transparent; color: var(--ink); font: 500 13px/1 var(--mono); text-decoration: none; cursor: pointer; }
.soon { display: flex; flex-direction: column; align-items: flex-start; gap: 12px; margin: 8px 0 0; color: var(--muted); }
.tag::before { content: ""; position: absolute; left: 10px; top: 50%; width: 6px; height: 6px; margin-top: -4px; border-radius: 50%; border: 1px solid var(--ink); background: var(--ground); }
.tag[aria-pressed="true"] { background: var(--ink); color: var(--on-ink); }
.tag[aria-pressed="true"]::before { border-color: var(--on-ink); background: var(--ink); }
.filters { display: flex; flex-direction: column; gap: 12px; margin: 8px 0 36px; }
.filters .label { font: 500 12px/1 var(--mono); color: var(--muted); margin-right: 6px; align-self: center; min-width: 72px; }
.filters .tags { align-items: center; }
.filters > [role=group] { display: grid; grid-template-columns: 78px 1fr; align-items: start; }   /* the label in its own column, the tags wrapping beside it */
.filters > [role=group] .label { align-self: start; padding-top: 12px; }
.count { font: 500 13px/1 var(--mono); color: var(--muted); margin: 0 0 20px; }
.card[hidden] { display: none; }
.cta { display: flex; justify-content: space-between; align-items: center; gap: 24px; flex-wrap: wrap; padding: 32px 0; margin-top: 16px; background: HAND left top/100% 4px no-repeat; }
.cta h2 { margin: 0; }
.facts { margin: 0; display: grid; grid-template-columns: auto 1fr; gap: 10px 16px; align-content: start; align-items: baseline; font-size: 16px; }   /* each label sits on its value's baseline */
.facts dt { font: 500 12px/1.9 var(--mono); color: var(--muted); }
.facts dd { margin: 0; }
.reads li.whole .ph img { object-fit: contain; background: #fff; }   /* a wide title page, shown whole */
.about .prose p:first-child { font-size: inherit; line-height: inherit; }   /* About's opening paragraph set like the rest */
.about figure.glitch canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }   /* the corrupted copy, over the photo while the page scrolls */
.about figure.glitch canvas[hidden] { display: none; }
@media (max-width: 900px) { .about figure.glitch { position: relative; top: auto; } }
.ahead .acv { display: none; }   /* the CV button beside the title shows on phones only */
@media (max-width: 700px) { .wrap section.about { padding-top: 24px; }
  .ahead { display: flex; align-items: center; justify-content: space-between; gap: 16px; margin-bottom: 28px; }
  .ahead h1 { margin: 0 !important; } .ahead .acv { display: inline-flex; white-space: nowrap; }
  .about .btns { display: none; } }   /* on a phone: the CV button beside the title; the PDF and Write to me buttons go (the footer has Write to me) */   /* the same space under the header as the other pages on a phone */   /* on one column the photo stops being sticky, but it must stay positioned: the glitch canvas and the photo credit are placed inside it (left static, they spread over the page and the credit fell to its foot) */
.gallery img[data-full] { cursor: zoom-in; }   /* the picture viewer */
.gallery img[data-full]:focus-visible { outline: 2px solid var(--ink); outline-offset: 2px; }
.video { position: relative; width: 100%; max-width: 680px; background: #000; }   /* a Vimeo player under the text, in the text's column and no wider than its lines */
.vrow > .video { grid-column: 2; }
.video iframe { position: absolute; inset: 0; width: 100%; height: 100%; border: 0; }
.viewer { position: fixed; inset: 0; z-index: 40;   /* above the phone header (z-index 30), so the header blurs behind it and the X is not covered */ overflow: hidden; touch-action: none; cursor: default;   /* frosted: the page behind is blurred, under the surface (white) at 35% (Yarden's pick from a swatch, December 2026), with the paper grain */
  -webkit-backdrop-filter: blur(6px); backdrop-filter: blur(6px);
  background-color: rgba(255, 255, 255, .35); background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='220' height='220'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='3' stitchTiles='stitch'/%3E%3CfeColorMatrix values='0 0 0 0 .15 0 0 0 0 .14 0 0 0 0 .13 0 0 0 .07 0'/%3E%3C/filter%3E%3Crect width='220' height='220' filter='url(%23n)'/%3E%3C/svg%3E"); }
.viewer[hidden] { display: none; }
.viewer .v-nb { pointer-events: none; }
.viewer .v-nb[hidden] { display: none; }
.viewer img { position: absolute; left: 0; top: 0; transform-origin: 0 0; max-width: none; cursor: zoom-in; user-select: none; -webkit-user-drag: none;
  /* the slightest feather: the picture's edges fade into the ground over 2px */
  -webkit-mask-image: linear-gradient(to right, transparent, #000 2px, #000 calc(100% - 2px), transparent), linear-gradient(to bottom, transparent, #000 2px, #000 calc(100% - 2px), transparent);
  -webkit-mask-composite: source-in; mask-image: linear-gradient(to right, transparent, #000 2px, #000 calc(100% - 2px), transparent), linear-gradient(to bottom, transparent, #000 2px, #000 calc(100% - 2px), transparent);
  mask-composite: intersect; }
.viewer.zoomed img { cursor: grab; }
.viewer button { position: fixed; z-index: 1; width: 44px; height: 44px; border: 1px solid var(--ink); background: #fff; color: var(--ink); font: 400 24px/1 var(--mono); cursor: pointer; }
.viewer button:hover { background: repeating-linear-gradient(45deg, var(--ink) 0 2.4px, #4a4642 2.4px 4.8px); color: #fff; }
.viewer button:focus-visible { outline: 2px solid var(--ink); outline-offset: 2px; }
.v-x { top: 16px; inset-inline-end: 16px; }
.v-prev, .v-next { top: 50%; margin-top: -22px; }
.v-prev { left: 16px; } .v-next { right: 16px; }
.viewer.single .v-prev, .viewer.single .v-next { display: none; }
.v-count { position: fixed; bottom: 16px; left: 0; right: 0; margin: 0; text-align: center; font: 400 13px/1 var(--mono); color: var(--muted); pointer-events: none; }
.peek { position: fixed; z-index: 15; width: 220px; background: #fff; border: 1px solid var(--ink); padding: 8px; pointer-events: none; }   /* the hover card for a link to another work */
.peek[hidden] { display: none; }
.peek img { display: block; width: 100%; aspect-ratio: 3 / 2; object-fit: cover; background: #ece7df; }
.peek-t { margin: 8px 0 2px; font: 600 16px/1.25 var(--serif); }
.peek-l { margin: 0; font: 400 12px/1.4 var(--mono); color: var(--muted); }
.pdf-thumbs { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; max-width: 400px; margin-top: 28px; }
.pdf-thumb { display: block; color: var(--ink); }   /* a portfolio's title page, linked to the portfolio */
.pdf-thumb img { display: block; width: 100%; height: auto; aspect-ratio: 1287 / 911; object-fit: contain; background: #fff; border: 1px solid var(--ink); }   /* both frames the same size, each page whole inside */
.pdf-thumb span { display: block; margin-top: 8px; font: 500 12px/1.4 var(--mono); text-decoration: underline; }
.crumbs { font: 500 13px/1 var(--mono); color: var(--muted); margin: 0 0 18px; }
.crumbs a { color: var(--muted); }
.ptitle { font-size: 40px; line-height: 1.12; margin: 0 0 32px; }
.ptitle b { font-weight: 600; } .ptitle span { font-weight: 400; color: var(--muted); font-size: 28px; }
.reads { list-style: none; margin: 0; padding: 0; }
.reads li { display: grid; grid-template-columns: 220px 3fr 5fr auto; gap: 24px; align-items: center; padding: 20px 0; background: HAND left bottom/100% 4px no-repeat; }
.reads .ph { aspect-ratio: 4 / 3; overflow: hidden; background: #ece7df; } .reads .ph img { width: 100%; height: 100%; object-fit: cover; }
.reads .links { display: flex; gap: 20px; font: 500 14px/1 var(--mono); white-space: nowrap; }
.values { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: 1fr 1fr; gap: 0 48px; }
.values li { padding: 22px 0; background: HAND left top/100% 4px no-repeat; }
.values h3 { margin: 0 0 6px; }
.values p { margin: 0 0 8px; max-width: 560px; }
.values a { font: 500 13px/1 var(--mono); }
.path { list-style: none; margin: 0 0 40px; padding: 0; display: grid; grid-template-columns: repeat(auto-fit, minmax(110px, 1fr)); gap: 0 12px; }
.path li { border-top: 1px solid var(--ink); padding-top: 8px; font: 500 13px/1.4 var(--mono); }
.path li span { display: block; color: var(--muted); font-weight: 400; }
.exp { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(3, 1fr); gap: 24px; }
.exp li { padding-top: 14px; background: HAND left top/100% 4px no-repeat; }
.exp h3 { margin: 0 0 6px; } .exp p { margin: 0; color: var(--muted); font-size: 16px; }
.two { display: grid; grid-template-columns: 4fr 7fr; gap: 64px; }
@media (max-width: 900px) {
  .doors, .exp, .values { grid-template-columns: 1fr; }
  .cards.three { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); }   /* minmax(0): a long word in a title must not widen the page */
  .cards .card h3, .cards .card .cap { overflow-wrap: break-word; }
  .reads li { grid-template-columns: 1fr; gap: 10px; }
  .two { grid-template-columns: 1fr; gap: 20px; }
  .vrow > .video { grid-column: auto; }
  .ptitle { font-size: 30px; } .ptitle span { font-size: 22px; }
  .nav .contact { padding: 4px 8px; }
  .pager { display: grid; grid-template-columns: 1fr; gap: 12px; }
}
""".replace('HAND', sb.HAND)

FILTER_JS = r"""
(function () {   /* a fresh order on every visit: the cards are shuffled before the page first paints */
  var list = document.querySelector('ul.cards'), li = [].slice.call(list.children);
  for (var i = li.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = li[i]; li[i] = li[j]; li[j] = t; }
  li.forEach(function (x) { list.appendChild(x); });
})();
(function () {
  var cards = [].slice.call(document.querySelectorAll('.cards .card')), btns = [].slice.call(document.querySelectorAll('.filters [data-k]'));
  var count = document.querySelector('.count'), q = new URLSearchParams(location.search), want = {strand: q.get('strand') || '', material: q.get('strand') ? '' : q.get('material') || '', method: q.get('strand') || q.get('material') ? '' : q.get('method') || ''};
  var clear = document.querySelector('.fclear'), after = function () {};
  function has(list, v) { return (' ' + list + ' ').indexOf(' ' + v + ' ') >= 0; }
  function match(c, w) {
    return (!w.strand || has(c.dataset.strand, w.strand)) && (!w.material || has(c.dataset.tags, w.material)) && (!w.method || has(c.dataset.methods, w.method));
  }
  function apply(push) {
    var n = 0;
    cards.forEach(function (c) {
      var ok = match(c, want);
      c.hidden = !ok; if (ok) n++;
    });
    btns.forEach(function (b) { b.setAttribute('aria-pressed', String(want[b.dataset.k] === b.dataset.v)); });
    count.textContent = n + (n === 1 ? ' project' : ' projects');
    if (clear) clear.hidden = !(want.strand || want.material || want.method);
    if (push) { var u = new URLSearchParams(); if (want.strand) u.set('strand', want.strand); if (want.material) u.set('material', want.material); if (want.method) u.set('method', want.method);
      history.replaceState(null, '', location.pathname + (u.toString() ? '?' + u : '')); }
  }
  /* one tag at a time, across all three rows: choosing one clears the others; choosing it again shows everything */
  btns.forEach(function (b) { b.addEventListener('click', function () {
    var on = want[b.dataset.k] === b.dataset.v;
    want = {strand: '', material: '', method: ''};
    if (!on) want[b.dataset.k] = b.dataset.v;
    apply(true);
  }); });
  apply(false);
  if (clear) clear.addEventListener('click', function () { want = {strand: '', material: '', method: ''}; apply(true); after(); });
  /* on a phone each row folds into a drop-down: its label is the button, showing what is chosen in it; one is open at a time, and choosing a tag closes it */
  var F = document.querySelector('.filters'), groups = F ? [].slice.call(F.querySelectorAll('[role=group]')) : [];
  if (F && matchMedia('(max-width: 700px)').matches) {
    F.classList.add('drops');
    var shut = function () { groups.forEach(function (g) { g.classList.remove('open'); g.querySelector('.label').setAttribute('aria-expanded', 'false'); }); };
    var names = function () { groups.forEach(function (g) {
      var l = g.querySelector('.label'), on = g.querySelector('[aria-pressed="true"]');
      if (!l.dataset.name) { l.dataset.name = l.textContent; l.innerHTML = '<span class="what"></span>'; }
      l.firstChild.textContent = on ? on.textContent : l.dataset.name; g.classList.toggle('chosen', !!on);
    }); };
    groups.forEach(function (g, i) {
      var l = g.querySelector('.label'), ul = g.querySelector('ul'); ul.id = 'fdrop' + i;
      l.setAttribute('role', 'button'); l.tabIndex = 0; l.setAttribute('aria-expanded', 'false'); l.setAttribute('aria-controls', ul.id);
      var flip = function () { var was = g.classList.contains('open'); shut(); if (!was) { g.classList.add('open'); l.setAttribute('aria-expanded', 'true'); } };
      l.addEventListener('click', flip);
      l.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); flip(); } else if (e.key === 'Escape') shut(); });
    });
    btns.forEach(function (b) { b.addEventListener('click', function () { names(); shut(); }); });
    document.addEventListener('click', function (e) { if (!F.contains(e.target)) shut(); });   /* a tap elsewhere closes it */
    names(); after = function () { names(); shut(); };
  }
})();
"""


GLITCH_JS = r"""
/* The About photo, corrupted in its own data while the page scrolls (the glitch study, made permanent). Each visit
   picks, at random, one of the fifteen ways to combine four kinds of damage: one alone, any two or three, or all four,
   never none. While the page scrolls, a copy of the JPEG's bytes (a baseline copy of the photo, beside it) is damaged
   and handed back to the browser's decoder, drawn on a canvas over the photo. How much follows the scroll speed;
   where follows the scroll position. When the scroll stops the canvas is hidden and the photo shows as it is. */
(function () {
  var fig = document.querySelector('figure.glitch'), cv = fig && fig.querySelector('canvas');
  if (!cv || !window.createImageBitmap || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  var g = cv.getContext('2d'), src = null, scan0 = 0, scan1 = 0, dqt = [], heat = 0, lastY = scrollY, busy = false, shown = false;
  var ORDER = ['quant', 'repeat', 'flip', 'drift'];
  var pick = 1 + Math.floor(Math.random() * 15);   /* 1..15: a non-empty set of the four, as bits */
  var modes = ORDER.filter(function (m, i) { return pick & (1 << i); });
  var visit = Math.floor(Math.random() * 1e6);
  fig.dataset.glitch = modes.join(' ');
  function parse(d) {
    var i = 2;
    while (i < d.length - 4) {
      if (d[i] !== 0xFF) { i++; continue; }
      var m = d[i + 1], len = (d[i + 2] << 8) | d[i + 3];
      if (m === 0xDB) { for (var p = i + 4; p < i + 2 + len; p += 65) dqt.push(p + 1); }
      if (m === 0xDA) { scan0 = i + 2 + len; break; }
      i += 2 + len;
    }
    scan1 = d.length - 2;
  }
  function rng(seed) { var s = (seed % 2147483646) + 1; return function () { return (s = s * 16807 % 2147483647) / 2147483647; }; }
  function spot(d, r) { for (var t = 0; t < 20; t++) { var p = scan0 + 2 + Math.floor(r() * (scan1 - scan0 - 4)); if (d[p] !== 0xFF && d[p - 1] !== 0xFF) return p; } return -1; }
  function corrupt(k, seed) {
    var r = rng(seed), d = src.slice();
    modes.forEach(function (m) {
      var n, j, p;
      if (m === 'quant') {
        dqt.forEach(function (t) { for (var j = 0; j < 64; j++) if (r() < 0.15 + k * 0.6) d[t + j] = Math.min(255, Math.max(1, Math.round(d[t + j] * (1 + r() * k * 14)))); });
      } else if (m === 'repeat') {
        for (n = Math.round(1 + k * 3), j = 0; j < n; j++) {
          var a = spot(d, r), b = spot(d, r), L = Math.floor(200 + r() * 1800 * (0.4 + k));
          if (a < 0 || b < 0 || a + L >= scan1 || b + L >= scan1) continue;
          while (L > 0 && d[a + L - 1] === 0xFF) L--;
          d.copyWithin(b, a, a + L);
        }
      } else if (m === 'flip') {
        for (n = Math.round(1 + k * 24), j = 0; j < n; j++) { p = spot(d, r); if (p < 0) continue; var v = Math.floor(r() * 255); d[p] = v === 0xFF ? 0xFE : v; }
      } else {
        var cuts = [], parts = [], last = 0;
        for (n = Math.round(1 + k * 6), j = 0; j < n; j++) { p = spot(d, r); if (p > 0) cuts.push([p, 1 + Math.floor(r() * 3)]); }
        cuts.sort(function (x, y) { return x[0] - y[0]; });
        cuts.forEach(function (c) { if (c[0] < last) return; parts.push(d.subarray(last, c[0])); last = c[0] + c[1]; });
        parts.push(d.subarray(last));
        var out = new Uint8Array(parts.reduce(function (x, y) { return x + y.length; }, 0)), o = 0;
        parts.forEach(function (q) { out.set(q, o); o += q.length; }); d = out;
      }
    });
    return d;
  }
  function tick() {
    var y = scrollY, v = Math.abs(y - lastY); lastY = y;
    heat = Math.max(heat * 0.86, Math.min(1, v / 60));
    if (!busy && src) {
      if (heat > 0.02) {
        busy = true;
        createImageBitmap(new Blob([corrupt(heat, Math.floor(y / 6) * 7919 + visit)], {type: 'image/jpeg'})).then(function (bmp) {
          g.drawImage(bmp, 0, 0, cv.width, cv.height); if (bmp.close) bmp.close();
          if (!shown) { cv.hidden = false; shown = true; }
        }, function () {}).then(function () { busy = false; });   /* a file too broken to decode keeps the last frame */
      } else if (shown) { cv.hidden = true; shown = false; }
    }
    requestAnimationFrame(tick);
  }
  fetch(cv.dataset.src).then(function (r) { return r.arrayBuffer(); }).then(function (buf) {
    src = new Uint8Array(buf); parse(src); cv.width = 1200; cv.height = 800; requestAnimationFrame(tick);
  }).catch(function () {});
})();
"""


def figures(p):
    """the project's own full-width figures, each opening in the picture viewer like a gallery photo"""
    out = ''
    for h, cap in FIGURES.get(p['slug'], []):
        if h not in sb.media:
            w, ht = PILImage.open(os.path.join(sb.IMG_DIR, sb.FILES[h])).size; sb.media[h] = dict(w=w, h=ht)
        g = gallery([h], cap).replace('<div class="row"', '<div class="row" style="max-width:900px;margin:0 auto"', 1)
        g = re.sub(r'(<figure style=")', r'\1max-height:none;', g, 1)
        out += '<section class="figure-wide" style="padding:0 0 40px">%s<p class="figcap" style="max-width:900px;margin:10px auto 0;font:400 13px/1.4 var(--mono);color:var(--muted)">%s</p></section>' % (g, esc(cap))
    return out


def gallery(*a, **k):
    """the old site's gallery, each picture marked with its largest copy (data-full) for the picture viewer: the
    original where it is larger than the site's 1600px copy (made into full/ beside the work folder), else that copy"""
    def full(m):
        big = os.path.join(SRC, 'full', m.group(1) + '.jpg')
        return m.group(0) + ' data-full="%s"' % ('/img/full/%s.jpg' % m.group(1) if os.path.exists(big) else '/img/site/%s.%s' % (m.group(1), m.group(2)))
    return re.sub(r'<img src="/img/site/([A-Za-z0-9]+)\.(jpg|png)"', full, sb.gallery(*a, **k))


PREVIEW_JS = r"""
/* a link to another work, inside a text, shows that work on hover (or keyboard focus): a small card with its cover,
   title, and caption line, beside the link. Touch screens have no hover; a tap simply follows the link. */
(function () {
  var links = document.querySelectorAll('a.work-link[data-thumb]');
  if (!links.length || !matchMedia('(hover: hover)').matches) return;
  var card = document.createElement('div'); card.className = 'peek'; card.hidden = true; card.setAttribute('aria-hidden', 'true');
  card.innerHTML = '<img alt=""><p class="peek-t"></p><p class="peek-l"></p>';
  document.body.appendChild(card);
  var im = card.querySelector('img'), t = card.querySelector('.peek-t'), l = card.querySelector('.peek-l'), timer = 0;
  function show(a) {
    clearTimeout(timer);
    im.src = a.dataset.thumb; t.textContent = a.dataset.title; t.style.fontStyle = 'named' in a.dataset ? 'italic' : ''; l.textContent = a.dataset.line;
    card.hidden = false;
    var r = a.getBoundingClientRect(), w = card.offsetWidth, h = card.offsetHeight, x = r.left + r.width / 2 - w / 2,
        y = r.top - h - 10 < 8 ? r.bottom + 10 : r.top - h - 10;   /* above the link, or below when there's no room */
    card.style.left = Math.max(8, Math.min(innerWidth - w - 8, x)) + 'px'; card.style.top = y + 'px';
  }
  function hide() { timer = setTimeout(function () { card.hidden = true; }, 80); }
  links.forEach(function (a) {
    a.addEventListener('mouseenter', function () { show(a); }); a.addEventListener('mouseleave', hide);
    a.addEventListener('focus', function () { show(a); }); a.addEventListener('blur', hide);
  });
  addEventListener('scroll', function () { card.hidden = true; }, {passive: true});
})();
"""


VIEWER_JS = r"""
/* the picture viewer: a gallery picture opens over the page, at its largest copy. Click the picture to zoom in at
   that spot (and again to zoom out); the wheel or a pinch zooms, dragging pans. Arrows or the buttons go through the
   gallery. A click on the white around the picture, Escape, the close button, or the browser's Back closes it. */
(function () {
  var he = document.documentElement.lang === 'he';
  var T = he ? {close: 'סגירה', prev: 'התמונה הקודמת', next: 'התמונה הבאה', of: ' מתוך '} : {close: 'Close', prev: 'Previous picture', next: 'Next picture', of: ' of '};
  var box = document.createElement('div'); box.className = 'viewer'; box.hidden = true;
  box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true');
  box.innerHTML = '<img alt="" draggable="false"><img class="v-nb" alt="" aria-hidden="true" draggable="false" hidden><button type="button" class="v-x" aria-label="' + T.close + '">×</button>'
    + '<button type="button" class="v-prev" aria-label="' + T.prev + '">‹</button><button type="button" class="v-next" aria-label="' + T.next + '">›</button>'
    + '<p class="v-count"></p>';
  document.body.appendChild(box);
  var big = box.querySelector('img'), nb = box.querySelector('.v-nb'), count = box.querySelector('.v-count'), list = [], at = 0, open = false, back = null;
  var s = 1, x = 0, y = 0, fit = {w: 0, h: 0}, pts = {}, drag = null, moved = false;
  function layout() {   /* fit the picture to the window, centred, and reset the zoom */
    var W = box.clientWidth, H = box.clientHeight, nw = big.naturalWidth || 1, nh = big.naturalHeight || 1, k = Math.min((W - 32) / nw, (H - 96) / nh, 1);
    fit = {w: nw * k, h: nh * k}; big.style.width = fit.w + 'px'; big.style.height = fit.h + 'px';
    s = 1; x = (W - fit.w) / 2; y = (H - fit.h) / 2; apply();
  }
  function maxS() { return Math.max(2.5, (big.naturalWidth || 1) / fit.w * 1.5); }
  function apply() {
    var W = box.clientWidth, H = box.clientHeight, w = fit.w * s, h = fit.h * s;   /* keep the picture on screen */
    x = w <= W ? (W - w) / 2 : Math.min(0, Math.max(W - w, x)); y = h <= H ? (H - h) / 2 : Math.min(0, Math.max(H - h, y));
    big.style.transform = 'translate(' + x + 'px,' + y + 'px) scale(' + s + ')';
    box.classList.toggle('zoomed', s > 1.01);
  }
  /* sliding between pictures (Yarden, 20 December 2026: the next one should not just pop in). The neighbour rides beside the picture,
     one screen-width away, while a swipe drags them; on letting go both glide on, or both glide back. The buttons and arrow keys
     glide the same way. Each picture's neighbours are fetched ahead, so the one sliding in is usually there already */
  var busy = false, GAP = 24;
  function idxFor(side) { return side > 0 ? (he ? at - 1 : at + 1) : (he ? at + 1 : at - 1); }   /* the picture lying to the right (side 1) or the left (-1) */
  function wrap(i) { return (i + list.length) % list.length; }
  function fitOf(i) { var im = list[wrap(i)], W = box.clientWidth, H = box.clientHeight, nw = +im.getAttribute('width') || 3, nh = +im.getAttribute('height') || 2, k = Math.min((W - 32) / nw, (H - 96) / nh);
    return {w: nw * k, h: nh * k, x: (W - nw * k) / 2, y: (H - nh * k) / 2}; }
  var nbAt = null, nbSide = 0;
  function placeNb(i, side, dx) {   /* put picture i beside the current one, on that side, shifted by the drag */
    i = wrap(i);
    if (nbAt !== i) { nbAt = i; nb.src = list[i].getAttribute('data-full'); var f = fitOf(i); nb.style.width = f.w + 'px'; nb.style.height = f.h + 'px'; nb._f = f; }
    nbSide = side; nb.hidden = false;
    nb.style.transform = 'translate(' + (nb._f.x + side * (box.clientWidth + GAP) + dx) + 'px,' + nb._f.y + 'px)';
  }
  function ahead() { [at - 1, at + 1].forEach(function (i) { var u = list[wrap(i)].getAttribute('data-full'), m = new Image(); m.src = u; }); }
  function glide(on) { var t = on ? 'transform .28s cubic-bezier(.2,.7,.2,1)' : 'none'; big.style.transition = t; nb.style.transition = t; }
  function slide(i, side, dx) {   /* glide to picture i, which comes in from that side; dx: where the drag left things */
    if (busy || list.length < 2) return; busy = true;
    placeNb(i, side, dx || 0); glide(false); big.style.transform = 'translate(' + (x + (dx || 0)) + 'px,' + y + 'px) scale(1)';
    void nb.offsetWidth; glide(true);
    big.style.transform = 'translate(' + (x - side * (box.clientWidth + GAP)) + 'px,' + y + 'px) scale(1)';
    nb.style.transform = 'translate(' + nb._f.x + 'px,' + nb._f.y + 'px)';
    setTimeout(function () { glide(false); var src = nb.src; at = wrap(i); var im = list[at];
      big.onload = function () { layout(); nb.hidden = true; nbAt = null; busy = false; };
      big.alt = im.alt; big.src = src; count.textContent = (at + 1) + T.of + list.length;
      if (big.complete && big.naturalWidth) { big.onload = null; layout(); nb.hidden = true; nbAt = null; busy = false; }
      ahead(); }, 290);
  }
  function springBack() { glide(true); apply(); if (!nb.hidden) nb.style.transform = 'translate(' + (nb._f.x + nbSide * (box.clientWidth + GAP)) + 'px,' + nb._f.y + 'px)';
    setTimeout(function () { glide(false); nb.hidden = true; }, 290); }
  function zoomAt(ns, cx, cy) { ns = Math.min(maxS(), Math.max(1, ns)); x = cx - (cx - x) * ns / s; y = cy - (cy - y) * ns / s; s = ns; apply(); }
  function show(i) {
    at = (i + list.length) % list.length; var im = list[at];
    big.alt = im.alt; big.onload = layout; big.src = im.getAttribute('data-full');
    count.textContent = list.length > 1 ? (at + 1) + T.of + list.length : '';
    box.classList.toggle('single', list.length < 2);
    if (big.complete && big.naturalWidth) layout();
    if (list.length > 1) ahead();
  }
  function openAt(im) {
    list = [].slice.call(im.closest('.gallery').querySelectorAll('img[data-full]'));
    back = im; open = true; box.hidden = false; document.documentElement.style.overflow = 'hidden';
    history.pushState({viewer: 1}, ''); show(list.indexOf(im)); box.querySelector('.v-x').focus({preventScroll: true});
  }
  function close(fromHistory) {
    if (!open) return; open = false; box.hidden = true; big.removeAttribute('src'); nb.hidden = true; nbAt = null; busy = false; glide(false); document.documentElement.style.overflow = '';
    if (!fromHistory) history.back();
    if (back) back.focus && back.focus({preventScroll: true});
  }
  document.addEventListener('click', function (e) {
    var im = e.target.closest && e.target.closest('.gallery img[data-full]');
    if (im) { e.preventDefault(); openAt(im); }
  });
  document.querySelectorAll('.gallery img[data-full]').forEach(function (im) {   /* reachable by keyboard too */
    im.tabIndex = 0; im.setAttribute('role', 'button');
    im.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openAt(im); } });
  });
  box.querySelector('.v-x').addEventListener('click', function () { close(false); });
  box.querySelector('.v-prev').addEventListener('click', function () { if (s > 1.01) show(at - 1); else slide(at - 1, -1, 0); });
  box.querySelector('.v-next').addEventListener('click', function () { if (s > 1.01) show(at + 1); else slide(at + 1, 1, 0); });
  /* pointers: one drags (when zoomed), two pinch; a click without a drag zooms on the picture, or closes off it */
  box.addEventListener('pointerdown', function (e) {
    if (e.target.closest('button')) return;
    pts[e.pointerId] = {x: e.clientX, y: e.clientY}; moved = false; box.setPointerCapture(e.pointerId);
    drag = {x: e.clientX, y: e.clientY, ox: x, oy: y};
  });
  box.addEventListener('pointermove', function (e) {
    if (!pts[e.pointerId]) return;
    var ids = Object.keys(pts);
    if (ids.length === 2) {
      var a = pts[ids[0]], b = pts[ids[1]], d0 = Math.hypot(a.x - b.x, a.y - b.y);
      pts[e.pointerId] = {x: e.clientX, y: e.clientY}; a = pts[ids[0]]; b = pts[ids[1]];
      var d1 = Math.hypot(a.x - b.x, a.y - b.y); if (d0 > 0) zoomAt(s * d1 / d0, (a.x + b.x) / 2, (a.y + b.y) / 2); moved = true; return;
    }
    pts[e.pointerId] = {x: e.clientX, y: e.clientY};
    if (Math.abs(e.clientX - drag.x) + Math.abs(e.clientY - drag.y) > 4) moved = true;
    if (s > 1.01 && moved) { x = drag.ox + e.clientX - drag.x; y = drag.oy + e.clientY - drag.y; apply(); }
    else if (moved && list.length > 1 && !busy) { var ddx = e.clientX - drag.x; glide(false); big.style.transform = 'translate(' + (drag.ox + ddx) + 'px,' + y + 'px) scale(1)';   /* not zoomed: the picture follows a sideways swipe, its neighbour beside it */
      if (ddx) placeNb(idxFor(ddx < 0 ? 1 : -1), ddx < 0 ? 1 : -1, ddx); }
  });
  function up(e) {
    if (!pts[e.pointerId]) return; var was = Object.keys(pts).length; delete pts[e.pointerId];
    if (moved && was === 1 && s <= 1.01 && list.length > 1) {   /* a swipe, not zoomed (Yarden, 20 December 2026): far enough sideways turns to the next or the previous picture, in the reading direction; short of that it springs back */
      var dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (busy) return;
      if (Math.abs(dx) > Math.max(50, box.clientWidth * .12) && Math.abs(dx) > Math.abs(dy) * 1.2) slide(idxFor(dx < 0 ? 1 : -1), dx < 0 ? 1 : -1, dx);
      else springBack();
      return;
    }
    if (was > 1 || moved) { if (Object.keys(pts).length) { var r = pts[Object.keys(pts)[0]]; drag = {x: r.x, y: r.y, ox: x, oy: y}; } return; }
    var b = big.getBoundingClientRect(), on = e.clientX >= b.left && e.clientX <= b.right && e.clientY >= b.top && e.clientY <= b.bottom;
    if (!on) close(false);
    else if (s > 1.01) { s = 1; x = (box.clientWidth - fit.w) / 2; y = (box.clientHeight - fit.h) / 2; apply(); }
    else zoomAt(Math.min(maxS(), Math.max(2.5, big.naturalWidth / fit.w)), e.clientX, e.clientY);
  }
  box.addEventListener('pointerup', up); box.addEventListener('pointercancel', function (e) { delete pts[e.pointerId]; });
  box.addEventListener('wheel', function (e) { e.preventDefault(); zoomAt(s * Math.exp(-e.deltaY * 0.0015), e.clientX, e.clientY); }, {passive: false});
  document.addEventListener('keydown', function (e) {
    if (!open) return;
    if (e.key === 'Escape') close(false);
    else if (e.key === 'ArrowRight') { if (s > 1.01) show(idxFor(1)); else slide(idxFor(1), 1, 0); }
    else if (e.key === 'ArrowLeft') { if (s > 1.01) show(idxFor(-1)); else slide(idxFor(-1), -1, 0); }
  });
  addEventListener('resize', function () { if (open) layout(); });
  addEventListener('popstate', function () { close(true); });
})();
"""


# the favicon: the 2x2 test plate redrawn for a 16px tab. Hatching turns to grey at that size, so each circle carries
# the plate's tone as a solid (left column denser, bottom row at full power), on no ground; ink on light tabs and
# birch on dark ones. PNG and ICO copies for browsers that take no SVG, and a white home-screen icon for phones;
# the files are in the work folder's icons/ and go to the site's root
ICONS = ('<link rel="icon" href="/favicon.svg" type="image/svg+xml">\n<link rel="icon" href="/favicon-32.png" sizes="32x32" type="image/png">\n'
         '<link rel="apple-touch-icon" href="/apple-touch-icon.png">\n')


def esc(s):
    return html.escape(s, quote=True)


def facts_line(p):
    made = ', '.join(x for x in (p.get('materials', ''), p.get('methods', '')) if x)
    bits = [x for x in (p.get('year', ''), made) if x]
    return '(%s)' % '; '.join(bits) if bits else ''


def img(name, alt, eager=False):
    """a picture by its old-site hash (sb.img), or a portfolio picture by file name"""
    if name in sb.media:
        return sb.img(name, alt, eager)
    return '<img src="/img/%s" alt="%s"%s>' % (name, esc(alt), '' if eager else ' loading="lazy" decoding="async"')


# the picture a project's card shows, where it is not the project's first picture
COVERS = {'g-code-muddler': 'crop/muddler-frame.jpg',                 # a frame of the homepage's animation, around the extruder
          'gallery-benches': 'B1780808468344794091778054490070',          # the carved texture across the seat tops
          'porcelain-dishes': 'eac1676660ede4d105174b613404f54f.jpg',     # the two cups
          'terracotta-centrepiece': 'crop/terracotta-card.jpg',
          'cave-painting-to-cnc': 'S1521585206454717416157363505110',   # the finished clay tablet
          'creative-research': 'S1521585206454717416157363505110',
          'coral-candelabra': 'CLAYCAND01'}   # the finished clay version (Yarden)      # the same tablet stands for the whole group
# the old "With / for" line, split into who the work was for and who made it with me
WHO = {'seven-species': dict(with_='Yuval Flayshman'),
       'jewish-or-democratic': dict(with_='Shira Silverston'),
       'aromatherapy-case': dict(with_='Yaki Hudis (leather strap)'),
       'hamsas-for-naama-agasi': dict(with_='Naama Agasi (design)'),
       'laser-cutting-for-visual-communication': dict(client='Bezalel, Department of Visual Communication'),
       'hansen-10': dict(client='Hansen House'),
       'm-des-graduate-exhibition': dict(client='Bezalel Academy'),
       'display-case-for-guy-goldstein': dict(client='Guy Goldstein'),
       'wrapping-memory-pop-up': dict(client='Bezalel, Department of Visual Communication; Hansen House'),
       'bench-for-valeri-bolutin': dict(client='Valeri Bolutin, Petach Tikva Art Museum'),
       'oak-desk-revisited': dict(client='private client'),
       'gallery-benches': dict(client='Hansen House'),
       'reception-desk-for-hansen-house': dict(client='Hansen House'),
       'beech-butcher-block': dict(client='private client'),
       'bar-mitzvah-gift': dict(client='private clients in Australia'),
       'stash-case': dict(client='friends'),
       'coral-candelabra': dict(award='finalist, Bezalel candelabra contest'),
       'clay-candelabra': dict(shown='candelabra exhibition, Bezalel Academy'),
       'seat-numbers-for-the-karon-theatre': dict(client='Karon Theatre, Jerusalem')}
WHO = {k: {('with' if a == 'with_' else a): b for a, b in v.items()} for k, v in WHO.items()}
for _k, _d in REVIEW.items():   # the review page's client, collaborators, recognition, exhibited, and photography
    if _k == 'coral-candelabra': continue
    WHO[_k] = dict(client=(_d.get('client') or '').strip(), award=(_d.get('recognition') or '').strip(), shown=(_d.get('exhibited') or '').strip(),
                   **{'with': (_d.get('collaborators') or '').strip()})
    PAGE_CREDITS[_k] = (_d.get('photography') or '').strip()
# card captions that say what a piece is rather than what it is made of
CAPTIONS = {'two-lack-tables': '(a statement on crafting videos)',
            'creative-research': '(3D printing, clay tablet, parametric design, CNC milling from a bitmap height map)'}   # its studies' materials and methods, each named once (2 January 2027: 3D prints and 3D printing said the same)
# card pictures shown whole rather than cropped to the frame, on a ground matching the photo's own
WHOLE = {'porcelain-dishes': '#fff', 'two-lack-tables': '#000', 'cave-painting-to-cnc': '#000'}
# where a card's crop sits in its picture, when not the middle
POS = {'turntable-console': '50% 90%'}   # the whole console centred, as on the homepage's Making card


def cover(p):
    return p['cover'] if 'cover' in p else COVERS.get(p['slug']) or p['items'][0]


def href(p):
    return '/%s/' % p['slug'] if 'cover' in p else '/work/%s/' % p['slug']


def card(p):
    line = CAPTIONS.get(p['slug']) or (facts_line(p) if 'cover' not in p else p.get('facts', 'Long read'))   # a portfolio: its own year and materials
    pic = img(cover(p), p['title'])
    if p['slug'] in POS:
        pic = pic.replace('<img ', '<img style="object-position:%s" ' % POS[p['slug']], 1)
    if p['slug'] in WHOLE:
        pic = pic.replace('<img ', '<img style="object-fit:contain;background:%s" ' % WHOLE[p['slug']], 1)
    return ('<li class="card" data-strand="%s" data-tags="%s" data-methods="%s"><a href="%s"><div class="ph">%s</div><h3>%s</h3>'
            '<p class="caption cap">%s</p></a></li>') % (' '.join(p.get('cats') or [p['strand']]), ' '.join(p['tags']), ' '.join(p.get('mtags', [])), href(p), pic,
                                                       sb.glue(tt(p)), esc(line or SNAME[p['strand']]))


def shell(title, body, current='', desc='', script=''):
    nav = [('/work/', 'Work', 'work'), ('/research/', 'Research and Documents', 'research')] + ([('/teaching/', 'Teaching', 'teaching')] if TEACHING else []) + [('/tools/', 'Digital Tools', 'tools'), ('/about/', 'About', 'about'), ('/cv/', 'CV', 'cv')]
    navh = ''.join('<a href="%s"%s>%s</a>' % (u, ' aria-current="page"' if k == current else '', t) for u, t, k in nav)
    navh += ('<a class="lang" href="/he/" lang="he" hreflang="he">עב</a>'
             '<div class="cmenu"><button type="button" class="contact" aria-expanded="false" aria-controls="cmenu-list">Contact'
             '<svg viewBox="0 0 10 6" width="10" height="6" aria-hidden="true"><path d="M1 1l4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="square"/></svg></button>'
             '<ul class="menu" id="cmenu-list" hidden><li><a href="mailto:%s">Email</a></li><li><a href="%s" rel="noopener">WhatsApp</a></li><li><a href="%s" rel="noopener">Instagram</a></li></ul></div>') % (EMAIL, WHATSAPP, INSTAGRAM)
    foot = ('<footer class="foot"><div class="wrap foot-in"><div class="foot-ask"><h2>Something to make, or a project&nbsp;to&nbsp;run?</h2>'
            '<p class="foot-go"><a class="btn primary" href="mailto:%s">Write to me</a></p></div>'
            '<nav class="links" aria-label="Elsewhere"><a href="mailto:%s">Email</a><a href="%s" rel="noopener">Instagram</a><a href="%s" rel="noopener">WhatsApp</a>'
            '<a href="https://job.yardenamir.com/">Flyer</a><a href="/research/#documents">Documents</a><a href="/cv/">CV</a>'
            '<span class="caption">© 2026 Yarden&nbsp;Amir</span></nav></div></footer>') % (EMAIL, EMAIL, INSTAGRAM, WHATSAPP)
    orphans = open(os.path.join(SRC, 'no-orphans.js')).read()
    return ('<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n'
            '<title>%s</title>\n<meta name="description" content="%s">\n' + ICONS + '<meta name="robots" content="noindex">\n'
            '<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>\n<link href="%s" rel="stylesheet">\n<style>%s\n%s</style>\n</head>\n<body>\n<div id="app">\n'
            '<header class="wrap top"><a class="brand" href="/">%s<span>Yarden Amir</span></a><button type="button" class="navtoggle" aria-expanded="false" aria-controls="mainnav" aria-label="Menu"><svg viewBox="0 0 22 22" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square"><path class="l1" d="M3 6h16"/><path class="l2" d="M3 11h16"/><path class="l3" d="M3 16h16"/></svg></button><nav class="nav" id="mainnav" aria-label="Main">%s</nav></header>\n'
            '<main>\n%s\n</main>\n%s\n</div>\n<script>%s%s%s</script>\n</body>\n</html>\n') % (
        esc(title), esc(desc), FONTS, sb.CSS, CSS2, sb.MARK, navh, body, foot, MENU_JS, script + (VIEWER_JS if 'class="gallery"' in body else '') + (PREVIEW_JS if 'class="work-link"' in body else ''), orphans)


def work_links():
    """every work's title, and the titles of the studies gathered on a merged page, with the page they live on"""
    out = {}
    for q in P:
        out[q['title']] = '/work/%s/' % q['slug']
        if q['slug'] == 'creative-research':   # its three studies keep their own names (the candelabra's parts are only "iterations")
            for x in q['parts']: out[x['title']] = '/work/%s/' % q['slug']
    return out


PREVIEWS = {}   # the works a text links to: their hover card's thumbnail is made at the end of the build


# works with a name he gave them (not a description): their title is in italics everywhere it appears, as a heading,
# on a card, in a caption, in prose, and on a hover card. Filled from the review page's "Named work" boxes.
NAMED = {k for k, d in REVIEW.items() if d.get('named')}


def tt(p):
    """a work's title as HTML: in italics if it is a name he gave the work"""
    return ('<em>%s</em>' if p.get('slug') in NAMED else '%s') % esc(p['title'])


def preview_attrs(url):
    """the hover card for a link to a work: a small thumbnail of its cover, its title, and its caption line"""
    q = next(x for x in P if '/work/%s/' % x['slug'] == url)
    src = re.search(r'src="(/img/[^"]+)"', img(cover(q), q['title'])).group(1)
    PREVIEWS[q['slug']] = src
    line = CAPTIONS.get(q['slug']) or facts_line(q) or SNAME[q['strand']]
    return ' class="work-link" data-thumb="/img/thumb/%s.jpg" data-title="%s" data-line="%s"%s' % (q['slug'], esc(q['title']), esc(line), ' data-named' if q['slug'] in NAMED else '')


def link_works(paras, own):
    """where a text names another work by its title, the first mention links to that work's page. Only text outside
    tags is touched, and never inside an existing link; the page's own title is left alone"""
    allt = work_links()
    for q in P:   # a section of a merged page belongs to that page
        if any(x.get('slug') and '/work/%s/' % x['slug'] == own for x in q.get('parts', [])): own = '/work/%s/' % q['slug']
    links = {t: u for t, u in allt.items() if len(t) > 4}
    done = {own}
    shield = []
    out = []
    for para in paras:
        parts = re.split(r'(<a\b[^>]*>.*?</a>|<[^>]+>)', para)
        for i in range(0, len(parts), 2):   # text between tags
            for t in sorted(links, key=len, reverse=True):
                if links[t] in done and links[t] != own: continue
                m = re.search(r'(?<![\w-])%s(?![\w-])' % re.escape(t).replace('\\ ', '(?:\\s|&nbsp;)+'), parts[i], re.I)
                if m and links[t] == own:   # the page's own name: shield it, so a shorter title inside it is not linked
                    parts[i] = parts[i][:m.start()] + '\x00%d\x00' % len(shield) + parts[i][m.end():]; shield.append(m.group(0))
                elif m:
                    parts[i] = parts[i][:m.start()] + '<a href="%s"%s>%s</a>' % (links[t], preview_attrs(links[t]), m.group(0)) + parts[i][m.end():]
                    done.add(links[t])
        out.append(re.sub(r'\x00(\d+)\x00', lambda mm: shield[int(mm.group(1))], ''.join(parts)))
    return out


# Vimeo: three videos play on their own pages in an embedded player; the texts no longer send readers to Vimeo, and
# the What makes you think this shit is easy screen recordings are dropped (Yarden, December 2026)
VIDEOS = {'the-laser-at-work': ('850466450', 426 / 240, 'The laser at work, the video'),
          'two-lack-tables': ('886365045', 426 / 240, 'Lack of, the performance'),
          'g-code-muddler': ('833767982', 426 / 222, 'G-code muddler, a simulation of the print')}


TOOL_LINKS = {'g-code-muddler': ('Muddle your own G-code', '/tools/muddler/', 'Open the muddler')}   # the project's tool, on the Digital Tools page


def video(p):
    """the project's video in Vimeo's player, under the text and in its column; no tracking cookie (dnt)"""
    v = VIDEOS.get(p['slug'])
    if not v:
        return ''
    vid, a, title = v
    return ('<div class="two vrow" style="padding:0 0 40px"><div class="video" style="aspect-ratio:%.4f"><iframe src="https://player.vimeo.com/video/%s?dnt=1&amp;title=0&amp;byline=0&amp;portrait=0" '
            'title="%s" allow="fullscreen; picture-in-picture" loading="lazy"></iframe></div></div>') % (a, vid, esc(title))


def no_vimeo(paras):
    """sentences that send the reader to Vimeo come out, links and all; a paragraph left empty goes too"""
    out = []
    for para in paras:
        sent = re.split(r'(?<=[.!?])\s+(?=<a |[A-Z])', para)
        keep = [x for x in sent if not re.search(r'vimeo|screen recording of the', x, re.I)]
        joined = ' '.join(keep).strip()
        if joined:
            out.append(joined)
    return out


def first_text(p):
    """a project's text, with an artwork title the old parser lifted out put back in front, and other works linked"""
    t = no_vimeo(p['text'])
    t = [re.sub(r'(?<![\w*])\*(?=\S)([^*<>\n]+?)(?<=\S)\*(?![\w*])', r'<em>\1</em>', x) for x in t]   # *a title* in a text: italics, where he asked for them
    if p['own_title'] and p['own_title'] != p['title'] and t and t[0].startswith('&'):   # only where the text continues from a lifted artwork title
        t[0] = '%s %s' % (p['own_title'], t[0][0].lower() + t[0][1:] if t[0].startswith('&') else t[0])
    return link_works(t, '/work/%s/' % p['slug'])


def home():
    roles = ' '.join('<span>%s%s</span>' % (r, '&nbsp;·' if i < 2 else '') for i, r in enumerate(ROLE))
    # each door shows the work at its own stage: a test piece for research, the finished console for making, a piece
    # a student etched for teaching. pos: where the 3:2 crop sits in the photo, or contain: the whole photo (on white)
    doors = [('/research/', 'Research', 'The Craft of Crafting: what makes a digital piece crafted, and a laser that glazes clay.', 'crop/matrix-3x3.jpg', 'contain'),   # one 3x3 matrix test tile, etched after bisque firing
             # Making shows the clay coral candelabra fresh off the printer (2 January 2027: something more cutting-edge than the
             # turntable console); Tooling shows the muddler tool and leads to the Digital Tools
             ('/work/', 'Making', 'Furniture, objects, spaces, and code, made for clients, shows, and myself.', 'CLAYCAND01', '50% 45%'),
             ('/tools/', 'Tooling', 'My scripts, rebuilt to run in the browser: the G-code muddler, the two Handmade Encoders, and laser calibration coupons.', '/tools/thumbs/muddler.jpg', '50% 50%'),   # the muddler tool itself, as the Digital Tools page shows it
             ('/teaching/', 'Teaching', 'Workshops and courses, from the digital file to the machine.', BY['laser-cutting-for-visual-communication']['items'][1], '50% 50%')]
    if not TEACHING: doors = doors[:3]
    # a door's picture may link to the one project it shows (Making: the candelabra), with no caption on it; the heading and
    # line still link to the section (2 January 2027)
    PIC = {'/work/': ('/work/coral-candelabra/', 'Coral candelabra')}
    def door(u, t, d, i, pos):
        pic = ('<img src="%s" alt="%s" loading="lazy" decoding="async">' % (i, esc(t)) if i.startswith('/') else img(i, t)).replace('<img ', '<img style="%s" ' % ('object-fit:contain;background:#fff' if pos == 'contain' else 'object-position:' + pos), 1)
        if u in PIC:
            return ('<li><a class="door-pic" href="%s" aria-label="%s"><div class="ph">%s</div></a><a href="%s"><h3>%s</h3><p>%s</p></a></li>'
                    % (PIC[u][0], PIC[u][1], pic, u, t, sb.glue(d)))
        return '<li><a href="%s"><div class="ph">%s</div><h3>%s</h3><p>%s</p></a></li>' % (u, pic, t, sb.glue(d))
    doorh = ''.join(door(*x) for x in doors)
    six = []
    for s in SIX:
        p = BY.get(s) or next(x for x in PORTFOLIOS if x['slug'] == s)
        six.append(card(p))
    vals = ''.join('<li><a class="tag" href="/about/#%s">%s</a></li>' % (k, t) for k, t, _, _, _ in VALUES)
    hero = BY['laser-glazed-tiles']['items'][0]
    body = ('<div class="wrap">'
            '<section class="hero"><div><p class="roles">%s</p><h1 class="display">%s</h1><p class="lead profile">%s</p>'
            '<div class="btns"><a class="btn primary" href="#selected">See selected work</a><a class="btn" href="/cv/">Read the CV</a></div>'
            '<p class="status"><i aria-hidden="true"></i>Open to work · Tel&nbsp;Aviv</p></div>'
            '<figure>%s<figcaption class="credit">Photo: Niv Vaknin</figcaption></figure></section>'
            '<section class="section"><span class="tape">01 What I do</span><ul class="doors">%s</ul></section>'
            '<section class="section" id="selected"><div class="section-head"><div><span class="tape r">02 Selected work</span><h2>Six projects</h2></div>'
            '<a href="/work/" style="font:500 14px/1 var(--mono)">All work</a></div><ul class="cards three">%s</ul></section>'
            '<section class="section"><span class="tape">03 Core values</span><ul class="tags">%s</ul></section>'
            '</div>') % (roles, sb.glue('I design and make handmade objects in a digital way.'),
                          sb.glue('Working in a hybrid space of traditional, industrial, and modern technologies, I observe and research workshop culture, and instruct others in both old and new practices.'),
                          img(hero, 'Laser-glazed ceramic tiles from the M.Des thesis', True), doorh, '\n'.join(six), vals)
    return shell('Yarden Amir — designer, instructor, and craft researcher', body, '', sb.PROFILE)


def work_index():
    items = [p for p in P if p['strand'] != 'teaching']   # the portfolio PDFs are on /documents/
    order = {k: i for i, (k, _) in enumerate(STRANDS)}
    items.sort(key=lambda p: order[p['strand']])
    sbtn = ''.join('<li><button type="button" class="tag" data-k="strand" data-v="%s" aria-pressed="false">%s</button></li>' % (k, t) for k, t in STRANDS if k != 'teaching')
    mbtn = ''.join('<li><button type="button" class="tag" data-k="material" data-v="%s" aria-pressed="false">%s</button></li>' % (k, t) for k, t in MATS)
    hbtn = ''.join('<li><button type="button" class="tag" data-k="method" data-v="%s" aria-pressed="false">%s</button></li>' % (k, t) for k, t in METHS
                   if any(k in p.get('mtags', []) for p in items))
    body = ('<div class="wrap"><section class="page-head" style="padding-bottom:8px"><div><span class="tape">Work</span><h1>All work</h1></div>'
            '<div class="prose"><p>%s</p></div></section>'
            '<div class="filters"><div class="tags" role="group" aria-label="Category"><span class="label">Category</span><ul class="tags">%s</ul></div>'
            '<div class="tags" role="group" aria-label="Material"><span class="label">Material</span><ul class="tags">%s</ul></div>'
            '<div class="tags" role="group" aria-label="Method"><span class="label">Method</span><ul class="tags">%s</ul></div></div>'
            '<p class="count" aria-live="polite">%d projects</p><button type="button" class="fclear" hidden>Clear filter</button><ul class="cards">%s</ul></div>') % (
        sb.glue('Furniture and objects for clients, exhibition spaces, statements, experiments in code and material, and the research behind them. Choose a category, a material, or a method to see only those.'),
        sbtn, mbtn, hbtn, len(items), '\n'.join(card(p) for p in items))
    return shell('Work — Yarden Amir', body, 'work', script=FILTER_JS)


def project(p):
    same = [x for x in P if x['strand'] == p['strand']]
    i = same.index(p); prev_, next_ = same[i - 1], same[(i + 1) % len(same)]
    def facts_dl(x, category=True):
        who = WHO.get(x['slug'], {})
        facts = [('Year', x['year']), ('Materials', x['materials']), ('Methods', x.get('methods', '')), ('Client', who.get('client', '')),
                 ('Collaborators', who.get('with', '')), ('Recognition', who.get('award', '')), ('Exhibited', who.get('shown', '')), ('Photography', PAGE_CREDITS.get(x['slug'], ''))] + ([('Category', ', '.join(SNAME[c] for c in p.get('cats') or [p['strand']]))] if category else [])
        return ''.join('<dt>%s</dt><dd>%s</dd>' % (k, esc(v)) for k, v in facts if v)
    # a page of several parts: each part's facts sit under its own pictures, and the top keeps only the category
    dl = '<dt>Category</dt><dd>%s</dd>' % esc(', '.join(SNAME[c] for c in p.get('cats') or [p['strand']])) if 'parts' in p else facts_dl(p)
    txt = ''.join('<p>%s</p>' % sb.glue(t) for t in first_text(p))
    back = ('/teaching/' if TEACHING else '/about/') if p['strand'] == 'teaching' else '/work/?strand=%s' % p['strand']
    cta = ('<div class="cta"><h2>Something like this, for you?</h2><a class="btn primary" href="mailto:%s">Write to me</a></div>' % EMAIL) if p['strand'] == 'commissions' else ''
    if p['slug'] in TOOL_LINKS:   # a project that became one of the Digital Tools: a way to use it
        cta = '<div class="cta"><h2>%s</h2><a class="btn primary" href="%s">%s</a></div>' % TOOL_LINKS[p['slug']]
    if 'parts' in p:
        secs = ''.join('<section class="section part" id="%s"><h2 class="ptitle" style="font-size:30px">%s <span>%s</span></h2>%s'
                       '<div class="two" style="padding:12px 0 0"><dl class="facts">%s</dl><div class="prose">%s</div></div></section>' % (
                           x['slug'], sb.glue(tt(x)), esc(facts_line(x)), gallery(x['items'], x['title'], x['credit'], credits=PHOTO_CREDITS), facts_dl(x, False),
                           ''.join('<p>%s</p>' % sb.glue(t) for t in first_text(x))) for x in p['parts'])
        if p.get('process'):   # pictures that belong to the page as a whole rather than to one part
            secs += '<section class="section part"><h2 class="ptitle" style="font-size:30px">Process</h2>%s</section>' % gallery(p['process'], p['title'])
        body = ('<div class="wrap" style="padding-top:32px"><p class="crumbs"><a href="/work/">Work</a> / <a href="%s">%s</a></p>'
                '<h1 class="ptitle"><b>%s</b></h1><div class="two" style="padding:12px 0 8px"><dl class="facts">%s</dl><div class="prose"><p>%s</p></div></div>%s'
                '<nav class="pager" aria-label="More in %s"><a href="/work/%s/">← <span>%s</span></a><a href="%s"><span>All %s</span></a>'
                '<a href="/work/%s/"><span>%s</span> →</a></nav></div>') % (
            back, SNAME[p['strand']], sb.glue(tt(p)), dl, sb.glue(p['text'][0]),
            secs, SNAME[p['strand']], prev_['slug'], tt(prev_), back, SNAME[p['strand']].lower(), next_['slug'], tt(next_))
        return shell('%s — Yarden Amir' % p['title'], body, 'work', p['text'][0])
    body = ('<div class="wrap" style="padding-top:32px"><p class="crumbs"><a href="/work/">Work</a> / <a href="%s">%s</a></p>'
            '<h1 class="ptitle"><b>%s</b> <span>%s</span></h1>%s'
            '<div class="two" style="padding:12px 0 %dpx"><dl class="facts">%s</dl><div class="prose">%s</div></div>%s%s'
            '<nav class="pager" aria-label="More in %s"><a href="/work/%s/">← <span>%s</span></a><a href="%s"><span>All %s</span></a>'
            '<a href="/work/%s/"><span>%s</span> →</a></nav></div>') % (
        back, SNAME[p['strand']], sb.glue(tt(p)), esc(facts_line(p)), gallery(p['items'], p['title'], p['credit'], credits=PHOTO_CREDITS),
        24 if video(p) else 40, dl, txt, video(p), figures(p) + cta, SNAME[p['strand']], prev_['slug'], tt(prev_), back, SNAME[p['strand']].lower(), next_['slug'], tt(next_))
    return shell('%s — Yarden Amir' % p['title'], body, 'work', re.sub(r'<[^>]+>', '', (p['text'] or [''])[0])[:200])


def research():
    lead = [sb.fix(b['h']) for b in sb.content['craft']['main'] if b['t'] == 'p'][:3]
    # the method, as Yarden put it on the canvas: creative research, which led to laser glazing
    method = ('The method was creative research: testing different connections between materials and digital techniques. '
              'That testing led me to laser glazing, a way to selectively glaze ceramic material with a laser engraving machine, and it became my MDes thesis. '
              'Structuring a new type of craft gave me insight into digital craftsmanship and its relation to more traditional crafts. '
              'Some of those tests are on the <a href="/work/creative-research/">Creative research</a> page.')
    work = [p for p in P if 'research' in (p.get('cats') or [p['strand']])]
    pdf = THESIS_PDF   # only the old intro's first paragraph is kept; its link to the thesis PDF is now the thumbnail
    # the two documents, each as its title page: the thesis, and the research portfolio
    thumb = ('<div class="pdf-thumbs"><a class="pdf-thumb" href="%s"><img src="/img/crop/thesis-title.jpg" width="1400" height="787" '
             'alt="Title page of the thesis, The Craft of Crafting: the tile wall Young adult operating a soldering iron, laser-etched clay">'
             '<span>The Craft of Crafting (2023), MDes thesis (PDF)</span></a>'
             '<a class="pdf-thumb" href="/lasers-ceramics/"><img src="/img/crop/lasers-ceramics-title.jpg" width="1287" height="911" '
             'alt="Title page of the Lasers × Ceramics portfolio: a radial tone test tile, laser-etched clay">'
             '<span>Lasers × Ceramics, the research portfolio</span></a></div>') % pdf
    body = ('<div class="wrap"><section class="page-head"><div><span class="tape">Research and Documents</span><h1>The Craft of Crafting</h1>%s</div>'
            '<div class="prose">%s</div></section>'
            '<section class="section" style="padding-top:24px"><div class="two"><div><span class="tape r">01 The method</span></div><div class="prose"><p class="lead">%s</p></div></div></section>'
            '<section class="section"><div class="section-head"><div><span class="tape">02 The work</span><h2>What came out of it</h2></div></div><ul class="cards">%s</ul></section>%s</div>') % (
        '', ''.join('<p>%s</p>' % sb.glue(x) for x in lead[:1]), sb.glue(method), '\n'.join(card(p) for p in work), documents_section())
    return shell('Research and Documents — Yarden Amir', body, 'research')


def documents_section():
    """the thesis and the portfolio PDFs (the ones the flyer links to), each to read online or download: the last section of the
    research page, since Research and Documents became one page (26 December 2026). /documents/ redirects to it"""
    reads = ''.join('<li><div class="ph">%s</div><h3>%s</h3><p class="meta" style="margin:0;color:var(--muted)">%s</p><span class="links">'
                    '<a href="/%s/">Read online</a><a href="/pdf/%s.pdf" download>PDF</a></span></li>' % (img(x['cover'], x['title']), x['title'], sb.glue(x['line']), x['slug'], x['slug'])
                    for x in PORTFOLIOS)
    thesis = ('<li class="whole"><div class="ph">%s</div><h3>The Craft of Crafting</h3><p class="meta" style="margin:0;color:var(--muted)">%s</p><span class="links">'
              '<a href="%s">Read online</a><a href="%s" download>PDF</a></span></li>') % (
        img('crop/thesis-title.jpg', 'Title page of the thesis, The Craft of Crafting'), sb.glue('My MDes thesis, Bezalel Academy (2023): an exploration of digital craftsmanship.'), THESIS_PDF, THESIS_PDF)
    return ('<section class="section" id="documents"><span class="tape r">03 Documents</span><div class="prose"><p>%s</p></div>'
            '<ul class="reads">%s%s</ul></section>') % (
        sb.glue('Three portfolios, each a project told from first test to finished piece, and my MDes thesis. Read them online, or download the PDF.'), thesis, reads)


def teaching():
    courses = [p for p in P if p['strand'] == 'teaching']
    exp = [('A teaching diploma', 'Tel Aviv University; then high-school History and Jewish&nbsp;Studies.'),
           ('Workshop Supervisor, 2020–2026', 'The digital fabrication centre at Bezalel Academy of Arts and&nbsp;Design.'),
           ('From the file to the machine', 'Induction and safety workshops, written guides and procedures, and one-to-one instruction for students from every&nbsp;department.')]
    # the teaching material is being written: a placeholder a visitor can read, marked with a hang tag, until it is
    soon = lambda t: '<p class="soon"><span class="tag" style="cursor:default">In preparation</span> %s</p>' % t
    body = ('<div class="wrap"><section class="page-head"><div><span class="tape">Teaching</span><h1>Workshops and courses</h1></div>'
            '<div class="prose">%s</div></section>'
            '<section class="section" style="padding-top:16px"><span class="tape r">01 Experience</span><ul class="exp">%s</ul></section>'
            '<section class="section"><div class="section-head"><div><span class="tape">02 Courses</span><h2>Two courses I taught</h2></div></div><ul class="cards">%s</ul></section>'
            '<section class="section"><span class="tape r">03 Workshops I run</span>%s'
            '<div class="cta"><h2>Bring a workshop to your school or studio</h2><a class="btn primary" href="mailto:%s">Write to me</a></div></section></div>') % (
        soon('A statement on how I teach, and the courses and workshops I offer, are being&nbsp;written.'),
        ''.join('<li><h3>%s</h3><p>%s</p></li>' % (t, d) for t, d in exp), '\n'.join(card(p) for p in courses),
        soon('The list of workshops is being put together. Until it is, write to me about what your students&nbsp;need.'), EMAIL)
    return shell('Teaching — Yarden Amir', body, 'teaching')


def about():
    blocks = sb.content['about-me']['main']
    pic = blocks[0]['items'][0]
    paras = ''.join('<p>%s</p>' % sb.glue(about_fix(sb.fix(b['h']))) for b in blocks[1:] if b['t'] == 'p')
    path = [('1986', 'born on a kibbutz'), ('Sydney', 'primary school'), ('1998', 'back to Israel'), ('Tel Aviv University', 'BA, MA, teaching diploma'),
            ('2015', 'teaching assistant, Bard College, New York'), ('2017', 'my own studio'), ('2020', 'workshop manager, Bezalel'), ('2023', 'MDes, Bezalel')]
    vals = ''.join('<li id="%s"><h3>%s</h3><p>%s</p><a href="%s">%s →</a></li>' % (k, t, sb.glue(d), u, esc(l)) for k, t, d, u, l in VALUES)
    body = ('<div class="wrap"><section class="about"><figure class="glitch">%s<canvas aria-hidden="true" data-src="/img/crop/about-glitch.jpg" hidden></canvas><figcaption class="credit">Photo: Niv Vaknin</figcaption></figure>'
            '<div><span class="tape">About</span><div class="ahead"><h1 style="margin-bottom:28px">About me</h1><a class="btn primary acv" href="/cv/">Read the CV</a></div><ol class="path">%s</ol><div class="prose">%s</div>'
            '<div class="btns"><a class="btn primary" href="/cv/">Read the CV</a><a class="btn" href="/pdf/cv-yarden-amir.pdf" download>Download the PDF</a>'
            '<a class="btn" href="mailto:%s">Write to me</a></div></div></section>'
            '<section class="section" style="padding-top:16px"><span class="tape r">Core values</span><ul class="values">%s</ul></section></div>') % (
        img(pic, 'Yarden Amir at work', True), ''.join('<li>%s<span>%s</span></li>' % (a, b) for a, b in path), paras, EMAIL, vals)
    return shell('About — Yarden Amir', body, 'about', script=GLITCH_JS)


def redirect(to):
    return ('<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<title>Moved</title>\n<meta name="robots" content="noindex">\n'
            '<link rel="canonical" href="%s">\n<meta http-equiv="refresh" content="0; url=%s">\n</head>\n<body>\n<p>This page has moved: <a href="%s">%s</a>.</p>\n</body>\n</html>\n') % (to, to, to, to)


if __name__ == '__main__':
    pages = {'index.html': home(), 'work/index.html': work_index(), 'research/index.html': research(), 'about/index.html': about()}
    for p in P:
        pages['work/%s/index.html' % p['slug']] = project(p)
    for old, to in REDIRECTS.items():
        pages['%s/index.html' % old] = redirect(to)
    pages['teaching/index.html'] = teaching() if TEACHING else redirect('/about/')
    pages['documents/index.html'] = redirect('/research/#documents')
    used = set()
    for path, h in pages.items():
        os.makedirs(os.path.dirname(os.path.join(OUT, path)) or OUT, exist_ok=True)
        open(os.path.join(OUT, path), 'w').write(h)
        used |= set(re.findall(r'(?:src|data-full)="/img/([^"]+)"', h))
    for f in used:
        # site/: the old site's pictures; crop/: crops made for this site (in the work folder's crops/); else the portfolio's
        src = (os.path.join(sb.IMG_DIR, f[5:]) if f.startswith('site/') else os.path.join(SRC, 'crops', f[5:]) if f.startswith('crop/')
               else os.path.join(SRC, 'full', f[5:]) if f.startswith('full/') else os.path.join(SITE, 'img', f))
        os.makedirs(os.path.dirname(os.path.join(OUT, 'img', f)), exist_ok=True)
        shutil.copy(src, os.path.join(OUT, 'img', f))
    os.makedirs(os.path.join(OUT, 'pdf'), exist_ok=True)   # the thesis PDF, kept with the site's sources (the portfolios' PDFs are on the flyer site)
    shutil.copy(os.path.join(SRC, 'docs', 'the-craft-of-crafting.pdf'), os.path.join(OUT, THESIS_PDF.lstrip('/')))
    if PREVIEWS: os.makedirs(os.path.join(OUT, 'img', 'thumb'), exist_ok=True)
    for slug, src in PREVIEWS.items():   # a 480px thumbnail for each work a text links to, for the hover card
        t = PILImage.open(os.path.join(OUT, src.lstrip('/'))).convert('RGB'); t.thumbnail((480, 480))
        t.save(os.path.join(OUT, 'img', 'thumb', slug + '.jpg'), quality=82)
    for f in ('favicon.svg', 'favicon-32.png', 'favicon.ico', 'apple-touch-icon.png'):   # the favicon files, at the root
        shutil.copy(os.path.join(SRC, 'icons', f), os.path.join(OUT, f))
    print(len(pages), 'pages,', len(used), 'pictures')
