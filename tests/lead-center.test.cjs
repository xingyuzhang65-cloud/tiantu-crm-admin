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
    '\nwindow.api={D,db,validate,form,move,follow,open,processLead,convert,render,rows,filtered,navigate,importer,exporter,tasks,settings,check}',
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
api.convert(l);
click();
assert.equal(l.life, '已转化', err());
assert.equal(api.db.rows[0].follows.length, 0);
assert.equal(l.history.length, 1);
assert.equal(api.db.rows[0].deals.length, 0);
q('dialog').close();
for (const t of ['我的线索', '团队线索', '全部线索', '线索公海', '已转化线索', '无效线索']) api.navigate(t);
api.importer();
api.tasks();
const b = api.D.rows.find((l) => l.life === '已无效');
api.processLead(b, '恢复');
fill('reason', '恢复经营');
click();
assert.equal(b.state, '待分配');
assert.ok(
  api
    .validate({ ...b, volumes: [{ cat: '海运整柜', min: '1.5', unit: '柜', vs: '客户提供', period: '月' }] })[0]
    .includes('整数'),
);
api.move([b], '分配');
fill('to', '李强');
click();
api.move([b], '退回公海');
fill('why', '暂无开发计划');
click();
assert.equal(b.state, '公海中');
role(1);
api.navigate('线索公海');
assert.ok(!q('#crm').textContent.includes('国际电话'));
assert.ok(!q('#crm').textContent.includes('联系人'));
console.log('PASS');
dom.window.close();
