import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import { getLang, setLang } from './shared/i18n.js';
import { getTheme, setTheme } from './shared/theme.js';

setLang(getLang(), false);
setTheme(getTheme(), false);

createRoot(document.getElementById('root')).render(<App />);
