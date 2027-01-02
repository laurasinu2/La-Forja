import test from 'node:test';
import assert from 'node:assert/strict';
import {partySeats} from '../src/party-seats.mjs';

test('Two screens race for one character, guest releases it',async t=>{
 const a=partySeats(),b=partySeats();
 t.after(()=>{a.clear();b.clear()});
 const results=await Promise.all([a.take('camp','Gael'),b.take('camp','Gael')]);
 assert.equal(results.filter(Boolean).length,1);
 const [owner,other]=results[0]?[a,b]:[b,a];
 assert.deepEqual(await owner.occupied('camp'),[]);
 assert(other.busy(await other.occupied('camp'),'camp','Gael'));
 assert(await other.take('camp','Eira'));
 assert(!await other.take('camp','Gael'));
 assert(owner.busy(await owner.occupied('camp'),'camp','Eira'));
 await owner.take('camp','');
 assert(await other.take('camp','Gael'));
 assert(await owner.take('camp','Eira'));
});
test('Identical IDs across campaigns do not conflict',async t=>{
 const a=partySeats(),b=partySeats();
 t.after(()=>{a.clear();b.clear()});
 assert(await a.take('one','Gael'));
 assert(await b.take('two','Gael'));
 assert(await b.take('two','Gael'));
});
