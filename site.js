// Shared site behavior for all language versions of djradu.com (/, /en/, /ro/).
// Language-specific strings are provided per-page via window.SITE_LANG_STRINGS
// before this script runs (see the inline <script> block right above the
// <script src="/site.js"> tag on each page).
const LANG = window.SITE_LANG_STRINGS || {};

// Keeps the header of the currently-open accordion in view. Some browsers
// shift scroll position on their own once expanding/collapsing content
// changes the page's layout, which otherwise leaves the section the visitor
// just opened scrolled out of view above the fold. Two things can move the
// target after the initial click: the CSS max-height transition of the
// section being opened (or of a *different* section collapsing at the same
// time, since only one accordion can be open at once), and — for embeds like
// TikTok/Instagram — an async-loaded iframe resizing well after that. A
// single ResizeObserver on document.body catches all of those (whichever
// element on the page is actually still settling), not just the open
// section's own box, and keeps re-correcting toward whatever the current
// target is until it settles or the window elapses.
function scrollHeaderIntoView(header){
  const navOffset = window.innerWidth <= 768 ? 76 : 90;
  const top = header.getBoundingClientRect().top + window.scrollY - navOffset;
  window.scrollTo({ top, behavior: "smooth" });
}

let scrollTargetHeader = null;
let scrollTargetDeadline = 0;

if ("ResizeObserver" in window) {
  let debounceTimer = null;
  new ResizeObserver(() => {
    if (!scrollTargetHeader) return;
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
      if (!scrollTargetHeader || Date.now() > scrollTargetDeadline) { scrollTargetHeader = null; return; }
      scrollHeaderIntoView(scrollTargetHeader);
    }, 120);
  }).observe(document.body);
}

function toggleAccordion(header){
  const content = header.nextElementSibling;
  const isActive = content.classList.contains("active");

  document.querySelectorAll(".accordion-content").forEach(c => c.classList.remove("active"));
  document.querySelectorAll(".accordion-header").forEach(h => h.classList.remove("active"));

  if (!isActive) {
    content.classList.add("active");
    header.classList.add("active");
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      scrollTargetHeader = header;
      scrollTargetDeadline = Date.now() + 4000;
      requestAnimationFrame(() => requestAnimationFrame(() => scrollHeaderIntoView(header)));
    }
  } else {
    scrollTargetHeader = null;
  }
}

document.querySelectorAll(".accordion-header").forEach(header => {
  header.addEventListener("keydown", e => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      toggleAccordion(header);
    }
  });
});

// Trustpilot- og Google-anmeldelserne korer nu i to uafhaengige karruseller
// (to .testimonial-widget i samme accordion), sa de ikke skifter i takt.
// Google-widgetten faar en engangsforsinkelse via data-start-delay, sa de to
// altid skifter forskudt fra hinanden i stedet for samtidig.
document.querySelectorAll(".testimonial-widget").forEach(function(widget){
  const carousel = widget.querySelector(".testimonial-carousel");
  const viewport = widget.querySelector(".testimonial-viewport");
  const track = widget.querySelector(".testimonial-track");
  const dotsWrap = widget.querySelector(".carousel-dots");
  const prevBtn = widget.querySelector(".carousel-prev");
  const nextBtn = widget.querySelector(".carousel-next");
  if (!carousel || !track || !dotsWrap || !prevBtn || !nextBtn) return;

  const slides = Array.from(track.children);
  if (slides.length < 2) { prevBtn.style.display = "none"; nextBtn.style.display = "none"; return; }

  let index = 0;
  let timer = null;
  let delayTimer = null;
  const intervalMs = parseInt(widget.dataset.interval, 10) || 10000;
  const startDelay = parseInt(widget.dataset.startDelay, 10) || 0;

  slides.forEach((_, i) => {
    const dot = document.createElement("button");
    dot.type = "button";
    dot.className = "carousel-dot" + (i === 0 ? " active" : "");
    dot.setAttribute("aria-label", "Go to review " + (i + 1));
    dot.addEventListener("click", () => { goTo(i); restartAutoplay(); });
    dotsWrap.appendChild(dot);
  });
  const dots = Array.from(dotsWrap.children);

  // Anmeldelserne er meget forskellige i laengde. Sporet er en flex-raekke,
  // sa uden det her bliver ruden lige sa hoj som den laengste anmeldelse, og
  // der star et stort tomt felt under de korte kort.
  function fitViewport(){
    if (viewport) viewport.style.height = slides[index].offsetHeight + "px";
  }

  function goTo(i){
    index = (i + slides.length) % slides.length;
    track.style.transform = "translateX(-" + (index * 100) + "%)";
    dots.forEach((d, di) => d.classList.toggle("active", di === index));
    fitViewport();
  }
  function next(){ goTo(index + 1); }
  function prev(){ goTo(index - 1); }
  function stopAutoplay(){
    if (timer) { clearInterval(timer); timer = null; }
    if (delayTimer) { clearTimeout(delayTimer); delayTimer = null; }
  }
  function startAutoplay(useStartDelay){
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    stopAutoplay();
    delayTimer = setTimeout(() => { timer = setInterval(next, intervalMs); }, useStartDelay ? startDelay : 0);
  }
  function restartAutoplay(){ stopAutoplay(); startAutoplay(false); }

  nextBtn.addEventListener("click", () => { next(); restartAutoplay(); });
  prevBtn.addEventListener("click", () => { prev(); restartAutoplay(); });
  carousel.addEventListener("mouseenter", stopAutoplay);
  carousel.addEventListener("mouseleave", restartAutoplay);
  carousel.addEventListener("focusin", stopAutoplay);
  carousel.addEventListener("focusout", restartAutoplay);

  goTo(0);
  // Hojden afhaenger af, hvor mange linjer teksten fylder, sa den skal
  // regnes om, nar bredden aendrer sig — og igen nar skrifttypen er hentet,
  // fordi linjerne brydes anderledes med den end med reservetypen.
  window.addEventListener("resize", fitViewport, { passive: true });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitViewport);
  startAutoplay(true);
});

