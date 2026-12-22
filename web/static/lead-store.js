// Shared by the CRM shell, lead workspace, customer profiles and settings.
(function () {
  'use strict';
  const users = [
    { key:'admin', id:1, name:'张晓明', role:'admin' },
    { key:'manager', id:4, name:'陈总', role:'manager' },
    { key:'sales1', id:1, name:'张晓明', role:'sales' },
    { key:'sales2', id:2, name:'李强', role:'sales' },
    { key:'sales3', id:3, name:'王芳', role:'sales' }
  ];
  const roles = { admin:'系统管理员', manager:'销售主管', sales:'销售' };
  const team = users.filter(user => user.role === 'sales');
  const labels = ['公海待认领', '私海跟进中', '已转化', '已无效'];
  const logistics = ['FBA', '一件代发', '小包', '空派', '海派'];
  const markets = ['美国', '欧洲', '中东', '东南亚', '日韩', '澳洲', '南美', '非洲'];
  const methods = ['电话','微信','拜访','邮件','会议','其他'];
  const stages = ['未联系','初步沟通','意向强烈','暂无意向'];
  const dealStages = ['需求确认','方案确认','已报价','商务谈判','试单中','待复核','已赢单','已失单'];
  const groups = {
    菜单: {menu:'线索管理', pool:'线索公海', logs:'操作日志', rules:'规则配置'},
    字段: {mobile:'查看完整手机号', email:'查看完整邮箱'},
    获取与清洗: {create:'新建线索', import:'批量导入', source:'编辑来源', qualify:'有效性判断', invalidate:'标记无效'},
    分配与公海: {assign:'手动分配 / 转移', batchAssign:'批量分配 / 转移', claim:'认领', return:'退回公海', reclaim:'手动回收'},
    跟进与转化: {follow:'记录跟进', plan:'管理跟进计划', convert:'转为客户', link:'关联已有客户', contact:'创建联系人', opportunity:'创建商机'}
  };
  const accessKeys = Object.values(groups).flatMap(Object.keys);
  const systemFields = {
    reclaim_no_follow_days:['未跟进回收', '天',7], reclaim_no_convert_days:['未转化回收','天',30],
    claim_daily_limit:['每日认领上限','条',5], claim_private_limit:['私海容量上限','条',50]
  };
  const defaultRules = {
    sources:['展会','社媒','独立站','海关数据','转介绍','企业微信','官网','询价机器人','其他'],
    grades:['A','B','C'], assignees:team.map(user=>user.id), transfer:true,
    requireValid:true, requireFollow:false, requireSource:false, requireGrade:false,
    ...Object.fromEntries(Object.entries(systemFields).map(([key,val])=>[key,val[2]]))
  };
  const keys = {leads:'tiantu_admin_leads', customers:'tiantu_admin_customers', follows:'tiantu_admin_lead_followups',
    logs:'tiantu_admin_lead_logs', rules:'tiantu_admin_config', permissions:'tiantu_admin_lead_permissions'};
  const identityKey = 'tiantu_crm_lead_identity';
  const dayMs = 86400000;
  const trim = val => String(val ?? '').trim();
  const norm = val => trim(val).normalize('NFKC').toLowerCase().replace(/\s/g,'');
  const digits = val => norm(val).replace(/[-()]/g,'').replace(/^(\+86|0086)(?=1\d{10}$)/,'');
  const stamp = (date=new Date()) => new Date(+date-date.getTimezoneOffset()*60000).toISOString().slice(0,19);
  const minute = val => trim(val).replace(' ','T').slice(0,16);
  const day = () => stamp().slice(0,10);
  const mask = val => val ? String(val).slice(0,3)+'****'+String(val).slice(-4) : '';
  const read = (key, fallback) => JSON.parse(localStorage.getItem(key) ?? 'null') ?? fallback;
  const who = () => users.find(user => user.key===sessionStorage.getItem(identityKey)) || users[0];
  function fail(message, status=400, detail={}) {
    throw Object.assign(new Error(message), {status,detail});
  }
  function roleDefaults(role) {
    const denied = role==='sales' ? ['assign','batchAssign','reclaim','rules','logs'] : role==='manager' ? ['rules'] : [];
    return {...Object.fromEntries(accessKeys.map(key=>[key,!denied.includes(key)])), scope:role==='sales'?'mine':'all'};
  }
  function getAccess(role) {
    const saved = role==='admin' ? {} : read(keys.permissions,{})[role];
    return {...roleDefaults(role), ...saved};
  }
  function getRules() {
    const rules={...defaultRules,...read(keys.rules,{})};
    for(const key of Object.keys(systemFields)) rules[key]=Number(rules[key]) || defaultRules[key];
    return rules;
  }
  function context() {
    const user=who(), access=getAccess(user.role);
    return {user, access, rules:getRules(), canManage:user.role==='admin'};
  }
  function check(ctx, action) {
    if (!ctx.access.menu || !ctx.access[action]) fail('当前角色没有此操作权限',403);
  }
  function visible(ctx,l) {
    if(!ctx.access.menu) return false;
    if(l.lead_status===0) return ctx.access.pool;
    return ctx.access.scope==='all' || Number(l.owner_id)===ctx.user.id || (!l.owner_id && l.created_by_key===ctx.user.key);
  }
  function canSeeCustomer(ctx,c) {
    return ctx.access.scope==='all' || Number(c.owner_id)===ctx.user.id || c.ownership_status==='COMPANY_POOL';
  }
  function leadStatus(l) {
    return l.lead_status===3 ? '无效' : l.lead_status===2 || l.validity==='有效' ? '有效' : '待判断';
  }
  function reminder(l) {
    if(l.lead_status!==1) return '';
    const next=minute(l.next_follow_at);
    if(!next) return '待跟进';
    if(next < stamp().slice(0,16)) return '已逾期';
    return next.slice(0,10)===day() ? '待跟进' : '已计划';
  }
  function countdown(l,rules) {
    if(l.lead_status!==1) return null;
    const start=Date.parse(minute(l.assigned_at || l.created_at));
    const last=Math.max(start,Date.parse(minute(l.last_followed))||0);
    const deadline=Math.min(last+rules.reclaim_no_follow_days*dayMs,start+rules.reclaim_no_convert_days*dayMs);
    return Number.isFinite(deadline) ? Math.max(0,Math.ceil((deadline-Date.now())/3600000)) : null;
  }
  function commit(entries) {
    const before=new Map();
    try {
      for(const [key,value] of entries) {
        const encoded=JSON.stringify(value), previous=localStorage.getItem(key);
        if(previous===encoded) continue;
        localStorage.setItem(key,encoded);
        before.set(key,previous);
      }
    } catch (error) {
      for(const [key,previous] of Array.from(before).reverse()) {
        if(previous===null) localStorage.removeItem(key);
        else localStorage.setItem(key,previous);
      }
      fail('本地存储空间不足或不可用，本次操作未保存。请检查浏览器存储后重试。',507);
    }
  }
  function field(value,label,limit,required=false) {
    if(value!=null && typeof value!=='string') fail(label+'格式不正确');
    const text=trim(value);
    if(required && !text) fail('请填写'+label);
    if(text.length>limit) fail(label+'不能超过 '+limit+' 个字符');
    return text;
  }
  function choice(value,choices,label,required=true) {
    if(!value && !required) return '';
    if(!choices.includes(value)) fail('请选择有效的'+label);
    return value;
  }
  function validateRow(row,rules) {
    const mobile=digits(field(row.contact_mobile,'手机号',28,true));
    if(!/^1\d{10}$|^\+[1-9]\d{6,14}$/.test(mobile)) fail('手机号须为 11 位数字或带 + 区号的国际号码');
    const email=field(row.email,'邮箱',254);
    if(email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail('邮箱格式不正确');
    return {company_name:field(row.company_name,'公司名称',150,true), contact_name:field(row.contact_name,'联系人',60),
      contact_mobile:mobile,email,logistics_type:choice(row.logistics_type,logistics,'物流偏好'),
      target_market:choice(row.target_market,markets,'目标市场',false),source:choice(row.source,rules.sources,'线索来源',rules.requireSource),
      acquisition_channel:field(row.acquisition_channel,'获客渠道',100),source_description:field(row.source_description,'来源说明',300),
      product_interest:field(row.product_interest,'意向产品或需求',1000)};
  }
  function inspectRows(rows,leads,ctx) {
    if(!Array.isArray(rows)||!rows.length||rows.length>1000) fail('请选择含 1 至 1000 条数据的 Excel 工作表');
    const companies=new Map(), phones=new Map();
    for(const l of leads) {
      if(l.company_name) companies.set(norm(l.company_name),{l});
      if(l.contact_mobile) phones.set(digits(l.contact_mobile),{l});
    }
    return rows.map((item,index)=>{
      const line=Number.isInteger(item?.line) ? item.line : index+2;
      const row=item?.row || {};
      try {
        if(item.error) fail(trim(item.error));
        const data=validateRow(row,ctx.rules);
        const company=norm(data.company_name), phone=data.contact_mobile;
        const match=companies.get(company)||phones.get(phone);
        if(match) {
          const by=companies.has(company)?'公司名称':'手机号';
          const other=match.l;
          const allowed=other && visible(ctx,other);
          return {line,row,error:by+(other ? '与已有线索重复'+(allowed?'（'+labels[other.lead_status]+'）':'') : '与表内第 '+match.line+' 行重复'),
            duplicate:true, existing_lead_id:allowed?other.id:null, canClaim:!!(allowed&&other.lead_status===0&&ctx.access.claim)};
        }
        companies.set(company,{line}); phones.set(phone,{line});
        return {line,row:data};
      } catch(error) { return {line,row,error:error.message}; }
    });
  }

  function normalizeRules(input,current) {
    const next={...current};
    for(const [key,[name]] of Object.entries(systemFields)) {
      if(!(key in input)) continue;
      const val=Number(input[key]);
      if(!Number.isSafeInteger(val)||val<1||val>99999) fail(name+'需为 1 至 99999 的整数');
      next[key]=val;
    }
    for(const [key,label] of [['sources','来源'],['grades','评级']]) {
      if(!(key in input)) continue;
      if(!Array.isArray(input[key])||!input[key].length) fail('请至少保留一个'+label+'选项');
      next[key]=input[key].map(s=>field(s,label,40,true));
      if(new Set(next[key].map(norm)).size!==next[key].length) fail(label+'选项不能重复');
    }
    if('assignees' in input) {
      if(!Array.isArray(input.assignees)||!input.assignees.length ||
         !input.assignees.every(id=>team.some(person=>person.id===id))) fail('请选择可分配的销售人员');
      next.assignees=[...new Set(input.assignees)];
    }
    for(const key of ['transfer','requireValid','requireFollow','requireSource','requireGrade']) {
      if(!(key in input)) continue;
      if(typeof input[key]!=='boolean') fail('规则开关无效');
      next[key]=input[key];
    }
    return next;
  }
  const linkedTo = (customer,id) => customer.source_lead_id===id || customer.source_lead_ids?.includes(id)
    || (!customer.source_lead_id && window.__TIANTU_CRM_REFERENCE__?.customers?.find(c=>c.id===customer.id)?.source_lead_id===id);
  const customerName = c => c.company_name || c.customer_name;
  function matches(l,c) {
    if(linkedTo(c,l.id)) return '已有关联';
    if(norm(l.company_name) && [c.customer_name,c.company_name].some(name=>norm(name)===norm(l.company_name))) return '公司名称相同';
    if(l.contact_mobile && [c.mobile,...(c.contacts || []).map(p=>p.mobile)].some(phone=>digits(phone)===digits(l.contact_mobile))) return '手机号相同';
    return '';
  }
  function customerOptions(l,customers,ctx) {
    const results=customers.map(c=>({id:c.id,name:customerName(c),match:matches(l,c),visible:canSeeCustomer(ctx,c)}));
    const hasMatch=results.some(c=>c.match);
    const choices=ctx.access.link ? results.filter(c=>c.visible && (!hasMatch || c.match)).map(({id,name,match})=>({id,name,match})) : [];
    return {hasMatch,choices};
  }
  function validateDeal(deal) {
    const name=field(deal.name,'商机名称',120,true);
    const stage=choice(deal.stage,dealStages,'商机阶段');
    const amount=Number(deal.amount), probability=Number(deal.probability);
    if(!/^\d{1,12}(\.\d{1,2})?$/.test(trim(deal.amount))) fail('预计金额须为非负金额，最多两位小数');
    if(!/^\d{1,3}$/.test(trim(deal.probability))||probability>100) fail('预计赢率须为 0 至 100 的整数');
    if(!/^\d{4}-\d\d-\d\d$/.test(deal.close) || !Number.isFinite(Date.parse(deal.close)) ||
       new Date(deal.close).toISOString().slice(0,10)!==deal.close) fail('请填写正确的预计成交日');
    return [name,stage,amount,probability,deal.close,field(deal.next,'商机下一步',500,true)];
  }
  function convert(l,body,ctx,customers,entries) {
    if(l.lead_status!==1) fail('仅私海跟进中的线索可转化',409);
    if(ctx.rules.requireValid && leadStatus(l)!=='有效') fail('请先将线索判定为有效');
    if(ctx.rules.requireFollow && !(l.follow_count>0)) fail('请先保存一条跟进记录');
    const link=body.mode==='link', deal=body.deal;
    if(!link && body.mode!=='create') fail('请选择转化方式');
    check(ctx,link?'link':'convert');
    if(deal) check(ctx,'opportunity');
    const options=customerOptions(l,customers,ctx);
    if(!link && options.hasMatch) fail('已匹配已有客户，不能重复新建。请选择关联已有客户。',409);
    const contactName=field(body.contact_name ?? l.contact_name,'联系人',60,!link || !!body.sync_contact);
    const now=stamp(), mobile=l.contact_mobile || '';
    let c;
    if(link) {
      c=customers.find(item=>item.id===Number(body.customer_id));
      if(!c || !options.choices.some(option=>option.id===c.id)) fail('客户不可用或不在可关联范围内，请重新选择',409);
    } else {
      const id=customers.reduce((max,item)=>Math.max(max,Number(item.id)||0),100112)+1;
      c={id,company_name:l.company_name,customer_name:l.company_name,contact_name:contactName,
        mobile,masked_mobile:mask(mobile),hot_contact:{name:contactName,mobile:mask(mobile)},email:l.email || '',
        source:l.source || '线索转化',source_description:l.source_description || '', acquisition_channel:l.acquisition_channel || '',
        tags:['C','新转化'],follow_status:deal?'INTERESTED':'INITIAL_VISIT',follow_status_label:deal?'有意向':'初访',
        ownership_status:'MY_CUSTOMER',ownership_label:'我的客户',owner:l.owner,owner_id:l.owner_id,
        lifecycle_status:deal?'nurturing':'contacted',created_at:now,last_followup_at:l.last_followed || null,
        latest_follow:l.latest_follow || null,main_category:l.product_interest || '',usual_routes:l.target_market || '',
        archive_details:{email:l.email || '',markets:l.target_market || '',service:l.logistics_type || ''},
        latest_order:null,monthly_order_count:0,avg_monthly_volume:0,avg_monthly_revenue:0,volume_mom:0};
      customers.unshift(c);
    }
    const sync=!link || body.sync_contact===true;
    let contactResult='';
    if(sync) {
      check(ctx,'contact');
      const contacts=c.contacts || [];
      const identical=p=>mobile ? digits(p.mobile)===digits(mobile) : norm(p.name)===norm(contactName) && norm(p.email)===norm(l.email);
      const existing=contacts.find(identical);
      const primary=link && identical({mobile:c.mobile,name:c.contact_name,email:c.email || c.archive_details?.email});
      if(existing || primary) {
        if(existing && !existing.email && l.email) existing.email=l.email;
        if(primary && !c.archive_details?.email && !c.email && l.email) c.archive_details={...c.archive_details,email:l.email};
        contactResult='已复用已有联系人';
      } else {
        const contact={id:'lead-'+l.id,name:contactName,mobile,email:l.email || '',source_lead_id:l.id};
        c.contacts=contacts.concat(contact);
        if(!link || (!c.mobile && (!c.contact_name || c.contact_name==='-'))) {
          c.primary_contact_id=contact.id;
          c.contact_name=contact.name;
          c.mobile=contact.mobile;
          c.masked_mobile=mask(contact.mobile);
          c.hot_contact={name:contact.name,mobile:c.masked_mobile};
          c.archive_details={...c.archive_details,email:contact.email};
        }
        contactResult='已创建联系人';
      }
      l.contact_name=contactName;
    }
    c.source_lead_id ??= window.__TIANTU_CRM_REFERENCE__?.customers?.find(item=>item.id===c.id)?.source_lead_id || l.id;
    c.source_lead_ids=Array.from(new Set([...(c.source_lead_ids || []),c.source_lead_id,l.id]));
    if(deal) {
      const value=validateDeal(deal);
      const primary='tiantu_crm_primary_opportunity_'+c.id;
      const extra=!!(read(primary,null)?.value || window.__TIANTU_CUSTOMER_ARCHIVES__?.profiles[c.id]?.opportunity);
      const id=extra?'lead-'+l.id:c.id;
      const key=extra?'tiantu_crm_operations_deal_'+id:primary;
      const history=[{at:now.replace('T',' '),stage:value[1],action:value[5]}];
      entries.set(key,{id,customer:c.id,source_lead_id:l.id,value,history});
      l.opportunity_id=id;
      l.opportunity_name=value[0];
    }
    entries.set(keys.customers,customers);
    Object.assign(l,{customer_id:c.id,converted_at:now,converted_to_type:deal?'opportunity':'customer',conversion_mode:body.mode,
      lead_status:2,validity:'有效',contact_result:contactResult});
    return [customerName(c),contactResult,deal?'已创建商机「'+l.opportunity_name+'」':''].filter(Boolean).join(' · ');
  }
  function plan(body) {
    const time=body.next_follow_at;
    const when=Date.parse(time);
    if(!/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(time)||!Number.isFinite(when)||minute(stamp(new Date(when)))!==time) fail('请填写有效的下次跟进时间');
    if(when<=Date.now()) fail('下次跟进时间须晚于当前时间');
    return {next_follow_at:time,next_task:field(body.next_task,'跟进任务',300,true)};
  }
  function validateImages(value) {
    if(!value) return '';
    let items;
    try { items=JSON.parse(value); } catch(_) { fail('附件格式有误'); }
    if(!Array.isArray(items) || !items.every(url=>typeof url==='string' && /^data:image\/(png|jpeg|webp|gif);base64,/i.test(url))) fail('请上传 PNG、JPG、GIF 或 WebP 图片');
    return JSON.stringify(items);
  }
  function clearPlan(l) { l.next_follow_at=null; l.next_task=''; }
  function recordFollow(l,body,ctx,follows) {
    if(l.lead_status!==1) fail('请先认领私海线索再跟进',409);
    const newPlan=!!(body.next_follow_at || trim(body.next_task));
    if(newPlan) check(ctx,'plan');
    const record={id:Date.now(),method:choice(body.method,methods,'跟进方式'),status:choice(body.status,stages,'跟进阶段'),
      content:field(body.content,'跟进内容',2000,true),image_urls:validateImages(body.image_urls),
      created_by:ctx.user.name,created_at:stamp(),completed_task:l.next_task || '',completed_at_plan:l.next_follow_at || null};
    if(newPlan) Object.assign(record,plan(body));
    if(ctx.access.plan) clearPlan(l);
    if(newPlan) Object.assign(l,{next_follow_at:record.next_follow_at,next_task:record.next_task});
    l.last_followed=record.created_at;
    l.follow_count=(Number(l.follow_count)||0)+1;
    l.latest_follow={content:record.content,created_by:record.created_by,created_at:record.created_at};
    follows[l.id]=[record,...(follows[l.id]||[])];
    return record;
  }

  function snapshot() {
    const ctx=context();
    const reference=window.__TIANTU_CRM_REFERENCE__ || {};
    const history=read(keys.follows,{});
    const leads=read(keys.leads,reference.leads || []).map(l=>{
      const detail=reference.lead_details?.[l.id];
      const source=detail?.lead.company_name===l.company_name ? detail?.lead : null;
      const merged={...source,...l};
      // The old seed counters include creation events for some leads. Count real interactions only.
      if(source && history[l.id]?.length>=detail.follow_ups.length) {
        merged.follow_count=history[l.id].filter(item=>!['新建','新建线索'].includes(item.status)).length;
      }
      // Older snapshots sometimes saved only the list fields.
      if(l.lead_status!==1) clearPlan(merged);
      return merged;
    });
    const customers=read(keys.customers,reference.customers || []);
    // Include the customer center's locally created identities in conversion checks.
    // Stable numeric counterparts keep the existing lead and opportunity IDs compatible.
    const center=read('tt.crm.customers.p0.v1',null);
    for(const group of center?.rows || []) {
      const id=group.legacy || 10000000000+parseInt(group.id.slice(2),16);
      let record=customers.find(row=>row.id===id);
      if(!record && !group.legacy) {
        record={id,group_id:group.id,created_at:group.created,source:group.source,
          tags:[group.type],contact_name:'',mobile:'',masked_mobile:'',contacts:[]};
        customers.push(record);
      }
      if(!record)continue;
      record.company_name=record.customer_name=group.name;
      if(!group.legacy) {
        record.owner=group.owners[0]?.rep || '';
        record.owner_id=team.find(u=>u.name===record.owner)?.id || null;
        record.ownership_status=record.owner?'MY_CUSTOMER':'COMPANY_POOL';
      }
    }
    const byLead=new Map();
    for(const c of customers) {
      const id=c.source_lead_id ?? reference.customers?.find(row=>row.id===c.id)?.source_lead_id;
      if(id) byLead.set(id,c);
    }
    function view(l) {
      const item={...l,validity:leadStatus(l),reminder:reminder(l),reclaim_countdown_hours:countdown(l,ctx.rules),
        lead_status_label:labels[l.lead_status],version:l.version || 0};
      const c=byLead.get(l.id);
      if(c && (!l.customer_id || l.conversion_mode==='create')) item.source_description=c.source_description ?? l.source_description;
      if(l.lead_status===2) {
        const linked=customers.find(customer=>customer.id===l.customer_id) || c;
        if(linked && canSeeCustomer(ctx,linked)) {
          item.customer_name=customerName(linked);
          item.customer_id=linked.id;
        } else {
          delete item.customer_id; delete item.customer_name;
        }
      }
      if(!ctx.access.mobile) { item.contact_mobile=mask(l.contact_mobile); delete item.phone; }
      if(!ctx.access.email) item.email=l.email?'***':'';
      return item;
    }
    function find(id) {
      const l=leads.find(item=>item.id===Number(id));
      if(!l) fail('线索不存在，请刷新列表',404);
      if(!visible(ctx,l)) fail('该线索不在当前角色的数据范围内',403);
      return l;
    }
    return {ctx,leads,customers,view,find,byLead,history};
  }
  function summary() {
    const {ctx,leads}=snapshot();
    const list=leads.filter(l=>visible(ctx,l) && l.lead_status===1);
    return {total:leads.filter(l=>visible(ctx,l)).length,mine:list.filter(l=>l.owner_id===ctx.user.id).length,
      due:list.filter(l=>reminder(l)==='待跟进').length,overdue:list.filter(l=>reminder(l)==='已逾期').length,
      reclaim:list.filter(l=>{const hours=countdown(l,ctx.rules);return hours!==null&&hours<=48;}).length};
  }
  function todayClaims(id) {
    return read(keys.logs,[]).filter(row=>row.action==='认领' && row.operator_id===id && row.at.slice(0,10)===day()).length;
  }
  function query(path,rawId,action) {
    const {ctx,leads,customers,view,find,history}=snapshot();
    if(path==='/api/config' || path==='/api/leads/rules') {
      check(ctx,'rules');
      return {config:ctx.rules};
    }
    if(path==='/api/leads/permissions') {
      if(!ctx.canManage) fail('仅系统管理员可管理权限',403);
      return {permissions:Object.fromEntries(Object.keys(roles).map(key=>[key,getAccess(key)]))};
    }
    check(ctx,'menu');
    if(path==='/api/leads/list' || path==='/api/reminders/list') {
      const items=leads.filter(l=>visible(ctx,l)).map(view);
      if(path==='/api/reminders/list') {
        const reminders=items.filter(l=>l.reminder).map(l=>({lead_id:l.id,company_name:l.company_name,status:l.reminder,remind_at:l.next_follow_at,content:l.next_task}));
        return {reminders,total:reminders.length};
      }
      return {leads:items,total:items.length};
    }
    if(path==='/api/leads/logs') {
      check(ctx,'logs');
      const ids=new Set(leads.filter(l=>visible(ctx,l)).map(l=>l.id));
      return {logs:read(keys.logs,[]).filter(log=>log.lead_id?ids.has(log.lead_id):ctx.canManage||ctx.access.rules)};
    }
    if(rawId) {
      const l=find(rawId);
      if(action==='customers') {
        if(!ctx.access.link && !ctx.access.convert) fail('无转化权限',403);
        if(l.lead_status!==1) fail('仅私海线索可转化',409);
        return customerOptions(l,customers,ctx);
      }
      if(!action) {
        return {lead:view(l),follow_ups:history[l.id] || []};
      }
    }
    fail('线索查询不存在',404);
  }
  function change(path,rawId,action,body) {
    const {ctx,leads,customers,find,view,byLead,history}=snapshot();
    const {user,rules}=ctx;
    const entries=new Map(), logs=read(keys.logs,[]);
    const now=stamp();
    function log(l,action,detail='') {
      logs.unshift({at:now,operator:user.name,operator_id:user.id,role:roles[user.role],lead_id:l?.id || null,
        company:l?.company_name || '',action,detail});
      entries.set(keys.logs,logs);
      if(l) {
        l.version=(l.version||0)+1;
        l.lead_status_label=labels[l.lead_status];
        entries.set(keys.leads,leads);
      }
    }
    function done(msg,fields={}) {
      commit(entries);
      return {msg,...fields};
    }
    function fresh(id) {
      const l=find(id);
      const expected=body.versions?.[id] ?? body.version;
      if(expected!=null && Number(expected)!==(l.version||0)) fail('线索已被更新，请刷新后重新操作',409);
      if(![0,1].includes(l.lead_status)) fail('已转化或已无效的线索不允许再次操作',409);
      return l;
    }
    function selected() {
      const ids=rawId?[Number(rawId)]:body.ids;
      if(!Array.isArray(ids)||!ids.length || ids.some(id=>!Number.isSafeInteger(id))) fail('请先选择线索');
      return [...new Set(ids)].map(fresh);
    }
    if(path==='/api/leads/permissions') {
      if(!ctx.canManage) fail('仅系统管理员可管理权限',403);
      const role=choice(body.role,['sales','manager'],'角色');
      const previous=getAccess(role);
      const next={scope:choice(body.scope,['mine','all'],'数据范围')};
      for(const key of accessKeys) {
        if(typeof body[key]!=='boolean') fail('请完整设置角色权限');
        next[key]=body[key];
      }
      const labels=Object.assign({},...Object.values(groups));
      const changes=accessKeys.filter(key=>previous[key]!==next[key]).map(key=>(next[key]?'开放':'关闭')+labels[key]);
      if(previous.scope!==next.scope) changes.push(next.scope==='all'?'全部数据':'本人数据');
      entries.set(keys.permissions,{...read(keys.permissions,{}),[role]:next});
      log(null,'修改权限',roles[role]+' · '+(changes.join('、')||'权限未变动'));
      return done('已保存'+roles[role]+'权限');
    }
    if(path==='/api/config' || path==='/api/leads/rules') {
      check(ctx,'rules');
      const next=normalizeRules(body,rules);
      const titles={sources:'来源',grades:'评级',assignees:'可分配销售',transfer:'允许转移',requireValid:'转化前判定有效',requireFollow:'转化前跟进',requireSource:'来源必填',requireGrade:'评级必填'};
      const format=(key,val)=>key==='assignees'?team.filter(p=>val.includes(p.id)).map(p=>p.name).join('、'):Array.isArray(val)?val.join('、'):typeof val==='boolean'?val?'是':'否':val;
      const changes=Object.keys(defaultRules).filter(k=>JSON.stringify(next[k])!==JSON.stringify(rules[k]))
        .map(k=>(titles[k] || systemFields[k][0])+' '+format(k,rules[k])+' → '+format(k,next[k]));
      entries.set(keys.rules,next);
      log(null,'修改规则',changes.join('，')||'规则未变动');
      return done('线索规则已保存',{config:next});
    }
    if(path==='/api/leads/create' || path==='/api/leads/import' || path==='/api/leads/import-preview') {
      const single=path.endsWith('/create');
      check(ctx,single?'create':'import');
      const checked=inspectRows(single?[{row:body}]:body.rows,leads,ctx);
      if(path.endsWith('/import-preview')) return {rows:checked};
      const bad=checked.find(row=>row.error);
      if(bad) fail(single?bad.error:'第 '+bad.line+' 行'+bad.error+'，本次未导入，请重新校验',bad.duplicate?409:400,
        {duplicate:bad.duplicate,existing_lead_id:bad.existing_lead_id,canClaim:bad.canClaim});
      let nextId=leads.reduce((max,l)=>Math.max(max,l.id),Date.now());
      const created=checked.map(({row})=>{
        const l={...row,id:++nextId,lead_status:0,validity:'待判断',owner:null,owner_id:null,follow_count:0,
          created_by_key:user.key,created_by:user.name,created_at:now,entry_method:single?'手动创建':'Excel 导入'};
        log(l,single?'新建线索':'批量导入','进入公海'+(l.source?' · '+l.source:''));
        return l;
      });
      leads.unshift(...created);
      return done(single?'线索已创建，已放入公海':'成功导入 '+created.length+' 条线索至公海',
        {count:created.length,lead:single&&visible(ctx,created[0])?view(created[0]):undefined});
    }

    if(action==='assign' || path==='/api/leads/batch-assign' || action==='claim') {
      const claim=action==='claim';
      check(ctx,claim?'claim':rawId?'assign':'batchAssign');
      const batch=selected();
      const owner=claim?user:team.find(p=>p.id===Number(body.owner_id) && rules.assignees.includes(p.id));
      if(!owner) fail('请选择允许分配的销售负责人');
      if(claim && batch[0].lead_status!==0) fail('仅公海线索可认领',409);
      if(claim && todayClaims(owner.id)>=rules.claim_daily_limit) fail('今日认领已达上限',409);
      if(batch.some(l=>l.lead_status===1 && !rules.transfer)) fail('当前规则未开放私海转移，整批未分配',409);
      if(batch.some(l=>l.owner_id===owner.id && l.lead_status===1)) fail('所选线索中已有该负责人的线索，请取消勾选后重试',409);
      const current=leads.filter(l=>l.lead_status===1 && l.owner_id===owner.id).length;
      if(current+batch.length>rules.claim_private_limit) fail('操作后将超出私海容量上限，本次未变更',409);
      for(const l of batch) {
        const old=l.owner || '公海', transfer=l.lead_status===1;
        Object.assign(l,{lead_status:1,owner:owner.name,owner_id:owner.id,assigned_at:now});
        const name=claim?'认领':transfer?'转移':'分配';
        log(l,(rawId?'':'批量')+name,old+' → '+owner.name);
      }
      return done(claim?'已认领线索，可开始跟进':'已将 '+batch.length+' 条线索交给'+owner.name);
    }
    if(path==='/api/leads/reclaim' || path==='/api/leads/batch-to-pool' || action==='return') {
      const scan=path.endsWith('/reclaim');
      check(ctx,scan?'reclaim':'return');
      const batch=scan && !body.ids ? leads.filter(l=>visible(ctx,l) && l.lead_status===1 && countdown(l,rules)===0) : selected();
      if(scan && batch.some(l=>countdown(l,rules)!==0)) fail('回收条件已变化，请重新检查，整批未回收',409);
      if(batch.some(l=>l.lead_status!==1)) fail('只能退回私海跟进中的线索，整批未退回',409);
      const reason=scan?'超过回收期限':field(body.reason,'退回说明',300);
      for(const l of batch) {
        log(l,scan?'手动回收':'退回公海',l.owner+' → 公海'+(reason?' · '+reason:''));
        Object.assign(l,{lead_status:0,lead_status_label:labels[0],owner:null,owner_id:null,assigned_at:null});
        clearPlan(l);
      }
      if(scan&&!batch.length) log(null,'手动回收','未发现到期线索');
      return done('已退回公海 '+batch.length+' 条线索',{reclaimed:batch.length,params:{N_days:rules.reclaim_no_follow_days,M_days:rules.reclaim_no_convert_days}});
    }
    if(!rawId) fail('线索操作不存在',404);
    const l=fresh(rawId);
    if(l.lead_status===0 && ctx.access.scope!=='all' && ['qualify','invalidate'].includes(action)) {
      fail('请先认领公海线索再判断有效性',403);
    }
    if(action==='invalidate') {
      check(ctx,'invalidate');
      const reason=field(body.reason,'无效原因',300,true);
      Object.assign(l,{lead_status:3,validity:'无效',invalid_reason:reason,invalid_at:now,invalid_by:user.name});
      clearPlan(l);
      log(l,'标记无效',reason);
      return done('已标记无效，已停止跟进提醒');
    }
    if(action==='qualify') {
      check(ctx,'qualify');
      l.grade=choice(body.grade,rules.grades,'评级',rules.requireGrade);
      l.qualification_note=field(body.note,'判断依据',300);
      l.validity='有效';
      log(l,'判定有效',[l.grade,l.qualification_note].filter(Boolean).join(' · '));
      return done('已判定为有效线索');
    }
    if(l.lead_status!==1) fail('请先认领或分配线索',409);
    if(action==='source-description') {
      check(ctx,'source');
      if(body.source!==undefined && l.source!==body.source) l.source=choice(body.source,rules.sources,'来源',rules.requireSource);
      l.acquisition_channel=field(body.acquisition_channel ?? l.acquisition_channel,'获客渠道',100);
      l.source_description=field(body.source_description,'来源说明',300);
      const c=byLead.get(l.id);
      if(c) {
        c.source_description=l.source_description;
        entries.set(keys.customers,customers);
      }
      log(l,'编辑来源',[l.source,l.acquisition_channel,l.source_description].filter(Boolean).join(' · '));
      return done('线索来源已更新');
    }
    if(action==='plan') {
      check(ctx,'plan');
      if(body.cancel===true) {
        if(!l.next_follow_at) fail('当前没有跟进计划');
        log(l,'取消跟进计划',minute(l.next_follow_at).replace('T',' ')+' '+(l.next_task || ''));
        clearPlan(l);
        return done('跟进计划已取消');
      }
      Object.assign(l,plan(body));
      log(l,'设置跟进计划',l.next_follow_at.replace('T',' ')+' '+l.next_task);
      return done('跟进计划已保存');
    }
    if(action==='follow-up') {
      check(ctx,'follow');
      const record=recordFollow(l,body,ctx,history);
      entries.set(keys.follows,history);
      log(l,'新增跟进',record.method+' · '+record.status+(record.next_follow_at?' · 下次 '+record.next_follow_at.replace('T',' ')+' '+record.next_task:''));
      return done(record.next_follow_at?'跟进记录和下次计划已保存':'跟进记录已保存');
    }
    if(action==='convert') {
      const detail=convert(l,body,ctx,customers,entries);
      clearPlan(l);
      log(l,body.mode==='link'?'关联已有客户':'转为客户',detail);
      if(l.contact_result==='已创建联系人') log(l,'创建联系人',l.contact_name);
      if(l.opportunity_id) log(l,'创建商机',l.opportunity_name);
      return done('转化成功 · '+detail,{customer_id:l.customer_id,opportunity_id:l.opportunity_id});
    }
    fail('线索操作不存在',404);
  }
  async function handle(path,method,body={}) {
    const [,id,action]=path.match(/^\/api\/leads\/(\d+)(?:\/([a-z-]+))?$/) || [];
    try {
      const task=()=>{
        if(method==='GET') return query(path,id,action);
        if(method!=='POST') fail('操作方式不支持',405);
        return change(path,id,action,body);
      };
      const result=window.navigator?.locks && method==='POST' ?
        await window.navigator.locks.request('tiantu-crm-leads',task):task();
      return {status:200,data:{ok:true,...result}};
    } catch(error) {
      if(!error.status) console.error(error);
      return {status:error.status || 500,data:{ok:false,msg:error.status?error.message:'线索数据读取或保存失败，请刷新后重试',...error.detail}};
    }
  }
  function switchUser(key) {
    if(!users.some(user=>user.key===key)) fail('请选择演示身份');
    sessionStorage.setItem(identityKey,key);
    window.dispatchEvent(new Event('crm-lead-role'));
  }
  window.crmLeadStore={handle,context,summary,todayClaims,switchUser,keys,identityKey,users,roles,groups,team,systemFields,
    labels,logistics,markets,methods,stages,dealStages,stamp,minute,reminder};
})();
