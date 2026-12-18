import express from 'express';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { config } from './config.js';
import { HttpError } from './http.js';
import { loadUser, requireAuth, requireAjax } from './auth.js';
import authRoutes from './routes/auth.js';
import trackingRoutes from './routes/tracking.js';
import accountRoutes from './routes/account.js';
import { admin, superAdmin } from './routes/admin.js';

const app = express();
if (config.isProd) app.set('trust proxy', 1);

app.use(
    helmet({
        // The page loads its fonts from Google and plays its own audio; everything else is same-origin.
        contentSecurityPolicy: {
            directives: {
                defaultSrc: ["'self'"],
                scriptSrc: ["'self'"],
                styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.bunny.net'],
                fontSrc: ["'self'", 'https://fonts.bunny.net', 'data:'],
                imgSrc: ["'self'", 'data:', 'blob:'],
                mediaSrc: ["'self'", 'blob:'],
                connectSrc: ["'self'"],
                workerSrc: ["'self'"],
                manifestSrc: ["'self'"],
            },
        },
    }),
);
app.use(express.json({ limit: '100kb' }));
app.use(cookieParser());

const api = express.Router();
api.use(loadUser);
api.use(requireAjax);
api.get('/health', (req, res) => res.json({ ok: true }));
api.use('/auth', authRoutes);
api.use(requireAuth);
api.use('/admin', admin);
api.use('/super', superAdmin);
api.use(trackingRoutes);
api.use(accountRoutes);
api.use((req, res) => res.status(404).json({ message: 'Not found.' }));

app.use('/api', api);

// In production the built React app is served from here too, so one process runs the whole site.
const here = path.dirname(fileURLToPath(import.meta.url));
// The build leaves the site in client/dist and a copy in dist at the project root; either will do.
const clientDist = [path.resolve(here, '../../client/dist'), path.resolve(here, '../../dist')].find((dir) => fs.existsSync(path.join(dir, 'index.html')));
if (clientDist) {
    app.use(express.static(clientDist, { index: false, maxAge: config.isProd ? '1h' : 0 }));
    app.get(/^(?!\/api\/).*/, (req, res) => res.sendFile(path.join(clientDist, 'index.html')));
}

// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
    if (err instanceof HttpError) return res.status(err.status).json({ message: err.message, ...err.extra });
    if (err?.type === 'entity.parse.failed') return res.status(400).json({ message: 'The request could not be read.' });
    console.error(err);
    res.status(500).json({ message: 'Something went wrong on our side. Please try again.' });
});

app.listen(config.port, () => {
    console.log(`${config.appName} API listening on http://localhost:${config.port}`);
});
