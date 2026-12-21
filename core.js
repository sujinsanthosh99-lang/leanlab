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
