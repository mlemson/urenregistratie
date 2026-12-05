import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const stack=fs.readFileSync(new URL('../app.js',import.meta.url),'utf8');
const team=fs.readFileSync(new URL('../bedrijfsomgeving/team.js',import.meta.url),'utf8');
function extract(source,start,end,name){const a=source.indexOf('function '+start+'('),b=source.indexOf('function '+end+'(',a+1);assert.ok(a>=0&&b>a);return vm.runInNewContext(source.slice(a,b)+'\n'+name);}
test('STACK: new hours included, full selections follow updated hours, partial and excluded stay selected as intended',()=>{
 const reconcile=extract(stack,'reconcileBillingHours','billingAvailabilityChanged','reconcileBillingHours');
 const before=new Map([['full',2],['partial',5],['excluded',3],['gone',1]]);
 const after=new Map([['full',4],['partial',2],['excluded',6],['new',3]]);
 assert.deepEqual({...reconcile(before,after,{full:2,partial:4,excluded:0,gone:1})},{full:4,partial:2,excluded:0,new:3});
});
test('Team: new registrations included, full selection grows, partial and excluded preserved',()=>{
 const reconcile=extract(team,'reconcileClaimMinutes','claimDraft','reconcileClaimMinutes');
 const before=new Map([['full',120],['partial',300],['excluded',180],['gone',60]]);
 const after=new Map([['full',240],['partial',120],['excluded',360],['new',180]]);
 assert.deepEqual(Array.from(reconcile(before,after,new Map([['full',120],['partial',240],['excluded',0],['gone',60]])), ([id,minutes])=>[id,minutes]),[['full',240],['partial',120],['excluded',0],['new',180]]);
});