const reveals = document.querySelectorAll(".reveal");
function revealElements() {
  reveals.forEach(el => { if (el.getBoundingClientRect().top < window.innerHeight - 100) el.classList.add("active"); });
}
window.addEventListener("scroll", revealElements, {passive:true});
revealElements();

// Locks body scroll while a modal (mobile menu or lightbox) is open. Uses the
// position:fixed + saved-offset technique rather than plain overflow:hidden —
// on mobile browsers, overflow:hidden alone can let the page silently jump to
// a different scroll position (e.g. the URL bar collapsing/expanding), which
// left an opened video or TikTok embed scrolled out of view.
let savedScrollY = 0;
function lockBodyScroll(){
  savedScrollY = window.scrollY;
  document.body.style.top = -savedScrollY + "px";
  document.body.classList.add("menu-open");
}
function unlockBodyScroll(){
  if (!document.body.classList.contains("menu-open")) return;
  document.body.classList.remove("menu-open");
  document.body.style.top = "";
  // Instant, not smooth: this restores the pre-lock position the visitor
  // never actually left (the page only looked scrolled-to-0 while pinned
  // via position:fixed), so animating it would look like a fake scroll jump.
  window.scrollTo({ top: savedScrollY, left: 0, behavior: "instant" });
}

const menuToggle = document.getElementById("menuToggle");
const mobileMenu = document.getElementById("mobileMenu");
function closeMenu() { if (!menuToggle || !mobileMenu) return; mobileMenu.classList.remove("active"); menuToggle.classList.remove("active"); menuToggle.setAttribute("aria-expanded","false"); unlockBodyScroll(); }
function openMenu() { if (!menuToggle || !mobileMenu) return; mobileMenu.classList.add("active"); menuToggle.classList.add("active"); menuToggle.setAttribute("aria-expanded","true"); lockBodyScroll(); }
if (menuToggle && mobileMenu) {
  menuToggle.addEventListener("click", () => { if (mobileMenu.classList.contains("active")) closeMenu(); else openMenu(); });
}
document.querySelectorAll('.mobile-menu a, nav a[href^="#"]').forEach(link => { link.addEventListener("click", () => closeMenu()); });

const lightbox = document.getElementById("lightbox");
const lightboxContent = document.getElementById("lightboxContent");
const lightboxActions = document.getElementById("lightboxActions");
const lightboxClose = document.getElementById("lightboxClose");
const lbPrev = document.getElementById("lbPrev");
const lbNext = document.getElementById("lbNext");
const galleryItems = Array.from(document.querySelectorAll(".gallery-item"));
let galleryIndex = -1;

function closeLightbox() {
  if (!lightbox) return;
  lightbox.classList.remove("active");
  lightbox.setAttribute("aria-hidden","true");
  lightboxContent.innerHTML = "";
  lightboxActions.innerHTML = "";
  lbPrev.classList.remove("show"); lbNext.classList.remove("show");
  galleryIndex = -1;
  unlockBodyScroll();
}
function showGalleryImage(i) {
  if (!galleryItems.length) return;
  galleryIndex = (i + galleryItems.length) % galleryItems.length;
  const item = galleryItems[galleryIndex];
  const img = item.querySelector("img");
  lightboxContent.innerHTML = '<img src="' + item.dataset.image + '" alt="' + (img ? img.alt : '') + '">';
  lightboxActions.innerHTML = "";
  lbPrev.classList.add("show"); lbNext.classList.add("show");
  lightbox.classList.add("active");
  lightbox.setAttribute("aria-hidden","false");
  lockBodyScroll();
}
function openVideoLightbox(videoId, type) {
  galleryIndex = -1;
  lbPrev.classList.remove("show"); lbNext.classList.remove("show");
  const embedUrl = "https://www.youtube-nocookie.com/embed/" + videoId + "?autoplay=1&rel=0&modestbranding=1";
  const youtubeUrl = type === "short" ? "https://www.youtube.com/shorts/" + videoId : "https://www.youtube.com/watch?v=" + videoId;
  lightboxContent.innerHTML = '<iframe id="ytFrame" src="' + embedUrl + '" title="DJ Radu video" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe>';
  lightboxActions.innerHTML = '<button class="lightbox-action" id="fullscreenBtn" type="button">' + LANG.fullscreen + '</button><a class="lightbox-action" href="' + youtubeUrl + '" target="_blank" rel="noopener noreferrer">' + LANG.openYoutube + '</a>';
  lightbox.classList.add("active");
  lightbox.setAttribute("aria-hidden","false");
  lockBodyScroll();
  const ytFrame = document.getElementById("ytFrame");
  document.getElementById("fullscreenBtn").addEventListener("click", () => {
    if (ytFrame.requestFullscreen) ytFrame.requestFullscreen();
    else if (ytFrame.webkitRequestFullscreen) ytFrame.webkitRequestFullscreen();
  });
}

