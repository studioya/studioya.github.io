# Phone preview

A single page for seeing an image, a video, or a web page as it appears on phone screens. It runs at yardenamir.com/lab/phone-preview/, from disk, or inside a Claude artifact.

## Using it

- Open or drop images and videos, paste a screenshot, or load a link.
- One main phone (Pixel 8 Pro, 448×998) stands beside the most common Android (384×832) and iPhone (414×896) screens in Israel, per StatCounter, November 2026. Each has a menu of other models, and Custom takes any numbers. Opened on a phone, the page shows that phone's own numbers.
- Placement says how a file sits on the screen; "In a browser" adds Chrome's and Safari's bars; Real size asks for a bank card once, then draws each phone at its true size.
- Remarks: press "Add a remark", click a spot on any screen, and type or press Speak. "Copy all for Claude" gives the list as text, each remark with its phone and its place: a position on an image, or the element (as a CSS selector) on a page.

## Remarks as threads

Each remark has an id, shown in square brackets in the copied list. A session answers in `thread.json` beside the tool, a JSON array that only grows:

    [{"id": "k3f9a", "reply": "The heading is 28px on phones now.", "done": true}]

The tool reads it when it loads. An answered remark turns green, and opening it shows the exchange with a box to reply in. A reply reopens the remark (yellow again) and puts it, with its exchange, in the next copied list. `"done": false` is an answer that asks something back. "Clear treated" removes the green ones. The older `treated.json`, an array of ids, still marks remarks treated.

## Web pages

A page the tool can read is put in all three phones, scrolling together, with remarks pinned to its elements. A link opens the page it leads to when that page is in the bundle, matched by its `at`; otherwise the tool says the page is not loaded. However many pages a bundle holds, the panel shows the website as one tile, with Back and Home. The tool can read a page bundled beside it or one on its own site. Any other site goes in as a plain frame, if that site allows framing: it scrolls, but each phone on its own.

A bundle is a folder:

- `index.html`, this tool, unchanged;
- `pages.json`, a list such as `[{"file": "page/home.html.txt", "at": "/"}, {"file": "page/tools.html.txt", "at": "/tools/"}]`, where `at` is the page's address on its site (an optional `host`, such as `yardenamir.com`, is shown in the phones' address bars);
- `page/<name>.html.txt`, each page's HTML (the `.txt` keeps a host from adding its own scripts to it);
- the page's own files under `page/`, addressed relatively.

`_tools/phone_preview_pack.py` makes one from pages of this site:

    python3 _tools/phone_preview_pack.py . /,tools/,work/ <out folder>

Serve the folder with any web server, or publish it as a Claude artifact from its files. As an artifact, declare the `dictation` capability so that the Speak button in the remark box appears; in a plain Chrome or Edge tab it uses the browser's own speech recognition.

## What it cannot show

The bars, the camera cut-outs, and the safe areas are close drawings, not each model's exact ones. Fonts and rendering are this computer's browser, not the phone's. A page's scripts that start workers or load modules from beside the page may not run inside the phones.

## Send to Claude

Where the tool runs as a Claude artifact that declares the `comments` capability, the Remarks panel shows Send to Claude. It sends the new remarks (not yet sent, or replied in since) as a comment to the session that made the preview, which answers in `thread.json` as above. Elsewhere the button is hidden and Copy does the same job by hand.

## Marking an area

In remark mode, a drag draws a rectangle instead of a pin. On a page the remark is tied to the elements the rectangle was drawn around, so it shows around the same elements on every phone; where it holds no whole element, it is tied to its place inside the element under it. On an image or video it is an area of the file.
