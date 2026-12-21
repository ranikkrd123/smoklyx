// The base sheet comes first so each page's own sheet can build on it.
import './styles/app.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App.jsx';
import { AuthProvider } from './lib/auth.jsx';
import { AlertProvider } from './components/Alert.jsx';
import { initPwa } from './lib/pwa.js';
import { initTheme } from './lib/theme.js';

initTheme();
initPwa();

createRoot(document.getElementById('root')).render(
    <StrictMode>
        <BrowserRouter>
            <AuthProvider>
                <AlertProvider>
                    <App />
                </AlertProvider>
            </AuthProvider>
        </BrowserRouter>
    </StrictMode>,
);