galleryItems.forEach((item, i) => {
  item.addEventListener("click", () => showGalleryImage(i));
  item.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); showGalleryImage(i); } });
});
document.querySelectorAll(".video-card").forEach(card => {
  const go = () => openVideoLightbox(card.dataset.videoId, card.dataset.videoType);
  card.addEventListener("click", go);
  card.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); go(); } });
});
// Click-to-load: no request to YouTube until the visitor presses play.
document.querySelectorAll(".yt-embed").forEach(box => {
  const btn = box.querySelector(".yt-facade");
  if (!btn) return;
  btn.addEventListener("click", () => {
    const f = document.createElement("iframe");
    f.src = "https://www.youtube-nocookie.com/embed/" + box.dataset.ytId + "?autoplay=1&rel=0&playsinline=1";
    f.title = btn.getAttribute("aria-label") || "DJ Radu video";
    f.allow = "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share";
    f.referrerPolicy = "strict-origin-when-cross-origin";
    f.allowFullscreen = true;
    box.replaceChildren(f);
  });
});
// Mixcloud: click-to-load, like YouTube. No request to Mixcloud until pressed.
document.querySelectorAll(".mc-embed").forEach(box => {
  const btn = box.querySelector(".mc-facade");
  if (!btn) return;
  btn.addEventListener("click", () => {
    const f = document.createElement("iframe");
    f.src = "https://player-widget.mixcloud.com/widget/iframe/?hide_cover=1&autoplay=1&feed=" + box.dataset.mcFeed;
    f.title = btn.getAttribute("aria-label") || "DJ Radu Mixcloud";
    f.allow = "encrypted-media; fullscreen; autoplay; idle-detection; speaker-selection; web-share";
    f.width = "100%"; f.height = "130"; f.loading = "lazy";
    f.style.border = "0";
    box.replaceChildren(f);
  });
});
// Sider uden galleri (fx privatlivspolitik) har ingen lightbox i DOM'en.
if (lightbox && lightboxClose && lbPrev && lbNext) {
  lbPrev.addEventListener("click", e => { e.stopPropagation(); showGalleryImage(galleryIndex - 1); });
  lbNext.addEventListener("click", e => { e.stopPropagation(); showGalleryImage(galleryIndex + 1); });
  lightboxClose.addEventListener("click", closeLightbox);
  lightbox.addEventListener("click", e => { if (e.target === lightbox || e.target === lightbox.firstElementChild) closeLightbox(); });
}
document.addEventListener("keydown", e => {
  if (e.key === "Escape") { closeLightbox(); closeMenu(); }
  if (lightbox && lightbox.classList.contains("active") && galleryIndex >= 0) {
    if (e.key === "ArrowLeft") showGalleryImage(galleryIndex - 1);
    if (e.key === "ArrowRight") showGalleryImage(galleryIndex + 1);
  }
});

const scrollIndicator = document.getElementById("scrollIndicator");
if (scrollIndicator) {
  scrollIndicator.addEventListener("click", () => {
    const target = document.getElementById("despre");
    if (target) window.scrollTo({ top: target.getBoundingClientRect().top + window.scrollY - 70, behavior: "smooth" });
  });
}

(function heroParallax(){
  const content = document.querySelector(".hero-text") || document.querySelector(".hero-content");
  const hero = document.querySelector(".hero");
  if (!content || !hero) return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  let ticking = false;
  function update(){
    const rect = hero.getBoundingClientRect();
    const p = Math.min(Math.max(-rect.top / (window.innerHeight || 1), 0), 1);
    content.style.transform = "translateY(" + (p * 26) + "px)";
    content.style.opacity = String(1 - p * 0.5);
    ticking = false;
  }
  window.addEventListener("scroll", () => {
    if (!ticking) { ticking = true; requestAnimationFrame(update); }
  }, {passive:true});
  update();
})();

