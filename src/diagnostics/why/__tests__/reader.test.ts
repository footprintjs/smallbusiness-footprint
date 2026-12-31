import { describe, expect, test } from 'vitest';
import { readCommerceWhy } from '../index.js';

const ref = { subject: 'order-private', run: 'case-private' };
const read = (e: object) => readCommerceWhy(ref, { ...ref, ...e });
const unknown = { status: 'unknown' };

describe('one order, one saved decision', () => {
  test.each([
    ['shipping','no-rates'],['shipping','carriers-disabled'],['shipping','selection-unavailable'],
    ...['expired','details-mismatch','provider-unconfirmed','provider-failed','needs-review','pending-check'].map(r=>['payment',r]),
  ])('admits %s %s without exposing private fields', (kind,reason) => {
    const result = read({kind,reason});
    expect(result).toMatchObject({status:'explained',steps:[expect.any(String),expect.any(String),expect.any(String)]});
    expect(JSON.stringify(result)).not.toMatch(/private/);
    for (const delta of [{run:'different'}, {subject:'other'}, {message:'raw'}, {reason:'unknown'}, {reason:'__proto__'}])
      expect(read({kind,reason,...delta})).toEqual(unknown);
  });
  test('untrusted shapes and empty binding stay unknown without calling getters', () => {
    let hits=0;
    const rec = { ...ref, kind:'payment', get reason(){ hits++; return 'expired'; } };
    for (const item of [null, undefined, Object.create(rec),rec,[rec],new Proxy(rec,{ownKeys(){throw Error('bad');}})])
      expect(readCommerceWhy(ref,item)).toEqual(unknown);
    expect(readCommerceWhy({...ref,run:''},{...ref,run:'',kind:'payment',reason:'expired'})).toEqual(unknown);
    expect(hits).toBe(0);
  });
  test('a recovered service cannot establish payment or screen delivery', () => {
    for(const service of ['payment','order-storage']) for(const retry of ['succeeded','failed','unknown']){
      const result=read({kind:'gateway',reason:'timeout',service,retry});
      expect(result).toMatchObject({status:'explained',recovery:retry});
      expect(JSON.stringify(result)).not.toMatch(/charged|paid|received by|delivered/i);
    }
    for (const bad of [{}, {reason:'connection'}, {reason:'refused'}, {reason:'timeout',retry:'ok'}])
      expect(read({kind:'gateway',service:'payment',retry:'succeeded',...bad})).toEqual(unknown);
  });
  test('refusing the current receipt leaves prior saves open', () => {
    expect(read({kind:'database',reason:'duplicate-receipt'})).toMatchObject({
      steps:['ID already used','Save refused','This attempt blocked'],
    });
  });
  test('only an observed failing business rule explains a refusal', () => {
    const failed={kind:'rule',operator:'gte',actual:1,required:2,passed:false};
    expect(read(failed)).toMatchObject({status:'explained',steps:['Observed 1','Needed at least 2','Rule not met']});
    for(const edit of [{passed:undefined},{operator:'gle'},{actual:2},{actual:3},{actual:NaN},{required:null},{actual:'1'},{passed:true}])
      expect(read({...failed,...edit})).toEqual(unknown);
    expect(read({kind:'rule',actual:0,required:1})).toEqual(unknown);
  });
  test('specific observations never follow merely from a read or missing result', () => {
    expect(read({kind:'stock',available:1,required:2})).toEqual(unknown);
    expect(read({kind:'stock',available:1,required:2,shortfall:true})).toMatchObject({status:'explained'});
    expect(read({kind:'stock',available:2,required:2,shortfall:true})).toEqual(unknown);
    for(const e of [{kind:'unavailable',reason:'off-sale'},{kind:'database',reason:'duplicate-receipt'},
      {kind:'bank',reason:'authorization-failed',later:'unknown'}, {kind:'timeout',ms:100,reason:'headers'}]) {
      expect(read(e)).toMatchObject({status:'explained'});
      expect(read({...e,reason:undefined})).toEqual(unknown);
    }
    expect(read({kind:'timeout',ms:0,reason:'headers'})).toEqual(unknown);
    expect(read({kind:'bank',reason:'authorization-failed',later:'captured'})).toMatchObject({recovery:'succeeded'});
  });
});
