const fs = require('fs'),
  assert = require('assert/strict'),
  { JSDOM } = require('jsdom');
const read = (f) => fs.readFileSync(require('node:path').resolve(__dirname, '../web', f), 'utf8');
const html = read('opportunities/index.html');
const dom = new JSDOM(html, { url: 'http://localhost/web/opportunities/', runScripts: 'outside-only' });
const w = dom.window,
  d = w.document;
w.structuredClone = structuredClone;
w.scrollTo = () => {};
w.fetch = async () => ({});
w.HTMLDialogElement.prototype.showModal = function () {
  this.open = true;
};
w.HTMLDialogElement.prototype.close = function () {
  this.open = false;
};
for (const f of ['crm-reference-data', 'customer-archive-data']) w.eval(read('static/' + f + '.js'));
w.eval(
  read('customers/multiselect.js')+';\n'+read('customers/model.js').replace(/export /g, '') +
    '\n' +
    read('opportunities/app.js').replace(/^import[^;]+;/, '') +
    '\nwindow.getDB=()=>db;window.api={db,all,matchDocument,risk,refer,accept,pricing,inquiry,compose,render,actions,detail,goto,actionDialog,board,visible,missing,save,stamp,activities,follow,reqs,setRole:i=>role=i,view:v=>view=v}',
);

(async () => {
  const a = w.api,
    rows = a.all().filter((x) => x.d.demo),
    one = (q) => d.querySelector(q),
    submit = () => one('footer .primary').click(),
    fill = (k, v) => {
      const el = one('#sheet [name="' + k + '"]');
      assert.ok(el, k);
      el.value = v;
      el.dispatchEvent(new w.Event('change', { bubbles: true }));
    },
    err = () => one('#error')?.textContent;
  console.log('demo', rows.length, one('#crm').textContent.slice(0, 300));
  for (const { c, d: x } of rows) {
    for (const v of [
      '概览',
      '来源追溯',
      '客户及联系人',
      '业务需求',
      '跟进',
      '询价报价',
      '协作',
      '成交及业务转化',
      '操作日志',
    ]) {
      a.view(v);
      a.detail(c, x);
    }
  }
  for (let i = 0; i <= 5; i++) {
    a.setRole(i);
    a.render();
  }
  a.setRole(0);
  const { c, d: x } = rows[0];
  a.goto(c, x);
  a.actionDialog(c, x, '暂停');
  fill('reason', '测试');
  submit();
  await Promise.resolve();
  assert.equal(x.status, '已暂停');
  a.actionDialog(c, x, '激活');
  fill('reason', '测试');
  submit();
  await Promise.resolve();
  assert.equal(x.status, '进行中');
  a.compose(c);
  fill('name', '新测试机会');
  fill('type', '新客户');
  fill('source', '销售主动挖掘');
  fill('category', '主动开发');
  fill('r0_kind', '尾程');
  fill('r0_summary', '测试派送');
  submit();
  await Promise.resolve();
  console.log(err());
  assert.equal(c.deals[0].name, '新测试机会');
  a.actionDialog(c, c.deals[0], '推进阶段');
  assert.match(one('#sheet').textContent, /预计成交日期/);

  w.document.querySelector('dialog').close();
  const deal = c.deals[0];
  a.compose(c, deal);
  fill('close', a.stamp(10).slice(0, 10));
  fill('r0_country', '美国');
  fill('r0_service', '专车');
  fill('r0_qty', '1.5');
  fill('r0_unit', '单');
  fill('r0_period', '月');
  submit();
  await Promise.resolve();
  assert.match(err(), /整数/);
  fill('r0_qty', '15');
  fill('r0_region', '西岸');
  fill('r0_delivery', '专车');
  fill('r0_solution', '加急');
  submit();
  await Promise.resolve();
  assert.ok(!one('dialog').open, err());
  for (let i = 0; i < 2; i++) {
    a.actionDialog(c, deal, '推进阶段');
    submit();
  }
  assert.equal(deal.stage, '询价报价');
  a.actionDialog(c, deal, '推进阶段');
  assert.match(one('dialog').textContent, /有效对客报价/);
  a.inquiry(c, deal, '登记外部报价');
  fill('until', a.stamp(7).replace(' ', 'T'));
  fill('evidence', '邮件');
  submit();
  assert.equal(deal.proofs.length, 1, err());
  a.actionDialog(c, deal, '推进阶段');
  submit();
  a.actionDialog(c, deal, '推进阶段');
  fill('pricing', '清单');
  fill('coverage', '美国');
  fill('sla', '35天');
  submit();
  assert.equal(deal.stage, '待成交');
  a.actionDialog(c, deal, '赢单');
  one('[name=confirmed]').checked = true;
  fill('basis', '口头确认');
  fill('evidence', '邮件');
  submit();
  await Promise.resolve();
  assert.match(err(), /确认人/);
  fill('person', '李');
  fill('when', a.stamp().replace(' ', 'T'));
  submit();
  assert.equal(deal.status, '已赢单', err());

  const doc = {
    id: 'TT-123',
    system: 'OMS',
    type: '尾程',
    kind: '尾程',
    line: deal.line,
    country: '美国',
    service: '专车',
    time: a.stamp().slice(0, 10),
  };
  assert.match(a.matchDocument(c, doc), /已自动/);
  assert.match(a.matchDocument(c, doc), /已有归因/);
  assert.equal(deal.docs.length, 1);
  a.actionDialog(c, deal, '纠正赢单');
  assert.match(one('#notice').textContent, /归因/);
  a.compose();
  submit();
  await Promise.resolve();
  assert.match(err(), /集团客户/);
  fill('customer', c.name + ' · ' + c.id);
  fill('name', x.name);
  fill('type', '新客户');
  fill('source', '市场活动');
  fill('category', '展会');
  fill('r0_kind', '头程');
  fill('r0_summary', '开发新需求');
  submit();
  await Promise.resolve();
  assert.ok(one('[name=diff]'), err());
  fill('diff', '不同品类');
  submit();
  await Promise.resolve();
  assert.ok(!one('dialog').open, err());
  a.refer(c, x);
  fill('line', '海外仓');
  fill('org', '华南区');
  fill('receiver', '李强');
  submit();
  await Promise.resolve();
  const ref = a.db.opRefs[0];
  assert.equal(ref.state, '待处理');
  a.compose(c, null, null, ref);
  fill('name', '新海外仓需求');
  fill('type', '新服务');
  fill('r0_kind', '海外仓');
  submit();
  await Promise.resolve();
  assert.equal(ref.state, '已接受', err());
  assert.equal(c.deals[0].owner, '李强');
  assert.equal(c.deals[0].line, '海外仓');
  a.goto(c, x);
  a.view('跟进');
  a.render();
  a.follow(c, x, x.tasks[0]);
  fill('channel', '电话');
  fill('content', '记录');
  submit();
  await Promise.resolve();
  assert.equal(x.tasks[0].state, '已完成');
  console.log('OK');
  dom.window.close();
})();
