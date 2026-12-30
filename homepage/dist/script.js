// The ad values this visit arrived with, kept in sessionStorage (this tab only, no cookie) so a
// visitor who lands on one page and sends the form on another still carries them. A newer ad link
// replaces them. netlify/lib/consultation.mjs checks them again and writes them in the lead's note.
const AD_CLICK_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'gclid', 'gbraid', 'wbraid', 'fbclid', 'msclkid'];
const adClick = readAdClick();
function readAdClick() {
  const params = new URLSearchParams(location.search);
  const found = Object.fromEntries(AD_CLICK_KEYS.filter((key) => params.get(key)).map((key) => [key, params.get(key).slice(0, 200)]));
  try {
    if (!Object.keys(found).length) return JSON.parse(sessionStorage.getItem('ad_click')) || {};
    sessionStorage.setItem('ad_click', JSON.stringify(found));
  } catch {
    // Storage blocked or unreadable: this page's own address still counts.
  }
  return found;
}

const menuButton = document.querySelector('.menu-toggle');
const navigation = document.querySelector('#navigation');
const navTriggers = [...navigation.querySelectorAll('.nav-trigger')];
const compactNavigation = matchMedia('(max-width: 1000px)');
let hoverCloseTimer;

function closeDropdowns() {
  navTriggers.forEach((trigger) => {
    trigger.setAttribute('aria-expanded', 'false');
    document.getElementById(trigger.getAttribute('aria-controls')).hidden = true;
  });
}
function openDropdown(trigger) {
  clearTimeout(hoverCloseTimer);
  closeDropdowns();
  trigger.setAttribute('aria-expanded', 'true');
  document.getElementById(trigger.getAttribute('aria-controls')).hidden = false;
}
function setMenuOpen(expanded) {
  clearTimeout(hoverCloseTimer);
  menuButton.setAttribute('aria-expanded', String(expanded));
  menuButton.setAttribute('aria-label', expanded ? 'Close navigation menu' : 'Open navigation menu');
  navigation.classList.toggle('open', expanded);
  if (!expanded) closeDropdowns();
}
menuButton.addEventListener('click', () => {
  setMenuOpen(menuButton.getAttribute('aria-expanded') !== 'true');
});
navTriggers.forEach((trigger) => {
  trigger.addEventListener('click', (event) => {
    // A mouse click keeps the panel opened by hover; keyboard and touch toggle it.
    if (!compactNavigation.matches && event.detail > 0) openDropdown(trigger);
    else if (trigger.getAttribute('aria-expanded') === 'true') closeDropdowns();
    else openDropdown(trigger);
  });
  trigger.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      openDropdown(trigger);
      document.getElementById(trigger.getAttribute('aria-controls')).querySelector('a').focus();
    }
  });
  const group = trigger.closest('.nav-group');
  group.addEventListener('pointerenter', (event) => {
    if (!compactNavigation.matches && event.pointerType === 'mouse') openDropdown(trigger);
  });
  group.addEventListener('pointerleave', (event) => {
    if (!compactNavigation.matches && event.pointerType === 'mouse') {
      hoverCloseTimer = setTimeout(() => {
        if (!group.contains(document.activeElement)) closeDropdowns();
      }, 180);
    }
  });
});
navigation.addEventListener('click', (event) => {
  if (event.target.closest('a')) setMenuOpen(false);
});
document.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape') return;
  const expanded = navTriggers.find((trigger) => trigger.getAttribute('aria-expanded') === 'true');
  if (expanded) {
    closeDropdowns();
    expanded.focus();
  } else if (menuButton.getAttribute('aria-expanded') === 'true') {
    setMenuOpen(false);
    menuButton.focus();
  }
});
document.addEventListener('click', (event) => {
  if (!event.target.closest('.header')) setMenuOpen(false);
});
document.addEventListener('focusin', (event) => {
  if (!event.target.closest('.header')) setMenuOpen(false);
  else if (!event.target.closest('.nav-group')) closeDropdowns();
  else if (!compactNavigation.matches) {
    const currentGroup = event.target.closest('.nav-group');
    const otherExpanded = navTriggers.some((trigger) => trigger.getAttribute('aria-expanded') === 'true' && trigger.closest('.nav-group') !== currentGroup);
    if (otherExpanded) closeDropdowns();
  }
});
compactNavigation.addEventListener('change', () => setMenuOpen(false));
const videoButton = document.querySelector('#play-video');
const introductionVideo = document.querySelector('#video-player');
const videoError = document.querySelector('.video-error');
videoButton?.addEventListener('click', () => {
  introductionVideo.hidden = false;
  videoButton.hidden = true;
  introductionVideo.focus({preventScroll: true});
  introductionVideo.play().catch(() => {
    // Native controls remain available if the browser pauses automatic playback.
    if (introductionVideo.error) videoError.hidden = false;
  });
});
introductionVideo?.addEventListener('error', () => { videoError.hidden = false; });
introductionVideo?.addEventListener('playing', () => { videoError.hidden = true; });

