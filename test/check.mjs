import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const exists = (p) => fs.existsSync(path.join(root, p));

let failures = 0;
const assert = (cond, msg) => {
  if (!cond) { console.error('FAIL:', msg); failures++; }
  else console.log('ok:', msg);
};

const manifest = JSON.parse(read('manifest.json'));
assert(manifest.manifest_version === 3, 'manifest_version is 3');
assert(/^\d+\.\d+\.\d+$/.test(manifest.version), `version is semver (${manifest.version})`);
assert(JSON.stringify(manifest.permissions) === JSON.stringify(['storage']), 'permissions are storage-only');
assert(manifest.content_scripts?.[0]?.js?.[0] === 'script.js', 'content script loads script.js');
assert(manifest.content_scripts[0].matches.includes('https://discord.com/*'), 'content script matches discord.com');
for (const size of ['16', '32', '48', '128']) {
  const p = manifest.icons?.[size];
  assert(!!p && exists(p.replace(/^\//, '')), `icon ${size} exists (${p})`);
  const buf = fs.readFileSync(path.join(root, p.replace(/^\//, '')));
  assert(buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])), `icon ${size} is PNG`);
}
for (const file of ['script.js', 'popup.html', 'popup.js', 'README.md', 'README.zh-CN.md', 'LICENSE', 'test/fixture.html']) {
  assert(exists(file), `${file} exists`);
}
const script = read('script.js');
assert(!script.includes('jquery'), 'no jQuery dependency in script.js');
assert(script.includes("addEventListener('click', handleClick, true)"), 'uses single delegated capture click listener');
assert(!script.includes('MutationObserver') && !script.includes('setInterval'), 'no MutationObserver/setInterval polling');
const popup = read('popup.html');
assert(popup.includes('id="gifsize"') && popup.includes('id="suppressembed"') && popup.includes('id="resetDefaults"') && popup.includes('id="logFilter"'), 'popup includes new controls');
assert(popup.includes('id="updateBanner"') && popup.includes('id="githubLink"'), 'popup includes update banner and GitHub button');
assert(popup.includes('id="previewStatic"') && popup.includes('id="previewGif"'), 'popup includes live URL preview');
assert(!popup.includes('class="note"'), 'popup has no bottom disclaimer block');
const scriptCode = script.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
assert(!scriptCode.includes('categorySectionNitroDivider_'), 'does not hide category sections via broad CSS');

if (failures) {
  console.error(`\n${failures} check(s) failed`);
  process.exit(1);
}
console.log('\nAll checks passed');
