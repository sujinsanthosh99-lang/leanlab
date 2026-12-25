// Pure, dependency-free industrial engineering calculations. Units are documented in the UI.
function number(v, label, min = 0, max = Infinity, exclusive = false) {
  if ((typeof v === 'string' && v.trim() === '') || v == null || typeof v === 'boolean') throw new Error(`${label} is required.`);
  const n = Number(v);
  if (!Number.isFinite(n) || n < min || n > max || (exclusive && n === min)) {
    throw new Error(`${label} must be ${exclusive ? 'greater than' : 'at least'} ${min}${Number.isFinite(max) ? ` and at most ${max}` : ''}.`);
  }
  return n;
}
export function inventory({demand, orderCost, holdingCost, leadTime, days, safetyStock}) {
  const D = number(demand, 'Annual demand', 0, Infinity, true);
  const S = number(orderCost, 'Ordering cost', 0, Infinity, true);
  const H = number(holdingCost, 'Annual holding cost per unit', 0, Infinity, true);
  const L = number(leadTime, 'Lead time');
  const N = number(days, 'Working days', 0, 366, true);
  const ss = number(safetyStock, 'Safety stock');
  const eoq = Math.sqrt(2*D*S/H), orders = D/eoq, averageInventory = eoq/2 + ss;
  return {eoq, orders, reorderPoint: D/N*L+ss, cycleDays:N/orders, averageInventory, annualOrderingCost:orders*S, annualHoldingCost:averageInventory*H, annualRelevantCost: orders*S+averageInventory*H};
}
export function oee({planned, downtime, ideal, total, good}) {
  const P=number(planned,'Planned production minutes',0,Infinity,true);
  const D=number(downtime,'Downtime',0,P);
  const I=number(ideal,'Ideal cycle time',0,Infinity,true);
  const T=number(total,'Total output');
  const G=number(good,'Good output',0,T);
  const run=P-D;
  if (!run && T) throw new Error('Output cannot be positive when runtime is zero.');
  if (T*I > run + 1e-9) throw new Error('Performance exceeds 100%. Check ideal cycle time, output, or downtime.');
  const availability=run/P, performance=run?I*T/run:0, quality=T?G/T:0;
  return {availability, performance, quality, oee:availability*performance*quality, run, lostMinutes:P-G*I};
}
export function capacity({available, demand, stations}) {
  const A=number(available,'Net available minutes',0,Infinity,true);
  const D=number(demand,'Demand per shift',0,Infinity,true);
  if (!Array.isArray(stations)||!stations.length) throw new Error('Enter at least one station.');
  const details=stations.map((station,i)=>{const cycle=number(station.cycle,`Station ${i+1} cycle time`,0,Infinity,true); const machines=number(station.machines,`Station ${i+1} parallel machines`,1); if (!Number.isInteger(machines)) throw new Error('Parallel machines must be whole numbers.'); return {name:String(station.name||`Station ${i+1}`),cycle,machines,capacity:A*60*machines/cycle};});
  const lineCapacity=Math.min(...details.map(s=>s.capacity)), takt=A*60/D;
  return {takt,lineCapacity,bottlenecks:details.filter(s=>Math.abs(s.capacity-lineCapacity)<1e-7).map(s=>s.name),gap:lineCapacity-D,details:details.map(s=>({...s,load:D/s.capacity}))};
}
export function pareto(items) {
  if (!Array.isArray(items)||!items.length) throw new Error('Enter at least one cause.');
  const grouped=new Map();
  for(const [i,item] of items.entries()) {const name=String(item.name||'').trim(); if(!name)throw new Error(`Cause ${i+1} needs a name.`); const count=number(item.count,`Count for ${name}`); grouped.set(name,(grouped.get(name)||0)+count);}
  const rows=[...grouped].map(([name,count])=>({name,count})).sort((a,b)=>b.count-a.count);
  const total=rows.reduce((s,r)=>s+r.count,0); if(!total) throw new Error('At least one count must be greater than zero.');
  let cumulative=0; const details=rows.map(r=>{cumulative+=r.count/total;return {...r,share:r.count/total,cumulative};});
  const cutoff=details.findIndex(r=>r.cumulative>=.8-1e-12)+1; return {total,details,cutoff,priority:details.slice(0,cutoff).map(r=>r.name)};
}
// Exact decimal arithmetic preserves ties and threshold comparisons.
const ABC_DIGITS = 6;
const ABC_SCALE = 10n ** BigInt(ABC_DIGITS);
function abcDecimal(value, label) {
  const raw = typeof value === 'string' || typeof value === 'number' ? String(value).trim() : '';
  if (!/^(?:\d{1,12}(?:\.\d{0,6})?|\.\d{1,6})$/.test(raw))
    throw new Error(label + ' must be a non-negative decimal with at most 12 whole and 6 fractional digits.');
  const [whole, frac = ''] = raw.split('.');
  return BigInt(whole || '0') * ABC_SCALE + BigInt(frac.padEnd(ABC_DIGITS, '0'));
}
function exactDecimal(value, digits) {
  const scale = 10n ** BigInt(digits);
  const fraction = (value % scale).toString().padStart(digits, '0').replace(/0+$/, '');
  return (value / scale).toString() + (fraction ? '.' + fraction : '');
}
export function abcClassification({items, aCutoff = 80, bCutoff = 95}) {
  const a = abcDecimal(aCutoff, 'A cutoff'), b = abcDecimal(bCutoff, 'B cutoff');
  if (a <= 0n || a >= b || b >= 100n * ABC_SCALE)
    throw new Error('Cutoffs must satisfy 0 < A < B < 100.');
  if (!Array.isArray(items) || !items.length) throw new Error('Enter at least one SKU.');
  const seen = new Set();
  const rows = items.map((item, i) => {
    const name = typeof item.name === 'string' ? item.name.trim() : '';
    if (!name) throw new Error('SKU ' + (i + 1) + ' needs a name.');
    if (seen.has(name)) throw new Error('Duplicate SKU: ' + name + '. Combine its data first.');
    seen.add(name);
    const usage = abcDecimal(item.usage, 'Annual usage for ' + name);
    const unitCost = abcDecimal(item.unitCost, 'Unit cost for ' + name);
    return {name, usage, unitCost, value: usage * unitCost};
  }).sort((x, y) => x.value > y.value ? -1 : x.value < y.value ? 1 : x.name < y.name ? -1 : x.name > y.name ? 1 : 0);
  const total = rows.reduce((sum, row) => sum + row.value, 0n);
  if (total === 0n) throw new Error('Total annual usage value must be greater than zero.');
  const ratio = value => Number(value) / Number(total);
  const money = value => exactDecimal(value, 2 * ABC_DIGITS);
  const classes = Object.fromEntries(['A', 'B', 'C'].map(c => [c, {count: 0, value: 0n}]));
  let cumulative = 0n, groupStart = 0n, previousValue = null, classification;
  const details = rows.map(row => {
    if (row.value !== previousValue) {
      groupStart = cumulative;
      const position = groupStart * 100n * ABC_SCALE;
      classification = position < total * a ? 'A' : position < total * b ? 'B' : 'C';
      previousValue = row.value;
    }
    cumulative += row.value;
    classes[classification].count++;
    classes[classification].value += row.value;
    return {name: row.name, usage: exactDecimal(row.usage, ABC_DIGITS), unitCost: exactDecimal(row.unitCost, ABC_DIGITS),
      annualValue: money(row.value), share: ratio(row.value), cumulative: ratio(cumulative),
      groupStart: ratio(groupStart), classification};
  });
  const summary = Object.entries(classes).map(([classification, row]) => ({
    classification, count: row.count, value: money(row.value), share: ratio(row.value)
  }));
  return {totalValue: money(total), details, summary, aCutoff: Number(a) / Number(ABC_SCALE), bCutoff: Number(b) / Number(ABC_SCALE)};
}
// Demand observations must represent equally spaced periods; never silently skip blanks.
export function parseDemand(text) {
  if (typeof text !== 'string' || !text.trim()) throw new Error('Enter demand observations.');
  // Treat a comma followed by a line break as a wrapped list, not an extra period.
  return text.trim().split(/,[ \t]*\r?\n|,|\r?\n/).map((token,i)=>{
    if (!token.trim()) throw new Error(`Observation ${i+1} is missing. Enter 0 only if actual demand was zero.`);
    return number(token.trim(),`Observation ${i+1}`);
  });
}
export function forecast({values,window,alpha}) {
  if (!Array.isArray(values)||values.length<3) throw new Error('Enter at least three demand observations.');
  const y=values.map((v,i)=>number(v,`Observation ${i+1}`));
  const w=number(window,'Moving average window',1,y.length-1);
  if(!Number.isInteger(w))throw new Error('Window must be a whole number.');
  const a=number(alpha,'Smoothing alpha',0,1,true);
  const ma=[],es=[null]; let smoothed=y[0];
  for(let i=0;i<y.length;i++){ma.push(i<w?null:y.slice(i-w,i).reduce((s,v)=>s+v,0)/w);if(i){es.push(smoothed);smoothed=a*y[i]+(1-a)*smoothed;}}
  const nextMA=y.slice(-w).reduce((s,v)=>s+v,0)/w;
  const mae=arr=>arr.slice(w).reduce((s,v,i)=>s+Math.abs(v-y[i+w]),0)/(y.length-w);
  return {nextMA,nextES:smoothed,maeMA:mae(ma),maeES:mae(es),rows:y.map((actual,i)=>({period:i+1,actual,ma:ma[i],es:es[i]}))};
}

