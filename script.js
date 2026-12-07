// Corner art layout.
// 1. Base size: the top art ends at the left edge of the word "Welcome!" (measured the same way on every page,
//    so the art is the same size everywhere). The sword-tip image's tip sits 445px across a 461px-wide image.
// 2. Then check the real artwork pixels against every line of text: shrink the top art if it would touch the
//    title block, push the page content down if it would touch the sections below, and add space at the
//    bottom so the bottom art never touches the last paragraphs.
var GAP = 14;      // minimum clear space (px) between the art and any text
var MASK_W = 160;  // resolution of the alpha mask used for hit-testing
var masks = {};

function getMask(img) {
  var src = img.currentSrc || img.src;
  if (masks[src]) return masks[src];
  var w = MASK_W, h = Math.round(MASK_W * img.naturalHeight / img.naturalWidth);
  var c = document.createElement('canvas');
  c.width = w; c.height = h;
  var ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, w, h);
  var a = new Uint8Array(w * h).fill(1); // fallback (e.g. opened from a file): treat the whole box as art
  try {
    var d = ctx.getImageData(0, 0, w, h).data;
    for (var i = 0; i < w * h; i++) a[i] = d[i * 4 + 3] > 25 ? 1 : 0;
  } catch (e) {}
  return (masks[src] = { w: w, h: h, a: a });
}

// Does the art (its visible pixels) come within GAP of this rectangle?
function touches(img, flipped, r) {
  var m = getMask(img), rc = img.getBoundingClientRect(), s = rc.width / m.w;
  var l = r.left - GAP, t = r.top - GAP, rr = r.right + GAP, b = r.bottom + GAP;
  var x0, x1, y0, y1;
  if (flipped) { x0 = (rc.right - rr) / s; x1 = (rc.right - l) / s; y0 = (rc.bottom - b) / s; y1 = (rc.bottom - t) / s; }
  else { x0 = (l - rc.left) / s; x1 = (rr - rc.left) / s; y0 = (t - rc.top) / s; y1 = (b - rc.top) / s; }
  x0 = Math.max(0, Math.floor(x0)); y0 = Math.max(0, Math.floor(y0));
  x1 = Math.min(m.w - 1, Math.ceil(x1)); y1 = Math.min(m.h - 1, Math.ceil(y1));
  for (var y = y0; y <= y1; y++) for (var x = x0; x <= x1; x++) if (m.a[y * m.w + x]) return true;
  return false;
}

// Rectangles of every line of text (and the cover picture) inside a container
function textRects(root) {
  var out = [], tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), n;
  while ((n = tw.nextNode())) {
    if (!n.textContent.trim()) continue;
    var rg = document.createRange();
    rg.selectNodeContents(n);
    var list = rg.getClientRects();
    for (var i = 0; i < list.length; i++) if (list[i].width > 0) out.push(list[i]);
  }
  root.querySelectorAll('img.cover').forEach(function (c) { out.push(c.getBoundingClientRect()); });
  return out;
}

function anyTouch(img, flipped, rects) {
  for (var i = 0; i < rects.length; i++) if (touches(img, flipped, rects[i])) return true;
  return false;
}

// Switch between the two layouts.
// Wrap mode: the top art floats left under the menu bar and the bottom art floats right just before the last
// paragraph; both use their own transparent outline (shape-outside) so the text flows around the drawing.
// The bottom art is a pre-rotated copy (-r.png) because text can't wrap around a CSS-rotated image.
function setWrapMode(on, tl, br, main) {
  var nav = document.querySelector('nav');
  document.documentElement.classList.toggle('wrap-corners', on);
  if (!br.dataset.src) br.dataset.src = br.getAttribute('src');
  if (on) {
    if (tl.nextElementSibling !== main) main.parentNode.insertBefore(tl, main);
    var secs = document.querySelectorAll('.about');
    var lastSec = secs.length ? secs[secs.length - 1] : null;
    var ps = lastSec ? lastSec.querySelectorAll('p') : [];
    // anchor on the last paragraph (or, on a page whose last section is only a header, that header)
    var lastP = ps[ps.length - 1] || (lastSec && lastSec.lastElementChild);
    if (lastP && br.nextElementSibling !== lastP) lastP.parentNode.insertBefore(br, lastP);
    else if (!lastP && lastSec && (br.parentNode !== lastSec || br.nextElementSibling)) lastSec.appendChild(br); // empty last section
    var rot = br.dataset.src.replace('.png', '-r.png');
    if (br.getAttribute('src') !== rot) br.setAttribute('src', rot);
    [tl, br].forEach(function (el) {
      el.style.shapeOutside = 'url("' + el.getAttribute('src') + '")';
      el.style.shapeImageThreshold = '0.1';
      el.style.shapeMargin = '0.6rem';
    });
  } else {
    if (br.parentNode !== document.body) document.body.insertBefore(br, nav);
    if (br.getAttribute('src') !== br.dataset.src) br.setAttribute('src', br.dataset.src);
    [tl, br].forEach(function (el) { el.style.shapeOutside = el.style.shapeImageThreshold = el.style.shapeMargin = ''; });
  }
}

