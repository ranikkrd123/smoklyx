import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// In development the API runs on its own port; /api is forwarded to it so the
// browser only ever talks to one origin (cookies and all).
const apiTarget = process.env.API_TARGET || 'http://127.0.0.1:5050';

export default defineConfig({
    plugins: [react()],
    server: {
        port: Number(process.env.CLIENT_PORT || 5174),
        strictPort: true,
        proxy: { '/api': { target: apiTarget, changeOrigin: false } },
    },
    build: { outDir: 'dist', sourcemap: false },
});
