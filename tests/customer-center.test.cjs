const fs = require('fs'),
  assert = require('assert/strict'),
  { JSDOM } = require('jsdom');
const read = (f) => fs.readFileSync(require('node:path').resolve(__dirname, '../web', f), 'utf8');
const html = read('customers/index.html');
const dom = new JSDOM(html, { url: 'http://localhost/web/customers/', runScripts: 'outside-only' });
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
    read('customers/app.js').replace(/^import[^;]*?from ['"]\.\/model\.js['"];?/, '') +
    '\nwindow.getDB=()=>db;window.api={profileMatch,validateProfile,move,open,render,profile,guide,baseForm,contact,follow,actions,apply,opportunity,configure,checkName,importSheet,exportSheet,transferError,config,save,log,ownershipTable,matchOwner,scoped,plans,stored:storageKey}',
);
const api = w.api,
  one = (q) => d.querySelector(q),
  many = (q) => [...d.querySelectorAll(q)],
  act = (t, sel = '#crm') => {
    let b = many(sel + ' button').find(
      (x) => x.textContent.trim() === t || x.childNodes[0]?.textContent.trim() === t,
    );
    assert.ok(b, t + ' missing');
    b.click();
  },
  fill = (k, v) => {
    let el = one('#sheet [name=' + k + ']');
    assert.ok(el, k);
    el.value = v;
    assert.equal(el.value, v);
  },
  click = () => {
    const b = one('#editor footer .primary');
    b.disabled = false;
    b.click();
  },
  form = () => one('dialog').open,
  err = () => one('#error').textContent,
  check = (msg) => assert.ok(one('#crm').textContent.includes(msg), msg),
  role = (n) => {
    one('#role').selectedIndex = n;
    one('#role').onchange({ target: one('#role') });
  };
console.log('rows', many('.record').length, w.getDB().rows.length);
assert.equal(w.getDB().rows.length, 22);
const c = w.getDB().rows[0];
for (const name of [
  '客户档案',
  '客户画像',
  '联系人',
  '客户跟进',
  '商机记录',
  '询价报价',
  '经营数据',
  '财务信息',
  '开户与合同',
  '操作日志',
])
  api.open(c, name);
assert.equal(api.profileMatch(c, { country: '美国', mode: '空运' }), false);
assert.equal(api.profileMatch(c, { country: '美国', mode: '海运' }), true);
api.open(c, '客户画像');
check('100 CBM');
api.open(c, '经营数据');
check('80');
for (let i = 0; i < 8; i++) {
  role(i);
  for (const t of many('.tabs button').map((x) => x.firstChild.textContent)) act(t);
  console.log('role', i, 'ok');
}
role(0);
act('新建客户');
click();
assert.equal(err(), '请填写客户名称');
fill('name', c.name);
fill('type', '直客');
click();
assert.match(err(), /疑似/);
fill('name', '测试企业甲');
click();
assert.ok(!form(), err());
check('测试企业甲');
assert.equal(w.getDB().rows.length, 23);
const a = w.getDB().rows[0];
api.profile(a, false);
click();
assert.equal(err(), '请选择目的国家/地区');
fill('country', '美国');
fill('qty', '-2');
fill('unit', 'KG');
click();
assert.equal(err(), '业务量不能为负数');
fill('qty', '100');
click();
assert.equal(a.ship.length, 1);
api.profile(a, true);
fill('country', '英国');
click();
assert.match(err(), /仓储/);
one('[name=business]').checked = true;
fill('warehouse', '洛杉矶仓');
click();
assert.match(err(), /不匹配/);
fill('warehouse', '伯明翰仓');
click();
assert.equal(a.wh.length, 1);
api.follow(a);
fill('content', '沟通客户');
click();
assert.equal(a.follows.length, 1);
api.contact(a);
fill('name', '张三');
click();
assert.equal(a.contacts.length, 1);
let url;
api.opportunity(a, false, (x) => (url = x));
assert.equal(url, '../?tab=opportunities&new=1&customer=' + a.id);
a.deals.push({ id: 'OPTEST', own: a.owners[0].id, status: '进行中', name: '待合作' });
assert.equal(a.deals.length, 1);
api.move([a], '退回公海');
click();
assert.ok(one('dialog').textContent.includes('进行中商机'));
assert.equal(a.owners[0].rep, '张晓明');
api.move([c], '转移', c.owners[0]);
fill('rep', '王芳');
fill('op' + c.deals[0].id, '保留负责人并授权必要客户访问');
fill('reason', '转移业务代表，原销售独立承接存量商机');
click();
assert.equal(c.owners[0].rep, '王芳');
assert.equal(c.deals[0].owner, '张晓明');
assert.equal(c.owners[1].rep, '李强');
api.apply(c);
fill('entity', '天图业务主体');
fill('reason', '首单');
click();
assert.equal(c.owners[2].apps[0].state, '审批中');
role(5);
act('客户开户');
act('处理');
fill('decision', '通过但账户创建失败');
click();
assert.equal(c.owners[2].apps[0].state, '创建失败');
assert.ok(!c.owners[2].account);
act('处理');
fill('decision', '重试创建账户');
click();
assert.ok(c.owners[2].account);
assert.equal(c.owners[2].life, '潜在客户');
role(1);
api.configure();
assert.ok(!one('#sheet').textContent.includes('毛利'));
role(7);
act('基础配置');
for (const t of ['权限配置', '查重与归属', '配置日志']) act(t);
role(0);
const b = w.getDB().rows.find((x) => x.owners.some((o) => o.state === '公海中'));
api.move([b], '领取');
click();
assert.equal(b.owners[0].rep, '张晓明');
api.move([b], '退回公海');
click();
assert.match(one('#sheet').textContent, /公海规则未配置/);
assert.equal(b.owners[0].state, '已分配');
w.getDB().config.poolRules = [b.owners[0].line];
b.owners[0].handoverChecked = true;
b.follows.push({ id: 'FU-TEST', own: b.owners[0].id, time: '2026-01-01', next: '2027-01-01', action: '回访' });
api.move([b], '退回公海');
click();
assert.equal(b.follows.at(-1).cancelReason, '客户退回公海');
assert.equal(b.owners[0].state, '公海中');
api.guide();
fill('error', '保存失败');
click();
api.baseForm(a);
fill('short', '演示简称');
click();
assert.equal(err(), '保存失败，请重试');
assert.equal(one('[name=short]').value, '演示简称');
click();
assert.equal(a.short, '演示简称');
api.open(c, '财务信息');
check('头程');
check('尾程');
one('dialog').close();
role(0);
const lead = w.getDB().leadCenter.rows.find((l) => l.name.includes('朗森'));
const before = w.getDB().rows.length;
api.baseForm();
fill('name', lead.name);
fill('type', '未知');
click();
assert.match(one('#sheet').textContent, /先处理已有线索/);
fill('choice', '同一主体');
fill('basis', '业务核实');
click();
assert.equal(w.getDB().rows.length, before);
one('dialog').close();
const invalid = w.getDB().leadCenter.rows.find((l) => l.name.includes('青木'));
api.baseForm();
fill('name', invalid.name);
fill('type', '未知');
click();
fill('choice', '核实同一主体，直接建档');
fill('basis', '与原企业负责人核实');
click();
assert.equal(w.getDB().rows[0].invalidRef.id, invalid.id);
assert.equal(invalid.life, '已无效');
console.log('PASS identity');
dom.window.close();
