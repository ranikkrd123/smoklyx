import defaultTheme from 'tailwindcss/defaultTheme';
import forms from '@tailwindcss/forms';

/*
 * "Warm Calm" palette.
 *
 * The Tailwind colour families used across the Blade views are remapped here
 * rather than renamed in ~550 class attributes: every existing `bg-indigo-600`
 * or `text-gray-500` picks up the warm palette automatically, and the scales
 * stay in step with the tokens in resources/css/design-system.css.
 */
const clay = {
    50: '#FBF1EC', 100: '#F6E3DA', 200: '#EDC7B5', 300: '#E2A68C', 400: '#D58260',
    500: '#C8613A', 600: '#A84D2B', 700: '#873E24', 800: '#6A321F', 900: '#4F271A', 950: '#2E1610',
};
const ink = {
    50: '#FBF7F2', 100: '#F3ECE3', 200: '#E6DCD1', 300: '#D2C5B8', 400: '#A89C94',
    500: '#7A6F68', 600: '#5E544E', 700: '#4A423D', 800: '#332D2A', 900: '#231F1D', 950: '#151210',
};
const sage = {
    50: '#F1F5F0', 100: '#E3EBE1', 200: '#C8D7C5', 300: '#A6BDA2', 400: '#809E7C',
    500: '#5F7A5C', 600: '#4A6247', 700: '#3C4F3A', 800: '#313F30', 900: '#283328', 950: '#141B14',
};
const amber = {
    50: '#FDF6E9', 100: '#F8EAD2', 200: '#F1D4A3', 300: '#E8BB70', 400: '#E0A852',
    500: '#D99A3E', 600: '#B97C2A', 700: '#8A5E1C', 800: '#6E4A19', 900: '#573B17', 950: '#2F1F0B',
};
const ember = {
    50: '#FBF0EE', 100: '#F5DEDB', 200: '#EBBDB8', 300: '#DD958E', 400: '#CC6A61',
    500: '#B8473D', 600: '#9B382F', 700: '#7C2D26', 800: '#632621', 900: '#4F201C', 950: '#2B0F0D',
};

/** @type {import('tailwindcss').Config} */
export default {
    // Light is the only theme: `dark:` variants only apply under an explicit
    // `.dark` class, which the app never sets (previously they followed the OS).
    darkMode: 'class',

    content: [
        './vendor/laravel/framework/src/Illuminate/Pagination/resources/views/*.blade.php',
        './storage/framework/views/*.php',
        './resources/views/**/*.blade.php',
        './resources/js/**/*.js',
    ],

    theme: {
        // One breakpoint scale for the whole app (matches the sx-* helpers).
        screens: {
            xs: '400px',
            sm: '640px',
            md: '768px',
            lg: '1024px',
            xl: '1280px',
            '2xl': '1536px',
        },
        extend: {
            fontFamily: {
                sans: ['Inter', 'Figtree', 'ui-sans-serif', 'system-ui', ...defaultTheme.fontFamily.sans],
                serif: ['Fraunces', 'Georgia', ...defaultTheme.fontFamily.serif],
            },
            colors: {
                // Brand names
                clay, ink, sage, ember,
                paper: { DEFAULT: '#FBF7F2', deep: '#F3ECE3' },

                // Accent families -> clay
                indigo: clay, violet: clay, purple: clay, fuchsia: clay, blue: clay, pink: clay,
                // Neutrals -> warm ink
                gray: ink, slate: ink, zinc: ink, neutral: ink, stone: ink,
                // Positive -> sage
                green: sage, emerald: sage, teal: sage, lime: sage, cyan: sage, sky: sage,
                // Caution -> warm amber
                amber, yellow: amber, orange: amber,
                // Danger -> ember
                red: ember, rose: ember,
            },
            borderRadius: {
                '4xl': '2rem',
            },
            boxShadow: {
                soft: '0 2px 8px rgba(35,31,29,0.06), 0 1px 2px rgba(35,31,29,0.04)',
                lift: '0 8px 24px rgba(35,31,29,0.08), 0 2px 6px rgba(35,31,29,0.04)',
                clay: '0 10px 28px rgba(200,97,58,0.28)',
            },
        },
    },

    plugins: [forms],
};
