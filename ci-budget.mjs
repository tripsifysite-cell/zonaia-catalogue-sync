export function weekKey(now=new Date()){
 const local=new Date(new Intl.DateTimeFormat('en-CA',{timeZone:'America/Argentina/Buenos_Aires',year:'numeric',month:'2-digit',day:'2-digit'}).format(now)+'T12:00:00Z');local.setUTCDate(local.getUTCDate()-(local.getUTCDay()+6)%7);return local.toISOString().slice(0,10);
}
export function ciPublicationBudget(receivedBytes,remainingBytes,sha,now=new Date()){
 if(!Number.isSafeInteger(receivedBytes)||receivedBytes<0||!Number.isSafeInteger(remainingBytes)||remainingBytes<0||!/^[a-f0-9]{64}$/.test(sha))throw Error('CI_BUDGET_INPUT');
 // Includes a full 100MB CI seed and 1MB transport margin. This is not a
 // claim that project-wide egress or other applications are covered.
 const upstreamBytes=receivedBytes+remainingBytes+1000000;
 if(upstreamBytes+100000000>300000000)throw Error('WEEKLY_PUBLICATION_BUDGET');
 return {version:1,week:weekKey(now),manifestSha256:sha,upstreamBytes,ciSeedLimitBytes:100000000,scope:'recorded-catalogue-publisher-plus-pages-ci'};
}
