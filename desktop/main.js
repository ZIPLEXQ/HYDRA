/* HYDRA (бывший Player's Grimoire): настольная версия (Electron).
   Показывает те же файлы, что и сайт, а обновляется через GitHub Releases. */
const { app, BrowserWindow, shell, ipcMain, Menu } = require('electron');
const path = require('path');
const fs = require('fs');

// персонажи хранятся в папке %APPDATA%\Player's Grimoire (прежнее название программы),
// на Mac — в ~/Library/Application Support/Player's Grimoire.
// Папку не переименовываем, чтобы после обновления с 1.0.0 персонажи остались на месте.
app.setName('HYDRA');
app.setPath('userData', path.join(app.getPath('appData'), "Player's Grimoire"));
if (!app.requestSingleInstanceLock()) { app.quit(); }

const webRoot = app.isPackaged ? path.join(process.resourcesPath, 'web') : path.join(__dirname, '..');
let win = null;
let updater = null;
const isMac = process.platform === 'darwin';
const RELEASES = 'https://github.com/ZIPLEXQ/HYDRA/releases/latest';

// На Windows меню нет. На Mac без меню не работают Cmd+C/V/Z/Q, поэтому оставляем самое нужное.
function setMenu() {
  if (!isMac) { Menu.setApplicationMenu(null); return; }
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { role: 'appMenu' },
    { role: 'editMenu' },
    { role: 'windowMenu' },
  ]));
}

function createWindow() {
  const statePath = path.join(app.getPath('userData'), 'window.json');
  let st = { width: 1500, height: 900, maximized: true };
  try { st = { ...st, ...JSON.parse(fs.readFileSync(statePath, 'utf8')) }; } catch { }
  win = new BrowserWindow({
    width: st.width, height: st.height, x: st.x, y: st.y, minWidth: 900, minHeight: 600,
    backgroundColor: '#08080a', title: "HYDRA", show: false,
    icon: path.join(webRoot, 'icons', 'icon-512.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, spellcheck: true },
  });
  setMenu();
  if (st.maximized) win.maximize();
  win.once('ready-to-show', () => win.show());
  win.loadFile(path.join(webRoot, 'index.html'));

  // ссылки открываем в обычном браузере
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:/.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (/^https?:/.test(url)) { e.preventDefault(); shell.openExternal(url); } });
  // F12 и Ctrl+R на случай поломки
  win.webContents.on('before-input-event', (e, inp) => {
    if (inp.type !== 'keyDown') return;
    if (inp.key === 'F12') win.webContents.toggleDevTools();
    if (inp.key === 'F5' || ((inp.control || inp.meta) && inp.key.toLowerCase() === 'r')) win.webContents.reload();
  });
  const saveState = () => {
    try {
      const b = win.getNormalBounds();
      fs.writeFileSync(statePath, JSON.stringify({ ...b, maximized: win.isMaximized() }));
    } catch { }
  };
  win.on('close', saveState);
  win.on('closed', () => { win = null; });
}

function initUpdater() {
  if (!app.isPackaged) return;
  try { ({ autoUpdater: updater } = require('electron-updater')); } catch { return; }
  const send = (ch, data) => win && win.webContents.send(ch, data);
  if (isMac) {
    // без подписи Apple Mac не даёт программе обновить себя саму:
    // только сообщаем о новой версии, а кнопка открывает страницу загрузки
    updater.autoDownload = false;
    updater.autoInstallOnAppQuit = false;
    updater.on('update-available', info => send('upd:ready', { version: info.version, notes: info.releaseNotes }));
    updater.on('update-not-available', info => send('upd:none', { version: info && info.version }));
    updater.on('error', e => console.warn('updater', e && e.message));
    const check = () => updater.checkForUpdates().catch(() => { });
    setTimeout(check, 4000);
    setInterval(check, 30 * 60 * 1000);
    return;
  }
  updater.autoDownload = true;
  updater.autoInstallOnAppQuit = true;
  updater.on('update-available', info => send('upd:available', { version: info.version }));
  updater.on('download-progress', p => send('upd:progress', { percent: Math.round(p.percent) }));
  updater.on('update-downloaded', info => send('upd:ready', { version: info.version, notes: info.releaseNotes }));
  updater.on('update-not-available', info => send('upd:none', { version: info && info.version }));
  updater.on('error', e => { console.warn('updater', e && e.message); send('upd:error', { message: String(e && e.message || e) }); });
  const check = () => updater.checkForUpdates().catch(() => { });
  setTimeout(check, 4000);
  setInterval(check, 30 * 60 * 1000);
}

ipcMain.handle('app:version', () => app.getVersion());
ipcMain.handle('upd:install', () => {
  if (isMac) { shell.openExternal(RELEASES); return; }
  if (updater) updater.quitAndInstall(true, true);
});
// проверка по кнопке: возвращает установленную и последнюю версии
ipcMain.handle('upd:check', async () => {
  const current = app.getVersion();
  if (!updater) return { ok: false, current };
  try {
    const r = await updater.checkForUpdates();
    return { ok: true, current, latest: (r && r.updateInfo && r.updateInfo.version) || current };
  } catch (e) { return { ok: false, current, error: String(e && e.message || e) }; }
});

app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
app.whenReady().then(() => { createWindow(); initUpdater(); });
app.on('window-all-closed', () => app.quit());