// Approximation to the inverse standard-normal CDF (Abramowitz-Stegun 26.2.23).
// Accurate to ~0.00045 for moderate tail probabilities.
function normalQuantile(p) {
  if (p===0.5) return 0;
  const tail=Math.min(p,1-p), t=Math.sqrt(-2*Math.log(tail));
  const z=t-(2.515517+0.802853*t+0.010328*t*t)/(1+1.432788*t+0.189269*t*t+0.001308*t*t*t);
  return p<0.5?-z:z;
}
export function safetyStock({dailyDemand,demandSD,leadDays,leadSD,service}) {
  const d=number(dailyDemand,'Average daily demand',0);
  const s=number(demandSD,'Daily demand standard deviation',0);
  const L=number(leadDays,'Average lead time',0,Infinity,true);
  const q=number(leadSD,'Lead time standard deviation',0);
  const p=number(service,'Target cycle service level',50,99.9)/100;
  const z=normalQuantile(p);
  const leadDemand=d*L, leadDemandSD=Math.sqrt(L*s*s+d*d*q*q);
  const buffer=z*leadDemandSD;
  return {z,leadDemand,leadDemandSD,buffer,reorderPoint:leadDemand+buffer,roundedBuffer:Math.ceil(buffer),roundedReorderPoint:Math.ceil(leadDemand+buffer)};
}

