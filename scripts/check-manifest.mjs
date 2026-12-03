import assert from 'node:assert/strict';
import {readFileSync, existsSync} from 'node:fs';

const manifest = JSON.parse(readFileSync('plugin.json', 'utf8'));
const directory = existsSync('webapp/package.json') ? 'webapp/' : '';
const pkg = JSON.parse(readFileSync(`${directory}package.json`, 'utf8'));
assert.match(manifest.id, /^[a-zA-Z0-9._-]{3,190}$/);
assert.match(manifest.version, /^\d+\.\d+\.\d+$/);
assert.equal(manifest.version, pkg.version);
assert.match(manifest.min_server_version, /^\d+\.\d+\.\d+$/);
for (const name of ['homepage_url', 'support_url', 'release_notes_url']) {
    assert.equal(new URL(manifest[name]).protocol, 'https:');
}
assert.ok(existsSync(manifest.icon_path));
for (const path of [...Object.values(manifest.server.executables), manifest.webapp.bundle_path, manifest.icon_path]) {
    assert.ok(!path.startsWith('/') && !path.split('/').includes('..'), 'Bundle paths must be relative');
}
console.log(`Manifest validated: ${manifest.id} ${manifest.version}`);
