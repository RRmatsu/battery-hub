const test = require('node:test');
const assert = require('node:assert/strict');
const { identityOf, planMerges, bleMacOfRoute } = require('../src/main/identity');

test('left and right battery services on one BLE address are grouped as one keyboard', () => {
  const left = { id: 'ble:aabbccddeeff:left' };
  const right = { id: 'ble:aabbccddeeff:right' };
  assert.equal(identityOf(left), 'mac:aabbccddeeff');
  assert.equal(identityOf(right), 'mac:aabbccddeeff');
  const plans = planMerges({ left, right });
  assert.equal(plans.length, 1);
  assert.equal(plans[0].drop.length, 1);
  assert.deepEqual(
    [plans[0].keep.id, ...plans[0].drop.map((card) => card.id)].sort(),
    [left.id, right.id].sort(),
  );
});

test('ordinary BLE devices retain their existing MAC identity', () => {
  assert.equal(identityOf({ id: 'ble:aabbccddeeff' }), 'mac:aabbccddeeff');
});

test('Windows Bluetooth device routes supply the MAC for BLE battery polling', () => {
  assert.equal(bleMacOfRoute('bt:BTHENUM\\\\DEV_AABBCCDDEEFF\\\\7&123456&0&BLUETOOTHDEVICE'), 'AABBCCDDEEFF');
  assert.equal(bleMacOfRoute('ble:aabbccddeeff:left'), 'AABBCCDDEEFF');
  assert.equal(bleMacOfRoute('ble:aabbccddeeff:right'), 'AABBCCDDEEFF');
  assert.equal(bleMacOfRoute('usb:1234:5678'), null);
});
