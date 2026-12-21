import test from 'node:test';
import assert from 'node:assert/strict';
import {inventory,oee,capacity,pareto,forecast,parseDemand} from './core.js';
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-8, a+' != '+b);
test('EOQ and reorder point agree with hand calculation',()=>{const r=inventory({demand:10000,orderCost:50,holdingCost:4,leadTime:5,days:250,safetyStock:20});close(r.eoq,500);close(r.reorderPoint,220);close(r.orders,20);close(r.annualRelevantCost,2080);});
test('inventory refuses a zero denominator',()=>assert.throws(()=>inventory({demand:100,orderCost:10,holdingCost:0,leadTime:1,days:20,safetyStock:0})));
test('OEE is A × P × Q',()=>{const r=oee({planned:100,downtime:20,ideal:1,total:70,good:63});close(r.availability,.8);close(r.performance,.875);close(r.quality,.9);close(r.oee,.63);});
test('OEE refuses incompatible ideal cycle time or counts',()=>{assert.throws(()=>oee({planned:100,downtime:20,ideal:1,total:100,good:90}));assert.throws(()=>oee({planned:100,downtime:0,ideal:1,total:50,good:60}));});
test('OEE zero production gives zero',()=>close(oee({planned:100,downtime:100,ideal:1,total:0,good:0}).oee,0));
test('capacity recognizes parallel machines and bottleneck',()=>{const r=capacity({available:60,demand:90,stations:[{name:'A',cycle:60,machines:2},{name:'B',cycle:60,machines:1}]});close(r.takt,40);close(r.lineCapacity,60);assert.deepEqual(r.bottlenecks,['B']);close(r.gap,-30);});
test('capacity validates parallel machines',()=>assert.throws(()=>capacity({available:60,demand:20,stations:[{name:'A',cycle:30,machines:1.5}]})));
test('Pareto combines names, sorts, and includes threshold crossing',()=>{const r=pareto([{name:'A',count:50},{name:'B',count:20},{name:'A',count:10},{name:'C',count:20}]);assert.equal(r.total,100);assert.equal(r.cutoff,2);close(r.details[1].cumulative,.8);});
test('Pareto rejects all zero counts',()=>assert.throws(()=>pareto([{name:'A',count:0}])));
test('forecast uses historical one-step estimates and shared periods',()=>{const r=forecast({values:[10,20,30,40],window:2,alpha:.5});close(r.nextMA,35);close(r.nextES,31.25);close(r.maeMA,15);close(r.maeES,16.25);assert.equal(r.rows[0].ma,null);});
test('forecast validates windows and alpha',()=>{assert.throws(()=>forecast({values:[1,2,3],window:3,alpha:.5}));assert.throws(()=>forecast({values:[1,2,3],window:2,alpha:0}));});

import {safetyStock} from './core.js';
test('safety stock handles fixed lead time and 95% service',()=>{const r=safetyStock({dailyDemand:100,demandSD:20,leadDays:4,leadSD:0,service:95});assert.ok(Math.abs(r.z-1.645)<.001);assert.ok(Math.abs(r.buffer-65.8)<.05);assert.equal(r.roundedReorderPoint,466);});
test('safety stock combines demand and lead time variability',()=>{const r=safetyStock({dailyDemand:100,demandSD:20,leadDays:4,leadSD:1,service:95});close(r.leadDemandSD,Math.sqrt(11600));assert.ok(r.buffer>170);});
test('safety stock supports zero variability and validates service level',()=>{const r=safetyStock({dailyDemand:100,demandSD:0,leadDays:4,leadSD:0,service:95});assert.equal(r.buffer,0);assert.equal(r.roundedReorderPoint,400);assert.throws(()=>safetyStock({dailyDemand:100,demandSD:20,leadDays:4,leadSD:1,service:100}));});

test('forecast parses comma and newline-separated demand including actual zero',()=>{
  assert.deepEqual(parseDemand('100, 0, 120'),[100,0,120]);
  assert.deepEqual(parseDemand(' 100\r\n0\r\n120\n'),[100,0,120]);
  assert.deepEqual(parseDemand('100, \r\n0, 120'),[100,0,120]);
});
test('forecast rejects missing periods instead of shifting the time series',()=>{
  for (const input of ['100,,120,130,140','100, ,120','100\n\n120','100,\n\n120']) {
    assert.throws(()=>parseDemand(input),/Observation 2 is missing/);
  }
  assert.throws(()=>parseDemand(',100,120'),/Observation 1 is missing/);
  assert.throws(()=>parseDemand('100,120,'),/Observation 3 is missing/);
});
test('forecast rejects missing or invalid numeric observations',()=>{
  assert.throws(()=>parseDemand('  '),/Enter demand observations/);
  assert.throws(()=>parseDemand('100,NA,120'),/Observation 2/);
  assert.throws(()=>parseDemand('100,-1,120'),/Observation 2/);
  assert.throws(()=>forecast({values:[100,' ',120],window:1,alpha:.5}),/Observation 2 is required/);
});
test('zero demand stays in its correct period in the forecast',()=>{
  const r=forecast({values:parseDemand('100,0,120,130,140'),window:2,alpha:.3});
  assert.equal(r.rows.length,5);
  assert.equal(r.rows[1].actual,0);
  close(r.rows[2].ma,50);
  close(r.nextMA,135);
});
