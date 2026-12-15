// ExcelJS 4.4.0 is bundled locally and loaded only when the Excel dialog is used.
(function(){
  'use strict';
  const { $,api,open,esc,table,button,error,run }=window.crmLeadUI;
  const store=window.crmLeadStore;
  const fields=[
    ['company_name','公司名称',37],['contact_name','联系人',17],['contact_mobile','手机号',23],
    ['logistics_type','物流偏好',17],['target_market','目标市场',17],['source','线索来源',19],
    ['acquisition_channel','获客渠道',25],['source_description','来源说明',34],
    ['email','联系邮箱',32],['product_interest','意向产品',44]
  ];
  let loading;
  function library() {
    if(window.ExcelJS) return Promise.resolve(window.ExcelJS);
    if(!loading) loading=new Promise((resolve,reject)=>{
      const s=document.createElement('script');
      s.src='../static/vendor/exceljs/exceljs.min.js';
      s.onload=()=>resolve(window.ExcelJS);
      s.onerror=()=>{loading=null;reject(new Error('Excel 组件未能加载，请重试'));};
      document.head.append(s);
    });
    return loading;
  }
  async function workbook(failed=[]) {
    const Excel=await library(), book=new Excel.Workbook();
    const sheet=book.addWorksheet('线索导入',{views:[{state:'frozen',ySplit:1}]});
    const {rules}=store.context();
    const columns=failed.length?fields.concat([['line','原行号',12],['error','失败原因',46]]):fields;
    const required=['company_name','contact_mobile','logistics_type'];
    if(rules.requireSource) required.push('source');
    sheet.columns=columns.map(([key,title,width])=>({header:title+(required.includes(key)?' *':''),key,width,style:{numFmt:'@'}}));
    sheet.getRow(1).height=26;
    sheet.getRow(1).eachCell(cell=>{
      cell.font={bold:true,color:{argb:'FFFFFFFF'}};
      cell.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF0754CB'}};
      cell.alignment={vertical:'middle',horizontal:'center'};
    });
    for(const entry of failed) sheet.addRow({...entry.row,line:entry.line,error:entry.error});
    const guide=book.addWorksheet('填写说明');
    guide.columns=[{width:22},{width:94}];
    const instructions=[['填写说明','请在第一张表中录入，表头含 * 的列必填。请勿使用公式。'],
      ['手机号','11 位数字或带 + 区号的国际号码。请以文本格式填写。'],
      ['物流偏好',store.logistics.join('、')],['目标市场',store.markets.join('、')],
      ['线索来源',rules.sources.join('、')],['获客渠道','填写具体渠道，例如展会名称、社群或介绍人。'],
      ['重复数据','按公司名称或手机号判重。重复数据不导入，修正后可重新上传。']];
    instructions.forEach(values=>{const row=guide.addRow(values);row.alignment={vertical:'middle',wrapText:true};row.height=34;});
    guide.getRow(1).font={bold:true,color:{argb:'FF0754CB'}};
    for(const [col,values] of [['D',store.logistics],['E',store.markets],['F',rules.sources]]) {
      const formula=values.join(',');
      if(formula.length<250 && !formula.includes('"')) sheet.dataValidations.add(col+'2:'+col+'1001',
        {type:'list',allowBlank:true,formulae:['"'+formula+'"'],showErrorMessage:true,error:'请从下拉列表选择'});
    }
    return book.xlsx.writeBuffer();
  }
  async function download(failed=[]) {
    const blob=new Blob([await workbook(failed)],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
    const a=document.createElement('a');
    a.download=failed.length?'线索导入失败明细.xlsx':'线索批量导入模板.xlsx';
    a.href=URL.createObjectURL(blob);
    document.body.append(a); a.click(); a.remove();
    setTimeout(()=>URL.revokeObjectURL(a.href),30000);
  }
  function fileCheck(bytes) {
    if(bytes.byteLength>5*1024*1024) throw new Error('文件不能超过 5 MB');
    // Bound the expanded workbook size before passing it to the spreadsheet reader.
    const data=new DataView(bytes);
    let end=data.byteLength-22;
    while(end>=0 && data.getUint32(end,true)!==0x06054b50) end--;
    if(end<0) throw new Error('请上传未加密的 .xlsx 工作簿');
    let pos=data.getUint32(end+16,true),size=0;
    const total=data.getUint16(end+10,true);
    for(let i=0;i<total;i++) {
      if(pos+46>data.byteLength || data.getUint32(pos,true)!==0x02014b50) throw new Error('工作簿结构异常，请使用模板重新保存');
      size+=data.getUint32(pos+24,true);
      if(size>32*1024*1024) throw new Error('工作簿解压后过大，请拆分后导入');
      pos+=46+data.getUint16(pos+28,true)+data.getUint16(pos+30,true)+data.getUint16(pos+32,true);
    }
  }
  async function parse(bytes) {
    fileCheck(bytes);
    const Excel=await library(), book=new Excel.Workbook();
    try { await book.xlsx.load(bytes); }
    catch(_) { throw new Error('无法读取 Excel，请检查文件是否损坏或被加密'); }
    const sheet=book.worksheets[0];
    if(!sheet || !sheet.rowCount) throw new Error('第一张工作表为空');
    const columns=new Map(),aliases={公司:'公司名称',联系电话:'手机号',手机号码:'手机号',邮箱:'联系邮箱',来源:'线索来源','意向产品/备注':'意向产品'};
    sheet.getRow(1).eachCell((cell,n)=>{
      const label=cell.text.replace(/[\s*＊]/g,'');
      const key=fields.find(([,title])=>title===(aliases[label]||label))?.[0];
      if(!key) return;
      if(columns.has(key)) throw new Error('重复表头「'+label+'」');
      columns.set(key,n);
    });
    for(const [key,name] of fields) {
      if((['company_name','contact_mobile','logistics_type'].includes(key) || (key==='source' && store.context().rules.requireSource))&&!columns.has(key)) {
        throw new Error('首行缺少必填列「'+name+'」，请下载模板核对');
      }
    }
    const rows=[];
    sheet.eachRow((line,index)=>{
      if(index===1) return;
      const row={}; let error='';
      for(const [key,n] of columns) {
        const cell=line.getCell(n);
        if(cell.formula || cell.value?.sharedFormula || cell.value?.error || cell.value instanceof Date) error='请将公式、日期或错误值改为文本';
        row[key]=cell.text.trim();
      }
      if(error || Object.values(row).some(Boolean)) rows.push({line:index,row,error});
      if(rows.length>1000) throw new Error('单次最多导入 1000 条线索，请拆分文件');
    });
    if(!rows.length) throw new Error('第一张工作表没有可导入的数据');
    return rows;
  }
  function show(afterImport) {
    let accepted=[],rejected=[],revision=0;
    const form=open('批量导入线索',`<div class="lead-import-tip">
      <div><strong>Excel 工作簿（.xlsx）</strong><p class="lead-help">读取第一张工作表，最多 1000 条、5 MB。公司名称、手机号、物流偏好${store.context().rules.requireSource?'、线索来源':''}必填。</p></div>
      ${button('下载模板','template','','btn btn-outline btn-sm')}</div>
      <label class="lead-file">选择文件<input type="file" id="leadFile" accept=".xlsx"></label>
      <div id="importResult" aria-live="polite"><p class="lead-help">上传后先校验。确认时仅导入通过的行，统一进入公海。</p></div>`,
      '确认导入',async()=>{
        if(!accepted.length) throw new Error('没有可导入的数据');
        $('leadFile').disabled=true;
        try {
          const result=await api('import',{rows:accepted});
          afterImport?.();
          return {...result,msg:result.msg+(rejected.length?'，跳过 '+rejected.length+' 条':'')};
        } finally { $('leadFile').disabled=false; }
      },'wide');
    const submit=$('leadSubmit'), result=$('importResult');
    function setButton() {
      submit.disabled=!accepted.length;
      submit.textContent=accepted.length?'仅导入 '+accepted.length+' 条通过的线索':'确认导入';
    }
    setButton();
    form.querySelector('[data-action="template"]').onclick=()=>run(()=>download());
    $('leadFile').onchange=async event=>{
      const rev=++revision, file=event.target.files[0];
      accepted=[];rejected=[];setButton();error('');result.textContent='';
      if(!file) return;
      try {
        if(!/\.xlsx$/i.test(file.name)) throw new Error('仅支持 .xlsx 格式，请下载模板填写');
        if(file.size>5*1024*1024) throw new Error('文件不能超过 5 MB');
        result.textContent='正在核对表头、字段和重复数据…';
        const rows=await parse(await file.arrayBuffer());
        const check=await api('import-preview',{rows});
        if(rev!==revision || !form.isConnected || !form.closest('dialog').open) return;
        accepted=check.rows.filter(r=>!r.error);
        rejected=check.rows.filter(r=>r.error);
        result.innerHTML=`<div class="lead-result-head"><strong>共 ${rows.length} 条 · 通过 ${accepted.length} 条 · 未通过 ${rejected.length} 条</strong>
          ${rejected.length?button('下载失败明细','download'):''}</div>`+
          table(['行号','公司名称','联系人','手机号','物流偏好','线索来源','校验结果'],rejected.concat(accepted).map(({line,row,error})=>
            [line,esc(row.company_name),esc(row.contact_name),esc(row.contact_mobile),esc(row.logistics_type),esc(row.source),
              error?'<span class="lead-bad">'+esc(error)+'</span>':'<span class="lead-good">通过</span>']));
        if(rejected.length) result.querySelector('[data-action="download"]').onclick=()=>run(()=>download(rejected));
        setButton();
      } catch(e) { if(rev===revision && form.isConnected){result.textContent=''; error(e.message);} }
    };
  }
  window.crmLeadExcel={show,workbook,parse};
})();