// Exactly centre the page titles ("Welcome!", "What Remains") on phones and small tablets.
// The art floats on the left and the browser would centre the title in the leftover space (so it sits right of
// centre). Instead give the title equal margins on both sides, wide enough to clear the art's outline on the
// title's own lines, and shrink the title only if it no longer fits. Nothing else on the page is touched.
function resetTitles() {
  document.querySelectorAll('main h1[data-center]').forEach(function (h) {
    h.style.fontSize = h.style.marginTop = h.style.marginLeft = h.style.marginRight = h.style.textAlign = '';
  });
}
function lineRects(el) {
  var rg = document.createRange();
  rg.selectNodeContents(el);
  return Array.prototype.filter.call(rg.getClientRects(), function (r) { return r.width > 0; });
}
function centerTitles() {
  document.querySelectorAll('main h1[data-center]').forEach(function (h) {
    resetTitles();
    var f0 = parseFloat(getComputedStyle(h).fontSize);
    var box = h.getBoundingClientRect(), boxL = box.left, boxR = box.right;
    var first = lineRects(h)[0];
    var base = first ? Math.max(0, first.top - box.top) : 0; // where the title sits today (already moved down beside the art)

    // With equal side margins on a title of font size f: widen the margins until every line starts clear of the
    // art, then check the title still fits between them. Returns true if it does.
    function tryFit(f) {
      h.style.fontSize = f + 'px';
      h.style.textAlign = 'left';
      var m = 0;
      for (var pass = 0; pass < 8; pass++) {
        h.style.marginLeft = h.style.marginRight = m + 'px';
        var maxLeft = 0;
        lineRects(h).forEach(function (r) { if (r.left > maxLeft) maxLeft = r.left; });
        if (maxLeft <= boxL + m + 0.5) break;
        m = maxLeft - boxL;
      }
      var limit = boxR - m, fits = true;
      lineRects(h).forEach(function (r) { if (r.right > limit + 0.5) fits = false; });
      return fits && h.scrollWidth <= h.clientWidth + 1;
    }

    // Keep the title as big as possible: first try its current position and shrink it down to 70% of its normal
    // size; only if it still won't fit, move it down (a little at a time) to where the art is narrower.
    var done = false, push = 0, f;
    for (; push <= 480 && !done; push += 12) {
      h.style.marginTop = (base + push) + 'px';
      for (f = f0; f >= f0 * 0.7 - 0.01 && !done; f *= 0.96) done = tryFit(f);
    }
    if (!done) { // very narrow screens: shrink further, below the art
      h.style.marginTop = (base + push) + 'px';
      for (f = f0 * 0.7; f > f0 * 0.3 && !done; f *= 0.96) done = tryFit(f);
    }
    h.style.textAlign = ''; // back to centred (in the now symmetric space)
  });
}

// On a short page (shorter than the screen) the bottom art would end above the bottom edge; push it down so it
// always finishes exactly at the end of the page.
function settleBottomArt(br) {
  br.style.marginTop = '';
  var base = parseFloat(getComputedStyle(br).marginTop), add = 0;
  // The page end can depend on the text after the art, so one nudge may fall short: repeat until the art's bottom edge
  // meets the end of the page (it takes at most two or three rounds).
  for (var i = 0; i < 6; i++) {
    var gap = document.documentElement.scrollHeight - (br.getBoundingClientRect().bottom + window.scrollY);
    if (gap <= 1) break;
    add += gap;
    br.style.marginTop = (base + add) + 'px';
  }
}

