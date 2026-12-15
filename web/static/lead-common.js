(function () {
  'use strict';
  const store=window.crmLeadStore;
  const $=id=>document.getElementById(id);
  const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const date=value=>store.minute(value).replace('T',' ') || '—';
  const options=(values,selected='',empty='请选择')=>
    (empty===null?'':`<option value="">${esc(empty)}</option>`)+values.map(x=>{
      const [value,label]=Array.isArray(x)?x:[x,x];
      return `<option value="${esc(value)}"${String(value)===String(selected)?' selected':''}>${esc(label)}</option>`;
    }).join('');
  const label=(title,control,wide=false)=>`<label class="lead-field${wide?' full':''}"><span>${esc(title)}</span>${control}</label>`;
  const input=(title,name,value='',attrs='',wide=false)=>label(title,`<input name="${name}" id="${name}" value="${esc(value)}" ${attrs}>`,wide);
  const select=(title,name,items,value='',empty='请选择',wide=false)=>label(title,`<select id="${name}" name="${name}">${options(items,value,empty)}</select>`,wide);
  const note=(title,name,value='',length=300,placeholder='')=>label(title,`<textarea id="${name}" name="${name}" rows="3" maxlength="${length}" placeholder="${esc(placeholder)}">${esc(value)}</textarea>`,true);
  const box=(text,key,checked=false,value='yes')=>`<label class="lead-check"><input type="checkbox" name="${esc(key)}" value="${esc(value)}" ${checked?'checked':''}>${esc(text)}</label>`;
  const button=(text,action,id='',style='lead-text')=>`<button type="button" class="${style}" data-action="${esc(action)}" data-id="${esc(id)}">${esc(text)}</button>`;
  const badge=(text,tone='gray')=>`<span class="badge badge-${tone}">${esc(text)}</span>`;
  const table=(headers,rows,empty='暂无记录')=>rows.length?`<div class="lead-table-scroll"><table><thead><tr>${headers.map(h=>'<th>'+esc(h)+'</th>').join('')}</tr></thead>
    <tbody>${rows.map(cells=>'<tr>'+cells.map(cell=>'<td>'+cell+'</td>').join('')+'</tr>').join('')}</tbody></table></div>`:`<p class="lead-empty">${esc(empty)}</p>`;
  let timer;
  function toast(msg,error=false) {
    const el=$('leadToast');
    el.textContent=msg;
    el.classList.toggle('error',error);
    el.hidden=false;
    clearTimeout(timer);
    timer=setTimeout(()=>el.hidden=true,3500);
  }
  async function api(path,body) {
    const init=body===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)};
    let data;
    try { data=await fetch('/api/leads/'+path,init).then(r=>r.json()); }
    catch(_) { throw new Error('操作未完成，数据请求失败。请重试。'); }
    if(!data.ok) throw Object.assign(new Error(data.msg || '操作未完成'),{data});
    return data;
  }
  const dialog=$('leadDialog');
  function error(msg) {
    if(!dialog.open) return toast(msg,true);
    $('leadError').textContent=msg;
    $('leadError').hidden=!msg;
  }
  function run(fn) { return Promise.resolve().then(fn).catch(e=>error(e.message)); }
  function open(title,content,submitText,save,size='') {
    dialog.className=size;
    dialog.innerHTML=`<form id="leadForm" autocomplete="off">
      <header><h2 id="leadDialogTitle">${esc(title)}</h2><button type="button" aria-label="关闭" class="lead-close" data-dismiss>×</button></header>
      <div id="leadFormBody">${content}</div>
      <p role="alert" id="leadError" hidden></p>
      <footer><button type="button" class="btn btn-outline" data-dismiss>${save?'取消':'关闭'}</button>${save?'<button type="submit" id="leadSubmit" class="btn btn-primary">'+esc(submitText)+'</button>':''}</footer>
    </form>`;
    const form=$('leadForm');
    for(const b of form.querySelectorAll('[data-dismiss]')) b.onclick=()=>{if(!form.dataset.busy) dialog.close();};
    dialog.oncancel=e=>{if(form.dataset.busy)e.preventDefault();};
    form.onsubmit=async e=>{
      e.preventDefault();
      if(!save || form.dataset.busy || $('leadSubmit').disabled) return;
      const data=new FormData(form);
      const values=Object.fromEntries([...data].map(([k,v])=>[k,typeof v==='string'?v.trim():v]));
      form.dataset.busy='1';
      const submit=$('leadSubmit');
      submit.disabled=true;
      error('');
      try {
        const result=await save(values,data,form);
        if(result===false || !form.isConnected) return;
        dialog.close();
        if(result?.msg) toast(result.msg);
        await window.refreshLeadList?.();
        window.parent.updateLeadMenu?.();
      } catch(e) { error(e.message); }
      finally { delete form.dataset.busy; if(!submit.dataset.locked) submit.disabled=false; }
    };
    if(!dialog.open) dialog.showModal();
    $('leadFormBody').scrollTop=0;
    return form;
  }
  function identity(onChange) {
    const {user}=store.context();
    $('leadIdentity').innerHTML=`<label>演示身份<select aria-label="演示身份" id="leadUser">${options(store.users.map(u=>[u.key,store.roles[u.role]+' · '+u.name]),user.key,null)}</select></label>`;
    $('leadUser').onchange=()=>{
      store.switchUser($('leadUser').value);
      window.parent.updateLeadMenu?.();
      run(onChange);
    };
  }
  function parameters(config) {
    return Object.entries(store.systemFields).map(([key,[title,unit]])=>
      input(title+'（'+unit+'）',key,config[key],'type="number" min="1" max="99999" step="1" required')).join('');
  }
  async function rules() {
    const {config:r}=await api('rules');
    const switches={requireSource:'新建和导入必填来源',requireGrade:'判定有效时必填评级',transfer:'允许转移私海线索',requireValid:'转化前须判定为有效',requireFollow:'转化前须至少跟进一次'};
    const toggle=k=>box(switches[k],k,r[k]);
    open('规则配置',`<div class="lead-grid">
      <h3 class="full">线索来源与评级</h3>
      ${input('可选来源（用顿号分隔）','sources',r.sources.join('、'),'required',true)}
      ${input('可选评级（用顿号分隔）','grades',r.grades.join('、'),'required',true)}
      <p class="lead-help full">移除选项后，历史记录保持原值。新建和导入只能使用当前可选来源。</p>
      ${toggle('requireSource')}${toggle('requireGrade')}
      <h3 class="full">分配与转移</h3>
      <div class="lead-checks full">可分配销售 ${store.team.map(u=>box(u.name,'assignees',r.assignees.includes(u.id),u.id)).join('')}</div>
      <div class="full">${toggle('transfer')}</div>
      <h3 class="full">公海与回收</h3>
      ${parameters(r)}
      <p class="lead-help full">按进入私海后的未转化天数、最近跟进后的未跟进天数，任一到期即进入手动回收范围。修改规则不会立即回收线索。</p>
      <h3 class="full">客户转化</h3>${toggle('requireValid')}${toggle('requireFollow')}
      <p class="lead-help full">匹配同名公司、相同手机号或原有关联时只能关联已有客户，保留原主要联系人与商机。</p>
    </div>`,'保存规则',(v,data)=>{
      const list=value=>value.split(/[、，,\n]+/).map(s=>s.trim()).filter(Boolean);
      return api('rules',{...v,sources:list(v.sources),grades:list(v.grades),assignees:data.getAll('assignees').map(Number),
        ...Object.fromEntries(Object.keys(switches).map(k=>[k,data.has(k)]))});
    });
  }

  async function permissions() {
    const {permissions}=await api('permissions');
    function controls(role) {
      const p=permissions[role];
      return `<div class="lead-grid">${select('数据范围','scope',[['mine','本人负责的线索'],['all','全部线索']],p.scope,null,true)}
        <p class="lead-help full">公海另由“线索公海”菜单控制。关闭字段权限后，列表和详情中的对应值将脱敏。系统管理员保留全部权限。</p>
        ${Object.entries(store.groups).map(([title,fields])=>`<h3 class="full">${esc(title)}</h3>${Object.entries(fields).map(([key,text])=>box(text,key,p[key])).join('')}`).join('')}
      </div>`;
    }
    const form=open('权限管理',select('配置角色','role',[['sales','销售'],['manager','销售主管']],'sales',null,true)+
      '<div id="rolePermissions">'+controls('sales')+'</div>','保存权限',(v,data)=>{
        const keys=Object.values(store.groups).flatMap(Object.keys);
        return api('permissions',{role:v.role,scope:v.scope,...Object.fromEntries(keys.map(k=>[k,data.has(k)]))});
      });
    form.elements.role.onchange=()=>{$('rolePermissions').innerHTML=controls(form.elements.role.value);};
  }
  async function logs(id) {
    const result=await api('logs');
    const list=result.logs.filter(log=>!id || log.lead_id===Number(id));
    const choices=[...new Set(list.map(r=>r.action))];
    open('操作日志',`<div class="lead-log-filters">${input('搜索','logSearch','','type="search" placeholder="公司、操作人或详情"')}
      ${select('操作类型','logType',choices,'','全部操作')}</div><div id="logResult"></div>`,null,null,'wide');
    function filter() {
      const word=$('logSearch').value.trim().toLowerCase();
      const filtered=list.filter(row=>(!$('logType').value||row.action===$('logType').value)&&
        [row.operator,row.company,row.detail,row.role].join(' ').toLowerCase().includes(word));
      $('logResult').innerHTML='<p class="lead-help">共 '+filtered.length+' 条</p>'+
        table(['操作时间','线索公司','操作人','操作类型','详情'],filtered.map(row=>[
          esc(row.at.replace('T',' ')),esc(row.company || '系统配置'),esc(row.operator)+'<small>'+esc(row.role)+'</small>',badge(row.action,'blue'),esc(row.detail || '—')
        ]),'暂无匹配的操作记录');
    }
    $('logSearch').oninput=filter;
    $('logType').onchange=filter;
    filter();
  }
  async function reclaim() {
    const result=await api('list');
    const rows=result.leads.filter(l=>l.lead_status===1 && l.reclaim_countdown_hours===0);
    open('手动回收',`<p class="lead-info">目前有 ${rows.length} 条私海线索达到回收条件。确认后退回公海，清除负责人和跟进计划，保留历史跟进。</p>`+
      table(['公司名称','负责人','最近跟进'],rows.map(l=>[esc(l.company_name),esc(l.owner),date(l.last_followed)]),'暂无到期线索'),
      '确认回收',rows.length?()=>api('reclaim',{ids:rows.map(l=>l.id),versions:Object.fromEntries(rows.map(l=>[l.id,l.version]))}):null);
  }
  window.crmLeadUI={$,esc,date,options,input,select,note,box,button,badge,table,toast,api,dialog,error,run,open,identity,parameters,
    actions:{rules,permissions,logs,reclaim}};
})();
