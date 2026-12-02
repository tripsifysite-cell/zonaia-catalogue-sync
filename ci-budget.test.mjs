import test from 'node:test';import assert from 'node:assert/strict';import {ciPublicationBudget,weekKey,transitionTicket,transitionReservation,validTransition} from './ci-budget.mjs';
import {checkBudget} from './core.mjs';
test('publisher accounts for upstream reads, roundtrip and one bounded CI seed before allowing publication',()=>{
 const date=new Date('2026-12-10T21:00:00Z');const budget=ciPublicationBudget(90000000,80000000,'a'.repeat(64),date);
 assert.equal(budget.upstreamBytes,171000000);assert.equal(budget.week,'2026-12-07');assert.equal(budget.ciSeedLimitBytes,100000000);
 assert.throws(()=>ciPublicationBudget(180000000,80000000,'a'.repeat(64),date),/WEEKLY_PUBLICATION_BUDGET/);
 assert.equal(weekKey(new Date('2026-12-07T01:00:00Z')),'2026-11-30');
});
test('dated exception keeps historical usage and can only be reserved once manually',()=>{
 const now=new Date('2026-12-01T23:40:00Z'),env={TRANSITION_TICKET:transitionTicket,GITHUB_EVENT_NAME:'workflow_dispatch',BOOTSTRAP:'false',CATALOGUE_PUBLICATION_DRIVER:'github-pages-ci'};
 const state={version:1,baseline:true,manifestPath:'v1/20261201-1234567890abcdef/manifest.json',manifestSha256:'a'.repeat(64),history:[{at:'2026-12-01T12:00:00Z',egressBytes:170000000}]};
 const auth=transitionReservation(state,env,now);
 assert.equal(auth.priorConfirmedLowerBoundBytes,319985224);assert.equal(validTransition(auth,now),true);
 assert.deepEqual(checkBudget(state,now.getTime(),false,auth),state.history);
 assert.throws(()=>checkBudget(state,now.getTime()),/six days/);
 assert.throws(()=>transitionReservation({...state,transitionAuthorization:auth},env,now),/ALREADY_RESERVED/);
 assert.throws(()=>transitionReservation(state,{...env,GITHUB_EVENT_NAME:'schedule'},now),/NOT_AUTHORIZED/);
 assert.throws(()=>transitionReservation(state,env,new Date('2026-12-03T03:00:00Z')),/NOT_AUTHORIZED/);
 assert.throws(()=>ciPublicationBudget(200000000,0,'b'.repeat(64),now,auth),/WEEKLY_PUBLICATION_BUDGET/);
 assert.equal(ciPublicationBudget(170000000,0,'b'.repeat(64),now,auth).transitionAuthorization.ticket,transitionTicket);
 assert.throws(()=>checkBudget({...state,history:Array(5).fill(state.history[0])},now.getTime(),false,auth),/Monthly/);
});
