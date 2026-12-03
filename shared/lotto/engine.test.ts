import assert from 'node:assert/strict';
import * as Engine from './engine.ts';

// 1. Expand numbers
assert.deepEqual(Engine.expandNumbers('5', 'single'), ['05']);
assert.deepEqual(Engine.expandNumbers('12', 'reverse'), ['12', '21']);
assert.deepEqual(Engine.expandNumbers('11', 'reverse'), ['11']);
assert.equal(Engine.expandNumbers('5', 'door19').length, 19);
assert.equal(Engine.expandNumbers('5', 'front').length, 10);
assert.equal(Engine.expandNumbers('5', 'back').length, 10);
assert.equal(Engine.expandNumbers('', 'doubles').length, 10);

// 2. Bulk parser
const bulk = Engine.parseBulkText(`
12=100
34 100x50 กลับ
56 บน 200 ล่าง 100
19ประตู 5 = 10x10
`);
assert.equal(bulk.errors.length, 0);
assert.equal(bulk.parsed[0]!.number, '12');
assert.equal(bulk.parsed[0]!.topAmount, 100);
assert.equal(bulk.parsed[0]!.bottomAmount, 0);
assert.equal(bulk.parsed.length, 1 + 2 + 1 + 19);

// 3. Book calculation + discount + half-pay + layoff + settlement
const bets = [
  { id: '1', number: '12', topAmount: 100, bottomAmount: 50, customer: 'เอ' },
  { id: '2', number: '34', topAmount: 20, bottomAmount: 100, customer: 'บี' },
];
const settings = {
  rateTop: 90,
  rateBottom: 90,
  discountPercent: 10,
  layoffDiscountPercent: 10,
  halfNumbers: { '12': { top: true, bottom: false } },
};
const layoffs = [{ id: 'l1', number: '34', topAmount: 0, bottomAmount: 50 }];

const book = Engine.calculateBook(bets, settings, layoffs);
// Gross: 100+50 + 20+100 = 270
// Net sales after 10% discount: 243
// Layoff net cost: 50 * 0.9 = 45
// Net held income: 243 - 45 = 198
assert.equal(book.totals.grossTotal, 270);
assert.equal(book.totals.netSales, 243);
assert.equal(book.totals.netLayoffCost, 45);
assert.equal(book.totals.netHeldIncome, 198);

// 12 top is half-pay (45x): 100 * 45 = 4500
assert.equal(book.byNumber['12']!.payoutIfTop, 4500);
// 34 bottom held is 100 - 50 = 50 -> 50 * 90 = 4500
assert.equal(book.byNumber['34']!.heldBottom, 50);
assert.equal(book.byNumber['34']!.payoutIfBottom, 4500);

const settled = Engine.settleDraw(book, '12', '34', bets)!;
assert.equal(settled.payoutTop, 4500);
assert.equal(settled.payoutBottom, 4500);
assert.equal(settled.totalPayout, 9000);
assert.equal(settled.netProfit, 198 - 9000);

// 4. Auto-cut plan & slip formatting
const cutBets = [
  { id: 'a', number: '29', topAmount: 200, bottomAmount: 50 },
  { id: 'b', number: '59', topAmount: 30, bottomAmount: 150 },
];
const cutPlan = Engine.computeAutoCutPlan(
  cutBets,
  { rateTop: 90, rateBottom: 90, maxBudgetTop: 9000, maxBudgetBottom: 9000 },
  []
);
// 29 top: 200*90=18000 > 9000 -> cut 100 (held 100, payout 9000)
// 59 bottom: 150*90=13500 > 9000 -> cut 50 (held 100, payout 9000)
assert.equal(cutPlan.items.length, 2);
assert.equal(cutPlan.projectedBook.byNumber['29']!.heldTop, 100);
assert.equal(cutPlan.projectedBook.byNumber['59']!.heldBottom, 100);

const slip = Engine.formatLayoffSlip([
  { number: '29', topAmount: 100, bottomAmount: 0 },
  { number: '29', topAmount: 0, bottomAmount: 20 },
  { number: '59', topAmount: 0, bottomAmount: 50 },
]);
assert.equal(slip.text, '29=100x20\n59 ล่าง 50');

console.log('All Lao Lotto Engine tests passed!');
