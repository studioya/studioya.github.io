#!/usr/bin/env python3
"""Website 2.0, step 1: every project from the old site as one record, with its strand, material tags, and the facts
its own text states (year, materials, client or collaborators). Nothing is guessed: a fact the text doesn't give stays
empty and goes into facts.csv for Yarden to fill in.

Usage: site2_data.py <folder with site_content.json, site_media.json, mark.svg, no-orphans.js, site_img1600/> <out folder>
Writes <out>/projects.json and <out>/facts.csv."""
import csv, json, os, re, sys
SRC, OUT = sys.argv[1], sys.argv[2]
sys.argv = [sys.argv[0], SRC, OUT]
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import site_build as sb  # the old site's parser: lead text and projects per page

# (old page, index on that page): short title, strand, material tags, year, materials, client or collaborators
META = {
    ('craft', 0): ('Laser-glazed tiles', 'research', ['clay'], '2023', 'ceramic tiles, laser glazing', ''),
    ('craft', 1): ('Porcelain dishes', 'research', ['clay'], '2023', 'porcelain, cobalt pigment', ''),
    ('craft', 2): ('Terracotta centrepiece', 'research', ['clay'], '2023', 'terracotta planters', ''),
    ('craft', 3): ('The laser at work', 'research', ['clay'], '2023', 'video projection', ''),
    ('craft', 4): ('What makes you think this shit is easy', 'research', ['wood'], '', 'plywood, CNC', ''),
    ('craft', 5): ('Two Lack tables', 'research', ['wood'], '', 'two IKEA Lack tables', ''),
    ('digital-ceramics', 0): ('Seven Species', 'research', ['clay'], '', 'ceramic tiles, plates and cups, laser glazing', 'with Yuval Flayshman'),
    ('digital-ceramics', 1): ('Haggadah pot holders', 'research', ['clay'], '2024', '', ''),
    ('digital-crafts', 0): ('Laser cutting for Visual Communication', 'teaching', ['digital'], '', '', 'Bezalel, Department of Visual Communication'),
    ('digital-crafts', 1): ('Geodesic bowl', 'code', ['digital'], '', 'laser-cut parts, string', ''),
    ('digital-crafts', 2): ('Handmade dovetail', 'code', ['digital'], '', '3D prints', ''),
    ('digital-crafts', 3): ('Woven in code', 'code', ['wood', 'digital'], '', 'milled pine', ''),
    ('digital-crafts', 4): ('Cave painting to CNC', 'code', ['clay', 'digital'], '', 'milled clay tablet', ''),
    ('digital-crafts', 5): ('G-code muddler', 'code', ['digital'], '', '3D print', ''),
    ('digital-crafts', 6): ('The digital labour of a thesis', 'research', ['digital'], '2023', '', ''),
    ('digital-crafts', 7): ('AI totems', 'teaching', ['digital'], '', '', ''),
    ('digital-crafts', 8): ('Sailing-boat jewellery box', 'code', ['digital'], '', '', ''),
    ('critical-design', 0): ('Jewish or Democratic', 'statements', ['clay'], '2023', 'two plates', 'with Shira Silverston'),
    ('critical-design', 1): ('An Expedited Naturalization Kit for Entry into the State of Israel', 'statements', ['mixed'], '2022', '', ''),
    ('critical-design', 2): ('Throwing Stones', 'statements', ['mixed'], '2022', '', ''),
    ('critical-design', 3): ('Arms Race', 'statements', ['mixed'], '2022', '', ''),
    ('designing-spaces', 0): ('Jerusalem Design Week 2022', 'spaces', ['metal', 'mixed'], '2022', 'scaffolding, the production’s waste materials', ''),
    ('designing-spaces', 1): ('Hansen_10', 'spaces', ['wood', 'digital'], '', '', 'Hansen House'),
    ('designing-spaces', 2): ('M.Des graduate exhibition', 'spaces', ['mixed'], '2023', '', 'Bezalel Academy'),
    ('designing-spaces', 3): ('Display case for Guy Goldstein', 'spaces', ['wood', 'metal', 'digital'], '', 'tinted acrylic, oak, black aluminium, PLA, birch plywood', 'for Guy Goldstein'),
    ('designing-spaces', 4): ('Wrapping Memory pop-up', 'spaces', ['mixed'], '', '', 'Bezalel, Department of Visual Communication; Hansen House'),
    ('designing-spaces', 5): ('Bench for Valeri Bolutin', 'spaces', ['wood'], '', '', 'for Valeri Bolutin, Petach Tikva Art Museum'),
    ('furniture', 0): ('Oak desk, revisited', 'commissions', ['wood'], '2019', 'oak', 'for a client'),
    ('furniture', 1): ('Meditation seat', 'commissions', ['wood'], '', 'walnut, wenge, leather', ''),
    ('furniture', 2): ('Gallery benches', 'spaces', ['wood', 'digital'], '', 'pine, walnut varnish, and parametric programming', 'Hansen House'),
    ('furniture', 3): ('Television console', 'commissions', ['wood'], '', 'oak, painted MDF, acrylic', ''),
    ('furniture', 4): ('Reception desk for Hansen House', 'commissions', ['wood'], '', 'cherry, cherry veneer, walnut', 'Hansen House'),
    ('furniture', 5): ('Turntable console', 'commissions', ['wood', 'metal'], '', 'oak, steel', ''),
    ('furniture', 6): ('Floating television console', 'commissions', ['wood', 'metal'], '', 'oak, black steel', ''),
    ('furniture', 7): ('Walnut coffee table', 'commissions', ['wood'], '', 'walnut', ''),
    ('furniture', 8): ('Round dinner table', 'commissions', ['wood', 'metal'], '', 'oak, steel', ''),
    ('woodworking', 0): ('Leftover butcher block', 'commissions', ['wood'], '', 'limba, walnut, oak, beech, cherry; paraffin oil, beeswax', ''),
    ('woodworking', 1): ('Album holder for 5 vinyl records', 'experiments', ['wood'], '', 'sapele, birch dowels, spray paint', ''),
    ('woodworking', 2): ('Produce-crate trays', 'experiments', ['wood'], '', '', ''),
    ('woodworking', 3): ('Aromatherapy case', 'commissions', ['wood'], '', 'walnut, leather', 'leather strap by Yaki Hudis'),
    ('woodworking', 4): ('Beech butcher block', 'commissions', ['wood'], '', 'beech', 'for a client'),
    ('woodworking', 5): ('Bar mitzvah gift', 'commissions', ['wood', 'digital'], '', 'cherry, 3D-printed inlay, walnut splines', 'for clients in Australia'),
    ('woodworking', 6): ('Sapele chopping board', 'commissions', ['wood', 'metal', 'digital'], '', 'sapele, limba, brass, PLA', ''),
    ('woodworking', 7): ('Stash case', 'commissions', ['wood', 'digital'], '', 'walnut, felt, aluminium-PLA, acrylic-gypsum', 'for friends'),
    ('woodworking', 8): ('Hamsas for Naama Agasi', 'commissions', ['wood', 'metal'], '', 'sapele, limba, brass', 'designed by Naama Agasi'),
    ('woodworking', 9): ('Assorted bowls', 'experiments', ['wood'], '', 'wood, laminate, Corian, coloured wax', ''),
    ('woodworking', 10): ('Walnut picture frame', 'commissions', ['wood'], '', 'walnut', ''),
    ('woodworking', 11): ('Bits and bobs', 'experiments', ['wood', 'plaster'], '', '', ''),
    ('mixed-materials', 0): ('Bicycle-gear clocks', 'experiments', ['metal', 'plaster'], '', 'bicycle gears, plaster', ''),
    ('mixed-materials', 1): ('Plaster postcard frames', 'experiments', ['plaster'], '', 'plaster', ''),
    ('mixed-materials', 2): ('Brass-seat chair', 'experiments', ['metal', 'wood'], '', 'brass', ''),
    ('mixed-materials', 3): ('Junkyard-steel pedestals', 'experiments', ['metal'], '', 'junkyard steel', ''),
    ('mixed-materials', 4): ('Coral candelabra', 'experiments', ['mixed'], '', '', 'finalist, Bezalel candelabra contest'),
}
PAGES = ['craft', 'digital-ceramics', 'digital-crafts', 'critical-design', 'designing-spaces', 'furniture', 'woodworking', 'mixed-materials']


