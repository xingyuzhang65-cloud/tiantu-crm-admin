(() => {
  'use strict';
  const archive = window.__TIANTU_CUSTOMER_ARCHIVES__;
  const views = {visits:'拜访管理', opportunities:'商机管理', care:'客户维护', volume:'客户货量看板', finance:'客户财务看板', delivery:'运单时效看板', issues:'客户问题管理'};
  const $ = id => document.getElementById(id);
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const fmt = n => Number(n).toLocaleString('zh-CN',{maximumFractionDigits:1});
  const text = value => '<span class="ops-text">'+esc(value || '—')+'</span>';
  const button = (title,action,id='') => '<button type="button" class="btn btn-outline btn-sm" data-action="'+action+'" data-id="'+esc(id)+'">'+esc(title)+'</button>';
  const section = (title,body,action='') => '<section class="ops-section"><header class="ops-section-head"><h2>'+esc(title)+'</h2>'+action+'</header>'+body+'</section>';
  const caption = val => '<p class="ops-caption">'+esc(val)+'</p>';
  const metrics = items => '<div class="ops-metrics">'+items.map(([label,val])=>'<div class="ops-metric">'+esc(label)+'<strong>'+esc(val)+'</strong></div>').join('')+'</div>';
  function table(headers,rows,empty='当前筛选下暂无记录') {
    if(!rows.length) return '<p class="ops-empty">'+esc(empty)+'</p>';
    return '<div class="table-wrap"><table><thead><tr>'+headers.map(h=>'<th scope="col">'+esc(h)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(value=>'<td>'+value+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
  }
  const params = new URLSearchParams(location.search);
  let view = Object.hasOwn(views,params.get('view')) ? params.get('view') : 'visits';
  let customers=[],orders=[],tickets=[],ticketError='',onSave;
  const customer = id => customers.find(c=>c.id===Number(id));
  const name = c => c?.company_name || c?.customer_name || '';
  const region = c => c.archive_details?.region ?? archive.profiles[c.id]?.region ?? '';
  const closed = c => c.ownership_status==='CLOSED_CUSTOMER' || c.follow_status==='CLOSED';
  const visible = () => customers.filter(c=>(!$('client').value || c.id===Number($('client').value)) && (!$('region').value || region(c)===$('region').value));
  const archiveLink = c => '<a href="../customer/'+(c.id<=10 ? c.id+'/' : '?id='+c.id)+'">'+esc(name(c))+'</a>';
  const prefix = 'tiantu_crm_operations_';
  function records(kind,seeds=[]) {
    const result=new Map(seeds.map(row=>[row.id,row]));
    const start=prefix+kind+'_';
    for(const key of Object.keys(localStorage).filter(k=>k.startsWith(start))) {
      const row=JSON.parse(localStorage.getItem(key)); if(row?.id) result.set(row.id,row);
    }
    return [...result.values()];
  }
  const save = (kind,row) => localStorage.setItem(prefix+kind+'_'+row.id, JSON.stringify(row));
  const today = () => new Date().toLocaleDateString('sv-SE');
  function nextVisit(when,cycle,anchor) {
    const [day,time]=when.split('T'), d=new Date(day+'T12:00:00Z');
    if(cycle==='每周') d.setUTCDate(d.getUTCDate()+7);
    else {
      d.setUTCDate(1);d.setUTCMonth(d.getUTCMonth()+1);
      const last=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0)).getUTCDate();
      d.setUTCDate(Math.min(anchor,last));
    }
    return d.toISOString().slice(0,10)+'T'+time;
  }
  const isAllowed = (id,allowed) => allowed.some(c=>c.id===Number(id));
  // Supplemental sample records use the same customer IDs and reporting periods as the CRM archive.
  const initialVisits = [
    {id:'v1',customer:1,when:'2026-12-10T10:00',cycle:'每月',purpose:'复盘美西补货及入仓预约',history:[]},
    {id:'v2',customer:2,when:'2026-12-11T14:30',cycle:'单次',purpose:'确认德国春季备货的分批交付方案',history:[]},
    {id:'v3',customer:100102,when:'2026-12-15T09:30',cycle:'每周',purpose:'核对加拿大整柜报价和卸货安排',history:[]}
  ];
  const initialCare = [
    {id:'c1',customer:1,date:'2026-12-04',kind:'需求挖掘',result:'客户希望为临时补货预留样品空运方案。',next:'下次拜访确认空运批次和目标时效。'},
    {id:'c2',customer:100101,date:'2026-12-03',kind:'问题处理',result:'已与海外仓重新核对到仓窗口。',next:'回访首批安防套装的签收情况。'}
  ];
  // Each channel has October and November volumes, in cubic metres.
  const channels = {
    1:[['海运',36.8,41.6],['空运',6,7]],2:[['中欧班列',90,109.9],['卡航',20.4,20]],
    3:[['海运',201,137]],4:[['海运',30.8,33.4]],5:[['海运',17.8,9.2],['空运',5,4]],
    100101:[['海运',50,66],['空运',4.2,6.8]],100102:[['海运',86,93.5]],
    6:[['空运',5.1,5.1]],8:[['一件代发',0,8.2]],9:[['海运',16.5,14.5]],100103:[['中欧班列',38.4,28.6]],
    100104:[['空运',12,17.1],['海运',4.7,6]],100105:[['海运',0,18.2]],100106:[['海运',125,91]],
    100107:[['空运',27.5,29.3]],100109:[['海运',21.5,25.9]],100110:[['尾程卡派',198,231]],100112:[['空运',7.6,12.4],['海空联运',5,7]]
  };
  // Invoice amounts and receipts are independent of credit limits.
  const invoices = [
    ['AR-1201',1,'2026-12-18',128000,8000],['AR-1202',2,'2026-12-20',350000,0],
    ['AR-1103',3,'2026-11-28',98000,30000],['AR-1203',3,'2026-12-22',212000,0],
    ['AR-1105',5,'2026-11-25',60000,8000],['AR-1205',5,'2026-12-19',43000,0],
    ['AR-1112',100102,'2026-11-30',42000,42000],['AR-1212',100102,'2026-12-28',72000,0]
  ];
  // Contracted delivery dates and claim records for the tracking demo as of August 17.
  const delivery = {
    SCD202608001US:{due:'2026-08-24'}, OKE202608003DE:{due:'2026-08-28'},
    NBY202608002NL:{due:'2026-08-15',claim:'审核中',requested:1800},
    HTF202608006FR:{due:'2026-08-16',claim:'已赔付',requested:600,paid:600},
    ADE202608004DE:{due:'2026-08-19'}
  };
  function visitsView(list) {
    const rows=records('visit',initialVisits).filter(r=>isAllowed(r.customer,list));
    const upcoming=rows.filter(r=>r.when).sort((a,b)=>a.when.localeCompare(b.when));
    const history=rows.flatMap(r=>(r.history||[]).map(h=>({...h,customer:r.customer}))).sort((a,b)=>b.date.localeCompare(a.date));
    return section('拜访预约',table(['客户','区域','预约时间','拜访计划','拜访目的','操作'],upcoming.map(r=>[archiveLink(customer(r.customer)),esc(region(customer(r.customer))||'—'),esc(r.when.replace('T',' ')),esc(r.cycle),text(r.purpose),button('登记拜访','complete',r.id)])),button('预约拜访','visit'))
      +section('已完成拜访',table(['客户','拜访日期','拜访结果','下一步'],history.map(h=>[archiveLink(customer(h.customer)),esc(h.date),text(h.result),text(h.next)])));
  }
  function opportunityView(list) {
    const extras=records('deal').filter(r=>isAllowed(r.customer,list));
    const rows=list.map(c=>[c,archive.opportunityFor(c.id),c.id]).filter(([,o])=>o)
      .concat(extras.map(r=>[customer(r.customer),r.value,r.id]));
    return section('商机推进',table(['客户','商机名称','当前阶段','预计金额（元）','赢率','预计成交日','下一步','操作'],rows.map(([c,o,id])=>[archiveLink(c),text(o[0]),esc(o[1]),fmt(o[2]),fmt(o[3])+'%',esc(o[4].length===5?'2026-'+o[4]:o[4]),text(o[5]),button('更新进展','advance',id)])),button('登记商机','opportunity'))
      +section('推进记录',table(['客户','记录时间','商机阶段','下一步'],list.flatMap(c=>archive.opportunityHistory(c.id).map(h=>({c,...h}))).concat(extras.flatMap(r=>r.history.map(h=>({c:customer(r.customer),...h})))).sort((a,b)=>b.at.localeCompare(a.at)).map(h=>[archiveLink(h.c),esc(h.at),esc(h.stage),text(h.action)])));
  }
  function careView(list) {
    const rows=records('care',initialCare).filter(r=>isAllowed(r.customer,list));
    for(const plan of records('visit',initialVisits).filter(v=>isAllowed(v.customer,list)&&closed(customer(v.customer)))) {
      for(const h of plan.history||[]) rows.push({...h,customer:plan.customer,kind:'客户拜访'});
    }
    rows.sort((a,b)=>b.date.localeCompare(a.date));
    return section('成交客户维护记录',table(['客户','维护日期','类型','处理结果','下一步'],rows.map(r=>[archiveLink(customer(r.customer)),esc(r.date),esc(r.kind),text(r.result),text(r.next)])),button('记录维护','care'));
  }
  function volumeView(list) {
    const month=Number($('period').value), data=list.filter(c=>archive.profiles[c.id]?.volume);
    const total=data.reduce((a,c)=>a+archive.profiles[c.id].volume[month],0);
    const previous=data.reduce((a,c)=>a+archive.profiles[c.id].volume[0],0);
    const change=(a,b)=>a ? fmt((b-a)*100/a)+'%' : b?'本期新增':'—';
    const byChannel=new Map();
    for(const c of data) for(const [channel,...vol] of channels[c.id] || [['渠道待拆分',...archive.profiles[c.id].volume]]) {
      byChannel.set(channel,(byChannel.get(channel)||0)+vol[month]);
    }
    const dist=[...byChannel].filter(([,v])=>v>0).sort((a,b)=>b[1]-a[1]).map(([ch,v])=>[esc(ch),fmt(v),'<span class="ops-track"><i style="width:'+(total?v*100/total:0)+'%"></i></span>'+(total?fmt(v*100/total)+'%':'—')]);
    return metrics([['当月货量',fmt(total)+' m³'],['货量环比',month?change(previous,total):'—'],['有出货客户',data.filter(c=>archive.profiles[c.id].volume[month]>0).length]])
      +section('运输渠道货量分布',table(['运输渠道','货量（m³）','占比'],dist))
      +section('客户月度货量',table(['客户','当月货量（m³）','上月货量（m³）','环比'],data.map(c=>{const [a,b]=archive.profiles[c.id].volume;return [archiveLink(c),fmt(month?b:a),month?fmt(a):'—',month?change(a,b):'—'];})));
  }
  function financeView(list) {
    const bills=invoices.filter(([,id])=>isAllowed(id,list)),reminders=records('reminder');
    const due=b=>b[3]-b[4],overdue=b=>due(b)>0&&b[2]<archive.snapshot;
    const sum=fn=>fmt(bills.reduce((a,b)=>a+fn(b),0))+' 元';
    return metrics([['应收余额',sum(due)],['已回款',sum(b=>b[4])],['逾期余额',sum(b=>overdue(b)?due(b):0)]])
      +section('应收账款与催款提醒',caption('账款统计截至 '+archive.snapshot+'，金额为人民币。提醒保存在本机。')+table(['客户','账单号','账期','到期日','应收（元）','已回款（元）','未收（元）','回款状态','下次催款日','提醒状态','催款事项','操作'],bills.map(b=>{
        const c=customer(b[1]),term=archive.profiles[c.id].credit?.[3],r=reminders.find(x=>x.id===b[0]);
        return [archiveLink(c),esc(b[0]),term?term+' 天':'—',b[2],fmt(b[3]),fmt(b[4]),fmt(due(b)),!due(b)?'已结清':overdue(b)?'逾期':b[4]?'部分回款':'待回款',esc(r?.date||'—'),r?(r.date<=today()?'待跟进':'已排期'):'—',text(r?.memo),due(b)?button(r?'调整提醒':'设置提醒','remind',b[0]):'—'];
      })));
  }
  const transitSnapshot='2026-08-17';
  function deliveryView(list) {
    const rows=orders.filter(o=>list.some(c=>name(c)===o.customer_name || archiveName(c.id)===o.customer_name));
    const days=(a,b)=>Math.round((Date.parse(b)-Date.parse(a))/86400000);
    const commitments = {'YS-000001-01':'2026-11-30','YS-000001-02':'2026-11-28','YS-000003-01':'2026-11-27','YS-100101-01':'2026-11-29','YS-100102-01':'2026-11-30'};
    const signed = list.flatMap(c=>{
      const profile=archive.profiles[c.id];
      if(!profile) return [];
      return window.crmArchiveShipments(c,profile).filter(r=>r.key===0).map(r=>{
        const due=commitments[r.id];
        return [archiveLink(c),esc(r.id),r.booked,esc(due||'—'),r.arrival,days(r.booked,r.arrival),due?Math.max(0,days(due,r.arrival)):'—',due?(r.arrival>due?'超时签收':'按期签收'):'未登记约定日'];
      });
    });
    const review=section('已签收运单时效复盘',caption('来自客户档案近30天运单，截至 '+archive.snapshot+'。按实际签收日核对约定送达日。')+table(['客户','运单号','下单日','约定送达日','实际签收日','下单至签收（天）','超时天数','时效结果'],signed));
    return section('在途运单时效与赔付',caption('运踪演示快照截至 '+transitSnapshot+'。未签收运单按快照日对比约定送达日，预计到港时间单独展示。')+table(['客户','运单号','运输状态','发运日','预计到达日','约定送达日','已运输天数','超时天数','最新节点','赔付状态','申请金额（元）','已赔（元）'],rows.map(o=>{
      const x=delivery[o.tracking_number]||{},elapsed=o.etd?Math.max(0,days(o.etd,transitSnapshot)):null;
      return [esc(o.customer_name),'<a target="_top" href="../?tab=tracking&waybill='+encodeURIComponent(o.tracking_number)+'">'+esc(o.tracking_number)+'</a>',esc(o.status_label),esc(o.etd||'—'),esc(o.eta||'—'),esc(x.due||'—'),elapsed??'—',x.due?Math.max(0,days(x.due,transitSnapshot)):'—',text(o.latest_event),esc(x.claim||'无赔付记录'),x.requested==null?'—':fmt(x.requested),x.paid==null?'—':fmt(x.paid)];
    })))+review;
  }
  function archiveName(id) {
    return window.__TIANTU_CRM_REFERENCE__.customers.find(c=>c.id===id)?.company_name || archive.profiles[id]?.name;
  }
  function issuesView(list) {
    if(ticketError) return section('客户问题进度',text(ticketError),button('重新读取','retry'));
    const filtered=$('client').value || $('region').value;
    const rows=tickets.map(t=>{
      const order=orders.find(o=>o.tracking_number===t.waybill);
      const c=customers.find(c=>[name(c),archiveName(c.id)].includes(order?.customer_name || t.company));
      return {t,c};
    }).filter(({c})=>!filtered || c&&isAllowed(c.id,list));
    return section('问题件与客服工单',table(['客户','工单号','关联运单','问题类型','处理状态','经办人','最近处理说明','操作'],rows.map(({t,c})=>{
      const replies=[...t.replies,...window.crmWorkorders.previousReplies(t.id)].sort((a,b)=>b.savedAt-a.savedAt);
      return [c?archiveLink(c):esc(t.company),esc(t.id),esc(t.waybill||'—'),esc(t.subcategory||t.category),esc(window.crmWorkorders.stages[t.state][0]),esc(t.handler||'未分配'),text(replies[0]?.text || t.description),'<a target="_top" href="../?tab=workorders&ticket='+encodeURIComponent(t.id)+'">查看工单</a>'];
    })));
  }
  const field = (label,key,control) => '<label>'+esc(label)+control.replace('NAME','name="'+key+'"')+'</label>';
  const input = (label,key,type='text',value='',attrs='required') => field(label,key,'<input NAME type="'+type+'" value="'+esc(value)+'" '+attrs+'>');
  const select = (label,key,choices,value='') => field(label,key,'<select NAME required>'+choices.map(([id,title])=>'<option value="'+esc(id)+'"'+(String(value)===String(id)?' selected':'')+'>'+esc(title)+'</option>').join('')+'</select>');
  const note = (label,key,value='',required=true) => field(label,key,'<textarea NAME rows="2" '+(required?'required':'')+'>'+esc(value)+'</textarea>');
  const codes = array => array.map(x=>[x,x]);
  function form(title,html,submit) {
    $('dialogTitle').textContent=title; $('controls').innerHTML=html; $('formError').textContent='';onSave=submit;
    $('editor').showModal();
  }
  function act(action,id) {
    const list=visible();
    const pick = (eligible=list) => select('客户','customer',eligible.map(c=>[c.id,name(c)]),$('client').value);
    if(action==='retry') return readTickets().then(render);
    if(action==='visit' || action==='care' || action==='opportunity'){
      const eligible=list.filter(c=>action==='care'?closed(c):true);
      if(!eligible.length){$('message').textContent=action==='care'?'当前范围没有成交客户。':'当前范围没有可选择的客户。';return;}
      if(action==='visit') form('预约拜访',pick()+input('预约时间','when','datetime-local')+select('拜访计划','cycle',codes(['单次','每周','每月']))+note('拜访目的','purpose'),v=>{
        save('visit',{...v,customer:Number(v.customer),id:crypto.randomUUID(),anchor:Number(v.when.slice(8,10)),history:[]});
      });
      if(action==='care') form('记录成交客户维护',pick(eligible)+input('维护日期','date','date',today())+select('维护类型','kind',codes(['客户拜访','问题处理','需求挖掘']))+note('处理结果','result')+note('下一步','next','',false),v=>save('care',{...v,customer:Number(v.customer),id:crypto.randomUUID()}));
      if(action==='opportunity') opportunityForm(pick(eligible));
    }
    if(action==='advance') opportunityForm('',id);
    if(action==='complete'){
      const plan=records('visit',initialVisits).find(v=>v.id===id);if(!plan?.when)return render();
      form('登记拜访 · '+name(customer(plan.customer)),input('实际拜访日期','date','date',today())+note('拜访结果','result')+note('下一步','next','',false),v=>{
        const latest=records('visit',initialVisits).find(r=>r.id===id);
        if(latest?.when!==plan.when)throw Error('预约已更新，请重新打开。');
        const anchor=plan.anchor||Number(plan.when.slice(8,10));
        save('visit',{...plan,anchor,when:plan.cycle==='单次'?null:nextVisit(plan.when,plan.cycle,anchor),history:[...(plan.history||[]),{...v,scheduled:plan.when}]});
      });
    }
    if(action==='remind'){
      const old=records('reminder').find(r=>r.id===id);
      form('催款提醒 · '+id,input('提醒日期','date','date',old?.date || today())+note('催款事项','memo',old?.memo||''),v=>save('reminder',{...v,id}));
    }
  }
  function opportunityForm(picker,id) {
    const extra=id && records('deal').find(r=>r.id===id);
    const o=extra?extra.value:id?archive.opportunityFor(Number(id)):null;
    const stages=['需求确认','方案确认','已报价','商务谈判','试单中','待复核','已赢单','已失单'];
    form(id?'更新商机进展':'登记商机',picker+input('商机名称','name','text',o?.[0]||'')+select('商机阶段','stage',codes(stages),o?.[1])+input('预计金额（元）','amount','number',o?.[2]??'','required min="0" step="0.01"')+input('预计赢率（%）','probability','number',o?.[3]??'','required min="0" max="100"')+input('预计成交日','close','date',o?(o[4].length===5?'2026-'+o[4]:o[4]):'')+note('下一步','next',o?.[5]||''),v=>{
      const cid=extra?.customer || Number(id||v.customer), value=[v.name,v.stage,Number(v.amount),Number(v.probability),v.close,v.next];
      if(extra || (!id && archive.opportunityFor(cid))) {
        const history=extra?records('deal').find(r=>r.id===extra.id).history:[];
        save('deal',{...extra,id:extra?.id||crypto.randomUUID(),customer:cid,value,history:[...history,{at:new Date().toLocaleString('sv-SE'),stage:v.stage,action:v.next}]});
      } else archive.saveOpportunity(cid,value);
    });
  }
  function render() {
    const stateUrl=new URL(location.href);
    stateUrl.searchParams.set('view',view);
    if ($('client').value) stateUrl.searchParams.set('customer',$('client').value); else stateUrl.searchParams.delete('customer');
    history.replaceState(null,'',stateUrl);
    if (window.parent !== window && window.parent.location.origin === location.origin) {
      const shellUrl=new URL(window.parent.location.href);
      if (shellUrl.searchParams.get('tab')==='customer-operations') {
        shellUrl.searchParams.set('view',view);
        if ($('client').value) shellUrl.searchParams.set('customer',$('client').value); else shellUrl.searchParams.delete('customer');
        window.parent.history.replaceState(null,'',shellUrl);
      }
    }
    const list=visible(), renderers={visits:visitsView,opportunities:opportunityView,care:careView,volume:volumeView,finance:financeView,delivery:deliveryView,issues:issuesView};
    $('periodLabel').hidden=view!=='volume';
    for(const control of $('views').children)control.setAttribute('aria-pressed',String(control.dataset.view===view));
    $('content').innerHTML=renderers[view](list);
  }
  async function readTickets(){
    try{tickets=await window.crmWorkorders.getTickets();ticketError='';}
    catch{ticketError='工单库读取失败，请重试。';}
  }
  async function init() {
    const [customerData,orderData]=await Promise.all(['/api/crm/customers?tab=all&page_size=100000','/api/orders/list'].map(url=>fetch(url).then(r=>r.json())));
    customers=customerData.records;orders=orderData.orders;
    customers.forEach(c=>$('client').add(new Option(name(c),c.id)));
    for(const r of [...new Set(customers.map(region).filter(Boolean))].sort()) $('region').add(new Option(r,r));
    if(customer(params.get('customer'))) $('client').value=params.get('customer');
    $('views').innerHTML=Object.entries(views).map(([key,label])=>'<button type="button" data-view="'+key+'">'+label+'</button>').join('');
    $('views').onclick=async e=>{
      if(!e.target.dataset.view)return;view=e.target.dataset.view;$('message').textContent='';
      if(view==='issues')await readTickets();
      render();
    };
    $('content').onclick=e=>{const btn=e.target.closest('[data-action]');if(btn)act(btn.dataset.action,btn.dataset.id);};
    for(const id of ['client','region','period'])$(id).onchange=()=>{$('message').textContent='';render();};
    $('reset').onclick=()=>{$('client').value='';$('region').value='';render();};
    $('cancel').onclick=()=>$('editor').close();
    $('editForm').onsubmit=e=>{
      e.preventDefault();const values=Object.fromEntries([...new FormData(e.target)].map(([key,val])=>[key,val.trim()]));
      if([...e.target.elements].some(el=>el.required && !values[el.name])){$('formError').textContent='请填写必填项。';return;}
      try{onSave(values);$('editor').close();$('message').textContent='已保存';render();}
      catch(error){$('formError').textContent=error instanceof DOMException?'本地存储不可用，请重试。':error.message;}
    };
    if(view==='issues')await readTickets();
    render();
  }
  init().catch(()=>{$('message').textContent='客户运营数据读取失败，请刷新重试。';});
})();
