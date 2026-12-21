// Runs after electron-builder lays out the app, before the installer is made. Leaves out
// dxcompiler.dll (25 MB): it compiles shaders for WebGPU and Direct3D 12, and Battery Hub runs with
// hardware acceleration off. The window, cards, chart and tray popup were checked without it.
const fs = require('fs');
const path = require('path');

// Then records the file list that Settings > Help checks an install against (write-manifest.js).
// Both steps live here because package.json can only name one afterPack hook.
const writeManifest = require('./write-manifest').default;

const UNUSED = ['dxcompiler.dll'];
const REQUIRED_TRAY_ICONS = [
  'tray-hand-left-0.png',
  'tray-hand-left-100.png',
  'tray-hand-right-0.png',
  'tray-hand-right-100.png',
];

module.exports = async (context) => {
  for (const name of UNUSED) {
    const file = path.join(context.appOutDir, name);
    if (fs.existsSync(file)) fs.unlinkSync(file);
  }

  // electron-builder's appOutDir is the outer win-unpacked directory. With asar disabled,
  // application assets are under resources/app/assets, not at appOutDir/assets.
  const appRoot = path.join(context.appOutDir, 'resources', 'app');
  for (const directory of ['assets/tray', 'assets/tray-light']) {
    for (const name of REQUIRED_TRAY_ICONS) {
      const file = path.join(appRoot, directory, name);
      if (!fs.existsSync(file) || fs.statSync(file).size === 0) {
        throw new Error(`Required roBa tray icon is missing or empty: ${path.relative(appRoot, file)}`);
      }
    }
  }

  await writeManifest(context);
};
