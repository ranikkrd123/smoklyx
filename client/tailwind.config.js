import defaultTheme from 'tailwindcss/defaultTheme';
import forms from '@tailwindcss/forms';

/*
 * Logo palette: blue-to-violet accent on cool lavender neutrals.
 *
 * Tailwind's stock colour families are remapped onto this palette, so a class
 * such as `bg-indigo-600` or `text-gray-500` lands on a brand tone, and the
 * scales stay in step with the tokens in src/styles/design-system.css.
 */
const clay = {
    50: '#F1F2FF', 100: '#E3E5FE', 200: '#C9CCFD', 300: '#A5A8FA', 400: '#7C7BF5',
    500: '#5046E5', 600: '#4338CA', 700: '#3730A3', 800: '#312E81', 900: '#272463', 950: '#17153B',
};
const ink = {
    50: '#F7F7FD', 100: '#EEEEFA', 200: '#DFDFF2', 300: '#C6C6E0', 400: '#9C9CBC',
    500: '#6B6B8D', 600: '#55557A', 700: '#3F3F63', 800: '#2B2B4D', 900: '#1B1B3A', 950: '#101026',
};
const sage = {
    50: '#ECFAF4', 100: '#D5F3E6', 200: '#ABE6CF', 300: '#77D3B1', 400: '#34B28A',
    500: '#0F8463', 600: '#0B6B50', 700: '#0A5642', 800: '#094435', 900: '#07382C', 950: '#031F18',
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
                paper: { DEFAULT: '#F7F7FD', deep: '#EEEEFA' },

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