(function heroParticles(){
  const canvas = document.getElementById("heroParticles");
  if (!canvas) return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const ctx = canvas.getContext("2d");
  let particles = [], raf = null, running = true;
  function resize(){
    const r = window.devicePixelRatio || 1;
    canvas.width = canvas.clientWidth * r;
    canvas.height = canvas.clientHeight * r;
    ctx.setTransform(r, 0, 0, r, 0, 0);
  }
  function create(){
    const count = Math.min(40, Math.round(canvas.clientWidth * canvas.clientHeight / 26000));
    particles = [];
    for (let i = 0; i < count; i++) {
      particles.push({
        x: Math.random() * canvas.clientWidth,
        y: Math.random() * canvas.clientHeight,
        r: Math.random() * 1.6 + 0.5,
        vx: (Math.random() - 0.5) * 0.18,
        vy: -(Math.random() * 0.22 + 0.05),
        a: Math.random() * 0.4 + 0.15
      });
    }
  }
  function tick(){
    if (!running) return;
    ctx.clearRect(0, 0, canvas.clientWidth, canvas.clientHeight);
    for (const p of particles) {
      p.x += p.vx; p.y += p.vy;
      if (p.y < -10) { p.y = canvas.clientHeight + 10; p.x = Math.random() * canvas.clientWidth; }
      if (p.x < -10) p.x = canvas.clientWidth + 10;
      if (p.x > canvas.clientWidth + 10) p.x = -10;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(0,217,255," + p.a + ")";
      ctx.fill();
    }
    raf = requestAnimationFrame(tick);
  }
  function start(){ running = true; if (!raf) tick(); }
  function stop(){ running = false; if (raf) { cancelAnimationFrame(raf); raf = null; } }
  window.addEventListener("resize", () => { resize(); create(); }, {passive:true});
  document.addEventListener("visibilitychange", () => { document.hidden ? stop() : start(); });
  resize(); create(); start();
})();

// ===== COOKIE CONSENT MANAGEMENT =====
function loadAnalytics(){
  // Google tag (gtag.js)
  const gtagScript = document.createElement('script');
  gtagScript.async = true;
  gtagScript.src = 'https://www.googletagmanager.com/gtag/js?id=G-E1P3WG6YHH';
  document.head.appendChild(gtagScript);
  window.dataLayer = window.dataLayer || [];
  window.gtag = function(){ dataLayer.push(arguments); };
  // Consent Mode v2: alt er afvist som standard, og vi giver kun lov her,
  // fordi loadAnalytics() kun kaldes, efter at brugeren har trykket "Accepter alle".
  gtag('consent', 'default', {
    ad_storage: 'denied', analytics_storage: 'denied',
    ad_user_data: 'denied', ad_personalization: 'denied'
  });
  gtag('consent', 'update', {
    ad_storage: 'granted', analytics_storage: 'granted',
    ad_user_data: 'granted', ad_personalization: 'granted'
  });
  gtag('js', new Date());
  gtag('config', 'G-E1P3WG6YHH');
  // Google Ads: samme gtag.js-bibliotek som ovenfor, bare en destination
  // mere. Et helt nyt snippet ville hente biblioteket to gange.
  gtag('config', 'AW-18237660109');

  // Key events (booking, telefon, e-mail, WhatsApp) - bindes her, sa de
  // kun spores efter samtykke, ligesom resten af analytics.
  bindKeyEventTracking();
}

function bindKeyEventTracking(){
  const form = document.getElementById('bookingForm');
  if (form) {
    form.addEventListener('submit', () => {
      gtag('event', 'booking_form_submit', {transport_type: 'beacon'});
    });
  }
  document.querySelectorAll('a[href^="tel:"]').forEach(a => {
    a.addEventListener('click', () => gtag('event', 'phone_click'));
  });
  document.querySelectorAll('a[href^="mailto:"]').forEach(a => {
    a.addEventListener('click', () => gtag('event', 'email_click'));
  });
  document.querySelectorAll('a[href^="https://wa.me/"]').forEach(a => {
    a.addEventListener('click', () => gtag('event', 'whatsapp_click'));
  });
}

function loadSocialEmbeds(){
  // Hver indleajningsscript hentes kun pa de sider, der faktisk har noget at
  // vise. Forsiden havde begge, ogsa efter at galleriet flyttede ud herfra.
  function embedScript(id, src, selector){
    if (document.getElementById(id)) return;
    if (!document.querySelector(selector)) return;
    const s = document.createElement('script');
    s.id = id;
    s.async = true;
    s.src = src;
    document.body.appendChild(s);
  }
  embedScript('ig-embed-script', 'https://www.instagram.com/embed.js', 'blockquote.instagram-media');
  embedScript('tiktok-embed-script', 'https://www.tiktok.com/embed.js', 'blockquote.tiktok-embed');

  // Trustpilot: bootstrap-scriptet skanner selv siden, nar det indlaeses,
  // men vi henter det forst efter samtykke, sa vi beder det udtrykkeligt.
  if (document.querySelector('.trustpilot-widget') && !document.getElementById('tp-bootstrap')) {
    const tp = document.createElement('script');
    tp.id = 'tp-bootstrap';
    tp.async = true;
    tp.src = 'https://widget.trustpilot.com/bootstrap/v5/tp.widget.bootstrap.min.js';
    tp.onload = () => {
      if (!window.Trustpilot) return;
      document.querySelectorAll('.trustpilot-widget')
        .forEach(el => window.Trustpilot.loadFromElement(el, true));
    };
    document.body.appendChild(tp);
  }
  // Facebook + Instagram iframes: activate real src from data-src (they are blocked by default in the HTML)
  document.querySelectorAll('iframe[data-src]').forEach(f => { f.src = f.dataset.src; });
}

