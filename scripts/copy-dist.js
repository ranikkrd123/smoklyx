// Vite writes the built site to client/dist. Keep copies where they are needed:
//   dist/           some hosts expect the build output at the project root
//   server/public/  committed to the repository, so the API can always serve the site
import { cpSync, existsSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const from = fileURLToPath(new URL('../client/dist', import.meta.url));
if (!existsSync(from)) {
    console.error('client/dist is missing: the client build did not run.');
    process.exit(1);
}
for (const target of ['../dist', '../server/public']) {
    const to = fileURLToPath(new URL(target, import.meta.url));
    rmSync(to, { recursive: true, force: true });
    cpSync(from, to, { recursive: true });
    console.log(`Copied client/dist to ${target.slice(3)}`);
}
