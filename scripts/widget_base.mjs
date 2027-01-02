// Schreibt den unveränderten Plan nach app/widget.json. Den zeigt das Widget, solange es nicht verbunden ist.
import { writeFileSync } from 'node:fs';
import { baseData } from '../app/js/widget-data.js';
writeFileSync(new URL('../app/widget.json', import.meta.url), JSON.stringify(baseData()));
