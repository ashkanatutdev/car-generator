import { createRoot } from 'react-dom/client';
import './styles/atomm.css';
import './styles/app.css';
import App from './App';
import { getLocale } from './atomm';
import { setLocale, getLang } from './i18n';

// Read the platform language once before the first render. In development ?lang=de (any of the
// 18 codes) overrides it, to check a language without the platform.
getLocale().then((locale) => {
  const devLang = import.meta.env.DEV ? new URLSearchParams(location.search).get('lang') : null;
  setLocale(devLang ?? locale);
  document.documentElement.lang = getLang();
  createRoot(document.getElementById('root')!).render(<App />);
});
