// Some hosts expect the built site in ./dist at the project root.
// Vite writes it to client/dist, so keep a copy where the host looks.
import { cpSync, existsSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const from = fileURLToPath(new URL('../client/dist', import.meta.url));
const to = fileURLToPath(new URL('../dist', import.meta.url));

if (!existsSync(from)) {
    console.error('client/dist is missing: the client build did not run.');
    process.exit(1);
}
rmSync(to, { recursive: true, force: true });
cpSync(from, to, { recursive: true });
console.log('Copied client/dist to dist');
