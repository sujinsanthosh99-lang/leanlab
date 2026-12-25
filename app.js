import {inventory, oee, capacity, pareto, forecast, safetyStock, parseDemand, abcClassification, csvRows, prepareCsvImport, parseMeasurements, processControl} from './core.js?v=0.4.0';
const fmt=(n,d=1)=>Number.isFinite(n)?new Intl.NumberFormat('en',{maximumFractionDigits:d}).format(n):'—';
const pct=n=>fmt(n*100,1)+'%';
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const inp=(key,label,unit,value,step='any')=>({key,label,unit,value,step});
const area=(key,label,unit,value)=>({key,label,unit,value,area:true});
const parseRows=csvRows;
const csvConfigs={
  abc:{field:'items',headers:['SKU','Annual usage','Unit cost'],numeric:[1,2]},
  capacity:{field:'stations',headers:['Station','Seconds per unit','Parallel machines'],numeric:[1,2]},
  pareto:{field:'causes',headers:['Cause','Count'],numeric:[1]},
  forecast:{field:'values',headers:['Demand'],numeric:[0]},
  spc:{field:'values',headers:['Measurement'],numeric:[0]}
};
const downloadCsv=(rows,name)=>{
  const quote=v=>{let s=String(v??'');if(typeof v==='string'&&/^[\s]*[=+\-@\t\r]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"';};
  const csv=rows.map(row=>row.map(quote).join(',')).join('\r\n');
  const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
};
const metrics=(items)=>'<div class="metrics">'+items.map(([label,val,unit],i)=>'<div class="metric '+(i===0?'hero':'')+'"><div class="metric-label">'+esc(label)+'</div><strong>'+esc(val)+'</strong><small>'+esc(unit)+'</small></div>').join('')+'</div>';
const bars=(title,rows,max=1)=>'<div class="visual"><h3>'+esc(title)+'</h3>'+rows.map(r=>'<div class="bar-row"><span>'+esc(r[0])+'</span><div class="bar-track" aria-hidden="true"><div class="bar '+(r[3]?'warn':'')+'" style="width:'+Math.max(0,Math.min(100,r[1]/max*100))+'%"></div></div><span class="bar-value">'+esc(r[2])+'</span></div>').join('')+'</div>';
const insight=t=>'<div class="insight">'+esc(t)+'</div>';
const table=(headers,rows,label)=>'<div class="table-wrap"'+(label?' role="region" aria-label="'+esc(label)+'" tabindex="0"':'')+'><table><thead><tr>'+headers.map(h=>'<th scope="col">'+esc(h)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(c=>'<td>'+esc(c)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
const precision=n=>Number.isFinite(n)?Number(n.toPrecision(6)).toString():'—';
function controlChart(title,points,limits){
  const lo=Math.min(limits.lower,...points.map(p=>p.value)),hi=Math.max(limits.upper,...points.map(p=>p.value));
  const span=hi-lo;
  const y=value=>span?18+((hi-value)/span)*172:104;
  const x=i=>28+i/Math.max(1,points.length-1)*390;
  const limitLines=['lower','center','upper'].map(key=>'<line x1="28" x2="418" y1="'+y(limits[key])+'" y2="'+y(limits[key])+'" class="'+(key==='center'?'control-center':'control-limit')+'"/>').join('');
  const pointList=points.map((p,i)=>x(i)+','+y(p.value)).join(' ');
  return '<div class="visual"><h3>'+esc(title)+'</h3><div class="control-key"><span>LCL: '+esc(precision(limits.lower))+'</span><span>CL: '+esc(precision(limits.center))+'</span><span>UCL: '+esc(precision(limits.upper))+'</span></div><svg class="control-chart" viewBox="0 0 446 220" role="img" aria-label="'+esc(title+'; points in observation order, with control limits and flagged points. Exact values are in the table.')+'"><rect x="28" y="18" width="390" height="172" fill="#f4f8f6"/>'+limitLines+'<polyline fill="none" stroke="#167d65" stroke-width="1.5" points="'+pointList+'"/>'+points.map((p,i)=>'<circle cx="'+x(i)+'" cy="'+y(p.value)+'" r="'+(p.flag?4.5:points.length>100?1.3:3)+'" fill="'+(p.flag?'#a1341d':'#167d65')+'"><title>'+esc('Observation '+p.index+': '+precision(p.value)+(p.flag?' (signal)':''))+'</title></circle>').join('')+'<text x="28" y="210" font-size="11" fill="#60736f">'+points[0].index+'</text><text x="418" y="210" text-anchor="end" font-size="11" fill="#60736f">'+points.at(-1).index+'</text></svg><div class="control-key"><span>Observation order →</span><span>Red points: outside control limits</span></div></div>';
}
const configs={
 inventory:{
   icon:'▦', name:'Inventory planning', category:'Inventory & supply chain', title:'Plan your inventory', description:'Find the economic order quantity, reorder point and annual inventory cost.', fields:[
    inp('demand','Annual demand','units / year',12000),inp('orderCost','Ordering cost','currency / order',50),inp('holdingCost','Holding cost','currency / unit / year',2.5),inp('leadTime','Lead time','working days',8),inp('days','Working days','days / year',250,1),inp('safetyStock','Safety stock','units',100)
   ], run:inventory,
   render:r=>metrics([['Economic order quantity',fmt(r.eoq,1),'units / order'],['Reorder point',fmt(r.reorderPoint,1),'units'],['Orders per year',fmt(r.orders),'orders'],['Order cycle',fmt(r.cycleDays),'working days'],['Average inventory',fmt(r.averageInventory),'units'],['Annual relevant cost',fmt(r.annualRelevantCost,2),'currency units']])+bars('Annual inventory cost breakdown',[['Ordering',r.annualOrderingCost,fmt(r.annualOrderingCost,2)],['Holding',r.annualHoldingCost,fmt(r.annualHoldingCost,2)]],Math.max(r.annualOrderingCost,r.annualHoldingCost))+insight('Place a new order when inventory position reaches '+fmt(r.reorderPoint)+' units. EOQ is a continuous estimate; round to feasible order quantities in practice.'),
   export:r=>[['Metric','Value'],...Object.entries(r)], method:'EOQ = √(2DS/H), where D is annual demand, S is ordering cost and H is annual holding cost per unit. Reorder point = (annual demand / working days) × lead time + safety stock. Assumes steady demand, fixed lead time, replenishment all at once, no quantity discounts and no shortages. Holding costs include your entered safety stock; purchase costs are excluded.'
 },
 safety:{
   icon:'⊕',name:'Safety stock',category:'Inventory & supply chain',title:'Protect against uncertainty',description:'Estimate the buffer stock and reorder point needed for a target cycle service level.',fields:[
    inp('dailyDemand','Average daily demand','units / day',100),inp('demandSD','Demand standard deviation','units / day',20),inp('leadDays','Average lead time','days',4),inp('leadSD','Lead time standard deviation','days',1),inp('service','Target cycle service level','50–99.9%',95,0.1)
   ],run:safetyStock,render:r=>metrics([['Recommended safety stock',fmt(r.roundedBuffer,0),'units (rounded up)'],['Reorder point',fmt(r.roundedReorderPoint,0),'units (rounded up)'],['Expected lead-time demand',fmt(r.leadDemand),'units'],['Lead-time demand deviation',fmt(r.leadDemandSD),'units'],['Service factor (z)',fmt(r.z,3),'standard deviations']])+bars('Reorder point components',[['Expected demand',r.leadDemand,fmt(r.leadDemand)],['Safety stock',r.buffer,fmt(r.buffer)]],Math.max(1,r.leadDemand,r.buffer))+insight('The target is a cycle service probability, not a guaranteed fill rate. Use historical daily demand and lead-time variability measured in consistent time units.'),export:r=>[['Metric','Value'],...Object.entries(r)],method:'Under independent, identically distributed daily demand and lead-time independence, lead-time demand variability is approximated by √(Lσd² + d²σL²). Safety stock = z × variability; reorder point = expected lead-time demand + safety stock. The service factor is an approximate inverse normal quantile. Assumes a continuous-review policy and normally approximated lead-time demand; intermittent demand, non-independent supply delays, and extreme tails need more appropriate models.'
 },
 abc:{
   icon:'▤',name:'ABC classification',category:'Inventory & supply chain',title:'Classify inventory by annual usage value',description:'Prioritize SKUs by annual usage × unit cost while keeping equal-value items together.',fields:[
    area('items','SKU data','One unique SKU per line: name, annual usage, unit cost','Carton, 2600, 3\nTape, 400, 2\nPad, 1600, 0.50\nBag, 2000, 0.20\nLabel, 2000, 0.10'),
    inp('aCutoff','A cutoff','cumulative value %',80),inp('bCutoff','B cutoff','cumulative value %',95)
   ],run:v=>abcClassification({items:parseRows(v.items,3).map(([name,usage,unitCost])=>({name,usage,unitCost})),aCutoff:v.aCutoff,bCutoff:v.bCutoff}),
   render:r=>{
     const percent=n=>fmt(n*100,2)+'%';
     return metrics([['Total annual value',r.totalValue,'currency units / year'],...r.summary.map(c=>['Class '+c.classification,percent(c.share),c.count+' SKU'+(c.count===1?'':'s')+' · '+c.value+' value'])])
       +bars('Annual value by class',r.summary.map(c=>['Class '+c.classification,c.share,percent(c.share)]))
       +table(['SKU','Annual usage','Unit cost','Annual value','Share','Cumulative','Group start','Class'],r.details.map(s=>[s.name,s.usage,s.unitCost,s.annualValue,percent(s.share),percent(s.cumulative),percent(s.groupStart),s.classification]),'ABC classification results')
       +insight('Items with the same annual value remain in the same class. Each tied group is classified by the cumulative value before it starts; actual class shares may exceed the selected cutoffs.');
   },export:r=>[['SKU','Annual usage','Unit cost','Annual value','Share (%)','Cumulative (%)','Group start (%)','Class','A cutoff (%)','B cutoff (%)'],...r.details.map(s=>[s.name,s.usage,s.unitCost,s.annualValue,s.share*100,s.cumulative*100,s.groupStart*100,s.classification,r.aCutoff,r.bCutoff])],
   method:'Annual usage value = annual usage × unit cost, in a common currency. Sort by descending exact value, then by SKU name for ties. Classify an entire equal-value group using its cumulative value percentage before the group begins: A below the A cutoff, B from A up to (but excluding) B cutoff, C otherwise. A group crossing a cutoff is not split, so actual shares can exceed cutoffs. Cutoffs must satisfy 0 < A < B < 100. Enter unique case-sensitive SKU names and non-negative plain decimal usage and costs (up to 12 whole and 6 fractional digits); total value must be positive. Quote SKU names containing commas or quotes; do not use thousands separators. ABC reflects financial usage, not criticality, stockout risk or lead time.'
 },
 oee:{
   icon:'◉',name:'OEE calculator',category:'Manufacturing performance',title:'Measure equipment effectiveness',description:'Break down overall equipment effectiveness into availability, performance and quality.',fields:[
    inp('planned','Planned production','minutes',480),inp('downtime','Downtime','minutes',45),inp('ideal','Ideal cycle time','minutes / unit',0.8),inp('total','Total produced','units',500,1),inp('good','Good produced','units',482,1)
   ],run:oee,render:r=>metrics([['Overall equipment effectiveness',pct(r.oee),'availability × performance × quality'],['Availability',pct(r.availability),'runtime ÷ planned time'],['Performance',pct(r.performance),'ideal output time ÷ runtime'],['Quality',pct(r.quality),'good units ÷ total units'],['Runtime',fmt(r.run),'minutes']])+bars('OEE components',[['Availability',r.availability,pct(r.availability)],['Performance',r.performance,pct(r.performance)],['Quality',r.quality,pct(r.quality)]])+insight('Equivalent fully productive time lost: '+fmt(r.lostMinutes)+' minutes. Investigate the lowest component first; a low percentage alone does not establish a root cause.'),export:r=>[['Metric','Value'],...Object.entries(r)],method:'Availability = runtime / planned production time. Performance = ideal cycle time × total units / runtime. Quality = good units / total units. OEE is their product. Define planned production time consistently and use an ideal cycle time measured in minutes per unit. Zero runtime or output produces zero OEE; unavailable component ratios are conventionally displayed as zero.'
 },
 capacity:{
   icon:'⇆',name:'Line capacity',category:'Production planning',title:'Find your bottleneck',description:'Compare station capacities, takt time and shift demand for a serial production line.',fields:[
    inp('available','Net available time','minutes / shift',420),inp('demand','Required demand','units / shift',350),area('stations','Production stations','One station per line: name, seconds per unit, parallel machines','Cutting, 60, 1\nAssembly, 95, 1\nInspection, 40, 1\nPacking, 55, 1')
   ],run:v=>capacity({...v,stations:parseRows(v.stations,3).map(([name,cycle,machines])=>({name,cycle,machines}))}),render:r=>metrics([['Theoretical line capacity',fmt(r.lineCapacity,1),'units / shift'],['Takt time',fmt(r.takt),'seconds / unit'],['Capacity gap',fmt(r.gap),'units / shift (capacity − demand)'],['Bottleneck',r.bottlenecks.join(', '),'lowest-capacity station']])+bars('Station demand load',r.details.map(s=>[s.name,s.load,pct(s.load),s.load>1]),Math.max(1,...r.details.map(s=>s.load)))+table(['Station','Capacity / shift','Demand load'],r.details.map(s=>[s.name,fmt(s.capacity),pct(s.load)]))+insight(r.gap<0?'Theoretical throughput is below demand. Review the bottleneck before adding capacity elsewhere.':'Theoretical throughput meets demand. Allow for downtime, variability and yield before committing to a target.'),export:r=>[['Station','Cycle seconds','Parallel machines','Capacity per shift','Demand load'],...r.details.map(s=>[s.name,s.cycle,s.machines,s.capacity,s.load])],method:'Takt = net available seconds / demand. Station capacity = net available seconds × identical parallel machines / cycle seconds. The line capacity is the minimum station capacity. Demand load = demand / station capacity. Assumes steady-state serial flow, no setup, starvation, blocking or yield losses; capacity is theoretical, not a guaranteed schedule.'
 },
 pareto:{
   icon:'▥',name:'Pareto analysis',category:'Quality & continuous improvement',title:'Prioritize recurring problems',description:'Rank causes or defect categories by frequency and identify the group accounting for 80% of occurrences.',fields:[area('causes','Cause data','One cause per line: name, count','Surface defects, 42\nDimensional errors, 26\nIncomplete weld, 16\nPackaging, 9\nOther, 7')],run:v=>pareto(parseRows(v.causes,2).map(([name,count])=>({name,count}))),render:r=>metrics([['Priority categories',fmt(r.cutoff,0),'to reach at least 80% of observations'],['Total observations',fmt(r.total),'occurrences'],['Largest contributor',r.details[0].name,pct(r.details[0].share)+' of occurrences']])+bars('Frequency by cause',r.details.map((s,i)=>[s.name,s.share,pct(s.share),i>=r.cutoff]),Math.max(...r.details.map(s=>s.share)))+table(['Cause','Count','Share','Cumulative'],r.details.map(s=>[s.name,fmt(s.count),pct(s.share),pct(s.cumulative)]))+insight('Start by investigating: '+r.priority.join(', ')+'. The 80% threshold is a prioritization guide, not evidence of root causes.'),export:r=>[['Cause','Count','Share','Cumulative'],...r.details.map(s=>[s.name,s.count,s.share,s.cumulative])],method:'Causes are sorted by descending count. Each share is its count divided by the total. Cumulative share is the running sum. Identical cause names are combined. The priority set includes the smallest number of categories with cumulative share of at least 80%.'
 },
 spc:{
   icon:'∿',name:'SPC & capability',category:'Quality & continuous improvement',title:'Monitor process variation',description:'Build individuals and moving-range (I-MR) control charts from consecutive measurements and estimate Cp and Cpk when specification limits are available.',
   fields:[area('values','Measurements','3–1,000 consecutive measurements in the same unit; comma or newline-separated','10.02, 10.08, 9.96, 10.01, 10.12, 9.98, 10.04, 9.94, 10.09, 10.03, 9.97, 10.01, 10.07, 10.05, 9.95, 10.02, 10.09, 9.98, 10.03, 10.01'),
    {...inp('lsl','Lower specification (LSL)','optional; same unit',9.6),optional:true},{...inp('usl','Upper specification (USL)','optional; same unit',10.4),optional:true}],
   run:v=>processControl({...v,values:parseMeasurements(v.values)}),
   render:r=>metrics([['Control-limit signals',String(r.individualSignals+r.rangeSignals),'I chart: '+r.individualSignals+' · MR chart: '+r.rangeSignals+' (signals, not unique points)'],['Process mean',precision(r.mean),'measurement units'],['Estimated within-process σ',precision(r.sigma),'MR̄ ÷ 1.128'],['Cp',r.capability?fmt(r.capability.cp,3):'—','potential capability estimate'],['Cpk',r.capability?fmt(r.capability.cpk,3):'—','centering-adjusted estimate'],['Outside specification',r.specifications?String(r.specifications.outside):'—','observations']])
     +controlChart('Individuals chart',r.rows.map(p=>({index:p.index,value:p.value,flag:p.individualSignal})),r.iLimits)
     +controlChart('Moving-range chart',r.rows.slice(1).map(p=>({index:p.index,value:p.mr,flag:p.rangeSignal})),r.mrLimits)
     +table(['Observation','Value','Moving range','I signal','MR signal'],r.rows.map(p=>[p.index,precision(p.value),p.mr===null?'—':precision(p.mr),p.individualSignal?'Outside':'—',p.rangeSignal?'Outside':'—']),'Control chart data')
     +insight(!r.sigma?'No moving-range variation was observed; capability indices are undefined. Check measurement resolution and collect representative data.':r.individualSignals+r.rangeSignals?'Points outside the calculated limits suggest possible special causes. Investigate them before interpreting capability or adopting these limits.':'No points exceeded these limits. This single rule does not establish statistical control; check trends, dependence and measurement quality before interpreting capability.'),
   export:r=>[['Observation','Value','Moving range','I signal','MR signal','I LCL','I CL','I UCL','MR LCL','MR CL','MR UCL','LSL','USL','Cp','Cpk'],...r.rows.map(p=>[p.index,p.value,p.mr??'',p.individualSignal?'Outside':'',p.rangeSignal?'Outside':'',r.iLimits.lower,r.iLimits.center,r.iLimits.upper,r.mrLimits.lower,r.mrLimits.center,r.mrLimits.upper,r.specifications?.lower??'',r.specifications?.upper??'',r.capability?.cp??'',r.capability?.cpk??''])],
   method:'For ordered individual measurements, MR = absolute difference of consecutive values. Estimated within-process sigma = mean MR / 1.128. Individual control limits = mean ± 3 × sigma; moving-range limits = 0 and 3.267 × mean MR. Flags indicate points strictly outside limits, not other run rules. Control limits are not specification limits. Cp = (USL − LSL)/(6 × sigma); Cpk = min(USL − mean, mean − LSL)/(3 × sigma). Both are undefined with zero variation or without two specification limits. Estimates are preliminary: use representative independent data, assess stability, measurement quality and distribution shape before interpreting capability. A larger sample is recommended for real decisions. Limits are estimated from the entered data, not fixed Phase II monitoring limits.'
 },
 forecast:{
   icon:'↗',name:'Demand forecasting',category:'Supply chain analytics',title:'Explore demand forecasts',description:'Compare a moving average with simple exponential smoothing using your historical demand.',fields:[area('values','Historical demand','One non-negative value per period; comma or newline-separated; use 0 for zero demand','100, 110, 95, 118, 125, 120, 130, 142, 135, 148, 150, 156'),inp('window','Moving average window','periods',3,1),inp('alpha','Smoothing alpha','0 < alpha ≤ 1',0.3,0.01)],run:v=>forecast({...v,values:parseDemand(v.values)}),render:r=>metrics([['Next moving-average forecast',fmt(r.nextMA),'units'],['Next smoothing forecast',fmt(r.nextES),'units'],['Moving average MAE',fmt(r.maeMA,2),'units (lower is better)'],['Smoothing MAE',fmt(r.maeES,2),'units (same comparison periods)']])+bars('Recent demand (last 12 periods)',r.rows.slice(-12).map(s=>['Period '+s.period,s.actual,fmt(s.actual)]),Math.max(1,...r.rows.slice(-12).map(s=>s.actual)))+table(['Period','Actual','Moving avg.','Smoothing'],r.rows.map(s=>[s.period,fmt(s.actual),fmt(s.ma),fmt(s.es)]))+insight((r.maeMA<r.maeES?'Moving average':r.maeMA>r.maeES?'Exponential smoothing':'Both methods')+' '+(r.maeMA===r.maeES?'tie':'has lower historical mean absolute error on the shared evaluation periods')+'. Backtest on unseen data before using forecasts for decisions.'),export:r=>[['Period','Actual','Moving average forecast','Exponential smoothing forecast'],...r.rows.map(s=>[s.period,s.actual,s.ma??'',s.es??'']),['Next forecast','',r.nextMA,r.nextES],['MAE','',r.maeMA,r.maeES]],method:'The moving average forecasts the next value using the last N actual observations. Simple exponential smoothing initializes the level to the first observation and updates it with alpha × actual + (1 − alpha) × previous level. MAE is mean absolute one-step forecast error over identical periods after the initial moving-average window. Enter equally spaced, consecutive periods. Missing observations must be resolved before forecasting; use 0 only for actual zero demand. Neither method explicitly models seasonality or trend.'
 }
};
const drafts={};let current='inventory',lastExport=null;
const content=document.querySelector('#content'),nav=document.querySelector('#nav'),breadcrumb=document.querySelector('#breadcrumb');
function defaultValues(c){return Object.fromEntries(c.fields.map(f=>[f.key,String(f.value)]));}
function formField(f,v){return '<div class="field '+(f.area?'wide':'')+'"><label for="'+f.key+'">'+esc(f.label)+'<span class="unit" id="'+f.key+'-unit">'+esc(f.unit)+'</span></label>'+(f.area?'<textarea id="'+f.key+'" name="'+f.key+'" aria-describedby="'+f.key+'-unit" required>'+esc(v)+'</textarea>':'<input type="number" name="'+f.key+'" id="'+f.key+'" step="'+esc(f.step)+'" aria-describedby="'+f.key+'-unit" value="'+esc(v)+'"'+(f.optional?'':' required')+'>')+'</div>';}
function renderNav(){nav.innerHTML=Object.entries(configs).map(([key,c])=>'<a class="nav-link '+(key===current?'active':'')+'" href="#'+key+'" '+(key===current?'aria-current="page"':'')+'><span class="nav-icon" aria-hidden="true">'+c.icon+'</span>'+esc(c.name)+'</a>').join('');}
function calculate(){
 const c=configs[current],form=document.querySelector('#calc-form'),out=document.querySelector('#result'),error=document.querySelector('#error'),exportButton=document.querySelector('#export');
 const v=Object.fromEntries(new FormData(form)); drafts[current]=v;
 try{const r=c.run(v);lastExport=c.export(r);out.innerHTML=c.render(r);error.textContent='';exportButton.disabled=false;}
 catch(e){error.textContent=e.message;out.textContent='Correct the inputs to calculate results.';lastExport=null;exportButton.disabled=true;}
}
function csvControls(config){
 if(!config)return '';
 return '<div class="csv-tools"><label for="csv-file">Import CSV from your spreadsheet</label><input type="file" accept=".csv,text/csv" id="csv-file" aria-describedby="csv-format"><small id="csv-format">Columns: '+esc(config.headers.join(', '))+' (header optional). UTF-8, comma-separated, up to 1,000 rows and 1 MB.</small><button type="button" class="quiet" id="csv-sample">Download input template</button><p class="csv-status" id="csv-status" role="status"></p></div>';
}
function setupCsv(c,config,form){
 if(!config)return;
 const fileInput=document.querySelector('#csv-file'),status=document.querySelector('#csv-status'),target=form.elements[config.field];
 let importSequence=0;
 fileInput.addEventListener('change',async()=>{
   const seq=++importSequence,file=fileInput.files[0];
   if(!file)return;
   fileInput.value='';
   try {
     if(file.size>1000000)throw new Error('CSV file must be at most 1 MB.');
     if(!/\.csv$/i.test(file.name))throw new Error('Save your spreadsheet as a UTF-8 .csv file first.');
     const data=prepareCsvImport(await file.text(),config.headers,config.numeric);
     if(!form.isConnected||seq!==importSequence)return;
     target.value=data;target.dispatchEvent(new Event('input',{bubbles:true}));
     status.textContent='CSV loaded. Review the inputs and select Calculate results.';
   } catch(e){
     if(form.isConnected&&seq===importSequence)status.textContent='Import failed: '+e.message+' Previous inputs retained.';
   }
 });
 document.querySelector('#csv-sample').addEventListener('click',()=>{
   const example=defaultValues(c)[config.field];
   const rows=config.headers.length===1?(current==='spc'?parseMeasurements(example):parseDemand(example)).map(v=>[v]):csvRows(example,config.headers.length);
   downloadCsv([config.headers,...rows],'leanlab-'+current+'-input.csv');
 });
}
function route(){
 const hash=location.hash.slice(1); current=hash==='about'?'about':Object.hasOwn(configs,hash)?hash:'inventory';renderNav();lastExport=null;
 if(current==='about'){breadcrumb.textContent='About';content.innerHTML='<div class="page-head"><div class="eyebrow">About the project</div><h1>Practical calculations for better operations.</h1><p>LeanLab is a small open-source toolkit for students, engineers and operations teams.</p></div><section class="panel about-panel"><h2>What LeanLab does</h2><p>Calculate inventory policies, safety stock, ABC classes, OEE, line capacity, Pareto priorities, SPC and capability, and simple demand forecasts using interpretable models. Each calculator explains its assumptions and can export results as CSV. Dataset-based calculators also import local CSV files exported from spreadsheets.</p><h2>Privacy</h2><p>No account or external API is required. Inputs are processed in your browser and retained only in the current page session; the app does not send them to a backend.</p><h2>Limitations</h2><p>LeanLab provides educational and planning estimates, not a validated production control system. Verify input definitions, model assumptions, and operational constraints before applying results.</p><h2>Contributing</h2><p>Feedback, documented calculation corrections, tests and accessibility improvements are welcome. See the <a href="https://github.com/sujinsanthosh99-lang/leanlab" target="_blank" rel="noopener">GitHub repository</a> for contributing instructions or <a href="https://github.com/sujinsanthosh99-lang/leanlab/issues" target="_blank" rel="noopener">report a reproducible issue</a>.</p><h2>License</h2><p>MIT · Version 0.4.0.</p></section>';return;}
 const c=configs[current],v=drafts[current]??defaultValues(c),csvConfig=csvConfigs[current];breadcrumb.textContent=c.name;
 content.innerHTML='<div class="page-head"><p class="eyebrow">'+esc(c.category)+'</p><h1>'+esc(c.title)+'</h1><p>'+esc(c.description)+'</p></div><div class="workspace-grid"><section class="panel" aria-labelledby="inputs-title"><div class="panel-header"><h2 id="inputs-title">Inputs</h2><button type="button" class="quiet" id="demo">Load example</button></div><form id="calc-form"><div class="form-fields">'+c.fields.map(f=>formField(f,v[f.key])).join('')+'</div>'+csvControls(csvConfig)+'<button class="primary" type="submit">Calculate results</button><p class="error" id="error" role="alert"></p></form></section><section class="panel" aria-labelledby="results-title"><div class="result-header"><h2 id="results-title">Results</h2><button id="export" type="button" class="quiet">Export CSV ↓</button></div><div id="result" aria-live="polite"></div></section></div><details class="method" open><summary>Method & assumptions</summary><p>'+esc(c.method)+'</p></details>';
 document.querySelector('#calc-form').addEventListener('submit',e=>{e.preventDefault();calculate();});
 document.querySelector('#calc-form').addEventListener('input',e=>{if(e.target.id==='csv-file')return;drafts[current]=Object.fromEntries(new FormData(e.currentTarget));document.querySelector('#result').innerHTML='<div class="insight">Inputs changed. Select Calculate results to refresh the calculations.</div>';document.querySelector('#export').disabled=true;document.querySelector('#error').textContent='';lastExport=null;});
 document.querySelector('#demo').addEventListener('click',()=>{drafts[current]=defaultValues(c);route();});
 setupCsv(c,csvConfig,document.querySelector('#calc-form'));
 document.querySelector('#export').addEventListener('click',()=>{
   if(lastExport)downloadCsv(lastExport,'leanlab-'+current+'.csv');
 });calculate();
}
window.addEventListener('hashchange',route);route();
