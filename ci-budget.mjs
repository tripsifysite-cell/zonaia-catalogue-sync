export function weekKey(now=new Date()){
 const local=new Date(new Intl.DateTimeFormat('en-CA',{timeZone:'America/Argentina/Buenos_Aires',year:'numeric',month:'2-digit',day:'2-digit'}).format(now)+'T12:00:00Z');local.setUTCDate(local.getUTCDate()-(local.getUTCDay()+6)%7);return local.toISOString().slice(0,10);
}
export const transitionTicket='20261201-additional-300mb';
export function validTransition(value,now=new Date()){
 return value?.ticket===transitionTicket&&value.additionalLimitBytes===300000000&&value.priorConfirmedLowerBoundBytes===319985224&&value.publisherLimitBytes===199000000&&value.ciSeedLimitBytes===100000000&&value.expires==='2026-12-03T03:00:00Z'&&now>=new Date('2026-12-01T23:00:00Z')&&now<new Date(value.expires);
}
export function transitionReservation(state,env,now=new Date()){
 const value={ticket:transitionTicket,additionalLimitBytes:300000000,priorConfirmedLowerBoundBytes:319985224,publisherLimitBytes:199000000,ciSeedLimitBytes:100000000,expires:'2026-12-03T03:00:00Z',reservedAt:now.toISOString()};
 if(env.TRANSITION_TICKET!==transitionTicket||env.GITHUB_EVENT_NAME!=='workflow_dispatch'||env.BOOTSTRAP==='true'||env.CATALOGUE_PUBLICATION_DRIVER!=='github-pages-ci'||!validTransition(value,now))throw Error('TRANSITION_NOT_AUTHORIZED');
 if(state.transitionAuthorization?.ticket===transitionTicket)throw Error('TRANSITION_ALREADY_RESERVED');
 return value;
}
export function ciPublicationBudget(receivedBytes,remainingBytes,sha,now=new Date(),authorization=null){
 if(!Number.isSafeInteger(receivedBytes)||receivedBytes<0||!Number.isSafeInteger(remainingBytes)||remainingBytes<0||!/^[a-f0-9]{64}$/.test(sha))throw Error('CI_BUDGET_INPUT');
 // Includes a full 100MB CI seed and 1MB transport margin. This is not a
 // claim that project-wide egress or other applications are covered.
 const upstreamBytes=receivedBytes+remainingBytes+1000000;
 if(upstreamBytes+100000000>300000000)throw Error('WEEKLY_PUBLICATION_BUDGET');
 if(authorization&&!validTransition(authorization,now))throw Error('TRANSITION_NOT_AUTHORIZED');
 return {version:1,week:weekKey(now),manifestSha256:sha,upstreamBytes,ciSeedLimitBytes:100000000,scope:'recorded-catalogue-publisher-plus-pages-ci',...(authorization?{transitionAuthorization:authorization}:{})};
}