def slugify(t):
    s = re.sub(r'[^a-z0-9]+', '-', t.lower().replace('×', 'x').replace('’', '')).strip('-')
    return s


if __name__ == '__main__':
    recs, seen = [], set()
    for page in PAGES:
        lead, pr = sb.projects(page)
        for i, p in enumerate(pr):
            title, strand, mats, year, materials, client = META[(page, i)]
            slug = slugify(title)[:48].strip('-')
            assert slug not in seen, slug; seen.add(slug)
            recs.append(dict(slug=slug, title=title, own_title=p['title'], strand=strand, tags=mats, year=year,
                             materials=materials, client=client, credit=p['credit'], items=p['items'], text=p['text'], old_page=page))
    assert len(recs) == len(META)
    os.makedirs(OUT, exist_ok=True)
    json.dump(recs, open(os.path.join(OUT, 'projects.json'), 'w'), ensure_ascii=False, indent=1)
    with open(os.path.join(OUT, 'facts.csv'), 'w', newline='') as f:
        w = csv.writer(f)
        w.writerow(['project', 'strand', 'year', 'materials', 'client or collaborators', 'photo credit', 'on the old site', 'notes for Yarden'])
        for r in recs:
            missing = [k for k, v in (('year', r['year']), ('materials', r['materials'])) if not v]
            w.writerow([r['title'], r['strand'], r['year'], r['materials'], r['client'], r['credit'], r['old_page'],
                        ('fill in: ' + ', '.join(missing)) if missing else 'check'])
    print(len(recs), 'projects;', sum(1 for r in recs if not r['year']), 'without a year;', sum(1 for r in recs if not r['materials']), 'without materials')
