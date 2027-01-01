// Legt nur die Dateien, die online gebraucht werden, in den Ordner "dist": npm run build
import { rm, mkdir, cp } from 'node:fs/promises';
const files = ['index.html', 'style.css', 'app.js', 'logic.js', 'foods.js', 'plan.js', 'products.js', 'scan.js', 'search.js', 'bls.json', 'vendor', 'sw.js', 'manifest.webmanifest', 'icons'];
await rm('dist', { recursive: true, force: true });
await mkdir('dist');
for (const f of files) await cp(f, `dist/${f}`, { recursive: true });
console.log('Fertig: dist');
