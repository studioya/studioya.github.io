/* Digital Tools: the feedback form, shared by the tools page and every tool page.

   A page loads /tools/feedback.css and /tools/feedback.js; nothing else is needed. The script puts a "Send feedback" link
   in one line under the tool's own buttons (the last .panel column on a tool page) and under the tools page's intro, and opens a small
   form in a dialog: what it's about (good / problem / idea), the message, an optional email for a reply. The tool's name
   (the page's h1) and its address go along with the message.

   Where it goes: with KEY set (a Web3Forms access key, made for studio@yardenamir.com at web3forms.com), the message is
   sent from the page and arrives as an email. Until then, Send opens the visitor's mail app with the message written out,
   to the address the site's Contact menu already shows. A page can also place the link itself: <a data-ya-feedback href="#">.
*/
(() => {
  const KEY = 'e222e962-f0c8-4c42-af6a-f8704383d30d';                                   // the Web3Forms access key (it is safe to publish: it can only send to Yarden)
  const TO = 'studio@yardenamir.com';
  const PLACE = window.YA_FEEDBACK_PLACE || 'panel'; // where the link goes: crumbs, tab (fixed to the window's right edge), head (a button at the head's right), panel (one line under the tool's own buttons, the default)
  const KINDS = [['problem', 'A problem'], ['idea', 'An idea'], ['good', 'It worked']];

  // What goes along with a message is the tool's settings as text (Yarden, 2026-12-18: no picture; Web3Forms' free plan sends no
  // attachments). The file's name comes from what the tool gives the Instagram image (YAShare.attach in /tools/share.js), so this
  // file loads after share.js and before the tool's own script.
  let shared = null;
  if (window.YAShare && YAShare.attach && !YAShare.attach.fb) {
    const attach = YAShare.attach;
    YAShare.attach = (o) => { shared = o; return attach(o); };
    YAShare.attach.fb = true;
  }
  const state = () => {   // the settings as lines of text: the file, then every labelled control in the panel
    const out = [];
    try {   // the file: the title the tool gives its Instagram image, such as "bowl, muddled"
      if (shared) out.push(shared.ready && !shared.ready() ? 'No file loaded' : 'File: ' + (shared.title ? shared.title() : ''));
    } catch (e) { /* no title, then */ }
    document.querySelectorAll('.panel input, .panel select').forEach((el) => {
      if (!el.id || el.type === 'file' || el.type === 'button' || el.disabled) return;
      const lab = document.querySelector('label[for="' + el.id + '"]') || el.closest('label');
      let name = el.id;
      if (lab) {   // the label's own words, without its slider readout, hint, or control
        const c = lab.cloneNode(true); c.querySelectorAll('output, .hint, input, select, button').forEach((x) => x.remove());
        name = c.textContent.replace(/\s+/g, ' ').trim().split(':')[0].slice(0, 40) || el.id;
      }
      const shown = document.querySelector('output[for="' + el.id + '"]');   // the readout with its unit, as the visitor saw it
      const v = el.type === 'checkbox' ? (el.checked ? 'on' : 'off') : el.tagName === 'SELECT' ? el.options[el.selectedIndex]?.text
        : shown && shown.textContent.trim() ? shown.textContent.trim() : el.value;
      out.push(name + ': ' + v);
    });
    return out;
  };

  const tool = () => {
    const h = document.querySelector('main h1');
    return h ? h.textContent.replace(/\u2011/g, '-').trim() : document.title;
  };

  let dlg = null;
  function build() {
    dlg = document.createElement('dialog'); dlg.className = 'ya-fb';
    dlg.setAttribute('aria-labelledby', 'ya-fb-t');
    dlg.innerHTML = '<form class="ya-fb-in" novalidate>'
      + '<div class="ya-fb-top"><span class="tape" id="ya-fb-t">Feedback</span><span class="ya-fb-tool"></span>'
      + '<button type="button" class="ya-fb-x" aria-label="Close"><svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true"><path d="M4 4l12 12M16 4L4 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="square"/></svg></button></div>'
      + '<div class="ya-fb-kind" role="radiogroup" aria-label="What is it about">'
      + KINDS.map(([k, t], i) => '<button type="button" role="radio" aria-checked="' + (i === 0) + '" data-k="' + k + '">' + t + '</button>').join('') + '</div>'
      + '<label class="ya-fb-field"><span>Your message</span><textarea name="message" rows="6" required maxlength="5000" '
      + 'placeholder="What happened, what you were making, which slicer or settings&hellip;"></textarea></label>'
      + '<label class="ya-fb-field"><span>Your email <em>if you&rsquo;d like a reply</em></span><input type="email" name="email" autocomplete="email" maxlength="200"></label>'
      + '<details class="ya-fb-state" hidden><summary>The tool&rsquo;s settings go along with it</summary><ul></ul></details>'
      + '<input type="checkbox" name="botcheck" class="ya-fb-trap" tabindex="-1" autocomplete="off" aria-hidden="true">'
      + '<div class="row"><button type="submit" class="btn primary ya-fb-go">Send</button><button type="button" class="btn ya-fb-close">Cancel</button></div>'
      + '<p class="ya-fb-msg" role="status"></p></form>';
    document.body.appendChild(dlg);
    const f = dlg.querySelector('form'), msg = dlg.querySelector('.ya-fb-msg'), go = dlg.querySelector('.ya-fb-go');
    let kind = KINDS[0][0];
    dlg.querySelectorAll('[role=radio]').forEach((b) => b.addEventListener('click', () => {
      kind = b.dataset.k; dlg.querySelectorAll('[role=radio]').forEach((x) => x.setAttribute('aria-checked', x === b));
    }));
    const close = () => dlg.close();
    dlg.querySelector('.ya-fb-x').addEventListener('click', close); dlg.querySelector('.ya-fb-close').addEventListener('click', close);
    dlg.addEventListener('click', (e) => { if (e.target === dlg) close(); });
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const text = f.message.value.trim(), email = f.email.value.trim();
      if (!text) { msg.textContent = 'Please write a few words first.'; f.message.focus(); return; }
      if (email && !f.email.checkValidity()) { msg.textContent = 'That email doesn’t look right. Leave it empty if you don’t need a reply.'; f.email.focus(); return; }
      if (f.botcheck.checked) return;
      const label = KINDS.find((k) => k[0] === kind)[1], where = tool();
      const subject = 'Digital Tools feedback: ' + where + ' (' + label.toLowerCase() + ')';
      const st = state().join('\n');
      const body = text + '\n\n---\nTool: ' + where + (st ? '\nSettings:\n' + st : '') + '\nPage: ' + location.href + '\nBrowser: ' + navigator.userAgent;
      if (!KEY) {   // no key yet: hand it to their mail app
        location.href = 'mailto:' + TO + '?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(body);
        msg.textContent = 'Your mail app should open with the message. Thank you.';
        return;
      }
      go.disabled = true; msg.textContent = 'Sending…';
      try {
        const fields = { access_key: KEY, subject, from_name: 'yardenamir.com/tools', tool: where, kind: label, message: text,
          settings: st || '(none)', page: location.href, browser: navigator.userAgent };
        if (email) { fields.email = email; fields.replyto = email; }
        const r = await fetch('https://api.web3forms.com/submit', {
          method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(fields) });
        const j = await r.json().catch(() => ({}));
        if (!r.ok || j.success === false) throw new Error(j.message || r.status);
        f.reset(); msg.textContent = 'Sent. Thank you, I read every message.';
        setTimeout(() => { if (dlg.open) close(); msg.textContent = ''; }, 2600);
      } catch (err) {
        msg.innerHTML = '';
        msg.append('It didn’t send. You can write to ');
        const a = document.createElement('a'); a.href = 'mailto:' + TO + '?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(body); a.textContent = TO;
        msg.append(a, ' instead.');
      } finally { go.disabled = false; }
    });
  }

  function open(e) {
    if (e) e.preventDefault();
    if (!dlg) build();
    dlg.querySelector('.ya-fb-tool').textContent = tool();
    dlg.querySelector('.ya-fb-msg').textContent = '';
    const st = state(), sp = dlg.querySelector('.ya-fb-state');
    sp.hidden = !st.length; sp.open = false; const ul = sp.querySelector('ul'); ul.textContent = '';
    st.forEach((t) => { const li = document.createElement('li'); li.textContent = t; ul.appendChild(li); });
    dlg.showModal(); dlg.querySelector('textarea').focus();
  }

  function link(text, cls) { const a = document.createElement('a'); a.href = '#feedback'; a.className = cls; a.textContent = text; a.dataset.yaFeedback = ''; return a; }
  function place() {
    let links = [...document.querySelectorAll('[data-ya-feedback]')];
    if (!links.length) {
      const crumbs = document.querySelector('.bench-head .crumbs'), head = document.querySelector('.page-head .prose');
      const bench = document.querySelector('.bench-head'), actions = document.querySelector('.panel .col:last-child');
      let a = null;
      if (PLACE === 'tab') { a = link('Feedback', 'ya-fb-tab'); document.body.appendChild(a); }
      else if (PLACE === 'head' && bench) { a = link('Send feedback', 'btn ya-fb-head'); bench.appendChild(a); bench.classList.add('ya-fb-has'); }
      else if (PLACE === 'panel' && actions) {
        const p = document.createElement('p'); p.className = 'ya-fb-quiet';   // one quiet line under the tool's own buttons (Yarden, 2026-12-18: "minimal")
        a = link('Send feedback', 'ya-fb-panel'); p.append('Something not working, or an idea? ', a); actions.appendChild(p);
      }
      else if (crumbs) { a = link('Send feedback', 'ya-fb-open'); crumbs.appendChild(a); }
      if (head && PLACE !== 'tab') { const p = document.createElement('p'); p.className = 'ya-fb-line'; const b = link('Send me feedback', ''); p.append('Used a tool and have something to say? ', b, '.'); head.appendChild(p); links.push(b); }
      if (a) links.push(a);
      if (!links.length) return;
    }
    links.forEach((a) => a.addEventListener('click', open));
    if (location.hash === '#feedback') open();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', place); else place();
  window.YAFeedback = { open };
})();
