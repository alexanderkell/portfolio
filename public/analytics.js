// Google Analytics loads only after a visitor agrees. Their answer is remembered
// in this browser, and the Cookies button in the footer lets them change it.
const id = document.currentScript.dataset.id;
const box = document.querySelector('#cookies');
const local = ['localhost', '127.0.0.1'].includes(location.hostname); // don't count your own previews

const answer = () => { try { return localStorage.getItem('analytics'); } catch { return null; } };

function start() {
  if (local) return;
  window.dataLayer = window.dataLayer || [];
  window.gtag = function () { window.dataLayer.push(arguments); };
  window.gtag('js', new Date());
  window.gtag('config', id, { allow_google_signals: false, allow_ad_personalization_signals: false });
  document.head.append(Object.assign(document.createElement('script'), { async: true, src: `https://www.googletagmanager.com/gtag/js?id=${id}` }));
}

box.addEventListener('click', (e) => {
  const choice = e.target.value;
  if (!choice) return;
  const before = answer();
  try { localStorage.setItem('analytics', choice); } catch {}
  box.hidden = true;
  if (choice === 'yes' && before !== 'yes') start();
  if (choice === 'no' && before === 'yes') {
    // Consent withdrawn: remove Google's cookies and reload without the script.
    const names = document.cookie.split('; ').map((c) => c.split('=')[0]).filter((n) => n.startsWith('_ga'));
    const host = location.hostname.replace(/^www\./, '');
    for (const n of names) for (const d of ['', `; domain=${host}`, `; domain=.${host}`]) document.cookie = `${n}=; path=/; max-age=0${d}`;
    location.reload();
  }
});
document.querySelector('#cookie-settings').onclick = () => { box.hidden = false; box.querySelector('button').focus(); };

if (answer() === 'yes') start();
else if (answer() !== 'no') box.hidden = false;
