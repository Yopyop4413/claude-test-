// Two small-step versions that look for updates on this computer instead of GitHub, for testing: node test-build.js <folder> [versions]
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process'), out = path.resolve(process.argv[2]), base = require('./package.json').build;
for (const v of process.argv.slice(3).length ? process.argv.slice(3) : ['0.0.1', '0.0.2']) {
  const mac = process.platform === 'darwin', dir = path.join(out, v), cfg = path.join(out, v + '.json'); fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(cfg, JSON.stringify({ ...base, compression: 'store', extraMetadata: { version: v }, win: { ...base.win, target: ['nsis'] }, mac: { ...base.mac, target: [{ target: 'zip', arch: [process.arch] }] }, directories: { ...base.directories, output: dir }, publish: { provider: 'generic', url: 'http://127.0.0.1:9471/' } }));
  execFileSync(process.execPath, [path.join(__dirname, 'node_modules/electron-builder/cli.js'), ...(mac ? ['--mac'] : ['--win', '--x64']), '--publish', 'never', '--config', cfg], { cwd: __dirname, stdio: 'inherit' });
}
