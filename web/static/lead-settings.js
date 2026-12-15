(function(){
  'use strict';
  const store=window.crmLeadStore;
  const {$,api,esc,toast,actions,run,identity,table,parameters}=window.crmLeadUI;
  async function refresh() {
    const {user,access,rules,canManage}=store.context();
    const allowed=key=>access.menu && access[key];
    for(const b of document.querySelectorAll('main [data-action]')) {
      const key=b.dataset.action;
      b.hidden=!(key==='permissions'?canManage:allowed(key));
    }
    $('leadHome').hidden=!access.menu;
    $('settingsName').textContent=user.name+' · '+store.roles[user.role];
    const stats=store.summary();
    $('settingsStats').innerHTML=access.menu?`<div><dt>今日认领</dt><dd>${store.todayClaims(user.id)} 条</dd></div>
      <div><dt>本人私海线索</dt><dd>${stats.mine} 条</dd></div>`:'<div class="full">无权查看线索</div>';
    $('leadConfig').hidden=!allowed('rules');
    $('noSettings').hidden=allowed('rules');
    $('parameters').innerHTML=allowed('rules')?parameters(rules):'';
    $('auditPanel').hidden=!(allowed('logs') && allowed('rules'));
    $('auditList').replaceChildren();
    if(!$('auditPanel').hidden) {
      const data=await api('logs');
      const changes=data.logs.filter(row=>!row.lead_id).slice(0,10);
      $('auditList').innerHTML=table(['时间','操作人','记录'],changes.map(row=>[esc(row.at.replace('T',' ')),esc(row.operator),esc(row.action+' · '+row.detail)]),'暂无规则变更记录');
    }
  }
  document.querySelector('main').onclick=e=>{
    const btn=e.target.closest('[data-action]');
    if(btn) run(()=>actions[btn.dataset.action]());
  };
  $('parameterForm').onsubmit=e=>{
    e.preventDefault();
    const form=e.currentTarget,submit=form.querySelector('[type="submit"]');
    if(submit.disabled)return;
    run(async()=>{
      submit.disabled=true;
      try {
        const result=await api('rules',Object.fromEntries(new FormData(form)));
        await refresh();toast(result.msg);
      } finally {submit.disabled=false;}
    });
  };
  window.refreshLeadList=refresh;
  identity(refresh);
  window.addEventListener('storage',e=>{
    if(e.key===store.keys.permissions || e.key===store.identityKey) {
      $('leadDialog').close(); identity(refresh); run(refresh);
    }
  });
  run(refresh);
})();
