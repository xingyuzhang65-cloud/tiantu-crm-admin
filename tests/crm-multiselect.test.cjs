const { JSDOM } = require('jsdom'),
  fs = require('fs'),
  assert = require('node:assert/strict');
const read = (f) => fs.readFileSync(require('node:path').resolve(__dirname, '../web', f), 'utf8');
for (const page of ['leads', 'customers', 'opportunities']) {
  const dom = new JSDOM(read(page + '/index.html'), {
    runScripts: 'outside-only',
    url: 'http://localhost/web/' + page + '/',
  });
  const w = dom.window,
    d = w.document,
    one = (q, el = d) => el.querySelector(q),
    many = (q, el = d) => Array.from(el.querySelectorAll(q));
  const press = (t, el = d) => {
    const b = many('button', el).find((b) => b.textContent.trim() === t);
    assert.ok(b, t);
    b.click();
  };
  const box = (key, el = d) => one('[name="' + key + '"]', el).closest('.mc');
  const open = (b) => one('.mc-toggle', b).click();
  const pick = (b, v) => {
    const x = many('[type=checkbox]', b).find((x) => x.value === v);
    assert.ok(x && !x.disabled && !x.parentElement.hidden, v);
    x.click();
  };
  const search = (b, v) => {
    const x = one('.mc-search', b);
    x.value = v;
    x.dispatchEvent(new w.Event('input', { bubbles: true }));
  };
  const keys = (b, k) =>
    one('.mc-search', b).dispatchEvent(
      new w.KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }),
    );
  const values = (b, name) => new w.FormData(b.closest('form')).getAll(name);
  w.structuredClone = structuredClone;
  w.scrollTo = () => {};
  w.fetch = async () => ({});
  w.confirm = () => true;
  w.HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  w.HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
  try {
    for (const f of [
      'static/crm-reference-data.js',
      'static/customer-archive-data.js',
      'customers/multiselect.js',
    ])
      w.eval(read(f));
    w.eval(
      read('customers/model.js').replace(/export /g, '') +
        '\n' +
        read(page + '/app.js').replace(/^import[^;]+;/, '') +
        '\nwindow.testApp={db,query:()=>query,' +
        (page === 'customers' ? 'profile,results' : page === 'leads' ? 'form,filtered' : 'compose') +
        '}',
    );
    const api = w.testApp;
    if (page === 'leads') {
      press('更多筛选');
      assert.equal(many('#advanced .mc').length, 16);
      const b = box('dest');
      open(b);
      search(b, '美');
      pick(b, '美国');
      search(b, '英国');
      keys(b, 'Enter');
      assert.deepEqual(values(b, 'dest'), ['美国', '英国']);
      search(b, 'XXZ');
      assert.ok(!one('p', b).hidden);
      keys(b, 'Escape');
      assert.ok(one('.mc-popup', b).hidden);
      press('应用筛选');
      assert.equal(api.query().dest.length, 2);
      assert.ok(api.filtered().every((l) => l.dest.some((x) => ['美国', '英国'].includes(x))));
      press('更多筛选');
      const b2 = box('dest');
      open(b2);
      press('清空', b2);
      assert.equal(values(b2, 'dest').length, 0);
      search(b2, '国');
      press('全选匹配', b2);
      assert.ok(values(b2, 'dest').length > 2);
      press('完成', b2);
      press('重置');
      assert.equal(values(box('dest'), 'dest').length, 0);
      api.form();
      const biz = box('biz', one('#editor')),
        service = box('service', one('#editor'));
      open(biz);
      pick(biz, '头程物流');
      open(service);
      pick(service, '头程运输');
      open(biz);
      pick(biz, '头程物流');
      assert.equal(values(service, 'service').length, 0);
      assert.equal(one('.mc-toggle', service).textContent, '请选择意向服务');
    } else if (page === 'customers') {
      const b = box('type');
      open(b);
      pick(b, '直客');
      pick(b, '同行');
      press('完成', b);
      press('查询');
      assert.equal(api.query().type.length, 2);
      assert.ok(api.results().length > 0 && api.results().every((c) => ['直客', '同行'].includes(c.type)));
      press('重置');
      api.profile(api.db.rows[0], false);
      const mode = one('#editor [name=mode]');
      mode.value = '海运';
      mode.dispatchEvent(new w.Event('change', { bubbles: true }));
      const prod = box('product', one('#editor'));
      open(prod);
      assert.ok(many('[type=checkbox]', prod).some((n) => n.disabled));
    } else {
      press('筛选');
      const b = box('f3');
      open(b);
      pick(b, '需求确认');
      pick(b, '方案制定');
      press('完成', b);
      press('应用筛选');
      assert.equal(api.query().f3.length, 2);
      assert.ok(
        many('tbody tr').length &&
          many('tbody tr').every((tr) => /需求确认|方案制定/.test(tr.children[3].textContent)),
      );
    }
    assert.equal(many('.choices').length, 0);
    console.log(page, 'OK');
  } finally {
    w.close();
  }
}
