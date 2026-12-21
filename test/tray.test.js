const test = require('node:test');
const assert = require('node:assert');
const Module = require('module');

// The list-mode tray icon is redrawn only when what it shows changes.
const calls = [];
const paths = []; // tray pictures loaded, by file path
class FakeTray {
  constructor() { calls.push('new'); }
  on() {}
  setImage() { calls.push('image'); }
  setToolTip(text) { calls.push(`tip:${text}`); }
  setContextMenu() { calls.push('menu'); }
  getBounds() { return {}; }
  destroy() {}
}
const load = Module._load;
Module._load = function (request, ...rest) {
  if (request === 'electron') return { Tray: FakeTray, Menu: { buildFromTemplate: (t) => t }, nativeImage: { createFromPath: (p) => { paths.push(p); return { isEmpty: () => false }; }, createFromDataURL: (u) => { paths.push(u); return { isEmpty: () => false }; } } };
  if (request === './lang') return { tr: (text) => text };
  return load.call(this, request, ...rest);
};
const tray = require('../src/main/tray');
Module._load = load;
tray.start();

test('tray list mode skips the shell calls when nothing shown changed', () => {
  tray.setMode('list');
  tray.updateDevice('m', { name: 'Mouse', capacity: 80, charging: false, offline: false });
  const first = calls.length;
  assert.ok(first > 0);
  tray.updateDevice('m', { name: 'Mouse', capacity: 80, charging: false, offline: false });
  assert.equal(calls.length, first, 'the same reading again changes nothing');
  tray.updateDevice('m', { name: 'Mouse', capacity: 79, charging: false, offline: false });
  assert.ok(calls.length > first);
  assert.ok(calls.some((c) => c.includes('Mouse: 79%')));
});

test('the tray picture follows the device type from the receiver', () => {
  tray.setMode('perDevice');
  tray.setShowType(true);
  tray.updateDevice('kb', { name: 'G913 TKL', capacity: 80, charging: false, offline: false, product: 'G913 TKL', driverId: 'hidpp', deviceType: 'keyboard' });
  assert.ok(paths.some((p) => /tray-keyboard-80\.png$/.test(p)), paths.join(', '));
});

test('one roBa tray entry shows both split battery levels', () => {
  tray.setMode('list');
  tray.updateDevice('roBa', {
    name: 'roBa',
    capacity: 76,
    charging: false,
    offline: false,
    lastReadings: {
      left: { capacity: 88, charging: false },
      right: { capacity: 76, charging: false },
    },
  });
  assert.ok(calls.some((c) => c.includes('roBa: L 88% · R 76%')), calls.join('\n'));
});

test('roBa split halves render as two independent tray icons, including in list mode', () => {
  tray.setMode('list');
  tray.updateDevice('roBa::left', {
    name: 'roBa (L)', capacity: 88, charging: false, offline: false, splitSide: 'left',
  });
  tray.updateDevice('roBa::right', {
    name: 'roBa (R)', capacity: 76, charging: false, offline: false, splitSide: 'right',
  });
  assert.ok(calls.some((c) => c.includes('roBa (L): 88%')), calls.join('\n'));
  assert.ok(calls.some((c) => c.includes('roBa (R): 76%')), calls.join('\n'));
  assert.ok(calls.filter((c) => c.startsWith('tip:')).some((c) => c.includes('roBa (L): 88%')));
  assert.ok(calls.filter((c) => c.startsWith('tip:')).some((c) => c.includes('roBa (R): 76%')));
});


test('one roBa tray switch hides or shows both hands together', () => {
  tray.setMode('perDevice');
  tray.removeDevice('roBa');
  const beforeLeft = calls.length;
  tray.updateDevice('roBa::left', {
    name: 'roBa (L)', capacity: 88, charging: false, offline: false,
    splitSide: 'left', trayHidden: true,
  });
  const beforeRight = calls.length;
  tray.updateDevice('roBa::right', {
    name: 'roBa (R)', capacity: 76, charging: false, offline: false,
    splitSide: 'right', trayHidden: true,
  });
  const hidden = calls.slice(beforeRight);
  assert.ok(!hidden.some((c) => c.includes('roBa (L): 88%')), hidden.join('\\n'));
  assert.ok(!hidden.some((c) => c.includes('roBa (R): 76%')), hidden.join('\\n'));
  const shownLeft = calls.length;
  tray.updateDevice('roBa::left', {
    name: 'roBa (L)', capacity: 88, charging: false, offline: false,
    splitSide: 'left', trayHidden: false,
  });
  const shownRight = calls.length;
  tray.updateDevice('roBa::right', {
    name: 'roBa (R)', capacity: 76, charging: false, offline: false,
    splitSide: 'right', trayHidden: false,
  });
  const leftShown = calls.slice(shownLeft, shownRight);
  const rightShown = calls.slice(shownRight);
  assert.ok(leftShown.some((c) => c.includes('roBa (L): 88%')), leftShown.join('\\n'));
  assert.ok(rightShown.some((c) => c.includes('roBa (R): 76%')), rightShown.join('\\n'));
});

test('split hands can use independent tray icons', () => {
  tray.setMode('perDevice');
  tray.setShowType(true);
  tray.updateDevice('roBa::left', {
    name: 'roBa (L)', capacity: 88, charging: false, offline: false,
    splitSide: 'left', customIcon: 'mouse',
  });
  tray.updateDevice('roBa::right', {
    name: 'roBa (R)', capacity: 76, charging: false, offline: false,
    splitSide: 'right', customIcon: 'keyboard',
  });
  assert.ok(paths.some((p) => /tray-mouse-90\.png$/.test(p)), paths.join(', '));
  assert.ok(paths.some((p) => /tray-keyboard-75\.png$/.test(p)), paths.join(', '));
});


test('a user-selected image is loaded directly for a device tray icon', () => {
  tray.setMode('perDevice');
  const customPath = 'C:/BatteryHub/custom-icons/12345678-1234-1234-1234-123456789012.png';
  tray.updateDevice('custom-device', {
    name: 'Custom device', capacity: 63, charging: false, offline: false,
    customIconPath: customPath,
  });
  assert.ok(paths.includes(customPath), paths.join(', '));
});


test('roBa left and right hands use directional tray artwork', () => {
  tray.setMode('perDevice');
  tray.setShowType(true);
  tray.updateDevice('roBa::left', {
    name: 'roBa (L)', capacity: 88, charging: false, offline: false,
    splitSide: 'left', customIcon: 'hand-left',
  });
  tray.updateDevice('roBa::right', {
    name: 'roBa (R)', capacity: 76, charging: false, offline: false,
    splitSide: 'right', customIcon: 'hand-right',
  });
  const svgs = paths.filter((p) => typeof p === 'string' && p.startsWith('data:image/svg+xml;base64,'))
    .map((p) => Buffer.from(p.split(',')[1], 'base64').toString('utf8'));
  assert.ok(svgs.some((s) => s.includes('M1.5 8.2')), 'left hand SVG');
  assert.ok(svgs.some((s) => s.includes('M18.5 8.2')), 'right hand SVG');
  assert.ok(svgs.some((s) => s.includes('width="32" height="32"')), 'battery artwork');
});
