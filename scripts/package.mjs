import {existsSync, readFileSync, mkdirSync, mkdtempSync, cpSync, writeFileSync, rmSync} from 'node:fs';
import {dirname, join, resolve} from 'node:path';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';

const manifest = JSON.parse(readFileSync('plugin.json', 'utf8'));
const jsDirectory = existsSync('webapp/package.json') ? 'webapp' : '.';
const jsBundle = jsDirectory === 'webapp' ? 'webapp/dist/main.js' : 'dist/webapp/main.js';
mkdirSync('dist', {recursive: true});
const staging = mkdtempSync(resolve('dist/staging-'));
const root = join(staging, manifest.id);
mkdirSync(root);
try {
    for (const [platform, path] of Object.entries(manifest.server.executables)) {
        const [GOOS, GOARCH] = platform.split('-');
        const binary = join(root, path);
        mkdirSync(dirname(binary), {recursive: true});
        execFileSync(process.env.GO || 'go', ['build', '-trimpath', '-ldflags=-s -w', '-o', binary, './server'], {
            stdio: 'inherit', env: {...process.env, CGO_ENABLED: '0', GOOS, GOARCH},
        });
    }
    const bundle = join(root, manifest.webapp.bundle_path);
    mkdirSync(dirname(bundle), {recursive: true});
    cpSync(jsBundle, bundle);
    cpSync('plugin.json', join(root, 'plugin.json'));
    cpSync('LICENSE', join(root, 'LICENSE'));
    cpSync('assets', join(root, 'assets'), {recursive: true});
    const archive = resolve(`dist/${manifest.id}-${manifest.version}.tar.gz`);
    execFileSync('tar', ['-czf', archive, '-C', staging, manifest.id], {stdio: 'inherit'});
    const hash = createHash('sha256').update(readFileSync(archive)).digest('hex');
    writeFileSync(`${archive}.sha256`, `${hash}  ${archive.split('/').pop()}\n`);
    console.log(`Packaged ${archive}`);
} finally {
    // Delete only the fresh staging directory created by this invocation.
    rmSync(staging, {recursive: true, force: true});
}