// Messengers, Instagrams og Facebooks indbyggede browsere kan blokere
// localStorage. Sa kaster kaldet en fejl, og hele samtykket gik tabt, sa
// indlejringerne aldrig blev vist. Valget huskes nu i hvert fald pa siden.
let memoryConsent = null;
function readConsent(){
  try { return localStorage.getItem('djradu_cookie_consent') || memoryConsent; }
  catch (e) { return memoryConsent; }
}
function saveConsent(status){
  memoryConsent = status;
  try { localStorage.setItem('djradu_cookie_consent', status); } catch (e) {}
}

// Teksten "indlaeses forst, nar cookies er accepteret" stod fast i HTML og
// blev staende, ogsa efter accept. Nu far den en knap og et direkte link, og
// den forsvinder, nar indholdet er tilladt.
const EMBED_TEXT = {
  da: { show: 'Vis indhold', tiktok: 'Se på TikTok', facebook: 'Se på Facebook' },
  en: { show: 'Show content', tiktok: 'Watch on TikTok', facebook: 'View on Facebook' },
  ro: { show: 'Afișează conținutul', tiktok: 'Vezi pe TikTok', facebook: 'Vezi pe Facebook' }
};
function setupEmbedNotices(){
  const lang = (document.documentElement.lang || 'da').slice(0, 2);
  const t = EMBED_TEXT[lang] || EMBED_TEXT.da;
  document.querySelectorAll('.cookie-embed-notice').forEach(p => {
    const box = p.parentElement;
    const isFb = box && box.querySelector('iframe[data-src*="facebook"]');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'cookie-btn cookie-btn-accept';
    btn.style.cssText = 'margin:10px 6px 0;';
    btn.textContent = t.show;
    btn.addEventListener('click', () => setCookieConsent('accepted'));
    const link = document.createElement('a');
    link.href = isFb ? 'https://www.facebook.com/djradudk8' : 'https://www.tiktok.com/@djradudk';
    link.target = '_blank';
    link.rel = 'noopener';
    link.style.cssText = 'display:inline-block;margin:10px 6px 0;';
    link.textContent = isFb ? t.facebook : t.tiktok;
    p.appendChild(document.createElement('br'));
    p.appendChild(btn);
    p.appendChild(link);
  });
}
function hideEmbedNotices(){
  document.querySelectorAll('.cookie-embed-notice').forEach(p => { p.style.display = 'none'; });
}

function setCookieConsent(status){
  saveConsent(status);
  const banner = document.getElementById('cookieBanner');
  if (banner) banner.classList.remove('show');
  if (status === 'accepted') {
    loadAnalytics();
    loadSocialEmbeds();
    hideEmbedNotices();
  }
}

function initCookieBanner(){
  setupEmbedNotices();
  const consent = readConsent();
  const t = LANG.cookie;
  if (t) {
    document.getElementById('cookieText').innerHTML = t.text;
    document.getElementById('cookieReject').textContent = t.reject;
    document.getElementById('cookieAccept').textContent = t.accept;
  }

  if (!consent) {
    setTimeout(() => document.getElementById('cookieBanner').classList.add('show'), 800);
  } else if (consent === 'accepted') {
    loadAnalytics();
    loadSocialEmbeds();
    hideEmbedNotices();
  }
}

// Banneret findes ikke pa alle sider; uden det springer vi hele blokken over.
if (document.getElementById('cookieBanner')) {
  document.getElementById('cookieAccept').addEventListener('click', () => setCookieConsent('accepted'));
  document.getElementById('cookieReject').addEventListener('click', () => setCookieConsent('essential'));
  initCookieBanner();
}



// Alle ydelser ligger i HTML fra start og skjules kun visuelt, sa
// sogemaskiner ser dem alle. Knappen slar den sammenklappede tilstand fra.
(function servicesToggle(){
  const btn = document.querySelector(".services-toggle");
  const grid = btn && document.getElementById(btn.getAttribute("aria-controls"));
  if (!btn || !grid) return;
  btn.addEventListener("click", () => {
    grid.classList.toggle("services--collapsed");
    const open = !grid.classList.contains("services--collapsed");
    btn.setAttribute("aria-expanded", String(open));
    btn.textContent = open ? btn.dataset.less : btn.dataset.more;
  });
})();

