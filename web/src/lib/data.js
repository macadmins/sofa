// Build-time access to the feed snapshot in public/data.json.
import fs from 'node:fs';
import path from 'node:path';

let cache;
export function loadData() {
  cache ??= JSON.parse(fs.readFileSync(path.join(process.cwd(), 'public', 'data.json'), 'utf8'));
  return cache;
}
