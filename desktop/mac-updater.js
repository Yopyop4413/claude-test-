// Updates for the Mac app. The usual updater only accepts apps signed with a paid Apple certificate, so this one does the job itself:
// read the feed, download the zip, check its fingerprint, unpack it, check it is Farpost, and swap the app when the game quits.
const { app, net } = require('electron'), { EventEmitter } = require('events'), fs = require('original-fs'), path = require('path'), crypto = require('crypto'), { execFile, spawn } = require('child_process');
const run = (cmd, ...a) => new Promise((ok, no) => execFile(cmd, a, (e, out) => e ? no(e) : ok(out.trim())));
const newer = (a, b) => { const x = a.split('.').map(Number), y = b.split('.').map(Number); for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i]; return false; };
class MacUpdater extends EventEmitter {
  constructor() {
    super(); this.app = path.resolve(process.execPath, '../../..'); this.dir = path.join(app.getPath('userData'), 'update'); this.note = path.join(this.dir, 'tried');
    const y = fs.readFileSync(path.join(process.resourcesPath, 'app-update.yml'), 'utf8'), v = k => (new RegExp(`^${k}: *(.+)$`, 'm').exec(y) || [])[1];
    this.feed = v('provider') === 'github' ? `https://github.com/${v('owner')}/${v('repo')}/releases/latest/download/` : v('url');
    fs.rmSync(path.join(this.dir, 'old.app'), { recursive: true, force: true }); app.on('quit', () => { if (this.fresh) this.swap(); });
  }
  async get(name) { const r = await net.fetch(this.feed + name, { cache: 'no-store' }); if (!r.ok) throw new Error(`${name}: ${r.status}`); return r; }
  async checkForUpdates() {
    const y = await (await this.get('latest-mac.yml')).text(), version = (/^version: *(\d+\.\d+\.\d+)$/m.exec(y) || [])[1], file = /- url: *([\w.-]+\.zip)\s+sha512: *(\S+)/.exec(y); if (!version || !file) throw new Error('The update list makes no sense');
    if (!newer(version, app.getVersion())) return null;
    let last = ''; try { last = fs.readFileSync(this.note, 'utf8'); } catch {} let fixed = false; try { fs.accessSync(path.dirname(this.app), fs.constants.W_OK); } catch { fixed = true; } if (fixed || last === version) { this.page = true; this.emit('update-downloaded', { version, page: true }); return null; }   // not allowed to swap, or it failed last time: offer the download page instead
    return { downloadPromise: this.download(version, file[1], file[2]) };
  }
  async download(version, name, sum) {
    fs.rmSync(this.dir, { recursive: true, force: true }); fs.mkdirSync(this.dir, { recursive: true });
    const zip = path.join(this.dir, 'new.zip'), box = path.join(this.dir, 'new'), h = crypto.createHash('sha512'), out = fs.createWriteStream(zip);
    for await (const c of (await this.get(name)).body) { h.update(c); if (!out.write(c)) await new Promise(k => out.once('drain', k)); } await new Promise((ok, no) => { out.on('error', no); out.end(ok); });
    if (h.digest('base64') !== sum) throw new Error('The download is damaged');
    await run('/usr/bin/ditto', '-x', '-k', zip, box); fs.rmSync(zip); const fresh = path.join(box, 'Farpost.app'), info = k => run('/usr/bin/plutil', '-extract', k, 'raw', path.join(fresh, 'Contents/Info.plist'));
    if (await info('CFBundleIdentifier') !== 'game.farpost.app' || await info('CFBundleShortVersionString') !== version) throw new Error('The download is not the right app'); await run('/usr/bin/codesign', '--verify', '--deep', '--strict', fresh);
    this.fresh = fresh; this.version = version; this.emit('update-downloaded', { version });
  }
  swap() {                             // runs while quitting; on any trouble the old app goes back in place
    const old = path.join(this.dir, 'old.app'), move = (a, b) => { try { fs.renameSync(a, b); } catch (e) { if (e.code !== 'EXDEV') throw e; fs.cpSync(a, b, { recursive: true, verbatimSymlinks: true }); fs.rmSync(a, { recursive: true, force: true }); } };
    fs.writeFileSync(this.note, this.version); try { move(this.app, old); try { move(this.fresh, this.app); } catch (e) { fs.rmSync(this.app, { recursive: true, force: true }); move(old, this.app); throw e; } } catch (e) { console.log('Could not swap:', e.message); } this.fresh = null;
  }
  quitAndInstall() { if (this.page) return; const name = this.app; app.once('quit', () => spawn('/bin/sh', ['-c', 'while kill -0 "$1" 2>/dev/null; do sleep 0.2; done; exec /usr/bin/open "$2"', 'sh', String(process.pid), name], { detached: true, stdio: 'ignore' }).unref()); app.quit(); }
}
module.exports = MacUpdater;
