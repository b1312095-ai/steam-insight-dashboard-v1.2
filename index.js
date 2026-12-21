
const PAGES = new Set(['overview','attention','studio','genre','platform','pricing','reviews']);
const HEADERS = {'content-type':'application/json; charset=utf-8','cache-control':'private, max-age=15','x-content-type-options':'nosniff'};
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:HEADERS});
const PRICE_LABELS={'免費':'免費','US$0.49–9.99':'$1-9','US$10–29.99':'$10-29','US$30–49.99':'$30-49','US$50以上':'$50+'};

function values(p,key){
 return p.getAll(key).flatMap(v=>v.split(',')).map(x=>x.trim()).filter(Boolean).slice(0,40)
}

function whereFrom(url){
 const p=url.searchParams,parts=[],args=[];
 const add=(s,...v)=>{parts.push(s);args.push(...v)};
 const yr=p.get('year')||'2016-2025';
 if(/^\d{4}-\d{4}$/.test(yr)){
  const [a,b]=yr.split('-').map(Number);
  if(a>=1997&&b<=2025&&a<=b)add('Release_Year BETWEEN ? AND ?',a,b)
 }
 else if(/^\d{4}$/.test(yr)){
  const y=Number(yr);
  if(y>=1997&&y<=2025)add('Release_Year = ?',y)
 }
 for(const [key,col] of [['genre','Primary_Genre'],['studio','Studio_Tier']]){
  const vs=values(p,key);
  if(vs.length)add(`${col} IN (${vs.map(()=>'?').join(',')})`,...vs)
 }
 const models=values(p,'model');
 if(models.length){
  const mapped=models.map(v=>v==='免費遊玩'?'免費 F2P':v==='付費購買'?'付費 Paid':v);
  add(`Monetization_Model IN (${mapped.map(()=>'?').join(',')})`,...mapped)
 }
 const prices=values(p,'price');
 if(prices.length){
  const mapped=prices.map(v=>PRICE_LABELS[v]||v);
  add(`Price_Tier IN (${mapped.map(()=>'?').join(',')})`,...mapped)
 }
 const platformMap={
  'Windows':'Windows=1 AND Mac=0 AND Linux=0',
  'Windows + Mac':'Windows=1 AND Mac=1 AND Linux=0',
  'Windows + Linux':'Windows=1 AND Mac=0 AND Linux=1',
  'Windows + Mac + Linux':'Windows=1 AND Mac=1 AND Linux=1',
  'Mac':'Windows=0 AND Mac=1 AND Linux=0',
  'Mac + Linux':'Windows=0 AND Mac=1 AND Linux=1',
  'Linux':'Windows=0 AND Mac=0 AND Linux=1'
 };
 const platforms=values(p,'platform');
 if(platforms.length){
  const clauses=platforms.map(x=>platformMap[x]).filter(Boolean);
  if(clauses.length)parts.push('('+clauses.join(' OR ')+')')
 }
 // 圖表交叉選取：欄位名稱只接受白名單，值一律以 SQL 參數綁定。
 const selectedField=p.get('xfield'),selectedValue=p.get('xvalue');
 const selectable={
  Release_Year:'Release_Year',
  Primary_Genre:'Primary_Genre',
  Studio_Tier:'Studio_Tier',
  Price_Tier:'Price_Tier',
  Monetization_Model:'Monetization_Model'
 };
 if(selectedField==='Platform_Combo'&&Object.hasOwn(platformMap,selectedValue||'')){
  parts.push('('+platformMap[selectedValue]+')')
 }
 else if(selectedField&&selectedValue!==null&&Object.hasOwn(selectable,selectedField)){
  add(`${selectable[selectedField]} = ?`,selectedValue)
 }
 return {sql:parts.length?'WHERE '+parts.join(' AND '):'',args};
}

