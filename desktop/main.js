// Puddle desktop shell. The app itself is plain HTML/JS in ./app and needs nothing from Node.
const { app, BrowserWindow, Menu, session } = require('electron');
const path = require('path');

app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
// Puddle is fully offline: stop Chromium's own background traffic (component updates and the like).
app.commandLine.appendSwitch('disable-component-update');
app.commandLine.appendSwitch('disable-background-networking');
app.commandLine.appendSwitch('disable-domain-reliability');
app.commandLine.appendSwitch('no-pings');

if (!app.requestSingleInstanceLock()) { app.quit(); }
else {
  let win = null;
  let lastDir = null;

  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });

  app.whenReady().then(() => {
    Menu.setApplicationMenu(null);
    session.defaultSession.setSpellCheckerEnabled(false);   // otherwise Chromium downloads dictionaries
    session.defaultSession.setSpellCheckerLanguages([]);

    // Puddle never needs the network, camera, microphone or anything else it could ask permission for.
    session.defaultSession.setPermissionRequestHandler((wc, permission, cb) => cb(false));
    session.defaultSession.webRequest.onBeforeRequest((details, cb) => {
      cb({ cancel: !/^(file|blob|data|devtools):/.test(details.url) });
    });

    // Saving a song or exporting audio arrives as a download: ask where to put it.
    session.defaultSession.on('will-download', (event, item) => {
      const name = item.getFilename();
      const dir = lastDir || app.getPath(/\.wav$/i.test(name) ? 'music' : 'documents');
      item.setSaveDialogOptions({
        title: /\.wav$/i.test(name) ? 'Export audio' : 'Save song',
        defaultPath: path.join(dir, name),
        filters: /\.wav$/i.test(name) ? [{ name: 'WAV audio', extensions: ['wav'] }] : [{ name: 'Puddle song', extensions: ['puddle'] }],
      });
      item.once('done', (e, state) => { if (state === 'completed') lastDir = path.dirname(item.getSavePath()); });
    });

    win = new BrowserWindow({
      width: 1280, height: 880, minWidth: 940, minHeight: 620,
      title: 'Puddle', backgroundColor: '#E3EBE8', show: false,
      icon: path.join(__dirname, 'icon.png'),
      webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, backgroundThrottling: false, spellcheck: false },
    });
    win.once('ready-to-show', () => win.show());
    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    win.webContents.on('will-navigate', e => e.preventDefault());
    win.webContents.on('before-input-event', (e, input) => {
      if (input.type === 'keyDown' && input.key === 'F11') { win.setFullScreen(!win.isFullScreen()); e.preventDefault(); }
    });
    win.on('close', () => { session.defaultSession.flushStorageData(); });
    // Packaged builds have app/ beside this file; a source checkout has it one level up.
    win.loadFile(path.join(__dirname, app.isPackaged ? 'app' : '../app', 'index.html'));
  });

  app.on('window-all-closed', () => app.quit());
}
