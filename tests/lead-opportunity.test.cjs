const { JSDOM } = require('jsdom'),
  fs = require('fs'),
  assert = require('node:assert/strict'),
  read = (f) => fs.readFileSync(require('path').resolve(__dirname, '../web', f), 'utf8');
const dom = new JSDOM(read('leads/index.html'), {
  runScripts: 'outside-only',
  url: 'http://localhost/web/leads/',
});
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
for (const f of ['crm-reference-data', 'customer-archive-data', 'admin-pages'])
  w.eval(read('static/' + f + '.js'));
w.eval(
  read('customers/multiselect.js')+';\n'+read('customers/model.js').replace(/export /g, '') +
    '\n' +
    read('leads/app.js').replace(/^import[^;]+;/, '') +
    '\nwindow.api={D,db,validate,form,move,follow,open,processLead,convert,render,rows,filtered,navigate,importer,exporter,tasks,settings,check,fault:t=>fault=t}',
);
const api = w.api,
  q = (s) => d.querySelector(s),
  role = (i) => {
    const r = q('[name=role]');
    r.selectedIndex = i;
    r.onchange({ target: r });
  };
function fill(k, v) {
  let el = q('#sheet [name="' + k + '"]');
  assert.ok(el, k);
  el.value = v;
  assert.equal(el.value, v);
}
const click = () => {
    let b = q('#sheet footer .primary');
    b.disabled = false;
    b.click();
  },
  err = () => q('#error')?.textContent;
console.log('initial', q('#crm').textContent.slice(0, 220));
for (const i of [0, 1, 2, 3, 4, 0]) role(i);
api.form();
click();
assert.match(err(), /客户名称/);
fill('name', 'P0演示企业');
fill('source', '自主开发');
click();
assert.match(err(), /联系/);
fill('c0phone', '13900001122');
click();
assert.ok(!q('dialog').open, err());
let l = api.D.rows[0];
assert.equal(l.state, '待分配');
api.move([l], '分配');
fill('to', '张晓明');
click();
assert.equal(l.state, '已分配');
api.follow(l);
fill('method', '微信');
fill('result', '已联系');
fill('content', '首次沟通');
click();
assert.equal(l.life, '跟进中');
api.processLead(l, '持续培育');
click();
assert.equal(l.life, '持续培育');
api.processLead(l, '评级');
fill('grade', 'D');
fill('reason', '暂无合作');
click();
assert.equal(l.grade, 'D');
api.form(l);
fill('c0name', '王经理');
click();
assert.ok(!q('dialog').open, err());
api.processLead(l, '确认有效');
fill('identity', '核对主体');
fill('reason', '有需求');
q('[name=valid]').checked = true;
click();
assert.equal(l.verify, '已验证有效');

api.convert(l, { opportunityActions: [{}] });
assert.match(q('#sheet').textContent, /422/);
assert.notEqual(l.life, '已转化');
api.fault('联系人关联失败');
api.convert(l);
assert.ok(!q('#sheet').textContent.includes('添加商机动作'));
click();
assert.match(err(), /线索转化未完成/);
assert.equal(l.life, '持续培育');
click();
assert.equal(l.life, '已转化', err());
const c = api.db.rows[0];
assert.equal(c.follows.length, 0);
assert.equal(c.deals.length, 0);
assert.equal(c.type, '未知');
assert.equal(c.owners.length, 1);
assert.equal(c.owners[0].rep, l.owner);
assert.equal(c.group, l.owner);
assert.equal(l.conversion.conversionStatus, 'SUCCESS');
assert.match(q('#sheet').textContent, /关联已有商机/);
const snapshot = w.localStorage.getItem('tt.crm.customers.p0.v1');
api.convert(l, { requestId: l.conversion.requestId });
assert.equal(w.localStorage.getItem('tt.crm.customers.p0.v1'), snapshot);
dom.window.close();
function openPage(module, query, state) {
  const dom = new JSDOM(read(module + '/index.html'), {
    url: 'http://localhost/web/' + module + '/?' + new URLSearchParams(query),
    runScripts: 'outside-only',
  });
  const w = dom.window;
  w.structuredClone = structuredClone;
  w.scrollTo = () => {};
  w.fetch = async () => ({});
  w.HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  w.HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
  w.localStorage.setItem('tt.crm.customers.p0.v1', state);
  for (const file of ['crm-reference-data', 'customer-archive-data']) w.eval(read('static/' + file + '.js'));
  w.eval(
    read('customers/multiselect.js')+';\n'+read('customers/model.js').replace(/export /g, '') +
      '\n' +
      read(module + '/app.js').replace(/^import[^;]+;/, '') +
      '\nwindow.crmDB=db',
  );
  return w;
}
let state = snapshot;
const openOp = (action) => openPage('opportunities', { action, lead: l.id, customer: c.id }, state);
for (let i = 0; i < 2; i++) {
  const win = openOp('create'),
    doc = win.document;
  const set = (k, v) => {
    const el = doc.querySelector('#sheet [name="' + k + '"]');
    assert.ok(el, k);
    el.value = v;
    el.dispatchEvent(new win.Event('change', { bubbles: true }));
  };
  assert.equal(doc.querySelector('#sheet [name=customer]').readOnly, true);
  assert.match(doc.querySelector('#sheet').textContent, /来源线索/);
  set('name', '跨境新需求' + i);
  set('type', '新客户');
  set('source', '市场活动');
  set('category', '展会');
  set('r0_kind', '尾程');
  set('r0_summary', '派送');
  doc.querySelector('footer .primary').click();
  assert.ok(!doc.querySelector('dialog').open, doc.querySelector('#error').textContent);
  state = win.localStorage.getItem('tt.crm.customers.p0.v1');
  const client = JSON.parse(state).rows.find((x) => x.id === c.id);
  assert.equal(client.deals.length, i + 1);
  assert.equal(client.deals[0].sourceLinks[0].relationType, 'PRIMARY_CREATION');
  assert.equal(client.deals[0].sourceLeadId, l.id);
  assert.equal(client.deals[0].own, c.owners[0].id);
  win.close();
}
const win = openOp('link'),
  sel = win.document.querySelector('[name=target]');
sel.selectedIndex = 1;
win.document.querySelector('footer .primary').click();
assert.equal(win.localStorage.getItem('tt.crm.customers.p0.v1'), state);
win.close();
const customer = openPage('customers', { customer: c.id, view: '来源线索' }, state);
assert.match(customer.document.querySelector('#crm').textContent, /转化前最后联系时间/);
assert.match(customer.document.querySelector('#crm').textContent, /首次沟通/);
customer.close();
console.log('PASS V1.2');
