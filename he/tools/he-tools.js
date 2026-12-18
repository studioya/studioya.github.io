/* Written by _tools/site2_he_tools.py: do not edit. The Hebrew over what /tools/share.js and /tools/feedback.js draw on a
   Hebrew tool page: the credit ask before a download, and the feedback line and form. Those scripts stay as they are. */
(function () {
  var D = {"text": {"Before your file": "לפני הקובץ", "Download": "הורדה", "Cancel": "ביטול", "Something not working, or an idea?": "משהו לא עובד, או שיש לכם רעיון?", "Send feedback": "שלחו משוב", "Used a tool and have something to say?": "השתמשתם בכלי ויש לכם מה לומר?", "Send me feedback": "שלחו לי משוב", "Feedback": "משוב", "A problem": "בעיה", "An idea": "רעיון", "It worked": "זה עבד", "Your message": "ההודעה שלכם", "Your email": "האימייל שלכם", "if you’d like a reply": "אם תרצו תשובה", "The tool’s settings go along with it": "הגדרות הכלי נשלחות יחד עם ההודעה", "Send": "שליחה", "Please write a few words first.": "כתבו קודם כמה מילים.", "That email doesn’t look right. Leave it empty if you don’t need a reply.": "האימייל הזה לא נראה תקין. השאירו אותו ריק אם אין צורך בתשובה.", "Your mail app should open with the message. Thank you.": "אפליקציית המייל אמורה להיפתח עם ההודעה. תודה.", "Sending…": "בשליחה…", "Sent. Thank you, I read every message.": "נשלח. תודה, אני קורא כל הודעה.", "It didn’t send. You can write to": "ההודעה לא נשלחה. אפשר לכתוב ל־", "instead.": "."}, "attr": {"Close": "סגירה", "What is it about": "על מה המשוב", "What happened, what you were making, which slicer or settings…": "מה קרה, מה ניסיתם להכין, באיזה סלייסר או באילו הגדרות…"}, "html": {".ya-ask-p": "יצרתם משהו בכלי הזה? אנא תנו קרדיט ל<b>ירדן&nbsp;עמיר</b> וקשרו ל־<a href=\"https://yardenamir.com/he/tools/\"><bdi dir=\"ltr\">yardenamir.com/tools</bdi></a>, או תייגו את <a href=\"https://www.instagram.com/yardenamirstudio/\" rel=\"noopener\"><bdi dir=\"ltr\">@yardenamirstudio</bdi></a> באינסטגרם."}};
  var ROOTS = 'dialog.ya-ask, dialog.ya-fb, .ya-fb-quiet, .ya-fb-line, .ya-fb-head, .ya-fb-open, .ya-fb-tab';
  function key(t) { return t.replace(/[\s\u00a0]+/g, ' ').trim(); }
  function walk(n) {
    if (n.nodeType === 3) { var k = key(n.nodeValue), h = D.text[k]; if (h) n.nodeValue = n.nodeValue.replace(n.nodeValue.trim(), h); return; }
    if (n.nodeType !== 1) return;
    ['aria-label', 'placeholder', 'title'].forEach(function (a) { var v = n.getAttribute(a), h = v && D.attr[key(v)]; if (h) n.setAttribute(a, h); });
    for (var c = n.firstChild; c; c = c.nextSibling) walk(c);
  }
  function pass() {
    document.querySelectorAll(ROOTS).forEach(function (r) {
      if (!r.dataset.he) { r.dataset.he = '1'; r.setAttribute('dir', 'rtl'); r.setAttribute('lang', 'he'); r.classList.add('he-ui'); }
      for (var s in D.html) r.querySelectorAll(s).forEach(function (e) { if (!e.dataset.he) { e.dataset.he = '1'; e.innerHTML = D.html[s]; } });
      walk(r);
    });
  }
  function start() { pass(); new MutationObserver(pass).observe(document.body, { childList: true, subtree: true, characterData: true }); }
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
})();