// Cloudflare Turnstile: an invisible human check on the consultation form (home and Contact
// pages); netlify/lib/turnstile.mjs checks its token. The widget is "Beautiful Blinds and Shades
// lead forms" in the gbp@shadestrategy.com Cloudflare account. Other hosts, such as Netlify
// previews and localhost, get Cloudflare's always-pass test key. The server only checks once
// TURNSTILE_SECRET_KEY is set in Netlify.
const TURNSTILE_LIVE_HOSTS = ['www.beautifulblindsandshades.com', 'beautifulblindsandshades.com'];
const TURNSTILE_SITE_KEY = TURNSTILE_LIVE_HOSTS.includes(location.hostname) ? '0x4AAAAAAF2px4kB-syt0wNp' : '1x00000000000000000000AA';
let turnstileLoaded;
function humanCheck(form) {
  let widget;
  let failed = false;
  let needsTick = false;
  // When the current token arrived. Cloudflare honours a token for 300 s; a visitor who leaves
  // the tab open while filling the form could otherwise send a stale one ("timeout-or-duplicate").
  let issuedAt = 0;
  try {
    const container = document.createElement('div');
    container.className = 'lead-form-turnstile';
    form.querySelector('button[type="submit"]').before(container);
    turnstileLoaded ??= new Promise((resolve, reject) => {
      window.onTurnstileLoad = resolve;
      const script = document.createElement('script');
      script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=onTurnstileLoad';
      script.async = true;
      script.onerror = reject;
      document.head.append(script);
    });
    turnstileLoaded.then(() => {
      widget = window.turnstile.render(container, {
        sitekey: TURNSTILE_SITE_KEY, action: 'consultation', size: 'flexible', appearance: 'interaction-only',
        'refresh-expired': 'auto',
        callback: () => { issuedAt = Date.now(); },
        'before-interactive-callback': () => { needsTick = true; },
        'error-callback': () => { failed = true; },
      });
    }).catch(() => { failed = true; });
  } catch {
    failed = true;
  }
  return {
    // The token; '' when the check couldn't run (the server then decides); null while the
    // visitor still has to tick the box.
    async token() {
      try {
        // A token that has expired, or is close to it, is swapped for a fresh one first.
        if (widget !== undefined && !failed && (window.turnstile.isExpired?.(widget) || (issuedAt && Date.now() - issuedAt > 270000))) {
          issuedAt = 0;
          window.turnstile.reset(widget);
        }
      } catch {}
      for (let waited = 0; waited < 8000; waited += 200) {
        if (failed) return '';
        const token = widget !== undefined && window.turnstile.getResponse(widget);
        if (token) return token;
        await new Promise(resolve => setTimeout(resolve, 200));
      }
      return needsTick ? null : '';
    },
    // Tokens work once, so every send attempt needs a fresh one.
    reset() {
      try { if (widget !== undefined) { issuedAt = 0; window.turnstile.reset(widget); } } catch {}
    },
  };
}