function layoutCorners() {
  var main = document.querySelector('main');
  var tl = document.querySelector('.corner.tl'), br = document.querySelector('.corner.br');
  var root = document.documentElement;
  if (!main) return;

  // Reset anything added by an earlier pass
  var firstAbout = document.querySelector('.about');
  if (firstAbout) firstAbout.style.marginTop = '';
  document.body.style.paddingBottom = '';
  main.style.marginTop = '';

  if (!tl || !br) return;
  // Phones and small tablets: big corner art with the text wrapping around its outline.
  // Wider screens: the art sits in the corners and is sized/spaced to stay clear of the text.
  var wrap = window.innerWidth < 900;
  setWrapMode(wrap, tl, br, main);
  br.style.marginTop = '';
  if (wrap) { centerTitles(); settleBottomArt(br); return; }
  resetTitles();

  // 1. Base size from the word "Welcome!"
  var h1 = main.querySelector('h1');
  var tmp = null;
  if (!h1) { tmp = h1 = document.createElement('h1'); main.appendChild(tmp); } // page with no title text
  var probe = document.createElement('span');
  probe.textContent = 'Welcome!';
  probe.style.cssText = 'position:absolute;visibility:hidden;white-space:nowrap;font:' + getComputedStyle(h1).font;
  document.body.appendChild(probe);
  var wordWidth = probe.getBoundingClientRect().width;
  document.body.removeChild(probe);
  if (tmp) main.removeChild(tmp);
  var mr = main.getBoundingClientRect();
  var left = mr.left + mr.width / 2 - wordWidth / 2 + window.scrollX;
  // a page can make its corners bigger or smaller with --corner-scale on <body> (e.g. the Projects page)
  var scale = parseFloat(getComputedStyle(document.body).getPropertyValue('--corner-scale')) || 1;
  var w = Math.max(100, (left - 16) * 461 / 445) * scale;
  root.style.setProperty('--corner-w', w + 'px');

  if (!tl || !br || !tl.complete || !tl.naturalWidth) return;

  // 2. Shrink the top art until it clears the title block
  var tries = 0;
  while (anyTouch(tl, false, textRects(main)) && w > 40 && tries++ < 80) {
    w *= 0.97;
    root.style.setProperty('--corner-w', w + 'px');
  }

  // 3. Push the sections below down until the top art clears them
  if (firstAbout) {
    var push = 0;
    tries = 0;
    while (anyTouch(tl, false, collect('.about')) && tries++ < 120) {
      push += 8;
      firstAbout.style.marginTop = push + 'px';
    }
  }

  // 4. Add room at the bottom until the bottom art clears all text
  var padB = 0;
  tries = 0;
  while (anyTouch(br, true, collect('main, .about')) && tries++ < 150) {
    padB += 8;
    document.body.style.paddingBottom = padB + 'px';
  }
}

function collect(sel) {
  var out = [];
  document.querySelectorAll(sel).forEach(function (s) { out = out.concat(textRects(s)); });
  return out;
}

function whenReady() {
  // Wrap mode needs no image data, so set it up straight away (no jump when the pictures arrive);
  // then run again once each picture has loaded for the desktop spacing and the text outline.
  layoutCorners();
  document.querySelectorAll('.corner').forEach(function (im) {
    if (!im.complete) im.addEventListener('load', layoutCorners);
  });
}
whenReady();

// Menu: the three-line button opens the sidebar; each item (My Writing, Activities) opens its own column of pages
// to the left. Only one column is open at a time.
var side = document.querySelector('.sidenav');
var menuBtn = side.querySelector('.menu-btn');
var items = side.querySelectorAll('.side-item');
function showColumn(id) { // id of the column to show, or '' for none
  items.forEach(function (it) {
    var on = it.getAttribute('aria-controls') === id;
    it.setAttribute('aria-expanded', on);
    document.getElementById(it.getAttribute('aria-controls')).classList.toggle('open', on);
  });
}
function setMenu(open) {
  side.classList.toggle('open', open);
  menuBtn.setAttribute('aria-expanded', open);
  menuBtn.setAttribute('aria-label', open ? 'Close menu' : 'Menu');
  if (!open) showColumn('');
}
menuBtn.addEventListener('click', function () { setMenu(!side.classList.contains('open')); });
items.forEach(function (it) {
  it.addEventListener('click', function () {
    var id = it.getAttribute('aria-controls');
    showColumn(it.getAttribute('aria-expanded') === 'true' ? '' : id);
  });
});
document.addEventListener('click', function (e) { if (!side.contains(e.target)) setMenu(false); });
document.addEventListener('keydown', function (e) {
  if (e.key === 'Escape' && side.classList.contains('open')) { setMenu(false); menuBtn.focus(); }
});
// Mark the page you are on (a story page counts as its book's page)
var here = location.pathname.split('/').pop() || 'index.html';
side.querySelectorAll('.panel a').forEach(function (a) {
  if (a.getAttribute('href') === here || a.getAttribute('data-also') === here) a.setAttribute('aria-current', 'page');
});
// Re-run whenever the page size changes (window resize, entering/leaving fullscreen, zoom, fonts loading).
// Fullscreen resizes in steps, so also run once more after it settles.
var layoutTimer = null;
function relayout() {
  layoutCorners();
  clearTimeout(layoutTimer);
  layoutTimer = setTimeout(layoutCorners, 250);
}
window.addEventListener('resize', relayout);
window.addEventListener('load', relayout);
window.addEventListener('orientationchange', relayout);
document.addEventListener('fullscreenchange', relayout);
document.addEventListener('webkitfullscreenchange', relayout);
if (window.visualViewport) window.visualViewport.addEventListener('resize', relayout);
if (document.fonts && document.fonts.ready) document.fonts.ready.then(relayout);
if (window.ResizeObserver) {
  // Watch the content width (not the height, which our own spacing changes)
  var lastW = 0;
  new ResizeObserver(function (entries) {
    var w = Math.round(entries[0].contentRect.width);
    if (w !== lastW) { lastW = w; relayout(); }
  }).observe(document.documentElement);
}