// Parse comma-separated UTF-8 data, including quoted fields and Excel's UTF-8 BOM.
export function parseCsv(text) {
  if (typeof text !== 'string' || !text.trim()) throw new Error('Enter CSV data.');
  const source = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const rows = [];
  let row = [], field = '', state = 'plain';
  const endField = () => { row.push(field.trim()); field = ''; state = 'plain'; };
  const endRow = () => { endField(); rows.push(row); row = []; };
  for (let i = 0; i < source.length; i++) {
    const c = source[i];
    if (state === 'quoted') {
      if (c === '"' && source[i+1] === '"') { field += '"'; i++; }
      else if (c === '"') state = 'closed';
      else field += c;
    } else if (c === ',') endField();
    else if (c === '\n') endRow();
    else if (state === 'closed') {
      if (c !== ' ' && c !== '\t') throw new Error('Unexpected character after closing CSV quote.');
    } else if (c === '"') {
      if (field.trim()) throw new Error('Unexpected quote in CSV field.');
      field = ''; state = 'quoted';
    } else field += c;
  }
  if (state === 'quoted') throw new Error('Unclosed quoted CSV field.');
  if (field !== '' || row.length || state === 'closed' || !source.endsWith('\n')) endRow();
  return rows;
}
export function csvRows(text, columns) {
  return parseCsv(text).filter(row => !(row.length === 1 && row[0] === '')).map((row,i) => {
    if (row.length !== columns || row.some(value => value === ''))
      throw new Error('Row ' + (i+1) + ' must contain ' + columns + ' non-empty CSV values.');
    return row;
  });
}
export function prepareCsvImport(text, headers, numericColumns) {
  const rows = parseCsv(text);
  if (rows[0].length === headers.length && rows[0].every((value,i) => value.toLowerCase() === headers[i].toLowerCase())) rows.shift();
  if (!rows.length) throw new Error('CSV contains no data rows.');
  if (rows.length > 1000) throw new Error('Import at most 1,000 rows at a time.');
  for (const [i,row] of rows.entries()) {
    if (row.length !== headers.length || row.some(value=>value === ''))
      throw new Error('CSV data row ' + (i+1) + ' must contain ' + headers.length + ' non-empty values.');
    for (const col of numericColumns) number(row[col], 'CSV data row ' + (i+1) + ', ' + headers[col], -Infinity);
  }
  // Serialize only where quoting is necessary, preserving names containing commas or quotes.
  const quote = value => /[",\n]/.test(value) ? '"' + value.replaceAll('"','""') + '"' : value;
  return rows.map(row => row.map(quote).join(', ')).join('\n');
}

export function parseMeasurements(text) {
  if (typeof text !== 'string' || !text.trim()) throw new Error('Enter measurements.');
  return text.trim().split(/,[ \t]*\r?\n|,|\r?\n/).map((token,i) => {
    if (!token.trim()) throw new Error('Measurement ' + (i+1) + ' is missing.');
    return number(token.trim(), 'Measurement ' + (i+1), -1e12, 1e12);
  });
}
// I-MR chart: successive individual observations; d2=1.128 and D4=3.267 for ranges of two.
export function processControl({values, lsl='', usl=''}) {
  if (!Array.isArray(values) || values.length < 3 || values.length > 1000)
    throw new Error('Enter 3 to 1,000 consecutive measurements.');
  const y = values.map((v,i)=>number(v,'Measurement '+(i+1),-1e12,1e12));
  const mean = y.reduce((s,v)=>s+v,0)/y.length;
  const ranges = y.slice(1).map((v,i)=>Math.abs(v-y[i]));
  const mrMean = ranges.reduce((s,v)=>s+v,0)/ranges.length;
  const sigma = mrMean/1.128;
  const iLimits = {lower:mean-3*sigma, center:mean, upper:mean+3*sigma};
  const mrLimits = {lower:0, center:mrMean, upper:3.267*mrMean};
  const rows = y.map((value,i)=>{
    const mr=i ? ranges[i-1] : null;
    return {index:i+1,value,mr,individualSignal:mrMean>0&&(value<iLimits.lower||value>iLimits.upper),
      rangeSignal:mr!==null&&mr>mrLimits.upper};
  });
  const individualSignals=rows.filter(r=>r.individualSignal).length;
  const rangeSignals=rows.filter(r=>r.rangeSignal).length;
  const absent = v => v == null || typeof v === 'string' && v.trim() === '';
  let capability=null, specifications=null;
  if (!absent(lsl) || !absent(usl)) {
    if (absent(lsl) || absent(usl)) throw new Error('Enter both specification limits, or leave both blank.');
    const low=number(lsl,'Lower specification',-1e12,1e12), high=number(usl,'Upper specification',-1e12,1e12);
    if (!(low<high)) throw new Error('Lower specification must be below upper specification.');
    specifications={lower:low,upper:high,outside:y.filter(v=>v<low||v>high).length};
    if (sigma>0) {
      const cp=(high-low)/(6*sigma), cpk=Math.min(high-mean,mean-low)/(3*sigma);
      if (!Number.isFinite(cp)||!Number.isFinite(cpk)) throw new Error('Capability cannot be calculated at this numerical precision.');
      capability={cp,cpk};
    }
  }
  return {mean,mrMean,sigma,iLimits,mrLimits,rows,individualSignals,rangeSignals,specifications,capability};
}
