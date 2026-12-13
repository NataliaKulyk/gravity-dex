import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseAmount,formatAmount,minimumAmount,portion,proportionalAmount,amountError,redemption,ratioLabel } from '../frontend/src/services/amounts.mjs';
test('accepts Ukrainian decimal commas and exact 18 decimal places', () => {
  assert.equal(parseAmount('1,000000000000000001'),1000000000000000001n);
  assert.equal(formatAmount(parseAmount('.5')),'0.5');
});
test('rejects negative values, exponent notation, NaN, and excess precision', () => {
  for (const invalid of ['-1','1e3','NaN','Infinity','1.0000000000000000001','abc','1,2,3']) assert.throws(()=>parseAmount(invalid));
});
test('100 percent withdrawal preserves every last LP unit', () => {
  const amount='223.606797749978968641';
  assert.equal(portion(amount,'100'),amount);
  assert.equal(portion('0.000000000000000004','25'),'0.000000000000000001');
});
test('minimum output always rounds down and never exceeds the quote', () => {
  assert.equal(minimumAmount('0.000000000000000201'),'0.000000000000000199');
  assert.equal(minimumAmount('1'),'0.995');
});
test('proportional budgets round up by at most one unit', () => {
  assert.equal(proportionalAmount('1','3','1'),'0.333333333333333334');
});
test('checks balances using exact integers', () => {
  assert.ok(amountError('1.000000000000000001','1'));
  assert.equal(amountError('1','1'),'');
});
test('redemption preserves unit precision and handles zero supply', () => {
  assert.equal(redemption('1','5','10'),'0.5');
  assert.equal(redemption('1','5','0'),'0');
});

test('tiny positive rates are not shown as zero or used for inverse division',()=>{
  assert.equal(ratioLabel('0.000000000000000001','1'),'<0,000001');
  assert.equal(ratioLabel('1','0.000000000000000001'),'1 000 000 000 000 000 000');
});
test('rate labels handle an empty pool and Ukrainian decimal formatting',()=>{
  assert.equal(ratioLabel('1','0'),'—');assert.equal(ratioLabel('1','5'),'0,2');assert.equal(ratioLabel('5','1'),'5');
});