// Ține minte limba aleasă din butoanele de limbă, ca redirectul de pe pagina principală să o respecte.
document.querySelectorAll('.lang-btn').forEach(a => a.addEventListener('click', () => {
  const h = a.getAttribute('href') || '/';
  const l = h.startsWith('/ro') ? 'ro' : h.startsWith('/en') ? 'en' : 'da';
  try { localStorage.setItem('djradu_lang', l); } catch (e) {}
}));

// Tema: luminoasă, întunecată sau după setarea dispozitivului (22 nov 2026).
// Scriptul din <head> al fiecărei pagini pune data-theme înainte de primul desen;
// aici sunt butoanele: pe desktop un singur buton lângă limbi, care deschide o
// listă cu cele trei opțiuni (meniul de sus e deja plin), iar în meniul de pe
// telefon trei butoane unul lângă altul.
(function(){
  const KEY = "djr-theme", DEFAULT = "auto";
  const root = document.documentElement;
  const mq = window.matchMedia("(prefers-color-scheme: light)");
  const T = {
    ro: { title: "Temă", light: "Luminos", dark: "Întunecat", auto: "Automat (ca telefonul sau calculatorul)" },
    da: { title: "Tema", light: "Lyst", dark: "Mørkt", auto: "Automatisk (som din telefon eller computer)" },
    en: { title: "Theme", light: "Light", dark: "Dark", auto: "Auto (match your phone or computer)" }
  }[root.lang] || { title: "Theme", light: "Light", dark: "Dark", auto: "Auto (match your phone or computer)" };
  const ICON = { light: "fa-sun", dark: "fa-moon", auto: "fa-circle-half-stroke" };
  const CHOICES = ["light", "dark", "auto"];
  function pref(){
    try { const v = localStorage.getItem(KEY); if (CHOICES.includes(v)) return v; } catch (e) {}
    return DEFAULT;
  }
  function icon(v){ return '<i aria-hidden="true" class="fas ' + ICON[v] + '"></i>'; }
  function apply(p){
    root.dataset.theme = p === "auto" ? (mq.matches ? "light" : "dark") : p;
    document.querySelectorAll("[data-theme-choice]").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.themeChoice === p)));
    document.querySelectorAll(".theme-btn").forEach(b => { b.innerHTML = icon(p); b.title = T.title + ": " + T[p]; b.setAttribute("aria-label", T.title + ": " + T[p]); });
  }
  function choose(v){ try { localStorage.setItem(KEY, v); } catch (e) {} apply(v); }
  function choiceButton(v, withText){
    const b = document.createElement("button");
    b.type = "button";
    b.dataset.themeChoice = v;
    b.innerHTML = icon(v) + (withText ? "<span>" + T[v] + "</span>" : "");
    if (!withText) { b.title = T[v]; b.setAttribute("aria-label", T[v]); }
    return b;
  }
  // Desktop: buton + listă
  const desk = document.querySelector(".nav-right .lang-switcher");
  if (desk) {
    const wrap = document.createElement("div");
    wrap.className = "theme-pick";
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "theme-btn";
    btn.setAttribute("aria-haspopup", "true");
    btn.setAttribute("aria-expanded", "false");
    const menu = document.createElement("div");
    menu.className = "theme-menu";
    menu.setAttribute("role", "group");
    menu.setAttribute("aria-label", T.title);
    menu.hidden = true;
    const close = () => { menu.hidden = true; btn.setAttribute("aria-expanded", "false"); };
    CHOICES.forEach(v => {
      const b = choiceButton(v, true);
      b.addEventListener("click", () => { choose(v); close(); btn.focus(); });
      menu.appendChild(b);
    });
    btn.addEventListener("click", e => {
      e.stopPropagation();
      const open = menu.hidden;
      menu.hidden = !open;
      btn.setAttribute("aria-expanded", String(open));
      if (open) { const cur = menu.querySelector('[aria-pressed="true"]'); if (cur) cur.focus(); }
    });
    document.addEventListener("click", e => { if (!wrap.contains(e.target)) close(); });
    wrap.addEventListener("keydown", e => { if (e.key === "Escape") { close(); btn.focus(); } });
    wrap.appendChild(btn);
    wrap.appendChild(menu);
    desk.after(wrap);
  }
  // Telefon: trei butoane în meniu
  const mob = document.querySelector(".mobile-menu .mobile-lang");
  if (mob) {
    const g = document.createElement("div");
    g.className = "theme-switch";
    g.setAttribute("role", "group");
    g.setAttribute("aria-label", T.title);
    CHOICES.forEach(v => { const b = choiceButton(v, false); b.addEventListener("click", () => choose(v)); g.appendChild(b); });
    mob.after(g);
  }
  const onChange = () => { if (pref() === "auto") apply("auto"); };
  if (mq.addEventListener) mq.addEventListener("change", onChange); else if (mq.addListener) mq.addListener(onChange);
  apply(pref());
})();

