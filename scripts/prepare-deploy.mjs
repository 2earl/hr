// Fills the deploy-time D1 database_id from Terraform into wrangler.jsonc on the CI runner.
import { readFileSync, writeFileSync } from 'node:fs';

const file = process.argv[2] ?? 'wrangler.jsonc';
const d1 = process.env.D1_ID ?? '';
if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(d1)) {
  console.error('D1_ID is missing or malformed');
  process.exit(1);
}
let text = readFileSync(file, 'utf8');
const re = /"database_id": "[^"]*"/;
if (!re.test(text)) {
  console.error('database_id pattern not found in wrangler.jsonc');
  process.exit(1);
}
text = text.replace(re, `"database_id": "${d1}"`);
writeFileSync(file, text);
