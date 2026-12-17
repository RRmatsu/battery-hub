const test = require('node:test');
const assert = require('node:assert/strict');
const { identityOf, planMerges } = require('../src/main/identity');

test('left and right battery services on one BLE address remain separate cards', () => {
  const left = { id: 'ble:aabbccddeeff:left' };
  const right = { id: 'ble:aabbccddeeff:right' };
  assert.equal(identityOf(left), 'mac:aabbccddeeff:left');
  assert.equal(identityOf(right), 'mac:aabbccddeeff:right');
  assert.notEqual(identityOf(left), identityOf(right));
  assert.deepEqual(planMerges({ left, right }), []);
});

test('ordinary BLE devices retain their existing MAC identity', () => {
  assert.equal(identityOf({ id: 'ble:aabbccddeeff' }), 'mac:aabbccddeeff');
});
