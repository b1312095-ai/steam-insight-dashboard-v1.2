import React,{useEffect,useMemo,useRef,useState} from 'react';
import { staticApiFetch } from './static-api.js';
import ReactECharts from 'echarts-for-react';
import {LayoutDashboard,Users,Building2,Tags,Monitor,Tags as PriceIcon,Star,Search,RefreshCw,ChevronDown,Database,Menu,Info,Download} from 'lucide-react';

const pages=[
 ['overview','市場總覽','觀察 Steam 遊戲發行數量、價格結構與免費遊戲分布。',LayoutDashboard],
 ['attention','玩家關注度與預估營收','比較玩家關注度、預估擁有者數與預估營收。',Users],
 ['studio','工作室類型比較','比較獨立與非獨立工作室的遊戲數量、評論及評價。',Building2],
 ['genre','遊戲類型與玩家偏好','觀察不同主要遊戲類型的市場規模與玩家評價。',Tags],
 ['platform','跨平台與免費遊戲','分析 Windows、macOS、Linux 支援情況及免費付費差異。',Monitor],
 ['pricing','遊戲定價與折扣','探索價格分布、折扣幅度與玩家評價的關係。',PriceIcon],
 ['reviews','遊戲評價與玩家滿意度','分析正負面評論、好評率及不同類型的評價表現。',Star]
];
const fmt=(n)=>Number(n||0).toLocaleString('zh-TW');
const money=(n)=>'US$'+Number(n||0).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
const labels={overview:['遊戲總數','全體遊戲平均價格','整體加權好評率','玩家評論總數'],attention:['單款遊戲預估擁有者數中位數','預估營收加總','平均單款遊戲評論數','評論總數'],studio:['獨立遊戲數','非獨立遊戲數','獨立遊戲平均評論數','非獨立遊戲平均評論數'],genre:['主要分類數量','遊戲數量最多分類','玩家評論最多分類','平均遊戲好評率'],platform:['Windows 支援遊戲數','macOS 支援遊戲數','Linux 支援遊戲數','免費遊戲比例'],pricing:['全體遊戲平均價格','付費遊戲平均價格','最高遊戲價格','有折扣付費遊戲平均折扣'],reviews:['整體加權好評率','遊戲平均好評率','正面評論總數','負面評論總數']};
const genreNames = {
  'Accounting':'會計',
  'Action':'動作',
  'Adventure':'冒險',
  'Animation & Modeling':'動畫與建模',
  'Audio Production':'音訊製作',
  'Casual':'休閒',
  'Design & Illustration':'設計與插畫',
  'Early Access':'搶先體驗',
  'Education':'教育',
  'Free To Play':'免費遊玩',
  'Game Development':'遊戲開發',
  'Gore':'血腥',
  'Indie':'獨立遊戲',
  'Massively Multiplayer':'大型多人線上',
  'Nudity':'裸露',
  'Photo Editing':'照片編輯',
  'RPG':'角色扮演',
  'Racing':'競速',
  'Sexual Content':'色情內容',
  'Simulation':'模擬',
  'Software Training':'軟體訓練',
  'Sports':'體育',
  'Strategy':'策略',
  'Utilities':'工具',
  'Video Production':'影片製作',
  'Violent':'暴力',
  'Web Publishing':'網頁發布',
  '未分類':'未分類'
};
const genreOriginals = Object.fromEntries(Object.entries(genreNames).map(([en,zh])=>[zh,en]));
const genreLabel = value => genreNames[value] || value || '未分類';
const genreValue = value => genreOriginals[value] || value;
const fallback={kpis:[0,0,0,0],charts:[]};
const chartTypeLabels={bar:'長條圖',line:'折線圖',pie:'圓餅圖',scatter:'散佈圖',table:'排行榜表格'};
function App(){
 const [showHome,setShowHome]=useState(true);
 const chartRefs=useRef({}); const [detail,setDetail]=useState(null),[searchResults,setSearchResults]=useState([]),[searchPage,setSearchPage]=useState(1),[searchCount,setSearchCount]=useState(0),[searchBusy,setSearchBusy]=useState(false),[fullChart,setFullChart]=useState(null),[chartInfo,setChartInfo]=useState(null),[retryToken,setRetryToken]=useState(0);
 const [page,setPage]=useState('overview'),[rank,setRank]=useState('10'),[filters,setFilters]=useState({year:'2016-2025',genre:'',studio:'',model:'',price:'',platform:''}),[chartSelection,setChartSelection]=useState(null),[options,setOptions]=useState({genres:[],studios:[],models:[],prices:[],platforms:[]}),[data,setData]=useState(fallback),[loading,setLoading]=useState(true),[error,setError]=useState(''),[mobile,setMobile]=useState(false),[search,setSearch]=useState('');
 useEffect(()=>{staticApiFetch('/api/options').then(r=>r.ok?r.json():Promise.reject()).then(setOptions).catch(()=>{});},[]);
 const params=useMemo(()=>{const q=new URLSearchParams();Object.entries(filters).filter(([,v])=>v).forEach(([k,v])=>q.set(k,v));if(chartSelection){q.set('xfield',chartSelection.field);q.set('xvalue',chartSelection.value)}q.set('rank',rank);return q},[filters,chartSelection,rank]);
 useEffect(()=>{setSearchResults([]);setSearchCount(0);setSearchPage(1);},[params]);
 useEffect(()=>{let live=true;setLoading(true);setError('');staticApiFetch(`/api/dashboard/${page}?${params}`).then(async r=>{if(!r.ok){const detail=await r.json().catch(()=>({}));throw new Error(detail.error||`靜態資料讀取失敗（HTTP ${r.status}）`)}return r.json()}).then(d=>{if(live)setData(d)}).catch(e=>{if(live){setData(fallback);setError(e?.message||'無法載入 GitHub Pages 靜態資料，請確認網路連線後重試。')}}).finally(()=>live&&setLoading(false));return()=>{live=false}},[page,params,retryToken]);
 const active=pages.find(p=>p[0]===page); const Icon=active[3];
 const set=(k,v)=>setFilters(s=>({...s,[k]:v}));
 const reset=()=>{setFilters({year:'2016-2025',genre:'',studio:'',model:'',price:'',platform:''});setChartSelection(null)};
 const runSearch=async(nextPage=1)=>{if(search.trim().length<2)return;setSearchBusy(true);try{const q=new URLSearchParams(params);q.set('q',search.trim());q.set('page',String(nextPage));q.set('limit','20');const r=await staticApiFetch(`/api/search?${q}`);if(!r.ok)throw new Error();const d=await r.json();setSearchResults(d.items||[]);setSearchCount(d.count||0);setSearchPage(nextPage)}catch{setSearchResults([]);setSearchCount(0)}finally{setSearchBusy(false)}};
 const openDetail=async(id)=>{try{const r=await staticApiFetch(`/api/games/${id}`);if(!r.ok)throw new Error();setDetail(await r.json())}catch{setDetail({Name:'無法載入遊戲資料'})}};
 const downloadCsv=()=>{const rows=(data.charts||[]).filter(c=>c.type!=='table').flatMap(c=>c.series?.length?c.labels.map((label,i)=>c.series.map(series=>({圖表:c.title,分類:label,系列:series.name,數值:series.data?.[i]??''}))).flat():(c.labels||[]).map((label,i)=>({圖表:c.title,分類:label,系列:'',數值:c.values?.[i]??''}))); if(!rows.length)return;const csv='\ufeff'+['圖表,分類,系列,統計值',...rows.map(r=>[r.圖表,r.分類,r.系列||'',r.數值].map(v=>'"'+String(v).replaceAll('"','""')+'"').join(','))].join('\r\n');const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));a.download=`Steam_統計彙總_${new Date().toISOString().slice(0,10)}.csv`;a.click();URL.revokeObjectURL(a.href)};
 const downloadPng=(i)=>{const chart=chartRefs.current[i];if(!chart)return;const a=document.createElement('a');a.href=chart.getDataURL({type:'png',pixelRatio:2,backgroundColor:'#ffffff'});a.download=`Steam_圖表_${i+1}.png`;a.click()};
 const select=(key,label,items)=> <label className="filter"><span>{label}</span><select multiple value={filters[key]?filters[key].split(','):[]} onChange={e=>set(key,Array.from(e.target.selectedOptions).map(o=>o.value).join(','))}><option value="" disabled>按住 Ctrl 可複選</option>{(items||[]).map(x=><option key={x} value={x}>{key==='genre'?genreLabel(x):x}</option>)}</select></label>;
 const chartField=(title)=>{if(title.includes('平台支援組合分布'))return 'Platform_Combo';if(title.includes('年度'))return 'Release_Year';if(title.includes('分類')||title.includes('類型'))return 'Primary_Genre';if(title.includes('工作室'))return 'Studio_Tier';if(title.includes('價格區間'))return 'Price_Tier';if(title.includes('免費與付費'))return 'Monetization_Model';return null};
 const chartEvents=(c)=>({click:(event)=>{const field=chartField(c.title);if(!field||event?.name==null)return;let value=String(event.name);if(field==='Primary_Genre')value=genreValue(value);if(field==='Release_Year'&&!/^\d{4}$/.test(value))return;if(field==='Monetization_Model')value=value==='免費遊玩'?'免費 F2P':value==='付費購買'?'付費 Paid':value;if(field==='Price_Tier')value=({'免費':'免費','$0':'免費','US$0.49–9.99':'$1-9','US$10–29.99':'$10-29','US$30–49.99':'$30-49','US$50以上':'$50+'})[value]||value;setChartSelection(current=>current?.field===field&&current?.value===value?null:{field,value,label:event.name})}});
 const chartOption=(c)=>{const colors=['#1E5B91','#4B91C8','#8A9BAD','#36A6A0','#E69A45'];const genreChart=chartField(c.title)==='Primary_Genre';if(c.type==='pie')return {color:colors,tooltip:{trigger:'item',formatter:'{b}: {c} ({d}%)'},legend:{bottom:0},series:[{type:'pie',radius:['42%','70%'],data:(c.labels||[]).map((name,i)=>({name:genreChart?genreLabel(name):name,value:c.values?.[i]||0})),label:{formatter:'{b}\n{d}%'}}]};const percent=c.title?.includes('好評率');
const scatterXPercent=c.type==='scatter'&&c.xName?.includes('折扣');
const scatterYPercent=c.type==='scatter'&&c.yName?.includes('好評率');
return {color:colors,tooltip:{
  trigger:c.type==='scatter'?'item':'axis',
  formatter:c.type==='scatter'?(params)=>{
    const v=params.value||[];
    const x=Number(v[0]);
    const y=Number(v[1]);
    return `${c.xName||'X'}：${x.toLocaleString('zh-TW',{maximumFractionDigits:1})}${scatterXPercent?'%':''}<br/>${c.yName||'Y'}：${scatterYPercent?(y*100).toFixed(1)+'%':y.toLocaleString('zh-TW',{maximumFractionDigits:1})}`;
  }:undefined,
  valueFormatter:(value)=>percent
    ?(Number(value)*100).toFixed(1)+'%'
    :Number(value).toLocaleString('zh-TW',{maximumFractionDigits:1})
},legend:c.series?{top:0}:undefined,grid:{left:58,right:22,top:32,bottom:54,containLabel:true},xAxis:c.type==='scatter'?{type:'value',name:c.xName||'',axisLabel:{
  color:'#63758a',
  formatter:scatterXPercent?(v=>Number(v).toFixed(1)+'%'):undefined
}}:{type:'category',data:genreChart?(c.labels||[]).map(genreLabel):(c.labels||[]),axisLabel:{color:'#63758a',rotate:(c.labels||[]).length>8?25:0}},yAxis:{type:'value',name:c.yName||'',axisLabel:{color:'#63758a',formatter:(percent||scatterYPercent)?(v=>(v*100).toFixed(1)+'%'):undefined},splitLine:{lineStyle:{color:'#e8eef4'}}},series:c.series?c.series.map((s)=>({name:s.name,type:'bar',data:s.data,barMaxWidth:28,stack:c.stacked?'total':undefined})):[{type:c.type==='scatter'?'scatter':c.type||'bar',data:c.type==='scatter'?(c.points||[]):(c.values||[]),smooth:false,itemStyle:{borderRadius:c.type==='line'||c.type==='scatter'?0:[5,5,0,0]},areaStyle:c.type==='line'?{opacity:.06}:undefined}]}};
 return showHome ? <div className="home-page">
  <section className="home-hero">
    <div className="home-brand">S <span>STEAM INSIGHT</span></div>
    <div className="home-content">
      <div className="home-eyebrow">STEAM MARKET ANALYTICS</div>
      <h1>Steam 遊戲數據<br/>視覺化分析</h1>
      <p>探索 Steam 遊戲市場、玩家偏好、遊戲定價與評價趨勢。</p>
      <button className="home-start" onClick={()=>setShowHome(false)}>開始探索 <span>→</span></button>
      <div className="home-meta">1997–2025　·　Kaggle Steam Games Dataset　·　學校專題報告</div>
    </div>
  </section>