// Căutare pe site (1 dec 2026, cerut de Radu: lumea caută „majorat”, „botez” și nu
// găsește prin meniu). O lupă sus (pe desktop lângă temă, pe telefon lângă meniul
// cu liniuțe) deschide o fereastră cu un câmp; indexul (/search-index.json, făcut cu
// ~/djradu-site-tools/build_search.py) se încarcă abia la prima deschidere.
// Fără diacritice (botez = botéz, korsor = Korsør), cuvinte parțiale („maj” → majorat),
// întâi paginile în limba curentă.
(function(){
  const root = document.documentElement, nav = document.querySelector("nav");
  if (!nav) return;
  const lang = ["ro", "da", "en"].includes(root.lang) ? root.lang : "en";
  const T = {
    ro: { open: "Caută pe site", ph: "Ce cauți? botez, majorat, nuntă…", none: "Nu am găsit nimic. Încearcă alt cuvânt sau scrie-mi direct.", other: "În alte limbi", close: "Închide", chips: ["botez", "majorat", "nuntă", "ursitoare", "manele", "recenzii", "mixuri", "Delia"] },
    da: { open: "Søg på siden", ph: "Hvad søger du? bryllup, barnedåb, fødselsdag…", none: "Ingen resultater. Prøv et andet ord, eller skriv direkte til mig.", other: "På andre sprog", close: "Luk", chips: ["bryllup", "barnedåb", "fødselsdag", "konfirmation", "firmafest", "julefrokost", "anmeldelser", "mixtapes"] },
    en: { open: "Search the site", ph: "What are you looking for? wedding, christening…", none: "Nothing found. Try another word, or message me directly.", other: "In other languages", close: "Close", chips: ["wedding", "christening", "birthday", "Romanian party", "Germany", "reviews", "mixes", "fairies"] }
  }[lang];
  const SVG_S = '<svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5 21 21"/></svg>';
  const SVG_X = '<svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg>';
  const norm = s => (s || "").toLowerCase().replace(/æ/g, "ae").replace(/ø/g, "o").replace(/å/g, "a").replace(/ß/g, "ss").normalize("NFD").replace(/[̀-ͯ]/g, "");
  const esc = s => s.replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  function makeBtn(cls){
    const b = document.createElement("button");
    b.type = "button"; b.className = "search-btn " + cls;
    b.title = T.open; b.setAttribute("aria-label", T.open); b.setAttribute("aria-haspopup", "dialog");
    b.innerHTML = SVG_S; b.addEventListener("click", open);
    return b;
  }
  const desk = document.querySelector(".nav-right");
  if (desk) desk.appendChild(makeBtn("search-btn--desk"));
  const toggle = document.getElementById("menuToggle");
  if (toggle) toggle.before(makeBtn("search-btn--mob"));

  const box = document.createElement("div");
  box.className = "search-box"; box.hidden = true;
  box.setAttribute("role", "dialog"); box.setAttribute("aria-modal", "true"); box.setAttribute("aria-label", T.open);
  box.innerHTML = '<div class="search-panel"><div class="search-row">' + SVG_S +
    '<input type="search" class="search-input" autocomplete="off" enterkeyhint="search" aria-label="' + esc(T.open) + '" placeholder="' + esc(T.ph) + '">' +
    '<button type="button" class="search-close" aria-label="' + esc(T.close) + '">' + SVG_X + '</button></div>' +
    '<div class="search-chips">' + T.chips.map(c => '<button type="button">' + esc(c) + '</button>').join("") + '</div>' +
    '<ul class="search-results" aria-live="polite"></ul></div>';
  document.body.appendChild(box);
  const input = box.querySelector(".search-input"), list = box.querySelector(".search-results"), chips = box.querySelector(".search-chips");
  let index = null, loading = null, lastFocus = null;

  function load(){
    if (index || loading) return loading;
    loading = fetch("/search-index.json", { cache: "no-cache" }).then(r => r.json()).then(d => {
      index = d.map(p => ({ p, t: norm(p.t), k: norm(p.k), d: norm(p.d), b: norm(p.b) }));
      if (input.value) run();
    }).catch(() => { loading = null; });
    return loading;
  }
  function score(e, words){
    let s = 0;
    for (const w of words) {
      const re = new RegExp("(^|[^a-z0-9])" + w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
      let ws = 0;
      if (re.test(e.t)) ws += 10;
      if (re.test(e.k)) ws += 5;
      if (re.test(e.d)) ws += 3;
      if (re.test(e.b)) ws += 1;
      if (!ws) return 0;
      s += ws;
    }
    return s;
  }
  function row(p, q){
    let snip = p.d || p.b.slice(0, 140);
    const i = q ? norm(p.b).indexOf(q.split(" ")[0]) : -1;
    if (i > 40 && !norm(p.d).includes(q.split(" ")[0])) snip = "… " + p.b.slice(i - 30, i + 120) + " …";
    return '<li><a href="' + esc(p.u) + '"><span class="search-t">' + esc(p.t) + '</span><span class="search-d">' + esc(snip) + '</span></a></li>';
  }
  function run(){
    const q = norm(input.value).trim();
    chips.hidden = !!q;
    if (!q) { list.innerHTML = ""; return; }
    if (!index) { load(); return; }
    const words = q.split(/\s+/).filter(Boolean);
    const hits = index.map(e => ({ e, s: score(e, words) })).filter(x => x.s).sort((a, b) => b.s - a.s);
    const mine = hits.filter(x => x.e.p.l === lang).slice(0, 8), rest = hits.filter(x => x.e.p.l !== lang).slice(0, mine.length ? 3 : 6);
    if (!hits.length) { list.innerHTML = '<li class="search-none">' + esc(T.none) + '</li>'; return; }
    list.innerHTML = mine.map(x => row(x.e.p, q)).join("") + (rest.length ? '<li class="search-other">' + esc(T.other) + '</li>' + rest.map(x => row(x.e.p, q)).join("") : "");
  }
  function open(){
    lastFocus = document.activeElement;
    if (typeof closeMenu === "function") closeMenu();
    box.hidden = false; lockBodyScroll(); load();
    setTimeout(() => input.focus(), 30);
  }
  function close(){
    box.hidden = true; unlockBodyScroll();
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }
  input.addEventListener("input", run);
  input.addEventListener("keydown", e => {
    if (e.key === "Enter") { const a = list.querySelector("a"); if (a) location.href = a.href; }
  });
  chips.addEventListener("click", e => { const b = e.target.closest("button"); if (b) { input.value = b.textContent; run(); input.focus(); } });
  box.querySelector(".search-close").addEventListener("click", close);
  box.addEventListener("click", e => { if (e.target === box) close(); });
  document.addEventListener("keydown", e => {
    if (!box.hidden && e.key === "Escape") close();
    else if (box.hidden && e.key === "/" && !/input|textarea|select/i.test(document.activeElement.tagName)) { e.preventDefault(); open(); }
  });
})();

/* Burtieră „mix nou pe YouTube” (Program de Revelion, 27 dec 2026). Apare sub meniu pe toate paginile,
   în limba paginii, până la data din END. Până la miezul nopții de Revelion: ora de pornire; după: „La mulți ani”.
   Se închide cu X (ținut minte în browser). */
(function(){
  const URL = "https://youtu.be/bxP0gjpNX78";
  const MIDNIGHT = Date.parse("2027-01-01T00:00:00+01:00");
  const END = Date.parse("2027-01-08T00:00:00+01:00");
  const KEY = "promo-mix-revelion-2027";
  const now = Date.now();
  if (now > END) return;
  try { if (localStorage.getItem(KEY) === "x") return; } catch(e) {}
  const lang = (document.documentElement.lang || "da").slice(0, 2);
  const st = now < MIDNIGHT ? 0 : 1;
  const T = {
    ro: [["Nou pe YouTube","La mulți ani 2027!"][st], ["Program de Revelion, 5 ore și jumătate. Porniți-l pe 31 dec la 20:52:35 și numărăm împreună","Programul meu de Revelion, 5 ore și jumătate de muzică"][st], "Ascultă aici", "Închide"],
    da: [["Nyt på YouTube","Godt nytår 2027!"][st], ["Mit nytårsmix på 5½ time. Start det 31. dec. kl. 20.52.35, så tæller vi ned sammen","Mit nytårsmix, 5½ times musik"][st], "Lyt her", "Luk"],
    en: [["New on YouTube","Happy New Year 2027!"][st], ["My 5½-hour New Year’s Eve mix. Start it on 31 Dec at 20:52:35 and we count down together","My New Year’s Eve mix, 5½ hours of music"][st], "Listen here", "Close"]
  }[lang] || null;
  if (!T) return;
  const bar = document.createElement("div");
  bar.className = "promo-bar";
  bar.style.background = "linear-gradient(90deg,#0a1a4a,#1f4fd8 55%,#0a1a4a)";
  bar.style.boxShadow = "0 6px 18px rgba(31,79,216,.35)";
  bar.innerHTML = '<a class="promo-bar__link" href="' + URL + '" target="_blank" rel="noopener">' +
    '<span class="promo-bar__emoji" aria-hidden="true">🎆</span>' +
    '<span class="promo-bar__live"><span class="promo-bar__dot" aria-hidden="true"></span>' + T[0] + '</span>' +
    '<span class="promo-bar__text">' + T[1] + '</span>' +
    '<span class="promo-bar__cta" style="color:#0a1a4a">' + T[2] + ' ▶</span></a>' +
    '<button class="promo-bar__x" type="button" aria-label="' + T[3] + '">×</button>';
  document.body.appendChild(bar);
  const nav = document.querySelector("nav");
  const place = () => { bar.style.top = (nav ? nav.getBoundingClientRect().height : 0) + "px"; };
  place(); window.addEventListener("resize", place);
  requestAnimationFrame(() => bar.classList.add("promo-bar--in"));
  bar.querySelector(".promo-bar__x").addEventListener("click", () => {
    bar.remove(); try { localStorage.setItem(KEY, "x"); } catch(e) {}
  });
  if (typeof gtag === "function") bar.querySelector("a").addEventListener("click", () => gtag("event", "promo_mix_click", {mix: "revelion2027"}));
})();
