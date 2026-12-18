import { defineConfig } from 'vite';
import laravel from 'laravel-vite-plugin';

export default defineConfig({
    plugins: [
        laravel({
            input: [
                'resources/css/app.css',
                'resources/js/app.js',
                'resources/js/frontend-landing.js',
                'resources/js/profile-premium.js',
                'resources/js/dashboard-premium.js',
                'resources/js/dashboard-tour.js',
                'resources/js/register-premium.js',
                'resources/js/next-gen-habit.js',
            ],
            refresh: true,
        }),
    ],
});
