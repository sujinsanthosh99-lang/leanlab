import test from 'node:test';
import assert from 'node:assert/strict';
import {inventory,oee,capacity,pareto,forecast,parseDemand,abcClassification,parseCsv,csvRows,prepareCsvImport,parseMeasurements,processControl} from './core.js';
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

const abcExample = [
  {name:'Carton',usage:'2600',unitCost:'3'},
  {name:'Tape',usage:'400',unitCost:'2'},
  {name:'Pad',usage:'1600',unitCost:'0.50'},
  {name:'Bag',usage:'2000',unitCost:'0.20'},
  {name:'Label',usage:'2000',unitCost:'0.10'}
];
function* permutations(items) {
  if (!items.length) { yield []; return; }
  for (let i=0; i<items.length; i++)
    for (const rest of permutations(items.filter((_,j)=>j!==i)))
      yield [items[i],...rest];
}
test('ABC issue #1 dataset yields identical classifications and details in all 120 permutations',()=>{
  const expected=abcClassification({items:abcExample});
  assert.equal(expected.totalValue,'10000');
  assert.deepEqual(expected.details.map(r=>[r.name,r.annualValue,r.classification,r.groupStart]),[
    ['Carton','7800','A',0],['Pad','800','A',.78],['Tape','800','A',.78],
    ['Bag','400','B',.94],['Label','200','C',.98]
  ]);
  assert.deepEqual(expected.summary,[
    {classification:'A',count:3,value:'9400',share:.94},
    {classification:'B',count:1,value:'400',share:.04},
    {classification:'C',count:1,value:'200',share:.02}
  ]);
  let count=0;
  for (const items of permutations(abcExample)) {
    assert.deepEqual(abcClassification({items}),expected);
    count++;
  }
  assert.equal(count,120);
});
const abcRows=values=>values.map((usage,i)=>({name:'SKU '+i,usage,unitCost:1}));
test('ABC uses exact cutoff boundaries and configurable classes',()=>{
  const r=abcClassification({items:abcRows([80,15,5])});
  assert.deepEqual(r.details.map(x=>x.classification),['A','B','C']);
  const custom=abcClassification({items:abcRows([50,30,20]),aCutoff:50,bCutoff:80});
  assert.deepEqual(custom.details.map(x=>x.classification),['A','B','C']);
});
test('ABC preserves decimal ties without floating point comparison',()=>{
  const r=abcClassification({items:[{name:'x',usage:3,unitCost:.1},{name:'y',usage:1,unitCost:.3}],aCutoff:50,bCutoff:90});
  assert.equal(r.totalValue,'0.6');
  assert.deepEqual(r.details.map(x=>[x.annualValue,x.classification,x.groupStart]),[['0.3','A',0],['0.3','A',0]]);
});
test('ABC all-equal and singleton datasets stay in A; zero-value SKUs stay in C',()=>{
  assert.deepEqual(abcClassification({items:abcRows([1,1,1])}).details.map(x=>x.classification),['A','A','A']);
  assert.deepEqual(abcClassification({items:abcRows([1,0,0])}).details.map(x=>x.classification),['A','C','C']);
  assert.deepEqual(abcClassification({items:abcRows([7])}).details.map(x=>x.classification),['A']);
});
test('ABC retains exact values at supported decimal precision',()=>{
  const r=abcClassification({items:[{name:'x',usage:'999999999999.999999',unitCost:'0.000001'}]});
  assert.equal(r.totalValue,'999999.999999999999');
  assert.equal(r.details[0].share,1);
});
test('ABC rejects missing, invalid, duplicate or zero-total SKU data',()=>{
  assert.throws(()=>abcClassification({items:[]}),/at least one/);
  assert.throws(()=>abcClassification({items:abcRows([0,0])}),/greater than zero/);
  assert.throws(()=>abcClassification({items:[abcExample[0],abcExample[0]]}),/Duplicate SKU/);
  assert.throws(()=>abcClassification({items:[{...abcExample[0],name:' '}]}),/needs a name/);
  for (const usage of ['',-1,NaN,Infinity,null,true,'1e3','1.0000001','1000000000000']) {
    assert.throws(()=>abcClassification({items:[{...abcExample[0],usage}]}),/non-negative decimal/);
  }
  assert.throws(()=>abcClassification({items:[{...abcExample[0],unitCost:-1}]}),/non-negative decimal/);
});
test('ABC rejects invalid or reversed cutoffs',()=>{
  for (const [aCutoff,bCutoff] of [[0,95],[80,80],[95,80],[80,100],['',95],[80,-1]]) {
    assert.throws(()=>abcClassification({items:abcExample,aCutoff,bCutoff}),/cutoff/i);
  }
});