// 散佈圖修正：以 X、Y 座標產生資料，不再讀取不存在的 label、value。
const chart=(title,rows,{wide=false,type='bar',xName='',yName='',hint='依目前篩選條件統計'}={})=>({
 title,
 wide,
 type,
 xName,
 yName,
 hint,
 labels:type==='scatter'?rows.map((_,i)=>String(i+1)):rows.map(x=>String(x.label)),
 values:type==='scatter'?rows.map(x=>x.y):rows.map(x=>x.value),
 points:type==='scatter'?rows.map(x=>[x.x,x.y]):undefined
});

export default {async fetch(req,env){
 const u=new URL(req.url);
 if(!u.pathname.startsWith('/api/'))return env.ASSETS.fetch(req);
 if(!env.DB)return json({error:'資料庫尚未設定'},503);
 const db=env.DB,
 all=async(s,a=[]) => (await db.prepare(s).bind(...a).all()).results||[],
 first=async(s,a=[])=>db.prepare(s).bind(...a).first();

 if(u.pathname==='/api/health')return json({ok:true});

 if(u.pathname==='/api/options'){
  const q=async col=>(await all(`SELECT DISTINCT ${col} v FROM games WHERE ${col} IS NOT NULL AND ${col}<>'' ORDER BY ${col}`)).map(x=>x.v);
  return json({
   genres:await q('Primary_Genre'),
   studios:await q('Studio_Tier'),
   models:['免費遊玩','付費購買'],
   prices:Object.keys(PRICE_LABELS),
   platforms:['Windows','Windows + Mac','Windows + Linux','Windows + Mac + Linux','Mac','Mac + Linux','Linux']
  });
 }

 const {sql,args}=whereFrom(u),
 base=`FROM games ${sql}`,
 countRow=await first(`SELECT COUNT(*) n ${base}`,args),
 count=countRow?.n||0;

 if(u.pathname==='/api/search'){
  const q=(u.searchParams.get('q')||'').trim().slice(0,100);
  if(q.length<2)return json({items:[],count:0});
  const pageRaw=Number(u.searchParams.get('page'));
  const limitRaw=Number(u.searchParams.get('limit'));
  const page=Math.max(1,Math.min(10000,Number.isFinite(pageRaw)&&pageRaw>0?Math.floor(pageRaw):1));
  const limit=Math.max(1,Math.min(50,Number.isFinite(limitRaw)&&limitRaw>0?Math.floor(limitRaw):20));
  const offset=(page-1)*limit;
  const f=whereFrom(u);
  const extra=f.sql?`${f.sql} AND Name LIKE ?`:'WHERE Name LIKE ?';
  const items=await all(`SELECT AppID,Name,Release_Year,Primary_Genre,Price,Positive_Rate FROM games ${extra} ORDER BY Name LIMIT ? OFFSET ?`,[...f.args,`%${q}%`,limit,offset]);
  return json({
   items,
   page,
   limit,
   count:(await first(`SELECT COUNT(*) n FROM games ${extra}`,[...f.args,`%${q}%`]))?.n||0
  });
 }

 const detail=u.pathname.match(/^\/api\/games\/(\d+)$/);
 if(detail){
  const g=await first('SELECT AppID,Name,Release_Date,Release_Year,Price,Primary_Genre,Studio_Tier,Positive,Negative,Total_Reviews,Positive_Rate,Est_Owners_Mid,Est_Revenue,Windows,Mac,Linux FROM games WHERE AppID=?',[Number(detail[1])]);
  return g?json(g):json({error:'找不到這款遊戲'},404)
 }

 const m=u.pathname.match(/^\/api\/dashboard\/([^/]+)$/);
 if(!m||!PAGES.has(m[1]))return json({error:'找不到 API'},404);

 const page=m[1],kpis=[],charts=[],insights=[];
 const kpiDefinitions={
  overview:['符合篩選條件的遊戲筆數。','所有遊戲 Price 的算術平均，免費遊戲以 US$0 納入。','正面評論總數 ÷ 正負面評論總數，屬評論數加權比率。','所有符合條件遊戲的 Total_Reviews 加總。'],
  attention:['Est_Owners_Mid 的中位數；代表單款遊戲估計擁有者數，不是去重玩家數。','Est_Revenue 加總；資料集估計值，不是 Steam 實際營收。','各遊戲 Total_Reviews 的算術平均。','所有符合條件遊戲的評論數加總。'],
  studio:['Studio_Tier 為獨立的遊戲筆數。','Studio_Tier 為非獨立的遊戲筆數。','獨立遊戲 Total_Reviews 的算術平均。','非獨立遊戲 Total_Reviews 的算術平均。'],
  genre:['篩選後有資料的主要遊戲類型數。','遊戲筆數最多的主要類型。','Total_Reviews 加總最多的主要類型。','各遊戲 Positive_Rate 的算術平均，不是評論數加權比率。'],
  platform:['Windows=1 的遊戲筆數。','Mac=1 的遊戲筆數。','Linux=1 的遊戲筆數。','Price=0 的遊戲筆數 ÷ 符合條件遊戲筆數。'],
  pricing:['所有遊戲 Price 的算術平均，免費遊戲以 US$0 納入。','僅 Price>0 的遊戲價格算術平均。','符合條件遊戲中的最高 Price。','僅 Price>0 且 Discount>0 的遊戲 Discount 算術平均。'],
  reviews:['正面評論總數 ÷ 正負面評論總數，屬評論數加權比率。','各遊戲 Positive_Rate 的算術平均，每款遊戲權重相同。','Positive 欄位加總。','Negative 欄位加總。']
 };

 const rankParam=u.searchParams.get('rank')||'10';
 // 榜單的「全部」最多回傳 200 款，避免單次請求輸出大量逐筆遊戲資料。
 const rankLimit=rankParam==='all'?200:Math.max(10,Math.min(50,Number(rankParam)||10));

 if(page==='overview'){
  const r=await first(`SELECT COUNT(*) n,AVG(Price) avgp,SUM(Positive)*1.0/NULLIF(SUM(Total_Reviews),0) rate,SUM(Total_Reviews) reviews ${base}`,args);
  kpis.push(r.n,r.avgp||0,r.rate||0,r.reviews||0);
  const y=await all(`SELECT Release_Year label,COUNT(*) value ${base} GROUP BY Release_Year ORDER BY Release_Year`,args);
  const f=await all(`SELECT CASE WHEN Price=0 THEN '免費遊玩' ELSE '付費購買' END label,COUNT(*) value ${base} GROUP BY 1`,args);
  const p=await all(`SELECT CASE Price_Tier WHEN '$1-9' THEN 'US$0.49–9.99' WHEN '$10-29' THEN 'US$10–29.99' WHEN '$30-49' THEN 'US$30–49.99' WHEN '$50+' THEN 'US$50以上' ELSE '免費' END label,COUNT(*) value ${base} GROUP BY Price_Tier ORDER BY MIN(Price)`,args);
  charts.push(
   chart('各年度發行遊戲數量',y,{wide:true}),
   chart('免費與付費遊戲數量分布',f,{type:'pie'}),
   chart('各價格區間遊戲數量',p)
  );
 }

 if(page==='attention'){
  // 中位數以排序後的中間一筆（奇數筆）或中間兩筆平均（偶數筆）計算。
  const med=await first(`WITH ranked AS (SELECT Est_Owners_Mid, ROW_NUMBER() OVER (ORDER BY Est_Owners_Mid) rn, COUNT(*) OVER () n FROM games ${sql?sql+' AND':'WHERE'} Est_Owners_Mid IS NOT NULL) SELECT AVG(Est_Owners_Mid) v FROM ranked WHERE rn IN ((n+1)/2,(n+2)/2)`,args);
  const r=await first(`SELECT SUM(Est_Revenue) revenue,AVG(Total_Reviews) avgrev,SUM(Total_Reviews) reviews ${base}`,args);
  kpis.push(med?.v||0,r.revenue||0,r.avgrev||0,r.reviews||0);
  const s=await all(`SELECT Total_Reviews x,Est_Revenue y FROM games ${sql} ORDER BY Total_Reviews DESC LIMIT 500`,args);
  const owners=await all(`SELECT CASE WHEN Price=0 THEN '免費遊玩' ELSE '付費購買' END label,AVG(Est_Owners_Mid) value FROM games ${sql} GROUP BY 1`,args);
  const top=await all(`SELECT Name label,Total_Reviews value FROM games ${sql} ORDER BY Total_Reviews DESC,AppID LIMIT ${rankLimit}`,args);
  const rev=await all(`SELECT Name label,Est_Revenue value FROM games ${sql} ORDER BY Est_Revenue DESC,AppID LIMIT ${rankLimit}`,args);
  charts.push(
   chart('玩家評論數與預估營收關係',s,{type:'scatter',wide:true,xName:'玩家評論數',yName:'預估營收（US$）'}),
   chart('免費與付費遊戲預估擁有者數比較',owners),
   chart('玩家評論數最高遊戲',top),
   chart('預估營收最高遊戲',rev)
  );
 }

 if(page==='studio'){
  const r=await all(`SELECT Studio_Tier s,COUNT(*) n,AVG(Total_Reviews) avg,SUM(Total_Reviews) reviews,AVG(Positive_Rate) rate ${base} GROUP BY Studio_Tier`,args),
  a=r.find(x=>x.s==='獨立')||{},
  b=r.find(x=>x.s==='非獨立')||{};
  kpis.push(a.n||0,b.n||0,a.avg||0,b.avg||0);
  for(const [t,key] of [['獨立與非獨立遊戲數量','n'],['不同工作室類型總評論數','reviews'],['不同工作室類型平均評論數','avg'],['不同工作室類型平均好評率','rate']]){
   charts.push(chart(t,r.map(x=>({label:x.s,value:x[key]}))))
  }
 }

 if(page==='genre'){
  const r=await all(`SELECT Primary_Genre g,COUNT(*) n,SUM(Total_Reviews) reviews,AVG(Total_Reviews) avg,AVG(Positive_Rate) rate ${base} GROUP BY Primary_Genre`,args);
  const max=key=>[...r].sort((a,b)=>b[key]-a[key])[0];
  const overall=await first(`SELECT AVG(Positive_Rate) v ${base}`,args);
  kpis.push(r.length,max('n')?.g||'-',max('reviews')?.g||'-',overall?.v||0);
  for(const [t,key] of [['各分類遊戲數量','n'],['各分類評論總數','reviews'],['各分類平均評論數','avg'],['各分類平均好評率','rate']]){
   const sorted=[...r].sort((a,b)=>b[key]-a[key]||a.g.localeCompare(b.g));
   charts.push(chart(t,sorted.slice(0,rankLimit).map(x=>({label:x.g,value:x[key]}))))
  }
 }

 if(page==='platform'){
  const r=await first(`SELECT SUM(Windows) w,SUM(Mac) m,SUM(Linux) l,AVG(CASE WHEN Price=0 THEN 1.0 ELSE 0 END) free ${base}`,args);
  kpis.push(r.w||0,r.m||0,r.l||0,r.free||0);
  const combos=await all(`SELECT CASE WHEN Windows=1 AND Mac=0 AND Linux=0 THEN 'Windows' WHEN Windows=1 AND Mac=1 AND Linux=0 THEN 'Windows + Mac' WHEN Windows=1 AND Mac=0 AND Linux=1 THEN 'Windows + Linux' WHEN Windows=1 AND Mac=1 AND Linux=1 THEN 'Windows + Mac + Linux' WHEN Windows=0 AND Mac=1 AND Linux=0 THEN 'Mac' WHEN Windows=0 AND Mac=1 AND Linux=1 THEN 'Mac + Linux' WHEN Windows=0 AND Mac=0 AND Linux=1 THEN 'Linux' ELSE '未提供平台' END label,COUNT(*) value,AVG(Est_Owners_Mid) owners,AVG(Total_Reviews) reviews FROM games ${sql} GROUP BY label ORDER BY value DESC`,args);
  const free=await all(`SELECT CASE WHEN Price=0 THEN '免費遊玩' ELSE '付費購買' END label,AVG(Positive_Rate) value ${base} GROUP BY 1`,args);
  charts.push(
   chart('Windows、macOS 與 Linux 支援遊戲數量',[{label:'Windows',value:r.w},{label:'macOS',value:r.m},{label:'Linux',value:r.l}]),
   chart('平台支援組合分布',combos),
   chart('不同平台組合平均預估擁有者數',combos.map(x=>({label:x.label,value:x.owners}))),
   chart('不同平台組合平均評論數',combos.map(x=>({label:x.label,value:x.reviews}))),
   chart('免費與付費遊戲平均好評率',free)
  );
 }

 if(page==='pricing'){
  const r=await first(`SELECT AVG(Price) avgp,AVG(CASE WHEN Price>0 THEN Price END) paid,MAX(Price) maxp,AVG(CASE WHEN Price>0 AND Discount>0 THEN Discount END) disc ${base}`,args);
  kpis.push(r.avgp||0,r.paid||0,r.maxp||0,(r.disc||0)/100);
  const p=await all(`SELECT CASE Price_Tier WHEN '$1-9' THEN 'US$0.49–9.99' WHEN '$10-29' THEN 'US$10–29.99' WHEN '$30-49' THEN 'US$30–49.99' WHEN '$50+' THEN 'US$50以上' ELSE '免費' END label,COUNT(*) value,AVG(Positive_Rate) rate,MIN(Price) minp ${base} GROUP BY Price_Tier ORDER BY minp`,args);
  const genreRows=await all(`SELECT Primary_Genre genre,Price_Tier tier,COUNT(*) value FROM games ${sql?sql+' AND':'WHERE'} Primary_Genre IS NOT NULL GROUP BY Primary_Genre,Price_Tier ORDER BY Primary_Genre`,args);
  const tiers=['免費','$1-9','$10-29','$30-49','$50+'];
  const genreNames=[...new Set(genreRows.map(x=>x.genre))];
  const genreSeries=tiers.map(tier=>({
   name:({'免費':'免費','$1-9':'US$0.49–9.99','$10-29':'US$10–29.99','$30-49':'US$30–49.99','$50+':'US$50以上'})[tier],
   data:genreNames.map(name=>genreRows.find(x=>x.genre===name&&x.tier===tier)?.value||0)
  }));
  const scatter=await all(`SELECT Discount x,Total_Reviews y FROM games ${sql?sql+' AND':'WHERE'} Price>0 AND Discount>0 ORDER BY Total_Reviews DESC LIMIT 500`,args);
  charts.push(
   chart('各價格區間遊戲數量',p),
   chart('不同價格區間平均好評率',p.map(x=>({label:x.label,value:x.rate}))),
   {...chart('付費遊戲折扣幅度與評論數關係',scatter,{type:'scatter',wide:true,xName:'折扣（%）',yName:'玩家評論數'}),points:scatter.map(x=>[x.x,x.y])},
   {title:'各遊戲分類價格區間分布',type:'bar',wide:true,labels:genreNames,series:genreSeries,stacked:true,hint:'各分類不同價格區間的遊戲數量'}
  );
 }

 if(page==='reviews'){
  const r=await first(`SELECT SUM(Positive)*1.0/NULLIF(SUM(Total_Reviews),0) weighted,AVG(Positive_Rate) avg,SUM(Positive) pos,SUM(Negative) neg ${base}`,args);
  kpis.push(r.weighted||0,r.avg||0,r.pos||0,r.neg||0);
  const g=await all(`SELECT Primary_Genre label,AVG(Positive_Rate) value ${base} GROUP BY Primary_Genre ORDER BY value DESC LIMIT ${rankLimit}`,args),
  y=await all(`SELECT Release_Year label,AVG(Positive_Rate) value ${base} GROUP BY Release_Year ORDER BY Release_Year`,args);
  const pn=await all(`SELECT Primary_Genre label,SUM(Positive) positive,SUM(Negative) negative ${base} GROUP BY Primary_Genre ORDER BY SUM(Total_Reviews) DESC LIMIT ${rankLimit}`,args);
  const s=await all(`SELECT Total_Reviews x,Positive_Rate y FROM games ${sql} ORDER BY Total_Reviews DESC LIMIT 500`,args);
  const top=await all(`SELECT Name label,Primary_Genre genre,Positive_Rate rate,Total_Reviews reviews,Price price FROM games ${sql?sql+' AND':'WHERE'} Total_Reviews>=50 ORDER BY Positive_Rate DESC,Total_Reviews DESC,AppID LIMIT ${rankLimit}`,args);
  charts.push(
   chart('各分類平均好評率',g),
   chart('各年度遊戲平均好評率變化',y,{type:'line'}),
   {title:'各分類正面與負面評論數',labels:pn.map(x=>x.label),series:[{name:'正面評論',data:pn.map(x=>x.positive)},{name:'負面評論',data:pn.map(x=>x.negative)}]},
   chart('評論數與好評率關係',s,{type:'scatter',wide:true,xName:'玩家評論數',yName:'好評率'}),
   {title:'高口碑遊戲排行榜',type:'table',rows:top}
  );
 }

 // 以本頁已計算的結果產生精簡觀察；不額外輸出逐筆遊戲資料。
 if(page==='overview'&&charts.length>=3){
  const topYear=charts[0].labels.map((label,i)=>({label,value:charts[0].values[i]})).sort((a,b)=>b.value-a.value)[0];
  const free=charts[1].labels.map((label,i)=>({label,value:charts[1].values[i]}));
  if(topYear)insights.push(`發行量最高的年份為 ${topYear.label} 年，共 ${topYear.value.toLocaleString('zh-TW')} 款。`);
  if(free.length)insights.push(`目前篩選下，免費與付費遊戲分布為 ${free.map(x=>`${x.label} ${x.value.toLocaleString('zh-TW')} 款`).join('、')}。`);
 }
 if(page==='studio'&&charts.length){
  const rows=charts[0].labels.map((label,i)=>({label,value:charts[0].values[i]})).sort((a,b)=>b.value-a.value);
  if(rows.length)insights.push(`遊戲數量較多的工作室類型為「${rows[0].label}」，共 ${Number(rows[0].value).toLocaleString('zh-TW')} 款。`)
 }
 if(page==='genre'&&charts.length){
  const rows=charts[0].labels.map((label,i)=>({label,value:charts[0].values[i]}));
  if(rows.length)insights.push(`目前遊戲數量最多的主要類型為「${rows[0].label}」。`)
 }
 if(page==='pricing'&&charts.length){
  const rows=charts[0].labels.map((label,i)=>({label,value:charts[0].values[i]})).sort((a,b)=>b.value-a.value);
  if(rows.length)insights.push(`遊戲數量最多的價格區間為「${rows[0].label}」，共 ${Number(rows[0].value).toLocaleString('zh-TW')} 款。`)
 }
 if(page==='reviews'&&charts.length){
  const rows=charts[0].labels.map((label,i)=>({label,value:charts[0].values[i]})).sort((a,b)=>b.value-a.value);
  if(rows.length)insights.push(`平均好評率最高的主要類型為「${rows[0].label}」。`)
 }

 return json({count,kpis,kpiDefinitions:kpiDefinitions[page]||[],charts,insights,filters:Object.fromEntries(u.searchParams)});
}};
