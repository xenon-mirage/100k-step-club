/* ========================================================
   100K STEP CLUB — VISITOR COUNTS
   Vercel Web Analytics: no cookies, and nobody's followed
   from one day to the next. The switch is in Vercel, under
   Analytics. Only the real site counts, never a preview, a
   copy on a laptop, or the map inside the Claim Board.
   Never put this on confirm.html: that address has a
   sign-in code in it, and counting would send it along.
   ======================================================== */

(function () {
  if (window.top !== window.self || !/^(www\.)?100kstepclub\.com$/.test(location.hostname)) return;
  window.va = window.va || function () { (window.vaq = window.vaq || []).push(arguments); };
  var s = document.createElement('script');
  s.defer = true;
  s.src = '/_vercel/insights/script.js';
  document.head.appendChild(s);
})();

/* Signing up and logging a walk don't change the address, so they're counted as
   pages of their own: /signed-up and /log-email-opened in Vercel's list. */
function countPage(path) {
  if (window.va) window.va('pageview', { path: path });
}