// Consultation requests go to /api/consultation (netlify/functions/consultation.mjs),
// which adds the lead to Beautiful Blinds & Shades' GoHighLevel and tags it
// "website lead". Success is shown only after GHL confirms the lead.
const consultationForm = document.querySelector('#consultation-form');
const consultationFields = [...(consultationForm?.querySelectorAll('input[required]') || [])];
const formStatus = document.querySelector('#form-status');
const consultationSuccess = document.querySelector('#consultation-success');
const CALL_US = 'We couldn’t confirm your request. Please call (260) 222-6467 before submitting again.';
// netlify/lib/consultation.mjs refuses anything sent sooner than this after the page loads.
const MIN_FILL_MS = 3000;
let consultationPending = false;
const human = consultationForm ? humanCheck(consultationForm) : null;

function validateConsultationField(input) {
  const value = input.value.trim();
  let message = '';
  if (!value) {
    message = `Please enter your ${input.labels[0].textContent.toLowerCase()}.`;
  } else if (input.type === 'email' && input.validity.typeMismatch) {
    message = 'Please enter a valid email address.';
  } else if (input.type === 'tel' && !/^(1)?\d{10}$/.test(value.replace(/\D/g, ''))) {
    message = 'Please enter a 10-digit phone number.';
  }
  const error = document.getElementById(input.getAttribute('aria-describedby'));
  error.textContent = message;
  error.hidden = !message;
  input.setAttribute('aria-invalid', String(Boolean(message)));
  return !message;
}

// One GA4 generate_lead per lead GHL confirmed, sent to GA4 only. gtag exists on
// the production host alone (see the head of index.html). No name, email or phone
// goes to Google Analytics. Tracking must never hold up or break the form.
//
// The same lead also goes to Google Ads as "SS - Submit Lead Forms", the action the
// go. landing page uses, for visitors who click an ad there and finish here. Google
// Ads counts it only when the browser holds a recent ad click. The transaction id is
// the landing page's too, so one person who sends both forms counts once. The Ads tag
// loads only now, so visitors who send no form never get it. user_data sits on this
// one event, not in gtag('set'), to keep it out of Google Analytics; it is the email
// alone, because the privacy policy says mobile numbers are not shared for marketing.
const ADS_ID = 'AW-18483436683';
function reportLead(contactId, email) {
  try {
    if (typeof window.gtag !== 'function') return;
    window.gtag('event', 'generate_lead', {send_to: 'G-TBE6JC5ZYG', form_name: 'website_consultation_form', page_path: location.pathname});
    if (!contactId) return;
    window.gtag('config', ADS_ID, {send_page_view: false});
    window.gtag('event', 'conversion', {send_to: `${ADS_ID}/KcYjCIqetaIdEIu5y-1E`, transaction_id: `lead_${contactId}`, user_data: {email: email.trim().toLowerCase()}});
  } catch {
    // A blocked or broken tag skips the event; the lead is already in GHL.
  }
}

consultationFields.forEach((input) => {
  input.addEventListener('blur', () => {
    if (input.value || input.hasAttribute('aria-invalid')) validateConsultationField(input);
  });
  input.addEventListener('input', () => {
    formStatus.hidden = true;
    if (input.getAttribute('aria-invalid') === 'true') validateConsultationField(input);
  });
});

