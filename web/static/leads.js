(function(){
  'use strict';
  const store=window.crmLeadStore;
  const {$,esc,date,options,input,select,note,box,button,badge,toast,api,dialog,error,run,open,identity,actions}=window.crmLeadUI;
  const columns=window.crmListColumns('leadsListTable',esc);
  const columnLabels=new Map(Array.from(document.querySelectorAll('#leadsListTable thead [data-column]'),
    th=>[th.dataset.column,th.textContent]));
  const params=new URLSearchParams(location.search);
  const state={tab:'all',page:1,limit:20,rows:[],visible:[],checked:new Set(),detail:Number(params.get('id')) || 0,revision:0};
  const pools={public:0,private:1,converted:2,invalid:3};
  const onList=key=>document.querySelector('#leadListPage [data-action="'+key+'"]');
  let ctx=store.context();
  const perm=action=>ctx.access.menu && ctx.access[action];
  const title=l=>l.company_name || '未登记公司名称';
  const status=l=>badge(l.lead_status_label,['gray','blue','green','red'][l.lead_status]);
  const valid=l=>badge(l.validity,({'无效':'red','有效':'green','待判断':'gray'})[l.validity]);
  const due=l=>l.reminder==='已逾期'?'red':l.reminder==='待跟进'?'yellow':'blue';
  const owner=l=>l.owner || '未分配';
  const upcoming=l=>l.lead_status===1 && l.reclaim_countdown_hours!==null && l.reclaim_countdown_hours<=48;
  const fields={filterMarket:'target_market',filterSource:'source',filterLogistics:'logistics_type',filterOwner:'owner',
    filterValidity:'validity',filterChannel:'acquisition_channel'};
  function clearSelection() { state.checked.clear(); }
  function updateSelection() {
    const selected=state.visible.filter(l=>state.checked.has(l.id));
    const all=document.querySelectorAll('.lead-checkbox:not(:disabled)');
    $('selectAll').disabled=all.length===0;
    $('selectAll').checked=!!all.length && selected.length===all.length;
    $('selectAll').indeterminate=!!selected.length && selected.length<all.length;
    $('batchBar').hidden=!selected.length;
    $('batchCount').textContent='已选 '+selected.length+' 条';
    onList('batchAssign').hidden=!perm('batchAssign');
    onList('batchReturn').hidden=!perm('return');
    onList('batchReturn').disabled=selected.some(l=>l.lead_status!==1);
    onList('batchReturn').title=onList('batchReturn').disabled?'仅可退回私海跟进中的线索':'';
  }
  function changeTab(tab,reminder='') {
    state.tab=tab;
    $('filterReminder').value=reminder;
    state.page=1;
    clearSelection(); filter();
  }
  function stats() {
    const counts=[
      ['all','全部线索',state.rows.length,''],
      ['public','公海待认领',state.rows.filter(l=>l.lead_status===0).length,''],
      ['private','待跟进',state.rows.filter(l=>l.reminder==='待跟进').length,'待跟进'],
      ['private','已逾期',state.rows.filter(l=>l.reminder==='已逾期').length,'已逾期'],
      ['converted','已转化',state.rows.filter(l=>l.lead_status===2).length,'']
    ];
    const current=$('filterReminder').value;
    $('leadSummary').innerHTML=counts.filter(([key])=>key!=='public'||perm('pool')).map(([key,name,count,reminder])=>{
      const selected=reminder ? reminder===current : !current && state.tab===key;
      const icon=({'全部线索':'M4 4h16v16H4zM8 9h8M8 14h5','公海待认领':'M3 6h18v13H3zM3 12h5l2 3h4l2-3h5',
        '待跟进':'M6 3v4M18 3v4M3 9h18M4 5h16v16H4zM8 14h5','已逾期':'M12 3a9 9 0 1 1 0 18a9 9 0 1 1 0-18M12 7v5l3 2',
        '已转化':'M4 12l5 5L20 6'})[name];
      const tip=reminder==='待跟进'?'未排计划，或计划在今天且未逾期':reminder?'已超过计划时间':name;
      return `<button class="summary-metric" aria-label="${name} ${count} 条" title="${tip}" data-summary="${key}" data-reminder="${reminder}" aria-pressed="${selected}">
        <span><span class="metric-name">${name}</span><span class="metric-short" aria-hidden="true">${({'全部线索':'全部','公海待认领':'公海'})[name] || name}</span><strong>${count}</strong></span><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="${icon}"/></svg></button>`;
    }).join('');
  }
  function primaryActions(l) {
    const links=[];
    if(l.lead_status===0 && perm('claim')) links.push(button('认领','claim',l.id));
    if(l.lead_status===1 && perm('follow')) links.push(button('跟进','follow',l.id));
    if(l.lead_status<2 && perm('assign') && (l.lead_status===0 || ctx.rules.transfer)) links.push(button(l.lead_status?'转移':'分配','assign',l.id));
    links.push(button('详情','detail',l.id));
    return '<div class="lead-row-actions">'+links.join('')+'</div>';
  }
  function row(l) {
    const canSelect=(l.lead_status===1 && perm('return')) || (perm('batchAssign') && (l.lead_status===0 || l.lead_status===1 && ctx.rules.transfer));
    const hours=l.reclaim_countdown_hours;
    const cells=columns.cells({
      phone:l.contact_mobile,contact:l.contact_name,owner:owner(l),market:l.target_market,source:l.source,channel:l.acquisition_channel,
      next:date(l.next_follow_at),task:l.next_task,product:l.product_interest,source_description:l.source_description,logistics:l.logistics_type,
      last:date(l.last_followed),count:l.follow_count || 0,grade:l.grade,hours:hours===null?'':hours===0?'已到期':hours+' 小时',
      email:l.email,recent:l.latest_follow?.content,created:date(l.created_at)
    },{
      company:`<button class="list-link" type="button" data-action="detail" data-id="${l.id}" title="${esc(title(l))}">${esc(title(l))}</button>`,
      pool:status(l),validity:valid(l),reminder:l.reminder?badge(l.reminder,due(l)):'—'
    });
    return `<tr data-lead-id="${l.id}" data-pool="${l.lead_status}">
      <td><input type="checkbox" class="lead-checkbox" aria-label="选择${esc(title(l))}" value="${l.id}" ${canSelect?'':'disabled'} ${state.checked.has(l.id)?'checked':''}></td>${cells}
      <td class="lead-actions-cell">${primaryActions(l)}</td></tr>`;
  }
  function filter() {
    const keyword=$('filterKeyword').value.trim().toLowerCase();
    const from=$('nextFrom').value,to=$('nextTo').value,reminder=$('filterReminder').value;
    const matches=state.rows.filter(l=>{
      if(state.tab!=='all' && pools[state.tab]!==l.lead_status) return false;
      if(reminder && (reminder==='即将回收'?!upcoming(l):reminder!==l.reminder)) return false;
      if(Object.entries(fields).some(([id,key])=>$(id).value && $(id).value!==(key==='owner'?owner(l):l[key]))) return false;
      const date=store.minute(l.next_follow_at).slice(0,10);
      if((from && date<from)||(to && (!date || date>to))) return false;
      return !keyword || [title(l),l.contact_name,l.contact_mobile,l.email,l.source,l.acquisition_channel,l.source_description,
        l.product_interest,l.latest_follow?.content,l.next_task,l.invalid_reason,l.customer_name,l.opportunity_name].join(' ').toLowerCase().includes(keyword);
    });
    const pages=Math.max(1,Math.ceil(matches.length/state.limit));
    state.page=Math.max(1,Math.min(pages,state.page));
    state.visible=matches.slice((state.page-1)*state.limit,state.page*state.limit);
    for(const id of state.checked) if(!state.visible.some(l=>l.id===id)) state.checked.delete(id);
    $('leadTableBody').innerHTML=state.visible.map(row).join('');
    for(const cell of $('leadTableBody').querySelectorAll('td[data-column]')) cell.dataset.label=columnLabels.get(cell.dataset.column);
    $('leadEmpty').hidden=!!matches.length;
    $('leadEmpty').textContent=to && from>to?'结束日期不能早于开始日期。':'没有匹配的线索，请调整筛选条件。';
    $('matchCount').textContent='共 '+matches.length+' 条';
    $('leadPager').hidden=matches.length<=20;
    $('leadPager').innerHTML=`<select aria-label="每页条数" id="leadPageSize">${options([20,50,100].map(n=>[n,n+' 条/页']),state.limit,null)}</select>
      <button class="btn btn-sm btn-outline" data-page="${state.page-1}" ${state.page===1?'disabled':''}>上一页</button><span>${state.page} / ${pages}</span>
      <button class="btn btn-sm btn-outline" data-page="${state.page+1}" ${state.page===pages?'disabled':''}>下一页</button>`;
    for(const btn of $('tabBar').children) {
      btn.hidden=btn.dataset.tab==='public' && !perm('pool');
      btn.setAttribute('aria-pressed',String(btn.dataset.tab===state.tab));
    }
    $('leadPageSize').onchange=e=>{state.limit=Number(e.target.value);state.page=1;clearSelection();filter();};
    $('nextTo').min=from;
    columns.updateFilterCount(); updateSelection(); stats();
  }
  async function refresh() {
    const revision=++state.revision;
    ctx=store.context();
    for(const el of document.querySelectorAll('.lead-tools [data-action]')) el.hidden=!ctx.access.menu ||
      !(el.dataset.action==='permissions'?ctx.canManage:perm(el.dataset.action));
    $('denied').hidden=ctx.access.menu;
    $('directLeadMenu').hidden=!ctx.access.menu;
    $('leadListPage').hidden=!ctx.access.menu || !!state.detail;
    $('leadDetailPage').hidden=!ctx.access.menu || !state.detail;
    if(!ctx.access.menu) {state.rows=[];$('leadTableBody').replaceChildren();$('leadDetailPage').replaceChildren();return;}
    const result=await api('list');
    if(revision!==state.revision) return;
    state.rows=result.leads;
    if(state.tab==='public'&&!perm('pool')) state.tab='all';
    for(const [id,key] of Object.entries(fields)) {
      if(key==='validity') continue;
      const control=$(id), saved=control.value;
      const choices=[...new Set(state.rows.map(l=>key==='owner'?owner(l):l[key]).filter(Boolean))];
      control.innerHTML=options(choices,'','全部');
      if(choices.includes(saved)) control.value=saved;
    }
    const r=ctx.rules;
    $('ruleHint').textContent=`回收条件为 ${r.reclaim_no_follow_days} 天未跟进或 ${r.reclaim_no_convert_days} 天未转化　·　每日可认领 ${r.claim_daily_limit} 条　·　私海上限 ${r.claim_private_limit} 条`;
    onList('reclaim').hidden=!perm('reclaim');
    clearSelection();
    filter();
    if(state.detail) {
      if(!state.rows.some(l=>l.id===state.detail)) {back();return;}
      await detail(state.detail,false);
    }
  }

  function back() {
    state.detail=0;
    $('leadDetailPage').hidden=true;
    $('leadDetailPage').replaceChildren();
    $('leadListPage').hidden=!ctx.access.menu;
    window.scrollTo(0,0);
  }
  function followImages(raw) {
    try {
      const urls=typeof raw==='string'?JSON.parse(raw):raw;
      if(!Array.isArray(urls)) return '';
      return urls.filter(url=>/^\/static\/uploads\/|^data:image\/(png|jpeg|webp|gif);base64,/i.test(url)).map(url=>{
        const path=url.startsWith('/')?'/tiantu-crm-admin/web'+url:url;
        return `<button type="button" data-image class="lead-thumb"><img src="${esc(path)}" alt="放大跟进附件"></button>`;
      }).join('');
    } catch(_) { return ''; }
  }
  function timeline(items) {
    return items.length?items.map(f=>`<article class="lead-event">
      <div>${f.method?badge(f.method,'blue'):''} ${esc(f.status || '跟进')}<time>${date(f.created_at)}</time></div>
      <p>${esc(f.content || '—')}</p>${followImages(f.image_urls)}
      <small>${esc(f.created_by || '系统')}${f.completed_task?'　已跟进 · '+esc(f.completed_task):''}</small>
      ${f.next_follow_at?`<small>下次跟进　${date(f.next_follow_at)}　${esc(f.next_task)}</small>`:''}
    </article>`).join(''):'<p class="lead-empty">暂无跟进记录</p>';
  }
  function detailActions(l) {
    const a=[];
    const add=(key,text,primary=false)=>a.push(button(text,key,l.id,'btn btn-sm '+(primary?'btn-primary':'btn-outline')));
    if(l.lead_status===0 && perm('claim')) add('claim','认领线索',true);
    if(l.lead_status<2) {
      if(perm('assign') && (!l.lead_status || ctx.rules.transfer)) add('assign',l.lead_status?'转移负责人':'分配负责人');
      if((l.lead_status===1 || ctx.access.scope==='all') && perm('qualify')) add('qualify',l.validity==='有效'?'修改判断':'判定有效');
      if((l.lead_status===1 || ctx.access.scope==='all') && perm('invalidate')) add('invalidate','标记无效');
    }
    if(l.lead_status===1) {
      if(perm('return')) add('return','退回公海');
      if(perm('link')||perm('convert')) add('convert','转客户 / 商机');
      if(perm('follow')) add('follow','＋ 跟进',true);
    }
    if(perm('logs')) a.unshift(button('操作日志','logs',l.id));
    return a.join('');
  }
  function conversion(l) {
    if(l.lead_status===3) return `<div class="lead-alert">无效原因　${esc(l.invalid_reason)}<small>${esc(l.invalid_by)} · ${date(l.invalid_at)}</small></div>`;
    if(l.lead_status===0) return '<p class="lead-info">认领或分配后可登记跟进和转化客户。</p>';
    if(l.lead_status!==2) return '';
    const id=Number(l.customer_id);
    const archive=id?(id<=10?'../customer/'+id+'/':'../customer/?id='+id):'../?tab=customers';
    return `<div class="lead-info"><strong>${l.conversion_mode==='link'?'已关联客户':'已转化'}</strong>
      <a href="${archive}" target="_top">${esc(l.customer_name || '前往客户管理')} ↗</a>
      ${esc(l.contact_result)} ${l.opportunity_id && id?`<a href="../?tab=customer-operations&amp;view=opportunities&amp;customer=${id}" target="_top">商机 · ${esc(l.opportunity_name)} ↗</a>`:''}
      <small>${l.converted_at?date(l.converted_at):''}</small></div>`;
  }
  async function detail(id,scroll=true) {
    const result=await api(String(id));
    const l=result.lead;
    state.detail=l.id;
    $('leadListPage').hidden=true;
    $('leadDetailPage').hidden=false;
    const values=[
      ['联系人',l.contact_name],['手机号',l.contact_mobile],['联系邮箱',l.email],['归属销售',l.owner],
      ['物流偏好',l.logistics_type],['目标市场',l.target_market],['线索来源',l.source],['获客渠道',l.acquisition_channel],
      ['来源说明',l.source_description,true],['意向产品 / 需求',l.product_interest,true],['评级',l.grade],['录入方式',l.entry_method],
      ['判断依据',l.qualification_note,true],['创建时间',date(l.created_at)],['跟进次数',l.follow_count || 0],
      ['最近跟进时间',date(l.last_followed)],['回收倒计时',l.reclaim_countdown_hours===null?'':l.reclaim_countdown_hours===0?'已到期':l.reclaim_countdown_hours+' 小时']
    ];
    const plan=l.lead_status===1?`<section class="panel lead-plan">
      <div class="panel-header"><h3>跟进计划　${badge(l.reminder,due(l))}</h3>
      <div class="lead-tools">${perm('plan')?((l.next_follow_at?button('取消计划','cancelPlan',id):'')+button(l.next_follow_at?'调整计划':'设置计划','plan',id)):''}</div></div>
      <div class="panel-body">${l.next_follow_at?'<strong>'+date(l.next_follow_at)+'</strong><p>'+esc(l.next_task || '历史计划未填写任务')+'</p>':'暂无下次跟进计划'}</div></section>`:'';
    $('leadDetailPage').innerHTML=`<section class="panel lead-detail-head">
      <div>${button('← 返回线索列表','back')}<h2>${esc(title(l))}</h2>${status(l)} ${valid(l)}</div>
      <div class="lead-tools">${detailActions(l)}</div></section>${conversion(l)}
      <div class="lead-detail-body"><section class="panel"><header class="panel-header"><h3>线索画像</h3>
        ${l.lead_status===1 && perm('source')?button('编辑来源','source',id):''}</header>
        <dl class="lead-profile">${values.map(([k,v,wide])=>`<div class="${wide?'full':''}"><dt>${esc(k)}</dt><dd>${esc(v==null||v===''?'—':v)}</dd></div>`).join('')}</dl>
      </section><div>${plan}<section class="panel"><header class="panel-header"><h3>跟进动态</h3><small>共 ${result.follow_ups.length} 条</small></header>
        <div class="panel-body">${timeline(result.follow_ups)}</div></section></div></div>`;
    if(scroll) window.scrollTo(0,0);
  }

  const sourceFields=(l={})=>{
    const sources=ctx.rules.sources.slice();
    if(l.source && !sources.includes(l.source)) sources.unshift(l.source);
    return select('线索来源'+(ctx.rules.requireSource?' *':''),'crSource',sources,l.source)+
      input('获客渠道','crChannel',l.acquisition_channel,'maxlength="100" placeholder="具体展会、社群或介绍人"')+
      input('来源说明','crSourceDescription',l.source_description,'maxlength="300" placeholder="补充说明（选填）"',true);
  };
  const sourceData=v=>({source:v.crSource,acquisition_channel:v.crChannel,source_description:v.crSourceDescription});
  function create() {
    const fields=input('公司名称 *','crCompany','','maxlength="150" required placeholder="请输入企业全称"',true)+
      input('联系人','crContact','','maxlength="60"')+input('手机号 *','crMobile','','type="tel" maxlength="28" required placeholder="11 位数字或 + 国际区号"')+
      select('物流偏好 *','crLogistics',store.logistics)+select('目标市场','crMarket',store.markets)+
      sourceFields()+input('联系邮箱','crEmail','','type="email" maxlength="254"',true)+
      note('意向产品 / 需求','crNote','',1000,'填写运输线路、货物或合作需求');
    const form=open('新建线索','<div class="lead-grid">'+fields+'</div><p class="lead-help">创建后进入公海，可认领或由管理人员分配。</p><div id="dupAlert"></div>',
      '创建线索',async v=>{
        try {
          const result=await api('create',{company_name:v.crCompany,contact_name:v.crContact,contact_mobile:v.crMobile,
            logistics_type:v.crLogistics,target_market:v.crMarket,email:v.crEmail,product_interest:v.crNote,...sourceData(v)});
          showCreated();
          return result;
        } catch(e) {
          if(e.data?.duplicate && e.data.existing_lead_id) {
            const id=e.data.existing_lead_id;
            $('dupAlert').innerHTML=button('查看重复线索','duplicate',id)+(e.data.canClaim?button('直接认领该线索','claimDup',id):'');
            $('dupAlert').onclick=event=>{
              const key=event.target.dataset.action;
              if(!key) return;
              run(async()=>{
                if(key==='claimDup') {
                  const result=await api(id+'/claim',{});
                  toast(result.msg);
                  await refresh();
                }
                dialog.close(); await detail(id);
              });
            };
          }
          throw e;
        }
      });
    form.oninput=()=>{$('dupAlert').replaceChildren();error('');};
    $('crCompany').focus();
  }
  function showCreated() {
    back();
    $('filterBar').reset();
    state.tab=perm('pool')?'public':'all'; state.page=1;
  }

  function versions(rows) { return {ids:rows.map(l=>l.id),versions:Object.fromEntries(rows.map(l=>[l.id,l.version]))}; }
  function assignment(rows,batch=false) {
    const options=store.team.filter(u=>ctx.rules.assignees.includes(u.id)).map(u=>[u.id,u.name]);
    const action=batch?'批量分配':rows[0].lead_status===0?'分配负责人':'转移负责人';
    const transfers=rows.filter(l=>l.lead_status===1).length;
    open(action,`<p class="lead-info">已选择 ${rows.length} 条线索，${rows.length-transfers} 条待分配，${transfers} 条将转移。历史跟进和计划保留。</p>
      <div class="lead-selected">${rows.map(l=>'<div>'+esc(l.company_name)+' · '+esc(owner(l))+'</div>').join('')}</div>`+
      select('销售负责人 *','targetOwner',options),'确认'+(action.includes('转移')?'转移':'分配'),
      v=>api(batch?'batch-assign':rows[0].id+'/assign',{...versions(rows),owner_id:Number(v.targetOwner)}),'compact');
  }
  function toPool(rows,batch=false) {
    open('退回公海',`<p class="lead-info">将 ${rows.length} 条线索退回公海，清除负责人和未完成的计划，保留历史跟进。</p>
      <div class="lead-selected">${rows.map(l=>'<div>'+esc(l.company_name)+'</div>').join('')}</div>`+note('退回说明','reason'),
      '确认退回',v=>api(batch?'batch-to-pool':rows[0].id+'/return',{...versions(rows),reason:v.reason}),'compact');
  }
  const saveOne=(l,action,data)=>api(l.id+'/'+action,{...data,version:l.version});
  function qualify(l) {
    open('判定有效',`<p class="lead-info">${esc(title(l))} · 确认具备继续跟进的价值。</p>`+
      select('评级'+(ctx.rules.requireGrade?' *':''),'grade',ctx.rules.grades,l.grade)+note('判断依据','judgment',l.qualification_note),
      '确认有效',v=>saveOne(l,'qualify',{grade:v.grade,note:v.judgment}),'compact');
  }
  function invalidate(l) {
    open('标记无效',`<p class="lead-alert">${esc(title(l))} 将停止跟进提醒，不能再认领、分配或转化。历史记录保留。</p>`+
      note('无效原因 *','invalidReason','',300,'请填写无法继续跟进的具体原因'),
      '确认标记无效',v=>saveOne(l,'invalidate',{reason:v.invalidReason}),'compact');
  }
  function planFields(l={},required=false) {
    return input('下次跟进时间'+(required?' *':''),'fuNextTime',store.minute(l.next_follow_at),'type="datetime-local"')+
      input('跟进任务'+(required?' *':''),'fuTask',l.next_task,'maxlength="300" placeholder="例如确认首票体积和出运日"');
  }
  function setPlan(l) {
    open('跟进计划',`<p class="lead-info">${esc(title(l))} · ${esc(owner(l))}</p><div class="lead-grid">${planFields(l,true)}</div>
      <p class="lead-help">计划当天显示待跟进，超过指定时间显示已逾期。调整计划不增加跟进次数。</p>`,
      '保存计划',v=>saveOne(l,'plan',{next_follow_at:v.fuNextTime,next_task:v.fuTask}));
  }
  function follow(l) {
    const scheduled=l.next_follow_at?`<p class="lead-info">本次计划　${date(l.next_follow_at)} · ${esc(l.next_task || '历史计划')}</p>`:'';
    const planHelp=perm('plan')?'时间和任务需一起填写。留空时，本次跟进完成后不保留旧计划。':'当前身份仅能记录跟进，原计划不变。';
    open('新增跟进记录',scheduled+`<div class="lead-grid">
      ${select('跟进方式 *','fuMethod',store.methods,'电话',null)}${select('跟进阶段 *','fuStatus',store.stages,'初步沟通',null)}
      ${note('跟进内容 *','fuContent','',2000,'记录沟通内容和结论')}
      ${perm('plan')?planFields():''}<p class="lead-help full">${planHelp}</p>
      <label class="lead-field full"><span>图片附件</span><input type="file" id="fuImages" accept="image/png,image/jpeg,image/webp,image/gif" multiple></label>
      <div id="fuPreview" class="full"></div></div>`,'保存跟进',async v=>{
        const files=[...$('fuImages').files];
        if(!v.fuContent) throw new Error('请填写跟进内容');
        if(files.some(f=>!/^image\/(png|jpeg|webp|gif)$/.test(f.type))) throw new Error('请上传 PNG、JPG、GIF 或 WebP 图片');
        const images=[];
        for(const file of files) {
          const data=new FormData(); data.append('file',file);
          const result=await fetch('/api/upload/follow-up-image',{method:'POST',body:data}).then(r=>r.json());
          if(!result.ok) throw new Error('图片读取失败，跟进未保存');
          images.push(result.url);
        }
        return saveOne(l,'follow-up',{status:v.fuStatus,method:v.fuMethod,content:v.fuContent,next_task:v.fuTask,
          next_follow_at:v.fuNextTime,image_urls:images.length?JSON.stringify(images):''});
      });
    $('fuImages').onchange=e=>{
      const target=$('fuPreview');target.replaceChildren();
      for(const file of e.target.files) {
        const img=document.createElement('img');img.alt=file.name;
        img.src=URL.createObjectURL(file);img.onload=img.onerror=()=>URL.revokeObjectURL(img.src);
        target.append(img);
      }
    };
  }
  async function convert(l) {
    if(ctx.rules.requireValid && l.validity!=='有效') {
      if(!perm('qualify')) throw new Error('转化前需由有权限的人员判定有效');
      open('转化前确认',`<p class="lead-info">${esc(title(l))} 尚未判定为有效线索，请先确认跟进价值。</p>`+
        select('评级'+(ctx.rules.requireGrade?' *':''),'grade',ctx.rules.grades,l.grade)+note('判断依据','judgment',l.qualification_note),
        '判定有效并继续',async v=>{
          await saveOne(l,'qualify',{grade:v.grade,note:v.judgment});
          dialog.close(); await refresh();
          await convert(state.rows.find(row=>row.id===l.id));
          return false;
        },'compact');
      return;
    }
    if(ctx.rules.requireFollow && !l.follow_count) throw new Error('当前规则要求至少保存一条跟进记录后才能转化');
    const match=await api(l.id+'/customers');
    const canNew=perm('convert') && perm('contact') && !match.hasMatch;
    const modes=[...(canNew?[['create','新建客户档案']]:[]),...(match.choices.length?[['link','关联已有客户']]:[])];
    if(!modes.length) throw new Error(match.hasMatch?'客户已存在，当前身份无法关联。请联系管理员处理。':'当前身份无可用的客户转化方式');
    const choices=match.choices.map(c=>[c.id,c.name+(c.match?' （'+c.match+'）':'')]);
    const form=open('转客户 / 商机',`<p class="lead-info">${esc(title(l))} · ${match.hasMatch?'匹配到已有客户，请核对后关联，原客户档案和商机保留。':'请选择创建或关联客户档案。'}</p>
      <div class="lead-grid">${select('转化方式','convertMode',modes,modes[0][0],null,true)}
      <div id="existingCustomer" class="full">${select('已有客户 *','customerId',choices,match.hasMatch&&choices.length===1?choices[0][0]:'','请选择客户',true)}</div>
      <div id="syncContact" class="full">${box('同步线索联系人到客户档案，手机号相同则复用','sync',perm('contact'))}</div>
      <div id="contactFields" class="full lead-grid">${input('联系人姓名 *','contactName',l.contact_name,'maxlength="60"')}
        <div class="lead-field"><span>手机号 / 邮箱</span><strong>${esc(l.contact_mobile)} · ${esc(l.email || '—')}</strong></div></div>
      ${perm('opportunity')?'<div class="full">'+box('有明确业务需求，同时创建商机','withDeal')+'</div>':''}
      <fieldset id="dealFields" class="full lead-grid" disabled hidden>
        ${input('商机名称 *','dealName','','maxlength="120" placeholder="例如美西 FBA 首批补货"')}
        ${select('商机阶段 *','dealStage',store.dealStages,'需求确认',null)}
        ${input('预计金额（元） *','dealAmount','','type="number" min="0" step="0.01"')}
        ${input('预计赢率（%） *','probability','','type="number" min="0" max="100" step="1"')}
        ${input('预计成交日 *','dealClose','','type="date"',true)}
        ${note('下一步 *','dealNext','',500)}
      </fieldset></div>`,'确认转化',v=>saveOne(l,'convert',{
        mode:v.convertMode,customer_id:v.customerId,sync_contact:v.convertMode==='create'||!!v.sync,
        contact_name:v.contactName,deal:v.withDeal?{name:v.dealName,stage:v.dealStage,amount:v.dealAmount,
          probability:v.probability,close:v.dealClose,next:v.dealNext}:null
      }));
    function sync() {
      const link=$('convertMode').value==='link';
      $('existingCustomer').hidden=!link;
      $('syncContact').hidden=!link || !perm('contact');
      $('contactFields').hidden=link && !form.elements.sync.checked;
      $('dealFields').hidden=$('dealFields').disabled=!form.elements.withDeal?.checked;
    }
    form.onchange=sync;sync();
  }

  const handlers={
    create,import:()=>window.crmLeadExcel.show(showCreated),back,qualify,invalidate,follow,convert,plan:setPlan,
    detail:l=>detail(l.id),assign:l=>assignment([l]),return:l=>toPool([l]),
    claim:async l=>{
      const result=await saveOne(l,'claim',{});
      toast(result.msg);
      await refresh();
      if(!state.detail) await detail(l.id);
    },
    source:l=>open('编辑来源','<div class="lead-grid">'+sourceFields(l)+'</div>','保存来源',
      v=>saveOne(l,'source-description',sourceData(v))),
    cancelPlan:l=>open('取消跟进计划','<p>取消 '+date(l.next_follow_at)+' 的计划，保留已有跟进记录。</p>','确认取消',
      ()=>saveOne(l,'plan',{cancel:true}),'compact'),
    batchAssign:()=>assignment(state.visible.filter(l=>state.checked.has(l.id)),true),
    batchReturn:()=>toPool(state.visible.filter(l=>state.checked.has(l.id)),true),
    clearSelection:()=>{clearSelection();filter();}
  };
  document.querySelector('main').addEventListener('click',e=>{
    const thumb=e.target.closest('[data-image]');
    if(thumb) {open('跟进附件','<img class="lead-full-image" alt="跟进原图" src="'+esc(thumb.querySelector('img').src)+'">',null,null,'wide');return;}
    const btn=e.target.closest('button');
    if(!btn || btn.disabled) return;
    const {action,tab,summary,page,reminder,id}=btn.dataset;
    if(tab) return changeTab(tab);
    if(summary) {
      $('filterBar').reset();
      return changeTab(summary,reminder);
    }
    if(page) {state.page=Number(page);clearSelection();filter();return;}
    if(!action) return;
    run(async()=>{
      if(btn.dataset.pending) return;
      btn.dataset.pending='1';
      try {
        if(actions[action]) return await actions[action](id);
        const l=id?state.rows.find(row=>row.id===Number(id)):null;
        if(id && !l) throw new Error('线索已变更，请刷新后重试');
        await handlers[action]?.(l);
      } finally {delete btn.dataset.pending;}
    });
  });
  $('filterBar').onsubmit=e=>{e.preventDefault();filter();};
  $('filterBar').oninput=e=>{
    if(e.target.id==='filterReminder') state.tab=e.target.value?'private':'all';
    state.page=1; clearSelection(); filter();
  };
  $('filterBar').onreset=()=>queueMicrotask(()=>{state.page=1;clearSelection();filter();});
  $('selectAll').onchange=e=>{
    clearSelection();
    if(e.target.checked) document.querySelectorAll('.lead-checkbox:not(:disabled)').forEach(input=>state.checked.add(Number(input.value)));
    filter();
  };
  $('leadTableBody').onchange=e=>{
    if(!e.target.matches('.lead-checkbox')) return;
    const id=Number(e.target.value);
    if(e.target.checked) state.checked.add(id); else state.checked.delete(id);
    updateSelection();
  };
  function resetRole() {
    back(); state.tab='all'; state.page=1; $('filterBar').reset(); $('filterKeyword').value='';
    return refresh();
  }
  window.refreshLeadList=refresh;
  identity(resetRole);
  window.addEventListener('storage',event=>{
    if(event.key===store.keys.permissions || event.key===store.identityKey) {
      if(dialog.open) dialog.close();
      $('listColumnsDialog').close();
      identity(resetRole);
      run(resetRole);
    } else if(Object.values(store.keys).includes(event.key)) {
      if(!dialog.open) run(refresh);
      else error('其他页面已更新数据，提交时会重新校验');
    }
  });
  function tick() {
    if(document.hidden || dialog.open) return;
    const changed=state.rows.some(l=>l.reminder!==store.reminder(l));
    if(changed && !state.checked.size) run(refresh);
  }
  setInterval(tick,30000);
  document.addEventListener('visibilitychange',tick);
  if(params.has('reminder')) {
    $('filterReminder').value=params.get('reminder');
    if($('filterReminder').value) state.tab='private';
  }
  run(refresh);
})();
