import defaultTheme from 'tailwindcss/defaultTheme';
import forms from '@tailwindcss/forms';

/*
 * Each step of a scale is a CSS variable holding "R G B" (set in
 * src/styles/design-system.css). Dark mode swaps the variables, so every
 * utility class follows without a single `dark:` variant in the markup.
 */
const STEPS = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950];
const scale = (name) => Object.fromEntries(STEPS.map((step) => [step, `rgb(var(--c-${name}-${step}) / <alpha-value>)`]));

/*
 * Logo palette: blue-to-violet accent on cool lavender neutrals.
 *
 * Tailwind's stock colour families are remapped onto this palette, so a class
 * such as `bg-indigo-600` or `text-gray-500` lands on a brand tone, and the
 * scales stay in step with the tokens in src/styles/design-system.css.
 */
const clay = scale('clay');
const ink = scale('ink');
const sage = scale('sage');
const amber = scale('amber');
const ember = scale('ember');

/** @type {import('tailwindcss').Config} */
export default {
    // The theme is chosen in Profile and set as a `.dark` class on <html> (src/lib/theme.js).
    darkMode: 'class',

    content: ['./index.html', './src/**/*.{js,jsx}'],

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
                paper: { DEFAULT: 'rgb(var(--c-ink-50) / <alpha-value>)', deep: 'rgb(var(--c-ink-100) / <alpha-value>)' },

                // Accent families -> clay (the indigo accent; the name is historical)
                indigo: clay, violet: clay, purple: clay, fuchsia: clay, blue: clay, pink: clay,
                // Neutrals -> cool ink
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
                soft: '0 2px 8px rgba(27, 27, 58,0.06), 0 1px 2px rgba(27, 27, 58,0.04)',
                lift: '0 8px 24px rgba(27, 27, 58,0.08), 0 2px 6px rgba(27, 27, 58,0.04)',
                clay: '0 10px 28px rgba(80, 70, 229,0.28)',
            },
        },
    },

    plugins: [forms],
};
