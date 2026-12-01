import test from 'node:test';import assert from 'node:assert/strict';import {ciPublicationBudget,weekKey} from './ci-budget.mjs';
test('publisher accounts for upstream reads, roundtrip and one bounded CI seed before allowing publication',()=>{
 const date=new Date('2026-12-10T21:00:00Z');const budget=ciPublicationBudget(90000000,80000000,'a'.repeat(64),date);
 assert.equal(budget.upstreamBytes,171000000);assert.equal(budget.week,'2026-12-07');assert.equal(budget.ciSeedLimitBytes,100000000);
 assert.throws(()=>ciPublicationBudget(180000000,80000000,'a'.repeat(64),date),/WEEKLY_PUBLICATION_BUDGET/);
 assert.equal(weekKey(new Date('2026-12-07T01:00:00Z')),'2026-11-30');
});