consultationForm?.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (consultationPending) return;
  formStatus.hidden = true;
  const valid = consultationFields.map(validateConsultationField).every(Boolean);
  if (!valid) {
    consultationFields.find((input) => input.getAttribute('aria-invalid') === 'true').focus();
    return;
  }
  const button = consultationForm.querySelector('button[type="submit"]');
  const label = button.textContent;
  consultationPending = true;
  button.disabled = true;
  button.textContent = 'Sending your request…';
  consultationForm.setAttribute('aria-busy', 'true');
  let attempted = false;
  try {
    // Autofill can be faster than the minimum; wait it out rather than have the lead refused.
    const wait = MIN_FILL_MS + 100 - performance.now();
    const [token] = await Promise.all([human.token(), wait > 0 && new Promise((resolve) => setTimeout(resolve, wait))]);
    if (token === null) throw new Error('Please tick the box to confirm you’re a person, then send again.');
    const payload = Object.fromEntries(new FormData(consultationForm));
    // FormData leaves an unticked box out and sends a ticked one as "on"; send a boolean.
    payload.smsOptIn = consultationForm.elements.smsOptIn?.checked === true;
    payload.elapsedMs = Math.round(performance.now());
    payload.page = location.pathname;
    payload.adClick = adClick;
    payload['cf-turnstile-response'] = token;
    attempted = true;
    const response = await fetch('/api/consultation', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify(payload),
      // AbortSignal.timeout is missing before Safari 16; send without a timeout there rather than fail.
      signal: AbortSignal.timeout?.(20000),
    });
    const result = await response.json();
    if (!response.ok || result.success !== true) throw new Error(result.error || CALL_US);
    reportLead(result.contactId, payload.email);
    consultationForm.hidden = true;
    consultationForm.reset();
    consultationSuccess.hidden = false;
    consultationSuccess.focus();
  } catch (error) {
    formStatus.textContent = error.name === 'TimeoutError' || error instanceof TypeError || error instanceof SyntaxError ? CALL_US : error.message;
    formStatus.hidden = false;
    formStatus.focus?.();
  } finally {
    if (attempted) human.reset();
    consultationPending = false;
    button.disabled = false;
    button.textContent = label;
    consultationForm.removeAttribute('aria-busy');
  }
});
if (consultationForm) consultationForm.querySelector('button[type="submit"]').disabled = false;

// Static review text remains readable without JavaScript. Enhance with compact
// excerpts and manual navigation; reviews never advance while someone is reading.
const testimonials = document.querySelector('.testimonials');
const reviewTrack = document.querySelector('.testimonial-track');
if (testimonials && reviewTrack) {
const reviewCards = [...reviewTrack.children];
const previousReviews = document.querySelector('.testimonial-prev');
const nextReviews = document.querySelector('.testimonial-next');
testimonials.classList.add('enhanced');
previousReviews.hidden = false;
nextReviews.hidden = false;

function updateReviewControls() {
  previousReviews.disabled = reviewTrack.scrollLeft < 2;
  nextReviews.disabled = reviewTrack.scrollLeft >= reviewTrack.scrollWidth - reviewTrack.clientWidth - 2;
  reviewCards.forEach((card) => {
    const quote = card.querySelector('.testimonial-quote');
    const button = card.querySelector('.testimonial-more');
    button.hidden = !quote.classList.contains('is-expanded') && quote.scrollHeight <= quote.clientHeight + 1;
  });
}

function moveReviews(direction) {
  const step = reviewCards[1].offsetLeft - reviewCards[0].offsetLeft;
  const current = Math.round(reviewTrack.scrollLeft / step);
  const visibleCount = Math.max(1, Math.round((reviewTrack.clientWidth + 24) / step));
  const next = Math.max(0, Math.min(reviewCards.length - visibleCount, current + direction));
  reviewTrack.scrollTo({left: next * step, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'});
  document.querySelector('.testimonial-status').textContent = `Reviews ${next + 1} to ${Math.min(next + visibleCount, reviewCards.length)} of ${reviewCards.length}`;
}

previousReviews.addEventListener('click', () => moveReviews(-1));
nextReviews.addEventListener('click', () => moveReviews(1));
reviewTrack.addEventListener('scroll', updateReviewControls, {passive: true});
reviewTrack.addEventListener('keydown', (event) => {
  if (event.target === reviewTrack && ['ArrowLeft', 'ArrowRight'].includes(event.key)) {
    event.preventDefault();
    moveReviews(event.key === 'ArrowRight' ? 1 : -1);
  }
});
reviewCards.forEach((card) => {
  const button = card.querySelector('.testimonial-more');
  button.addEventListener('click', () => {
    const expanded = card.querySelector('.testimonial-quote').classList.toggle('is-expanded');
    button.setAttribute('aria-expanded', String(expanded));
    button.textContent = expanded ? 'Read less' : 'Read more';
    button.setAttribute('aria-label', `${expanded ? 'Read less' : 'Read more'} of ${card.querySelector('.testimonial-name').textContent}'s review`);
  });
});
new ResizeObserver(updateReviewControls).observe(reviewTrack);
updateReviewControls();

}