</div> : <div className="app"><aside className={`sidebar ${mobile?'open':''}`}><div className="brand"><div className="brand-mark">S</div><div><b>STEAM INSIGHT</b><small>遊戲數據視覺化</small></div></div><div className="nav-caption">分析主題</div>{pages.map(([id,name,,I])=><button key={id} className={`nav-item ${page===id?'active':''}`} onClick={()=>{setPage(id);setMobile(false)}}><I size={18}/><span>{name}</span></button>)}<div className="side-bottom"><div className="side-note"><Database size={16}/><span>資料來源<br/>Kaggle · Steam Games Dataset</span></div><small>學校報告展示用途</small></div></aside>
 <main className="main"><header className="topbar"><button className="mobile-menu" onClick={()=>setMobile(!mobile)}><Menu/></button><div className="crumb">Steam 遊戲數據視覺化 <span>/</span> {active[1]}</div><div className="top-tag">PROJECT REPORT</div></header><section className="content"><div className="heading"><div><div className="eyebrow">STEAM MARKET ANALYTICS</div><h1><Icon size={26}/>{active[1]}</h1><p>{active[2]}</p></div><button className="reset" onClick={reset}><RefreshCw size={15}/> 重設篩選</button></div>
 <div className="filters"><label className="filter"><span>發行年份</span><select value={filters.year} onChange={e=>set('year',e.target.value)}><option value="2016-2025">2016–2025（預設）</option><option value="2016-2020">2016–2020</option><option value="2021-2025">2021–2025</option><option value="">全部年份</option>{Array.from({length:29},(_,i)=>1997+i).map(y=><option key={y} value={String(y)}>{y}</option>)}</select></label>{select('genre','遊戲類型',options.genres)}{select('studio','工作室類型',options.studios)}{select('model','遊戲收費類型',options.models)}{select('price','價格區間',options.prices)}{select('platform','平台支援組合',options.platforms)}</div>
 <div className="search-panel"><div className="search-title"><div><b>搜尋 Steam 遊戲</b><small>依目前全站篩選條件搜尋；輸入至少兩個字</small></div><div className="search-controls"><input value={search} onChange={e=>setSearch(e.target.value)} onKeyDown={e=>e.key==='Enter'&&runSearch(1)} placeholder="輸入遊戲名稱…"/><button onClick={()=>runSearch(1)} disabled={searchBusy||search.trim().length<2}>{searchBusy?'搜尋中':'搜尋'}</button></div></div>{searchResults.length>0&&<><div className="search-results">{searchResults.map(g=><button key={g.AppID} className="search-result" onClick={()=>openDetail(g.AppID)}><b>{g.Name}</b><span>{g.Release_Year||'年份未提供'} · {genreLabel(g.Primary_Genre)} · {money(g.Price)} · 好評率 {(Number(g.Positive_Rate)*100).toFixed(1)}%</span></button>)}</div><div className="pagination"><span>共 {fmt(searchCount)} 筆</span><button disabled={searchPage<=1||searchBusy} onClick={()=>runSearch(searchPage-1)}>上一頁</button><span>第 {searchPage} 頁</span><button disabled={searchPage*20>=searchCount||searchBusy} onClick={()=>runSearch(searchPage+1)}>下一頁</button></div></>}{search.trim().length>=2&&!searchBusy&&searchResults.length===0&&<small className="muted">沒有找到符合條件的遊戲，請調整搜尋文字或目前的篩選條件。</small>}</div>
 <div className="result-line"><span>目前篩選條件</span><b>{filters.year==='2016-2025'?'2016–2025':filters.year||'全部年份'}</b><span className="dot"/>符合條件的遊戲數量：<b>{loading?'載入中…':fmt(data.count||0)}</b></div>
 {chartSelection&&<div className="cross-filter"><span>圖表交叉選取：<b>{chartSelection.label}</b></span><button onClick={()=>setChartSelection(null)}>清除此圖表選取 ×</button></div>}
 {error&&<div className="notice"><Info size={18}/><div><b>靜態資料載入失敗</b><p>{error}。可重新載入資料，或稍後再試。</p><button className="retry-btn" onClick={()=>setRetryToken(v=>v+1)}>重新載入資料</button></div></div>}
 <div className="kpi-grid">{(data.kpis||fallback.kpis).map((v,i)=><div className="kpi" key={i}><span>{(labels[page]||labels.overview)[i]}</span><strong>{loading?'—':typeof v==='string'?v:page==='overview'&&i===1||page==='pricing'&&i<3?money(v):page==='overview'&&i===2||page==='reviews'&&i<2||page==='platform'&&i===3||page==='pricing'&&i===3?(Number(v)*100).toFixed(1)+'%':fmt(v)}</strong><small>{data.kpiDefinitions?.[i]||'依目前篩選條件動態計算'}</small></div>)}</div>
 <div className="section-title"><div><h2>本頁重點觀察</h2><p>依目前篩選結果更新，最多顯示三項</p></div></div><div className="insight">{loading?'正在整理目前篩選結果…':(data.insights||['資料載入後，這裡會顯示本頁主要數據觀察。']).slice(0,3).map((x,i)=><span key={i}>{x}</span>)}</div>
 <div className="section-title"><div><h2>圖表分析</h2><p>圖表可匯出 PNG；CSV 僅包含統計彙總，不含逐筆遊戲資料</p></div><div className="chart-toolbar"><label>排行榜顯示<select value={rank} onChange={e=>setRank(e.target.value)}><option value="10">前 10 名</option><option value="20">前 20 名</option><option value="50">前 50 名</option><option value="all">全部分類／最多 200 款遊戲</option></select></label><button className="export-btn" onClick={downloadCsv} disabled={!data.charts?.length}>匯出統計 CSV</button></div></div><div className="chart-grid">{(data.charts||[]).map((c,i)=><article className={`chart-card ${c.wide?'wide':''}`} key={i}><div className="chart-head"><div><h3>{c.title}</h3><p>{c.hint||'可將游標移至圖表查看數值'}</p></div><div className="chart-actions"><button title="匯出 PNG" onClick={()=>downloadPng(i)}><Download size={15}/></button><button title="放大檢視" onClick={()=>setFullChart(i)}>⛶</button><button title="圖表資訊" aria-label={`查看${c.title}的圖表資訊`} onClick={()=>setChartInfo(c)}><Info size={16}/></button></div></div>{c.type==='table'?<div className="table-wrap"><table><thead><tr><th>遊戲名稱</th><th>主要類型</th><th>好評率</th><th>評論數</th><th>價格</th></tr></thead><tbody>{(c.rows||[]).map((r,j)=><tr key={j}><td>{r.label}</td><td>{r.genre?genreLabel(r.genre):'未提供'}</td><td>{(Number(r.rate)*100).toFixed(1)}%</td><td>{fmt(r.reviews)}</td><td>{money(r.price)}</td></tr>)}</tbody></table></div>:<ReactECharts option={chartOption(c)} style={{height:300}} notMerge onEvents={chartEvents(c)} onChartReady={instance=>{chartRefs.current[i]=instance}}/>}</article>)}{!data.charts?.length&&<div className="empty-chart">{loading?'圖表載入中…':'目前篩選條件沒有可顯示的圖表資料，請調整篩選條件後再試。'}</div>}</div>
 <div className="section-title"><div><h2>資料來源與更新資訊</h2><p>資料來源及統計定義</p></div></div><div className="source-card"><div><b>Steam Games Dataset</b><p>作者：FronkonGames · 平台：Kaggle</p><a href="https://www.kaggle.com/datasets/fronkongames/steam-games-dataset" target="_blank" rel="noreferrer">查看原始資料集 ↗</a></div><div><b>資料涵蓋期間</b><p>1997–2025（2025 年資料可能尚未完整）</p></div><div><b>授權狀態</b><p>資料集頁面標示 MIT；上游資料及遊戲圖片權利仍需獨立確認。</p></div></div>
 </section>{detail&&<div className="overlay" onClick={()=>setDetail(null)}><section className="detail-panel" onClick={e=>e.stopPropagation()}><button className="close" onClick={()=>setDetail(null)}>×</button><div className="eyebrow">GAME DETAILS</div><h2>{detail.Name}</h2><p className="muted">AppID：{detail.AppID}</p><div className="detail-grid">{[['發行日期',detail.Release_Date],['發行年份',detail.Release_Year],['價格',money(detail.Price)],['主要類型',genreLabel(detail.Primary_Genre)],['工作室類型',detail.Studio_Tier],['正面評論',fmt(detail.Positive)],['負面評論',fmt(detail.Negative)],['總評論數',fmt(detail.Total_Reviews)],['好評率',(Number(detail.Positive_Rate||0)*100).toFixed(1)+'%'],['預估擁有者數',fmt(detail.Est_Owners_Mid)],['預估營收',money(detail.Est_Revenue)],['平台支援',[detail.Windows&&'Windows',detail.Mac&&'macOS',detail.Linux&&'Linux'].filter(Boolean).join('、')||'未提供']].map(([k,v])=><div key={k}><small>{k}</small><b>{v??'未提供'}</b></div>)}</div><p className="muted detail-note">預估擁有者數及預估營收為估計值，並非實際銷售或不重複玩家人數。</p></section></div>}{chartInfo&&<div className="overlay" onClick={()=>setChartInfo(null)}><section className="info-panel" onClick={e=>e.stopPropagation()}><button className="close" onClick={()=>setChartInfo(null)}>×</button><div className="eyebrow">CHART GUIDE</div><h2>{chartInfo.title}</h2><p className="info-description">{chartInfo.hint||'依目前篩選條件彙整。'}</p><div className="chart-info-grid"><div><small>圖表形式</small><b>{chartTypeLabels[chartInfo.type||'bar']||'長條圖'}</b></div><div><small>顯示項目</small><b>{fmt(chartInfo.type==='table'?(chartInfo.rows||[]).length:(chartInfo.labels||[]).length)} 項</b></div><div><small>統計範圍</small><b>目前篩選條件</b></div></div><p className="info-note">{chartInfo.title.includes('預估')?'預估擁有者數與預估營收為資料集估計值，並非 Steam 實際銷售或不重複玩家數。':'圖表數值會依年份、遊戲類型、工作室、收費方式、價格及平台篩選條件更新。'}</p></section></div>}{fullChart!==null&&<div className="overlay" onClick={()=>setFullChart(null)}><section className="fullscreen-panel" onClick={e=>e.stopPropagation()}><button className="close" onClick={()=>setFullChart(null)}>×</button><h2>{data.charts?.[fullChart]?.title}</h2>{data.charts?.[fullChart]?.type==='table'?<div className="table-wrap"><table><thead><tr><th>遊戲名稱</th><th>主要類型</th><th>好評率</th><th>評論數</th><th>價格</th></tr></thead><tbody>{(data.charts[fullChart].rows||[]).map((r,j)=><tr key={j}><td>{r.label}</td><td>{r.genre?genreLabel(r.genre):'未提供'}</td><td>{(Number(r.rate)*100).toFixed(1)}%</td><td>{fmt(r.reviews)}</td><td>{money(r.price)}</td></tr>)}</tbody></table></div>:<ReactECharts option={chartOption(data.charts[fullChart])} style={{height:'75vh'}} notMerge onEvents={chartEvents(data.charts[fullChart])}/>}</section></div>}<footer>Steam 遊戲數據視覺化 · 學校報告展示用途 <span>資料來源：FronkonGames / Kaggle</span></footer></main></div>
}
export default App;
