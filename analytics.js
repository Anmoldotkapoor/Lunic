'use strict';

(() => {
  const measurementId = String(window.LUNIC_CONFIG?.analyticsMeasurementId || '');
  if (!/^G-[A-Z0-9]{6,20}$/.test(measurementId)) return;
  const banner = document.querySelector('#analytics-choice');
  const settings = document.querySelector('[data-analytics-settings]');
  const status = document.querySelector('#analytics-choice-status');
  if (!banner || !settings || !status) return;
  const production = window.location.protocol === 'https:' && ['thelunic.com','www.thelunic.com'].includes(window.location.hostname);
  const storageKey = 'lunic-analytics-choice-v1';
  const maxAge = 180 * 24 * 60 * 60 * 1000;
  // Only the public, static page identity belongs in analytics. Never use a visitor's URL.
  const canonicalPage = document.querySelector('link[rel="canonical"]')?.href || 'https://thelunic.com/';
  let active = false;
  let loaded = false;
  let pageViewSent = false;
  let returnFocus = null;
  let currentChoice = readChoice();

  function readChoice() {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey));
      if (['granted','denied'].includes(saved?.choice) && Number.isFinite(saved.savedAt) && saved.savedAt <= Date.now() && Date.now() - saved.savedAt < maxAge) return saved.choice;
    } catch { /* An unavailable preference store never implies permission. */ }
    return null;
  }

  function referrerOrigin() {
    try {
      const url = new URL(document.referrer);
      return ['https:','http:'].includes(url.protocol) ? url.origin + '/' : '';
    } catch { return ''; }
  }

  function activate() {
    if (active || !production) return;
    window['ga-disable-' + measurementId] = false;
    if (!loaded) {
      loaded = true;
      window.dataLayer = window.dataLayer || [];
      window.gtag = window.gtag || function () { window.dataLayer.push(arguments); };
      window.gtag('consent','default',{analytics_storage:'denied',ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied'});
      window.gtag('set',{allow_google_signals:false,allow_ad_personalization_signals:false,ads_data_redaction:true});
      window.gtag('js',new Date());
      // Enhanced measurement must also be disabled in the GA web stream. In
      // particular, its outbound-link URLs could contain a WhatsApp message.
      window.gtag('config',measurementId,{send_page_view:false,page_location:canonicalPage,page_referrer:referrerOrigin(),page_title:document.title || 'Lunic',allow_google_signals:false,allow_ad_personalization_signals:false,cookie_flags:'SameSite=Lax;Secure',cookie_expires:15552000});
      const script = document.createElement('script');
      script.async = true;
      script.src = 'https://www.googletagmanager.com/gtag/js?id=' + measurementId;
      script.referrerPolicy = 'origin';
      document.head.append(script);
    }
    window.gtag('consent','update',{analytics_storage:'granted',ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied'});
    active = true;
    if (!pageViewSent) {
      pageViewSent = true;
      window.gtag('event','page_view',{page_location:canonicalPage,page_referrer:referrerOrigin()});
    }
  }

  function deactivate() {
    active = false;
    window['ga-disable-' + measurementId] = true;
    if (loaded) window.gtag('consent','update',{analytics_storage:'denied',ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied'});
    for (const entry of document.cookie.split(';')) {
      const name = entry.split('=')[0].trim();
      if (!/^_ga(?:_|$)/.test(name)) continue;
      for (const domain of ['',window.location.hostname,'.thelunic.com']) {
        document.cookie = name + '=; Max-Age=0; Path=/; SameSite=Lax' + (domain ? '; Domain=' + domain : '') + (window.location.protocol === 'https:' ? '; Secure' : '');
      }
    }
  }

  function showChoices(trigger) {
    returnFocus = trigger || null;
    status.textContent = currentChoice === 'granted' ? 'Analytics are currently on. You can change your choice.' : 'Analytics are currently off. You can browse either way.';
    banner.hidden = false;
    if (trigger) {
      const heading = document.querySelector('#analytics-choice-title');
      heading.tabIndex = -1;
      heading.focus({preventScroll:true});
    }
  }

  settings.hidden = false;
  settings.addEventListener('click',() => showChoices(settings));
  banner.addEventListener('click',event => {
    const choice = event.target.closest('[data-analytics-choice]')?.dataset.analyticsChoice;
    if (!['granted','denied'].includes(choice)) return;
    currentChoice = choice;
    try { localStorage.setItem(storageKey,JSON.stringify({choice,savedAt:Date.now()})); } catch { /* This visit still respects the selected choice. */ }
    if (choice === 'granted') activate(); else deactivate();
    banner.hidden = true;
    returnFocus?.focus({preventScroll:true});
  });
  document.addEventListener('click',event => {
    if (!active) return;
    const link = event.target.closest('a[href]');
    if (!link) return;
    try {
      const url = new URL(link.getAttribute('href'),window.location.href);
      if (url.protocol === 'https:' && url.hostname === 'wa.me') {
        // Deliberately send only a count: never the link URL, message, input
        // values, product selection, personal question or birth information.
        window.gtag('event','whatsapp_click',{transport_type:'beacon'});
      }
    } catch { /* A malformed link is irrelevant to analytics. */ }
  },true);
  window.addEventListener('storage',event => {
    if (event.key !== storageKey) return;
    const choice = readChoice();
    currentChoice = choice;
    if (choice === 'granted') activate(); else deactivate();
    banner.hidden = Boolean(choice);
  });
  const initialChoice = currentChoice;
  if (initialChoice === 'granted') activate();
  else if (!initialChoice) showChoices();
})();
