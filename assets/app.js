'use strict';
const M=window.REACH_META,F=window.REACH_FOLLOWUP;
const $=s=>document.querySelector(s),$$=s=>Array.from(document.querySelectorAll(s));
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=(v,d=3)=>Number.isFinite(v)?v.toFixed(d):'—',count=n=>Number(n||0).toLocaleString('en-US'),sign=(v,d=3)=>Number.isFinite(v)?`${v>0?'+':''}${v.toFixed(d)}`:'—';
const colors=['#285e91','#927240','#35786f','#8a617b','#677095'];
let state={distribution:'after',view:'explorer',country:'France',model:'0',age:'0',gender:'0',politics:'0',religion:'0',weight:'w',question:'monitor_emails',panel:'detail',sample:'evaluation',caseScore:'1',matchedModel:'gpt',matchedScope:'subgroup',adjustModel:'gpt',adjustScope:'country',sampleSize:'200'},current=null,pinned=null,seq=0,toastTimer;
const loads=new Map();
const q=()=>M.questions.find(x=>x.id===state.question),indices=()=>state.model==='all'?[0,1,2,3,4]:[Number(state.model)];
const groupText=f=>['age','gender','politics','religion'].map(k=>({age:['','Under 30','Age 30–49','Age 50+'],gender:['','Male','Female'],politics:['','Left (1–3)','Middle (4–7)','Right (8–10)'],religion:['','Religious','Not religious','Atheist']}[k][Number(f[k])])).filter(Boolean).join(' · ')||'All respondents';
function loadCountry(country){if(window.REACH_COUNTRIES?.[country])return Promise.resolve(window.REACH_COUNTRIES[country]);if(loads.has(country))return loads.get(country);const file=M.countries.find(c=>c.name===country).file;const promise=new Promise((res,rej)=>{const s=document.createElement('script');s.src=new URL(`../data/${file}.js?v=20261215`,new URL('./assets/app.js',document.baseURI)).href;s.onload=()=>res(window.REACH_COUNTRIES[country]);s.onerror=()=>{loads.delete(country);s.remove();rej(Error('Could not load this country. Check the connection and try another country, then return.'));};document.head.append(s);});loads.set(country,promise);return promise;}
function stats(a){if(!a)return {n:0,eff:0};const [n,eff,...raw]=a;if(!raw.length)return {n,eff};const sum=raw.reduce((s,v)=>s+v,0),p=raw.map(v=>v/sum),mean=p.reduce((s,v,i)=>s+v*(i+1),0),sd=Math.sqrt(p.reduce((s,v,i)=>s+v*(i+1-mean)**2,0)),entropy=-p.reduce((s,v)=>s+(v>0?v*Math.log2(v):0),0);return {n,eff,p,mean,sd,entropy};}
function diff(a,b){if(!a.p||!b.p)return {};let cumulative=0,total=0;for(let i=0;i<a.p.length-1;i++){cumulative+=a.p[i]-b.p[i];total+=Math.abs(cumulative);}return {w1:a.evaluationW1??(total/(a.p.length-1)),mean:a.mean-b.mean,sd:a.sd-b.sd,entropy:a.entropy-b.entropy};}
function normalized(d,k) {
  return d.w1==null ? [null,null,null,null] :
    [d.w1,Math.abs(d.mean)/(k-1),Math.abs(d.sd)/(k-1),Math.abs(d.entropy)/Math.log2(k)];
}
function adjusted(rec,mi,qi) {
  if(rec.filters.sample!=='evaluation' || rec.filters.weight!=='w') return null;
  return rec.data.adjusted[mi][qi];
}
// Only main-evaluation comparisons with published errors have adjusted shares.
function adjustedStats(rec, mi, qi) {
  const errors = adjusted(rec, mi, qi);
  const p = rec.data.adjustedShares?.[mi]?.[qi];
  if (!errors || !p || p.length !== M.questions[qi].maximum) return null;
  const [n, eff] = rec.data.m[mi][qi];
  // Adjustment reuses the same profiles. W₁ is the mean run-level error.
  return {...stats([n, eff, ...p]), evaluationW1: errors[0]};
}
function record(f,payload){return {filters:{...f},data:payload[[f.age,f.gender,f.politics,f.religion].join('')]};}
function human(rec,qi){return stats(rec.data.h[rec.filters.sample][rec.filters.weight][qi]);}
const sampleName = f => f.sample==='full' ? 'Full survey' : 'Main evaluation';
function modelStats(rec,mi,qi) {
  const result=stats(rec.data.m[mi][qi]);
  if(rec.filters.sample==='evaluation' && rec.filters.weight==='w' && rec.data.w1[mi][qi]!=null) {
    result.evaluationW1=rec.data.w1[mi][qi];
  }
  return result;
}
function toast(text){$('#toast').textContent=text;$('#toast').hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('#toast').hidden=true,3200);}
function url(){const u=new URL(location.href);u.search='';Object.entries(state).forEach(([k,v])=>u.searchParams.set(k,v));if(pinned)u.searchParams.set('groupA',JSON.stringify(pinned.filters));u.hash='';return u;}
function saveURL(){try{history.replaceState(null,'',url());}catch{}}
function setView(view){state.view=['explorer','adjustment','methods'].includes(view)?view:'explorer';$$('.view').forEach(el=>el.hidden=el.id!=='view-'+state.view);$$('[data-view]').forEach(b=>{if(b.dataset.view===state.view)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');});if(state.view==='adjustment')renderAdjustment();
if(state.view==='explorer' && current)renderDetail();
saveURL();}
function setPanel(panel){state.panel=['detail','overview','record'].includes(panel)?panel:'detail';$$('[data-panel]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.panel===state.panel)));['detail','overview','record'].forEach(x=>$('#panel-'+x).hidden=x!==state.panel);if(current && state.panel==='detail')renderDetail();saveURL();}
async function refresh(){const id=++seq;$('#loading').hidden=false;$('#error').hidden=true;$('#pin').disabled=true;$('#export-csv').disabled=true;try{const payload=await loadCountry(state.country);if(id!==seq)return;current=record(state,payload);render();saveURL();}catch(e){if(id!==seq)return;$('#error').textContent=e.message;$('#error').hidden=false;current=null;}finally{if(id===seq){$('#loading').hidden=true;$('#pin').disabled=!current;$('#export-csv').disabled=!current;}}}
function render(){if(!current)return;current.filters={...state};const country=M.countries.find(c=>c.name===state.country);$('#zone').textContent=country.zone;$('#context').textContent=`${country.source} ${country.years.join('/')} · Full persona`;
$('#cohort-title').textContent=state.country;$('#cohort-subtitle').textContent=groupText(state)+' · '+sampleName(state)+' · '+(state.weight==='w'?'Survey-weighted human reference':'Unweighted human reference');renderDetail();renderOverview();renderComparison();
$('#sample-help').textContent=state.sample==='evaluation'
  ? 'Excludes respondents used for calibration and development.'
  : 'Includes calibration, development and evaluation respondents.';
$('#provenance').innerHTML=`<strong>${esc(country.source)} · ${esc(country.years.join('/'))} · ${state.weight==='w'?esc(country.weight):'Equal respondent weights'}</strong><br>Thesis edition ${M.version}. Independent human and LLM samples; no new responses are generated. <a href="#methods" data-go="methods">Data & methods ↗</a>`;
$('#record-context').textContent=`${state.country} · ${groupText(state)} · ${sampleName(state)} · ${state.model==='all'?'All five models':M.models[+state.model].label} · ${state.weight==='w'?'Survey-weighted':'Unweighted'} human estimates. Review contains all 15 items.`;
$('#pin-banner').hidden=!pinned;if(pinned)$('#pin-banner').innerHTML=`<div><strong>Group A pinned: ${esc(pinned.filters.country)}</strong><small>${esc(groupText(pinned.filters))} · ${sampleName(pinned.filters)} · ${pinned.filters.weight==='w'?'Weighted':'Unweighted'} human estimates</small></div><button id="unpin" class="text-btn">Clear A</button>`;
}
function renderDetail(){const item=q(),qi=M.questions.indexOf(item),h=human(current,qi),ids=indices(),models=ids.map(mi=>({i:mi,s:modelStats(current,mi,qi)}));$('#question-heading').textContent=item.label;$('#category').textContent=M.categories[item.category];$('#item-code').textContent=`${item.wvs} / ${item.evs}`;
$('#scale').textContent=item.maximum===10?'1 · Never justifiable → 10 · Always justifiable':'1 · Definitely should have the right → 4 · Definitely should not have the right';$('#wording').textContent=(item.maximum===10?'Please rate whether each action can be justified: ':'Do you think the government should or should not have the right to: ')+item.wording+'.';
const link=$('#case-link');
link.hidden=!(state.country==='China' && item.id==='monitor_emails' && ids.includes(1) &&
  state.sample==='evaluation' && state.weight==='w' && state.politics==='0' && state.religion==='0');
if(!link.hidden)link.innerHTML='<a href="#china-case" data-case>See adjusted results by age and gender for this question (Figure 6.5) →</a>';
const notice=$('#sample-notice');notice.hidden=Boolean(h.p)&&models.every(x=>x.s.p);notice.className='notice warn';notice.textContent=!h.p?`Human estimate unavailable for this item: ${count(h.n)} valid responses; effective n ${fmt(h.eff,1)}. Public reporting requires at least 50 valid responses and effective n ≥ 30. Broaden a group filter to compare distributions.`:'One or more LLM estimates are withheld because fewer than 50 valid responses meet these filters.';
const comparable = state.sample==='evaluation' && state.weight==='w' &&
  models.some(x=>adjusted(current,x.i,qi));
$('#item-comparison').hidden=!comparable;
if(comparable) {
  const rows=[];
  for (const {i,s} of models) {
    const label=ids.length===1 ? '' : M.models[i].label+' · ';
    const post=adjusted(current,i,qi);
    rows.push([label+'Unadjusted',...normalized(diff(s,h),item.maximum).map(x=>fmt(x))]);
    rows.push([label+'REACH-adj',...(post ?? [null,null,null,null]).map(x=>fmt(x))]);
  }
  $('#item-errors').innerHTML=resultTable('Item errors before and after adjustment',['Method', ...headers],rows,ids.length===1?1:-1);
}
if(!comparable && ids.length===1){const d=diff(models[0].s,h);$('#summary').innerHTML=[['W₁ ↓',fmt(d.w1),'Normalized distance'],['Δ Mean',sign(d.mean),'LLM − human · raw scale'],['Δ SD',sign(d.sd),'LLM − human · raw scale'],['Δ Entropy',sign(d.entropy),'LLM − human · bits']].map(x=>`<div><small>${x[0]}</small><strong>${x[1]}</strong><span>${x[2]}</span></div>`).join('');$('#summary').hidden=false;}else $('#summary').hidden=true;
renderDistribution(item, qi, h, models);
}

function renderDistribution(item, qi, h, models) {
  const multi = models.length > 1;
  const weightedMain = state.sample === 'evaluation' && state.weight === 'w';
  const results = models.map(({i,s}) => ({
    i, label: M.models[i].label, before: s, after: adjustedStats(current, i, qi)
  }));
  const available = results.some(x => x.after);
  const showAfter = available && (!multi || state.distribution === 'after');
  $('#distribution-mode').hidden = !multi || !available;
  $$('[data-distribution]').forEach(btn =>
    btn.setAttribute('aria-pressed', String(btn.dataset.distribution === state.distribution)));

  const series = [{label:'Human reference', color:'#a3b0bd', stats:h}];
  for (const x of results) {
    if (!multi || !showAfter) {
      series.push({label:x.label, method:'Unadjusted', color:colors[x.i], stats:x.before});
    }
    if (showAfter) {
      const color = multi ? colors[x.i] : (x.i === 1 ? '#246697' : '#c56225');
      series.push({label:x.label, method:'Adjusted', color, stats:x.after || {n:null}});
    }
  }
  for (const s of series) {
    s.name = s.label;
    if (s.method) s.label += ' (' + s.method + ')';
  }
  $('#legend').innerHTML = series.map(s => {
    const name = multi && available ? s.name : s.label;
    return `<span><i style="background:${s.color}"></i>${esc(name)}${s.stats.p ? '' : ' (unavailable)'}</span>`;
  }).join('');
  $('#distribution').innerHTML = distributionSVG(series, item.maximum);
  const compact = !multi && $('#stats-table').clientWidth < 610;
  const names = series.map((s,i) => compact ? ['Human','Before','After'][i] : s.label);
  const values = series.map(({stats:s},i) => [
    s.n == null ? '—' : count(s.n), fmt(s.mean), fmt(s.sd),
    fmt(s.entropy), i ? fmt(diff(s,h).w1) : '—'
  ]);
  const measures = ['Valid n','Mean','SD','Entropy','W₁ ↓'];
  const headings = compact ? ['Measure', ...names] : ['Response source', ...measures];
  const dataCells = row => row.map(v => `<td>${v}</td>`).join('');
  const body = compact
    ? measures.map((m,j) => `<tr><th scope="row">${m}</th>${dataCells(values.map(row=>row[j]))}</tr>`)
    : series.map(({name,method,color},i) => {
        const nameCell = `<i style="background:${color}"></i>${esc(name)}` +
          (method ? `<small> (${method})</small>` : '');
        return `<tr><td class="model-name">${nameCell}</td>${dataCells(values[i])}</tr>`;
      });
  $('#stats-table').innerHTML = `<table class="${compact ? 'compact' : ''}"><caption class="sr-only">Human and model response statistics</caption>
    <thead><tr>${headings.map(v=>`<th scope="col">${esc(v)}</th>`).join('')}</tr></thead>
    <tbody>${body.join('')}</tbody></table>`;
  const rows = Array.from({length:item.maximum}, (_, i) => {
    const cells = series.map(({stats:s}) => `<td>${s.p ? fmt(100*s.p[i],2)+'%' : '—'}</td>`);
    return `<tr><td>${i+1}</td>${cells.join('')}</tr>`;
  });
  $('#frequency').innerHTML = `<table class="${compact ? 'compact' : ''}"><thead><tr><th>Score</th>${names.map(name => `<th>${esc(name)}</th>`).join('')}</tr></thead>
    <tbody>${rows.join('')}</tbody></table>`;

  let note = 'Mean and SD use the response scale. Entropy is in bits. Lower W₁ indicates closer agreement.';
  if (showAfter) {
    note = 'Adjusted shares and W₁ are averaged separately across 200 runs using the same profiles. Mean, SD and entropy (bits) describe the plotted distributions.';
  } else if (!weightedMain) {
    note = 'To see adjusted responses, select Main evaluation and Survey-weighted. ' + note;
  } else if (!available && h.p && results.some(x => x.before.p)) {
    note = 'Adjusted shares are unavailable for this selection. ' + note;
  }
  $('#distribution-note').textContent = note;
}

function distributionSVG(series,k){const valid=series.filter(s=>s.stats.p);if(!valid.length)return '<div class="empty">No reportable distribution for this selection.<br>Broaden the filters to include more respondents.</div>';const W=Math.max(234,Math.min(1200,$('#distribution').clientWidth||900)),H=315,l=46,r=12,t=16,b=40,pw=W-l-r,ph=H-t-b,step=pw/k,max=Math.max(.1,...valid.flatMap(s=>s.stats.p)),top=Math.min(1,Math.ceil(max*5)/5);let out=`<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Response distribution. Exact percentages are available in the table below.">`;
for(let i=0;i<=4;i++){const y=t+ph*(1-i/4);out+=`<path d="M${l},${y}H${W-r}" stroke="#e6edf2"/><text x="${l-10}" y="${y+4}" text-anchor="end" font-size="16" fill="#6b7c89">${Math.round(top*100*i/4)}</text>`;}
for(let j=0;j<k;j++){const cx=l+step*(j+.5);out+=`<text x="${cx}" y="${H-10}" text-anchor="middle" font-size="16" fill="#4d6374">${j+1}</text>`;}
if (series.length <= 3) {
  const n = series.length, gap = Math.min(4,step*0.045);
  const bw = Math.min(30, (step*0.78 - (n-1)*gap) / n);
  for (const [si,s] of valid.entries()) {
    s.stats.p.forEach((p,j) => {
      const height = p/top*ph;
      const x = l + step*(j+.5) + (si-(valid.length-1)/2)*(bw+gap) - bw/2;
      const title = esc(s.label) + ', score ' + (j+1) + ', ' + fmt(p*100,2) + '%';
      out += `<rect x="${x}" y="${t+ph-height}" width="${bw}" height="${height}" rx="${Math.min(2,bw/3)}" fill="${s.color}"><title>${title}</title></rect>`;
    });
  }
}
else{if(series[0].stats.p)series[0].stats.p.forEach((p,j)=>{const h=p/top*ph;out+=`<rect x="${l+step*j+step*.18}" y="${t+ph-h}" width="${step*.64}" height="${h}" fill="#dce3e9"/>`;});series.slice(1).forEach(s=>{if(!s.stats.p)return;const coords=s.stats.p.map((p,j)=>[l+step*(j+.5),t+ph-p/top*ph]);out+=`<polyline points="${coords.map(z=>z.join(',')).join(' ')}" fill="none" stroke="${s.color}" stroke-width="2"/>`;coords.forEach(([x,y],j)=>out+=`<circle cx="${x}" cy="${y}" r="3" fill="${s.color}"><title>${esc(s.label)} · score ${j+1}: ${fmt(s.stats.p[j]*100,2)}%</title></circle>`);});}return out+'</svg>';}
function renderOverview(){const ids=indices();let rows='';M.categories.forEach((cat,ci)=>{rows+=`<tr class="category-row"><td colspan="${ids.length+2}">${esc(cat)}</td></tr>`;M.questions.forEach((item,qi)=>{if(item.category!==ci)return;const h=human(current,qi);rows+=`<tr><td class="overview-label"><button class="row-link" data-question="${item.id}">${esc(item.label)} ↗</button><p class="field-note">Scale 1–${item.maximum}</p></td><td>${count(h.n)}${h.p?'':' *'}</td>${ids.map(mi=>{const v=diff(modelStats(current,mi,qi),h).w1;return `<td>${Number.isFinite(v)?`<span class="cell-bar"><span style="width:${v*100}%"></span></span>${fmt(v)}`:'—'}</td>`;}).join('')}</tr>`;});});$('#overview').innerHTML=`<table><caption class="sr-only">Normalized distribution distance for all 15 questions</caption><thead><tr><th>Question</th><th>Human valid n</th>${ids.map(i=>`<th>${esc(M.models[i].label)}<br>W₁ ↓</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table><p class="chart-note">* Human estimates below the reporting threshold. Each question is evaluated separately; the 15 responses are not combined into one attitude score.</p>`;}
function renderComparison(){const el=$('#comparison');el.hidden=!pinned;if(!pinned)return;const qi=M.questions.indexOf(q()),ha=human(pinned,qi),hb=human(current,qi),hc=ha.p&&hb.p?hb.mean-ha.mean:NaN;el.innerHTML=`<p class="eyebrow">Pinned comparison · B minus A</p><h3>Does the group difference carry over?</h3><p class="chart-note">A: ${esc(pinned.filters.country)} · ${esc(groupText(pinned.filters))} · ${sampleName(pinned.filters)}<br>B: ${esc(state.country)} · ${esc(groupText(state))} · ${sampleName(state)}</p><div class="table-wrap"><table><thead><tr><th>Model</th><th>Human mean difference</th><th>LLM mean difference</th><th>Absolute contrast error ↓</th></tr></thead><tbody>${indices().map(mi=>{const a=modelStats(pinned,mi,qi),b=modelStats(current,mi,qi),mc=a.p&&b.p?b.mean-a.mean:NaN;return `<tr><td>${esc(M.models[mi].label)}</td><td>${sign(hc)}</td><td>${sign(mc)}</td><td>${fmt(Math.abs(mc-hc))}</td></tr>`;}).join('')}</tbody></table></div><p class="chart-note">Differences use the item’s original scale. This is a descriptive contrast, without a test of statistical significance. ${pinned.filters.weight!==state.weight?'A and B use different human weighting settings.':''}</p>`;}
const modelKeys = ['luna', 'gpt', 'qwen', 'deepseek', 'mistral'];
const mainMethods = ['Unadjusted', 'Regression', 'REACH-adj'];
const matchedMethods = ['Direct', 'Verbalized Sampling', 'VOYAGER', 'REACH-adj'];
const personaNames = ['No persona', 'Country', '+ Age and gender', '+ Politics and religion', 'Full (29 attributes)'];
const surveyNames = ['Observed survey shares', 'Survey pooling, τ = 5', 'Survey pooling, τ = 25', 'Survey pooling, τ = 100'];
const headers = ['W₁ ↓', 'Mean error ↓', 'SD error ↓', 'Entropy error ↓'];
const caseKeys = ['1100', '1200', '2100', '2200', '3100', '3200'];
const mainIndex = () => modelKeys.indexOf(state.adjustModel);
const extendedRows = () => F.extended[state.adjustScope][mainIndex()];

function resultTable(title, cols, rows, highlight = -1) {
  const rowMarkup = rows.map((row, i) => '<tr' + (i === highlight ? ' class="highlight"' : '') + '>' +
    row.map((v, j) => j === 0 ? '<th scope="row">'+esc(v)+'</th>' : '<td>'+esc(v)+'</td>').join('')+'</tr>');
  return '<table><caption class="sr-only">'+esc(title)+'</caption><thead><tr>'+
    cols.map(text => '<th scope="col">'+esc(text)+'</th>').join('')+'</tr></thead><tbody>'+
    rowMarkup.join('')+'</tbody></table>';
}

function metricTable(title, names, values) {
  return resultTable(title, ['Method', ...headers],
    values.map((row, i) => [names[i], ...row.map(x=>fmt(x))]), names.indexOf('REACH-adj'));
}

function renderCurve() {
  const rows = extendedRows(), n = Number(state.sampleSize);
  const selected = rows.find(r => r.n === n);
  const scale = Math.max(...rows.map(r => r.values[0]));
  const label = M.models[mainIndex()].label + ' · ' + (state.adjustScope==='country' ? 'National' : 'Single attribute');
  $('#curve-label').textContent = label;
  $('#adjust-curve').innerHTML = rows.map(r =>
    '<button type="button" class="size-bar" data-budget="'+r.n+'" aria-pressed="'+(r.n===n)+'">'+
      '<span>n = '+r.n+'</span><span class="track"><i style="width:'+r.values[0]/scale*100+'%"></i></span>'+
      '<span>'+fmt(r.values[0])+'</span></button>').join('');
  $('#size-table').innerHTML = metricTable('Extended evaluation, '+label,
    n ? ['Unadjusted','REACH-adj'] : ['Unadjusted'], n ? [rows[0].values,selected.values] : [rows[0].values]);
}

function chinaRows() {
  const j = M.questions.findIndex(item => item.id === 'monitor_emails');
  return caseKeys.map(key => {
    const group = window.REACH_COUNTRIES.China[key];
    return [groupText({age:key[0], gender:key[1], politics:'0', religion:'0'}),
      stats(group.h.evaluation.w[j]).p, stats(group.m[1][j]).p, F.china[key]];
  });
}

async function renderChina() {
  try {
    await loadCountry('China');
    const score = Number(state.caseScore)-1;
    const rows = chinaRows().map(([group,...ps])=>[group,...ps.map(p=>fmt(100*p[score],2)+'%')]);
    $('#china-table').innerHTML = resultTable('Figure 6.5, score '+(score+1),
      ['Age and gender','Survey','Unadjusted','REACH-adj'], rows);
    $('#china-case .chart-note').hidden = score !== 0;
  } catch {
    $('#china-table').textContent = 'China results could not be loaded. Please refresh to try again.';
  }
}

function renderAdjustment() {
  const scope = state.adjustScope, i = mainIndex(), matched = state.matchedModel==='gpt' ? 0 : 1;
  $('#main-source').textContent = scope === 'country' ? 'Table 6.2 · National' : 'Table 6.3 · Single attribute';
  $('#adjust-table').innerHTML = metricTable('Main evaluation', mainMethods, F[scope][i]);
  $('#main-note').textContent = (scope==='country' ?
    'National errors give each country and question equal weight. ' :
    'Each group is defined by age, gender, political orientation or religious identity. Errors are averaged over items, groups within each attribute, attributes and countries. ') +
    'All four errors are normalized. REACH-adj averages 200 repetitions. Regression uses one fitted mapping.';
  const settings = F.settings.map((s,j)=>[M.models[j].label, fmt(s.alpha)+' ('+fmt(s.low)+'–'+fmt(s.high)+')', ...s.counts]);
  $('#settings').innerHTML = resultTable('Setting selection across repetitions',
    ['Model','Median α (range)','τ = 5','τ = 25','τ = 100'],settings,i);
  $('#matched-info').textContent = (matched ? '27,971' : '27,984')+' matched profiles across all countries, with a separate set of profiles for each model.';
  $('#method-table').innerHTML = metricTable('Matched generation',matchedMethods,F.generation[state.matchedScope][matched]);
  $('#persona-table').innerHTML = resultTable('Persona comparison, normalized W₁',
    ['Information provided','GPT-OSS-120B, national','GPT-OSS-120B, subgroup','DeepSeek V4 Flash, national','DeepSeek V4 Flash, subgroup'],
    F.persona.map((v,i)=>[personaNames[i],...v.map(x=>fmt(x))]));
  $('#survey-table').innerHTML = resultTable('Survey and model estimates, normalized W₁',
    ['Estimator or model','National','Single attribute','Four attributes'],
    F.survey.map((v,j)=>{
      const t = v.map(x=>fmt(x,4));
      return j<4 ? [surveyNames[j], ...t] : [M.models[j-4].label,t[0],t[1]+' / '+t[2],t[3]+' / '+t[4]];
    }));
  renderCurve();
  renderChina();
}

function exportAdjustment() {
  const rows = [['thesis_table','evaluation_n','model','scope','method','calibration_n_per_country',
    'normalized_W1','mean_error','sd_error','entropy_error','version']];
  const add = (table, n, model, scope, method, size, values) =>
    rows.push([table,n,model,scope,method,size,...values,null,null,null].slice(0,10).concat(M.version));
  for(const scope of ['country','subgroup']) {
    const level = scope==='country' ? 'national' : 'single_attribute';
    M.models.forEach(({label},i)=>{
      F[scope][i].forEach((row,j)=>add(scope==='country'?'6.2':'6.3',36636,label,level,mainMethods[j],j?200:0,row));
      F.extended[scope][i].forEach(r=>add('6.5',22636,label,level,r.n?'REACH-adj':'Unadjusted',r.n,r.values));
    });
    [1,3].forEach((mi,i)=>{
      const model=M.models[mi].label;
      F.generation[scope][i].forEach((row,j)=>add('6.6',36636,model,level,matchedMethods[j],j===3?200:0,row));
      F.persona.forEach((row,j)=>add('6.7',45036,model,level,personaNames[j],0,[row[i*2+Number(scope==='subgroup')]]));
    });
  }
  F.survey.forEach((row,i)=>{
    ['national','single_attribute','four_attributes'].forEach((level,j)=>{
      if(i<4) add('6.8',36636,'',level,surveyNames[i],200,[row[j]]);
      else {
        const model = M.models[i-4].label;
        add('6.8',36636,model,level,'National-only adjustment',200,[row[j===0 ? 0 : j*2-1]]);
        add('6.8',36636,model,level,'REACH-adj',200,[row[j*2]]);
      }
    });
  });
  download(csv(rows),'text/csv;charset=utf-8','reach-thesis-errors.csv');
}

function renderMethods(){const zones=[...new Set(M.countries.map(c=>c.zone))];$('#coverage-table').innerHTML=`<table><thead><tr><th>Cultural zone</th><th>Countries and regions in this study</th></tr></thead><tbody>${zones.map(z=>`<tr><td>${esc(z)}</td><td>${M.countries.filter(c=>c.zone===z).map(c=>esc(c.name)).join(', ')}</td></tr>`).join('')}</tbody></table>`;$('#item-table').innerHTML=`<table><thead><tr><th>Category</th><th>Evaluation topics</th></tr></thead><tbody>${M.categories.map((c,i)=>`<tr><td>${esc(c)} (${M.questions.filter(q=>q.category===i).length})</td><td>${M.questions.filter(q=>q.category===i).map(q=>esc(q.label)).join('; ')}</td></tr>`).join('')}</tbody></table>`;$('#data-version').textContent=`Thesis edition: ${M.version}. Data fingerprint: ${M.fingerprint.slice(0,16)}… The full identifier is included in exported review records.`;}
function csv(rows){return '\uFEFF'+rows.map(row=>row.map(v=>'"'+String(v??'').replaceAll('"','""')+'"').join(',')).join('\r\n');}
function download(content,type,name){const blob=new Blob([content],{type}),u=URL.createObjectURL(blob),a=document.createElement('a');a.href=u;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),2000);toast('Download prepared.');}
function exportSummary(){if(!current)return;const rows=[['country','age_group','gender','political_orientation','religious_identity','human_weighting','survey_sample','question','model','human_valid_n','human_effective_n','llm_valid_n','human_mean','llm_mean','human_sd','llm_sd','human_entropy_bits','llm_entropy_bits','normalized_w1','delta_mean','delta_sd','delta_entropy_bits','mean_error','sd_error','entropy_error',
'reach_adj_W1','reach_adj_mean_error','reach_adj_sd_error','reach_adj_entropy_error','data_version',
'reach_adj_mean','reach_adj_sd','reach_adj_entropy_bits',
...Array.from({length:10},(_,i)=>'reach_adj_share_'+(i+1))]];for(const mi of indices())M.questions.forEach((item,qi)=>{const h=human(current,qi),m=modelStats(current,mi,qi),d=diff(m,h),post=adjustedStats(current,mi,qi);rows.push([state.country,$('#age').selectedOptions[0].text,$('#gender').selectedOptions[0].text,$('#politics').selectedOptions[0].text,$('#religion').selectedOptions[0].text,state.weight==='w'?'survey_weighted':'unweighted',state.sample,item.id,M.models[mi].label,h.n,h.eff,m.n,h.mean,m.mean,h.sd,m.sd,h.entropy,m.entropy,d.w1,d.mean,d.sd,d.entropy,...normalized(d,item.maximum).slice(1),...(adjusted(current,mi,qi)??[null,null,null,null]),M.version,
post?.mean,post?.sd,post?.entropy,...Array.from({length:10},(_,k)=>post?.p?.[k])]);});download(csv(rows),'text/csv;charset=utf-8','reach-response-comparison.csv');}
function exportReview(){if(!current)return;const packageRecord=rec=>({filters:rec.filters,items:M.questions.map((q,qi)=>({question:q.id,human:human(rec,qi),models:indices().map(i=>({model:M.models[i].label,stats:modelStats(rec,i,qi),comparison:diff(modelStats(rec,i,qi),human(rec,qi)),reachAdjustedMeanErrors:adjusted(rec,i,qi),reachAdjustedDistribution:adjustedStats(rec,i,qi)}))}))});download(JSON.stringify({artifact:'REACH Response Explorer',version:M.version,adjustedAggregation:'Mean score probabilities and mean errors are computed separately across 200 runs. Adjusted descriptive statistics use the displayed distribution.',adjustedMetricOrder:['W1','mean','SD','entropy'],fingerprint:M.fingerprint,exportedAt:new Date().toISOString(),decision:$('#decision').value,note:$('#note').value,current:packageRecord(current),groupA:pinned?packageRecord(pinned):null,reportingThreshold:{validN:50,effectiveN:30},interpretation:'Descriptive point estimates from separate human and LLM samples; unavailable distributions withheld; no population or causal inference.'},null,2),'application/json','reach-review-record.json');}

async function share(){saveURL();try{await navigator.clipboard.writeText(url().href);toast('View link copied, including the pinned comparison.');}catch{$('#share-url').value=url().href;$('#share-dialog').showModal();$('#share-url').select();}}
async function init(){if(!M||!F){$('#error').hidden=false;$('#error').textContent='Data catalog missing. Upload the complete site folder.';return;}
$('#country').innerHTML=M.countries.map(c=>`<option value="${esc(c.name)}">${esc(c.name)}</option>`).join('');$('#model').innerHTML='<option value="all">All five models</option>'+M.models.map((m,i)=>`<option value="${i}">${esc(m.label)}</option>`).join('');$('#question').innerHTML=M.categories.map((c,ci)=>`<optgroup label="${esc(c)}">${M.questions.filter(q=>q.category===ci).map(q=>`<option value="${q.id}">${esc(q.label)}</option>`).join('')}</optgroup>`).join('');const params=new URL(location.href).searchParams;
$('#adjust-model').innerHTML=M.models.map((m,i)=>'<option value="'+modelKeys[i]+'">'+esc(m.label)+'</option>').join('');
const legacy = params.has('age') && !params.has('sample');
if(legacy) {
  params.set('sample','evaluation');
  if(params.has('age') && params.get('age')!=='0'){
    params.set('age','0');
    $('#legacy').hidden=false;
  }
}
for(const key of ['country','model','age','gender','politics','religion','sample','weight','question']){const el=$('#'+key),v=params.get(key)??state[key];el.value=[...el.options].some(o=>o.value===v)?v:state[key];state[key]=el.value;el.addEventListener('change',()=>{state[key]=el.value;refresh();});}
if (params.get('distribution') === 'before') state.distribution = 'before';
$$('[data-distribution]').forEach(btn => btn.addEventListener('click', () => {
  state.distribution = btn.dataset.distribution;
  if (current) renderDetail();
  saveURL();
}));
if(params.has('view'))state.view=params.get('view');if(params.has('panel'))state.panel=params.get('panel');
const saved=params.get('groupA');if(saved){try{const f=JSON.parse(saved);
if(!f.sample && f.age!=='0')$('#legacy').hidden=false;
if(!f.sample && f.age==='0')f.sample='evaluation';
const valid=['full','evaluation'].includes(f.sample)&&M.countries.some(c=>c.name===f.country)&&['0','1','2','3'].includes(f.age)&&['0','1','2'].includes(f.gender)&&['0','1','2','3'].includes(f.politics)&&['0','1','2','3'].includes(f.religion)&&['w','u'].includes(f.weight);if(valid)pinned=record(f,await loadCountry(f.country));}catch{}}
$$('[data-view]').forEach(b=>b.addEventListener('click',()=>setView(b.dataset.view)));$$('[data-panel]').forEach(b=>b.addEventListener('click',()=>setPanel(b.dataset.panel)));
document.addEventListener('click',e=>{const go=e.target.closest('[data-go]');if(go){e.preventDefault();setView(go.dataset.go);window.scrollTo({top:0,behavior:'smooth'});}const item=e.target.closest('[data-question]');if(item){state.question=item.dataset.question;$('#question').value=state.question;setPanel('detail');render();saveURL();}if(e.target.closest('#unpin')){pinned=null;render();saveURL();}});
const toggle=$('#toggle-filters');
toggle.addEventListener('click',()=>toggle.setAttribute('aria-expanded',String(toggle.getAttribute('aria-expanded')!=='true')));
$('#age').addEventListener('change',()=>$('#legacy').hidden=true);
$('#reset').addEventListener('click',()=>{['age','gender','politics','religion'].forEach(k=>{state[k]='0';$('#'+k).value='0';});refresh();});$('#pin').addEventListener('click',()=>{if(!current)return;pinned=structuredClone(current);render();saveURL();toast('Group A pinned. Change a filter to compare with B.');});$('#next-question').addEventListener('click',()=>{state.question=M.questions[(M.questions.indexOf(q())+1)%15].id;$('#question').value=state.question;render();saveURL();});$('#export-csv').addEventListener('click',exportSummary);$('#export-record').addEventListener('click',exportReview);$('#print').addEventListener('click',()=>window.print());$('#share').addEventListener('click',share);$('#close-dialog').addEventListener('click',()=>$('#share-dialog').close());$('#export-adjustment').addEventListener('click',exportAdjustment);
$('#adjust-curve').addEventListener('click',event=>{
  const bar=event.target.closest('[data-budget]');
  if(!bar)return;
  const select=$('#sample-size');
  select.value=bar.dataset.budget;
  select.dispatchEvent(new Event('change'));
  $('#adjust-curve [aria-pressed="true"]').focus({preventScroll:true});
});
document.addEventListener('click',event=>{
  if(!event.target.closest('[data-case]'))return;
  event.preventDefault();
  state.caseScore=$('#case-score').value='1';
  setView('adjustment');
  $('#china-case').scrollIntoView();
});
const adjustmentControls={'case-score':'caseScore','matched-model':'matchedModel','matched-scope':'matchedScope','adjust-model':'adjustModel','adjust-scope':'adjustScope','sample-size':'sampleSize'};Object.entries(adjustmentControls).forEach(([id,key])=>{const el=$('#'+id),v=params.get(key)??state[key];el.value=[...el.options].some(o=>o.value===v)?v:state[key];state[key]=el.value;el.addEventListener('change',()=>{state[key]=el.value;renderAdjustment();saveURL();});});
try{$('#note').value=localStorage.getItem('reach-review-note')||'';$('#decision').value=localStorage.getItem('reach-review-decision')||'additional-validation';}catch{}
['note','decision'].forEach(id=>$('#'+id).addEventListener('input',()=>{try{localStorage.setItem('reach-review-'+id,$('#'+id).value);}catch{}}));
let resizeTimer;window.addEventListener('resize',()=>{clearTimeout(resizeTimer);resizeTimer=setTimeout(()=>{if(state.view==='explorer'&&current)renderDetail();},120);});renderMethods();setView(state.view);setPanel(state.panel);await refresh();}
init();