test('CSV parses Excel UTF-8 BOM, CRLF, quoted commas and escaped quotes',()=>{
  assert.deepEqual(parseCsv('\uFEFFSKU,Annual usage,Unit cost\r\n"Box, large",12,2.5\r\n"12"" tape",3,4\r\n'),[
    ['SKU','Annual usage','Unit cost'],['Box, large','12','2.5'],['12" tape','3','4']
  ]);
  assert.deepEqual(parseCsv('"line 1\nline 2",5'),[['line 1\nline 2','5']]);
});
test('CSV imports header or headerless data without changing ordering or precision',()=>{
  const headers=['SKU','Annual usage','Unit cost'];
  const input='"Box, large",12,0.100000\n"12"" tape",3,4';
  for(const text of [input,'sku,ANNUAL USAGE,unit cost\n'+input]){
    const normalized=prepareCsvImport(text,headers,[1,2]);
    assert.deepEqual(csvRows(normalized,3),[['Box, large','12','0.100000'],['12" tape','3','4']]);
    assert.equal(abcClassification({items:csvRows(normalized,3).map(([name,usage,unitCost])=>({name,usage,unitCost}))}).totalValue,'13.2');
  }
});
test('CSV import preserves zero demand and rejects omissions or schema mismatch',()=>{
  assert.deepEqual(parseDemand(prepareCsvImport('\uFEFFDemand\r\n10\r\n0\r\n5\r\n',['Demand'],[0])),[10,0,5]);
  for(const input of ['Demand\n10\n\n5','Demand\n10,20','Demand\n','Wrong\n1','Demand\nNaN','Demand\n""\n1']) {
    assert.throws(()=>prepareCsvImport(input,['Demand'],[0]));
  }
  assert.throws(()=>prepareCsvImport(Array(1001).fill('2').join('\n'),['Demand'],[0]),/1,000/);
});
test('CSV detects broken quoting rather than silently changing observations',()=>{
  for(const input of ['"SKU,12,3','"SKU"x,12,3','S"KU,12,3'])assert.throws(()=>parseCsv(input),/quote/i);
  assert.throws(()=>csvRows('x,,1',3),/non-empty/);
});
test('SPC matches a hand-checked I-MR reference dataset',()=>{
  const result=processControl({values:[49.6,47.6,49.9,51.3,47.8,51.2,52.6,52.4,53.6,52.1]});
  close(result.mean,50.81);close(result.mrMean,16.9/9);
  close(result.iLimits.upper,50.81+3*(16.9/9)/1.128);
  close(result.iLimits.lower,50.81-3*(16.9/9)/1.128);
  close(result.mrLimits.upper,3.267*16.9/9);
  assert.equal(result.rows[0].mr,null);close(result.rows[1].mr,2);
  assert.equal(result.individualSignals,0);assert.equal(result.rangeSignals,0);
  assert.equal(result.capability,null);
});
test('SPC capability uses within-process variation and preserves negative Cpk',()=>{
  const r=processControl({values:[1,2,3,4,5],lsl:0,usl:6});
  close(r.sigma,1/1.128);close(r.capability.cp,1.128);close(r.capability.cpk,1.128);
  const off=processControl({values:[1,2,3,4,5],lsl:6,usl:10});
  assert.ok(off.capability.cpk<0);assert.equal(off.specifications.outside,5);
});
test('SPC flags an exceptional individual and moving range',()=>{
  const r=processControl({values:[...Array(20).fill(10),20,...Array(20).fill(10)]});
  assert.equal(r.individualSignals,1);assert.equal(r.rangeSignals,2);
  assert.equal(r.rows[20].individualSignal,true);assert.equal(r.rows[21].rangeSignal,true);
});
test('SPC constant data has undefined capability and no spurious signals',()=>{
  const r=processControl({values:[0.1,0.1,0.1],lsl:0,usl:1});
  assert.equal(r.sigma,0);assert.equal(r.capability,null);
  assert.equal(r.individualSignals,0);assert.equal(r.rangeSignals,0);
});
test('SPC rejects missing values and invalid limits, supports negative measurements',()=>{
  assert.deepEqual(parseMeasurements('-2, 0, 3\n4'),[-2,0,3,4]);
  for(const s of ['1,,3','1\n\n3','1,Infinity,3',''])assert.throws(()=>parseMeasurements(s));
  assert.throws(()=>processControl({values:[1,2]}),/3 to 1,000/);
  assert.throws(()=>processControl({values:[1,2,3],lsl:3,usl:2}),/below/);
  assert.throws(()=>processControl({values:[1,2,3],lsl:0}),/both/);
});
