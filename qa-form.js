/* Sends the question to the configured endpoint. Nothing is stored on this site. */
(function () {
  var f = document.getElementById('ask'); if (!f) return;
  var st = document.getElementById('status'), btn = document.getElementById('send'), q = document.getElementById('q');
  var url = (window.QUESTION_ENDPOINT || '').trim(), MAIL = url.replace(/^.*\/ajax\//, '');
  function say(t, bad) { st.textContent = t; st.className = bad ? 'ask-bad' : 'ask-ok'; }
  if (!url) { btn.disabled = true; q.disabled = true; say('Questions are not open yet. Please check back soon!', true); return; }
  f.addEventListener('submit', function (e) {
    e.preventDefault();
    var text = q.value.trim(); if (!text) { say('Please type a question first.', true); q.focus(); return; }
    btn.disabled = true; say('Sending...');
    fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
      body: JSON.stringify({ message: text, _subject: 'New question for Anvi', _captcha: 'false', _honey: f.elements._honey.value }) })
      .then(function (r) { if (!r.ok) throw 0; return r.json(); })
      .then(function () { q.value = ''; say('Thank you! Your question was sent privately to me.'); })
      .catch(function () {
        say('Sorry, that did not send. You can try again in a moment, or send it from your own email app:', true);
        var m = document.getElementById('mailfb');
        if (m) { m.href = 'mailto:' + MAIL + '?subject=' + encodeURIComponent('Question for Anvi') + '&body=' + encodeURIComponent(text); m.hidden = false; }
      })
      .then(function () { btn.disabled = false; });
  });
})();
