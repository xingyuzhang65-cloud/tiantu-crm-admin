import {
  storageKey,
  lines,
  orgs,
  reps,
  teams,
  roles,
  actors,
  grants,
  dictionary,
  maps,
  stamp,
  uid,
  norm,
  unique,
  volume,
  active,
  first,
  latest,
  plans,
  stateOf,
  ownership,
  empty,
  account,
  seed,
  validateProfile,
  transferError,
  profileMatch,
  matchOwner,
  sourceRows,
  canReadLead,
  sharedLoad,
  recordSource,
  identityContacts,
} from '../customers/model.js';
const $ = (id) => document.getElementById(id),
  root = $('crm'),
  sheet = $('sheet');
const esc = (x) =>
  String(x ?? '').replace(
    /[&<>"']/g,
    (s) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[s],
  );
const show = (x) => esc(x === 0 ? 0 : x || '—'),
  join = (a) => unique(a).join('、'),
  fmt = (x) => (x == null ? '—' : Number(x).toLocaleString('zh-CN')),
  date = (x) => x?.slice(0, 16).replace('T', ' ');
const get = (k, d) => JSON.parse(localStorage.getItem(k) || 'null') ?? d;
const archive = window.__TIANTU_CUSTOMER_ARCHIVES__;
const source = () =>
  get('tiantu_admin_customers', [...window.__TIANTU_CRM_REFERENCE__.customers, ...archive.customers]);
const defaults = () => ({
  version: 0,
  rows: [],
  config: {
    disabled: [],
    dict: structuredClone(dictionary),
    maps: structuredClone(maps),
    grants: { ...grants },
    scope: lines.slice(),
    limit: '',
    exempt: false,
    alias: true,
    path: '销售主管',
    leadTime: 0,
  },
  logs: [],
});
function read() {
  const data = get(storageKey, defaults());
  source().forEach((r, i) => {
    let c = data.rows.find((v) => v.legacy === r.id || v.id === r.group_id);
    if (!c) {
      c = seed(r, i, archive.profiles[r.id]);
      if (r.id > 100112) data.rows.unshift(c);
      else data.rows.push(c);
    }
    if (r.group_id) c.legacy = r.id;
    for (const p of r.contacts || []) {
      if (
        !p.source_lead_id ||
        c.contacts.some((x) => x.id === p.id || (x.name === p.name && x.phone === r.masked_mobile))
      )
        continue;
      c.contacts.push({
        id: p.id,
        name: p.name,
        phone: p.mobile ? String(p.mobile).slice(0, 3) + '****' + String(p.mobile).slice(-4) : '',
        email: p.email,
        primary: c.contacts.length ? '否' : '是',
        roles: ['业务对接人'],
        status: '在职',
      });
    }
    const linked = archive.extraOpportunities(r.id);
    const primaryDeal = archive.opportunityFor(r.id);
    if (primaryDeal && r.source_lead_id) linked.push({ id: r.id, value: primaryDeal });
    for (const { id, value } of linked)
      if (!c.deals.some((d) => d.id === 'SJ' + id || d.name === value[0]))
        c.deals.push({
          id: 'SJ' + id,
          own: c.owners[0]?.id,
          name: value[0],
          stage: value[1],
          amount: value[2],
          next: value[5],
          status: '进行中',
        });
    c.leads = unique([
      c.leads,
      r.source_lead_id,
      r.source_lead_ids || [],
      window.__TIANTU_CRM_REFERENCE__.customers.find((item) => item.id === r.id)?.source_lead_id,
    ]);
  });
  return sharedLoad(data);
}
let db = read();
if (!get(storageKey, null)?.leadCenter) localStorage.setItem(storageKey, JSON.stringify(db));
const links = new Map(),
  modals = new Map();
let serial = 0,
  modalBuild = false,
  timer,
  submit,
  focusId,
  tab = '我的线索',
  view = '客户档案',
  sub = '',
  query = {},
  sort = '',
  dir = 1,
  page = 1,
  size = 20,
  expanded = new Set(),
  selected = new Set(),
  search = '',
  section = '',
  fault = '',
  more = false;
const icon = (name) =>
  `<svg width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" viewBox="0 0 24 24" aria-hidden="true"><path d="${{ plus: 'M12 5v14M5 12h14', up: 'M12 16V3m-5 5 5-5 5 5M4 15v5h16v-5', down: 'M12 3v13m-5-5 5 5 5-5M4 15v5h16v-5', col: 'M3 4h18v16H3zM9 4v16m6-16v16', filter: 'M3 5h18l-7 8v6l-4 2v-8z', back: 'M19 12H4m7-7-7 7 7 7', find: 'M18 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0m-2 5 5 6', gear: 'M12 3v3m0 12v3M3 12h3m12 0h3M6 6l2 2m8 8 2 2M6 18l2-2m8-8 2-2M18 12a6 6 0 1 1-12 0 6 6 0 1 1 12 0' }[name]}"/></svg>`;
function action(fn) {
  const id = ++serial;
  (modalBuild ? modals : links).set(id, fn);
  return ` data-do="${id}"`;
}
const btn = (text, fn, kind = '', symbol = '', disabled = false) =>
  `<button type="button" class="b ${kind}" ${action(fn)} ${disabled ? 'disabled' : ''}>${symbol ? icon(symbol) : ''}${esc(text)}</button>`;
const link = (t, f) => btn(t, f, 'link'),
  primary = (t, f, icon) => btn(t, f, 'primary', icon);
const tag = (t, color = '') => (t ? `<span class="pill ${color}">${esc(t)}</span>` : '—');
const status = (t) =>
  tag(
    t,
    /已成交|正常|已开户|已完成|活跃|赢单|已分配|合作中/.test(t)
      ? 'green'
      : /失败|驳回|超期|冻结|停用/.test(t)
        ? 'red'
        : /待|中|沉睡/.test(t)
          ? 'amber'
          : 'blue',
  );
const row = (...a) => '<div class="row">' + a.join('') + '</div>';
const bar = (a, b = '') => `<div class="bar">${a}${b}</div>`;
const head = (title, act = '') => bar('<h3>' + esc(title) + '</h3>', act);
const panel = (title, html, act = '') => `<section class="box">${title ? head(title, act) : ''}${html}</section>`;
const no = (t) => `<div class="empty">${esc(t || '暂无记录')}</div>`;
const small = (t) => '<small>' + esc(t) + '</small>';
const info = (t) => '<div class="info">' + esc(t) + '</div>';
const kv = (obj) =>
  '<div class="kv">' +
  Object.entries(obj)
    .map(([k, v]) => `<div>${small(k)}<strong>${show(v)}</strong></div>`)
    .join('') +
  '</div>';
const table = (cols, rows, emptyText) =>
  rows.length
    ? `<div class="scroll"><table><thead><tr>${cols.map((t) => '<th>' + t + '</th>').join('')}</tr></thead><tbody>${rows.map((r) => '<tr>' + r.map((v) => '<td>' + (v === 0 ? 0 : v || '—') + '</td>').join('') + '</tr>').join('')}</tbody></table></div>`
    : no(emptyText);
const tabs = (names, current, go, counts = []) =>
  `<nav class="tabs">${names.map((t, i) => `<button class="${t === current ? 'on' : ''}" ${action(() => go(t))}>${esc(t)}${counts[i] != null ? '<b>' + counts[i] + '</b>' : ''}</button>`).join('')}</nav>`;
function toast(t) {
  const n = $('notice');
  n.textContent = t;
  n.hidden = false;
  clearTimeout(timer);
  timer = setTimeout(() => (n.hidden = true), 3200);
}
function warn(t, k) {
  if (!sheet.open) return toast(t);
  $('error').textContent = t;
  const el = sheet.querySelector('[name="' + k + '"]');
  if (!el && k && k[0] === 'c') sheet.querySelector('.block')?.scrollIntoView?.();
  if (el) {
    const details = el.closest('details');
    if (details) details.open = true;
    (el.closest('.mc')?.querySelector('.mc-toggle') || el).focus();
    el.closest('.field')?.classList.add('bad');
  }
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-do]');
  if (!b || b.disabled) return;
  const fn = (sheet.contains(b) ? modals : links).get(+b.dataset.do);
  if (fn) fn(e, b);
});
const opts = (arr, v) =>
  arr.map((x) => `<option ${x === v ? 'selected' : ''} value="${esc(x)}">${esc(x)}</option>`).join('');
const select = (name, arr, v, hint = '请选择') =>
  `<select name="${name}" aria-label="${esc(hint)}">${hint ? '<option value="">' + esc(hint) + '</option>' : ''}${opts(arr, v)}</select>`;
const fields = (schema, v = {}, filter = false) =>
  schema
    .map(([key, label, kind = 'text', required, hint = '']) => {
      if (key === '#') return '<h4 class="full">' + esc(label) + '</h4>';
      const val = v[key] ?? '',
        opt = Array.isArray(kind) ? kind : null;
      const multiple = opt && Array.isArray(opt[0]),
        input = multiple
          ? window.crmMulti(key, label, opt[0], val, filter)
          : opt
            ? select(key, opt, val, filter ? '全部' : '请选择' + label)
            : kind === 'area'
              ? `<textarea name="${key}" rows="3" placeholder="${esc(hint)}">${esc(val)}</textarea>`
              : `<input name="${key}" type="${kind === 'read' ? 'text' : kind}" ${kind === 'read' ? 'readonly' : ''} ${kind === 'number' ? 'step="any"' : ''} value="${esc(kind === 'datetime-local' ? val.replace(' ', 'T') : val)}" placeholder="${esc(hint || (!filter && kind === 'text' ? '请输入' + label : ''))}">`;
      const wrap = multiple ? 'div' : 'label';
      return `<${wrap} class="field ${kind === 'area' ? 'full' : ''}"><span>${required ? '<em>*</em> ' : ''}${esc(label)}</span>${input}</${wrap}>`;
    })
    .join('');
function values(form, schema) {
  const fd = new FormData(form),
    v = {};
  for (const [k, label, kind, required] of schema) {
    if (k === '#' || kind === 'read') continue;
    const multi = Array.isArray(kind?.[0]),
      val = multi ? fd.getAll(k) : String(fd.get(k) ?? '').trim();
    if (required && !val.length) {
      warn((Array.isArray(kind) ? '请选择' : '请填写') + label, k);
      return;
    }
    if (Array.isArray(kind) && [val].flat().some((x) => x && !(multi ? kind[0] : kind).includes(x))) {
      warn('请重新选择' + label, k);
      return;
    }
    v[k] = kind === 'datetime-local' ? date(val) : val;
  }
  return v;
}
function modal(title, body, fn, ok = '保存', wide = false) {
  modals.clear();
  modalBuild = true;
  submit = fn;
  sheet.className = wide ? 'wide' : '';
  sheet.innerHTML = `<form id="editor">${bar(
    '<h2 id="sheetTitle">' + esc(title) + '</h2>',
    btn('×', () => sheet.close(), 'close'),
  )}<article>${body()}</article><footer><span role="alert" id="error"></span>${btn(fn ? '取消' : '关闭', () => sheet.close())}${fn ? '<button class="b primary">' + esc(ok) + '</button>' : ''}</footer></form>`;
  modalBuild = false;
  if (!sheet.open) sheet.showModal();
  sheet.querySelector('article').scrollTop = 0;
  sheet
    .querySelector(
      'article input:not([readonly],.mc input),article .mc-toggle:not(:disabled),article select,article textarea',
    )
    ?.focus({ preventScroll: true });
}
sheet.addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = e.target,
    b = f.querySelector('footer .primary');
  if (!b || b.disabled || !submit) return;
  b.disabled = true;
  f.querySelectorAll('.bad').forEach((n) => n.classList.remove('bad'));
  $('error').textContent = '';
  try {
    if (
      ['保存失败', '保存超时'].includes(fault) &&
      !['P0 原型说明与演示环境', '集团客户查重', '显示列与排列顺序'].includes($('sheetTitle').textContent)
    ) {
      const timeout = fault === '保存超时';
      fault = '';
      return warn(timeout ? '提交结果待确认，请刷新查看' : '保存失败，请重试');
    }
    const handler = submit;
    const run = () => {
      if (sheet.open && f === sheet.querySelector('form') && handler === submit) return handler(f);
    };
    if (navigator.locks) await navigator.locks.request('tt-customer-p0-submit', run);
    else await run();
  } catch (err) {
    console.error(err);
    warn('操作未完成，请核对内容后重试');
  } finally {
    b.disabled = false;
  }
});
function edit(title, schema, v, fn, note = '', ok = '保存', extra = () => '', wide = false) {
  modal(
    title,
    () => (note ? info(note) : '') + extra() + '<div class="grid">' + fields(schema, v) + '</div>',
    (form) => {
      const data = values(form, schema);
      if (data) return fn(data, form);
    },
    ok,
    wide,
  );
}
async function excel() {
  if (!window.ExcelJS)
    await new Promise((yes, fail) => {
      const s = document.createElement('script');
      s.src = '../static/vendor/exceljs/exceljs.min.js';
      s.onload = yes;
      s.onerror = fail;
      document.head.append(s);
    });
  return new window.ExcelJS.Workbook();
}
async function file(title, headers, rows) {
  const book = await excel(),
    s = book.addWorksheet(title, { views: [{ state: 'frozen', ySplit: 1 }] });
  s.columns = headers.map((t) => ({ header: t, width: t === '客户名称' ? 36 : 22, style: { numFmt: '@' } }));
  rows.forEach((v) => s.addRow(v.map((x) => (/^[=+@\-]/.test(x) ? "'" + x : x))));
  s.getRow(1).height = 26;
  s.getRow(1).eachCell((cell) => {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0754CB' } };
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([await book.xlsx.writeBuffer()]));
  a.download = title + '.xlsx';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 3000);
}

const now = () => new Date(Date.now() + 28800000).toISOString().slice(0, 19).replace('T', ' ');
const people = ['张晓明', '李强', '王芳', '陈宇'],
  groups = ['天图', '天图', '安速', '海外仓'],
  team = (n) => ['天图华南组', '天图华南组', '安速销售组', '海外仓销售组'][people.indexOf(n)],
  line = (n) => groups[people.indexOf(n)];
const personas = ['销售主管 · 张晓明', '销售 · 李强', '销售 · 王芳', '销售总监 · 赵琳', 'CRM 管理员 · 周敏'],
  names = ['张晓明', '李强', '王芳', '赵琳', '周敏'];
let role = Number(sessionStorage.leadV1Role || 0),
  who = names[role];
const manager = () => role === 0 || role === 3,
  scope = () => (role === 3 ? lines : role === 4 ? [] : [line(who)]),
  targets = () => people.filter((n) => scope().includes(line(n)));
const stages = ['待跟进', '跟进中', '持续培育', '已转化', '已无效'],
  grades = ['A', 'B', 'C', 'D', '未评级'],
  biz = ['头程物流', '海外仓', '尾程物流'],
  serviceMap = { 头程运输: 0, 仓储: 1, 一件代发: 1, 海外中转: 1, 退换货: 1, 尾程派送: 2, 其他: -1 };
const countries = [
  '中国',
  '美国',
  '英国',
  '德国',
  '法国',
  '澳大利亚',
  '加拿大',
  '荷兰',
  '日本',
  '韩国',
  '新加坡',
  '墨西哥',
  '阿联酋',
  '马来西亚',
  '越南',
  '泰国',
  '印度',
  '西班牙',
  '意大利',
];
const regions = {
  中国: ['广东', '福建', '浙江', '江苏', '上海', '山东', '北京', '河南'],
  美国: ['加利福尼亚州', '德克萨斯州', '纽约州'],
  英国: ['英格兰'],
  德国: ['巴伐利亚州'],
};
const channels = {
  自主开发: ['自主拜访', '电话开发'],
  市场活动: ['展会', '行业交流会'],
  线上获客: ['官网', '社媒'],
  客户推荐: ['转介绍'],
  企业微信: ['客户群'],
  询价获客: ['询价机器人', '在线询价'],
  集团内部推荐: ['内部转介'],
  历史资源: ['历史导入'],
  其他: [],
};
const cats = {
  海运拼箱: ['CBM'],
  海运整柜: ['柜', 'TEU'],
  空运: ['KG'],
  铁路: ['CBM', 'KG', '柜', 'TEU'],
  卡航: ['CBM', 'KG', '柜', 'TEU'],
  快递: ['件', '单', '托盘'],
  海外仓库存: ['托盘', '件', 'SKU', '平方米', 'CBM'],
  一件代发: ['单', '件'],
  海外中转: ['柜', 'TEU'],
  尾程: ['件', '单', '托盘'],
  退换货: ['件', '单', '托盘'],
  其他: ['CBM', 'KG', '柜', 'TEU', '单', '件', '托盘', '平方米', 'SKU'],
};
const lists = {
  首次来源: Object.keys(channels),
  企业经营类型: ['跨境电商卖家', '工厂', '贸易商', '货代', '物流服务商', '其他'],
  销售平台: ['Amazon', 'Walmart', 'TikTok Shop', 'Temu', 'Shein', 'eBay', '独立站', '其他'],
  意向运输方式: ['海运', '空运', '铁路', '卡航', '国际快递'],
  物流痛点:
    '运费高 附加费不透明 价格波动 运输超时 船期不稳定 派送延迟 客服响应慢 异常处理慢 信息不透明 入库慢 库存不准确 出库慢 错发漏发 账期不满足 账单不清晰 对账困难 下单繁琐 缺少系统对接 轨迹查询不便 丢件 破损 理赔困难 覆盖范围不足 特殊货物承接不足 其他'.split(
      ' ',
    ),
};
const types = ['直客', '同行', '未知'],
  intent = ['明确意愿', '考虑中', '暂无意愿', '未知'],
  methods = ['电话', '微信', '邮件', '拜访', 'WhatsApp', '其他'],
  results = ['已联系', '暂时无法联系', '联系方式失效'];
const fresh = () => ({
  id: uid('L'),
  no: uid('XS'),
  grade: '未评级',
  life: '待跟进',
  state: '待分配',
  verify: '未验证',
  contact: '未联系',
  created: now(),
  by: who,
  updated: now(),
  version: 0,
  contacts: [],
  volumes: [],
  history: [],
  tasks: [],
  logs: [],
  owner: '',
  line: '天图',
  origin: '天图',
});
const activeLead = (l) => stages.indexOf(l.life) < 3,
  mine = (l) => activeLead(l) && l.state === '已分配' && l.owner === who;
const visible = (l) =>
    scope().includes(l.line) && (manager() || l.owner === who || (l.state === '公海中' && activeLead(l))),
  limited = (l) => l.state === '公海中' && !manager();
const main = (l) => l.contacts.find((x) => x.primary) || l.contacts[0] || {},
  pending = (l) => l.tasks.filter((t) => t.state === '待完成').sort((a, b) => a.due.localeCompare(b.due)),
  last = (l) => l.history[0]?.time,
  next = (l) => pending(l)[0]?.due;
let D = db.leadCenter;
const can = (k) => D.permissions[k]?.includes(role),
  optsFor = (k, old = []) => D.dict[k].filter((x) => !D.disabled.includes(k + x) || [old].flat().includes(x));
function audit(l, action, reason = '', before = '', after = '', result = '成功') {
  const e = {
    id: uid('LOG'),
    request: uid('REQ'),
    time: now(),
    who,
    action,
    reason,
    before,
    after,
    result,
    no: l?.no,
  };
  if (l) l.logs.unshift(e);
  D.logs.unshift(e);
}
function touch(l, action, reason, before, after) {
  l.version++;
  l.updated = now();
  audit(l, action, reason, before, after);
}
function commit(msg, callback) {
  const current = get(storageKey, null);
  if (current.version !== db.version) {
    db = read();
    D = db.leadCenter;
    sheet.close();
    focusId = null;
    render();
    toast(msg.includes('领取') ? '线索已被领取，请刷新列表' : '数据已更新，请刷新后重试');
    return;
  }
  db.version++;
  try {
    localStorage.setItem(storageKey, JSON.stringify(db));
  } catch {
    db = current;
    D = db.leadCenter;
    return warn('保存失败，请重新打开后重试');
  }
  sheet.close();
  render();
  toast(msg);
  callback?.();
}
const full = (n) =>
  D.rows.filter((l) => activeLead(l) && l.owner === n && l.state === '已分配').length >= D.limits[line(n)];
const normal = (x) =>
  String(x || '')
    .normalize('NFKC')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();
const phone = (x) => {
  let n = String(x || '').replace(/[\s()\-]/g, '');
  return !n || n.startsWith('+') ? n : '+86' + n.replace(/^0/, '');
};
const identifiers = (c) =>
  [phone(c.phone), c.wechat?.trim(), normal(c.email), phone(c.whatsapp)]
    .map((x, i) => (x ? i + '=' + x : ''))
    .filter(Boolean);
function matches(l) {
  const ids = l.contacts.flatMap(identifiers),
    names = [l.name, l.short].map(normal).filter(Boolean);
  return [...D.rows.filter((x) => x.id !== l.id && x.life !== '已转化'), ...db.rows].flatMap((x) => {
    const customer = !!x.owners,
      allowed = customer
        ? x.owners.some((o) => scope().includes(o.line) && (manager() || o.rep === who))
        : visible(x) && !limited(x);
    const same =
      (l.reg &&
        [{ number: x.reg, country: x.register }, x.qualification, ...(x.owners || []).flatMap((o) => o.apps)].some(
          (i) => i && normal(i.number) === normal(l.reg) && l.register === i.country,
        )) ||
      (customer && l.customerCode && x.owners.some((o) => o.account?.code === l.customerCode));
    const hit =
      same ||
      [x.name, x.short].some((n) => names.includes(normal(n))) ||
      x.contacts.some((c) => identifiers(c).some((n) => ids.includes(n))) ||
      (customer && source().some((s) => s.id === x.legacy && s.mobile && ids.includes('0=' + phone(s.mobile))));
    return hit ? [{ x, customer, allowed, same }] : [];
  });
}
const duplicate = '该客户资源已存在，请联系管理员处理';
function check(l, old) {
  if (fault === '查重异常') return '查重服务暂不可用，请重试';
  const hits = matches(l);
  if (!hits.length) return '';
  if (hits.some((h) => !h.allowed)) {
    if ($('review')) $('review').innerHTML = '';
    return duplicate;
  }
  const hard = hits.find((h) => h.same);
  if (hard && $('review')) {
    modalBuild = true;
    $('review').innerHTML = hard.customer
      ? link('查看客户', () => leadGo('customers', { customer: hard.x.id }))
      : link('查看已有线索', () => {
          sheet.close();
          open(hard.x);
        });
    modalBuild = false;
  }
  if (hard)
    return hard.customer
      ? '该客户已存在，请查看客户'
      : hard.x.life === '已无效'
        ? '已有无效线索，请由管理人员核实恢复'
        : hard.x.state === '公海中'
          ? '已有公海资源，请先领取'
          : '该客户已存在于我的线索，请查看已有记录';
  const key = JSON.stringify([
    l.name,
    l.short,
    l.reg,
    l.register,
    l.contacts.map(identifiers),
    hits.map((h) => [h.x.id, h.x.name, h.x.reg, h.x.contacts.map(identifiers)]),
  ]);
  if (old?.confirmed === key) {
    l.confirmed = key;
    return '';
  }
  if (manager() && $('review')) {
    const box = $('review');
    if (box.dataset.key !== key) {
      box.dataset.key = key;
      box.innerHTML =
        info('疑似重复 · ' + hits.map((h) => h.x.name).join('、')) +
        hits
          .filter((h) => h.customer)
          .map(
            (h) =>
              '<a class="b link" target="_top" href="../?tab=customers&customer=' +
              encodeURIComponent(h.x.id) +
              '">查看客户</a>',
          )
          .join('') +
        fields([
          ['decision', '主体核实', ['同一主体', '不同主体']],
          ['evidence', '判断依据'],
        ]);
    }
    box.scrollIntoView?.();
    const reason = box.querySelector('input').value.trim(),
      v = box.querySelector('select').value;
    if (v && reason && reason.length <= 200) {
      if (v === '同一主体')
        return hits[0].customer
          ? '该客户已存在，请查看客户'
          : hits[0].x.life === '已无效'
            ? '已有无效线索，请由管理人员核实恢复'
            : '同一主体，请使用已有资源';
      l.confirmed = key;
      l.basis = reason;
      return '';
    }
  }
  return '疑似重复，请由管理人员核实并填写判断依据（1～200 字）';
}

const company = [
  ['short', '公司简称'],
  ['type', '客户类型', types],
  ['reg', '注册编号'],
  ['register', '注册国家/地区', countries],
  ['country', '所在国家/地区', countries],
  ['region', '所在地区', Object.values(regions).flat()],
  ['address', '公司地址'],
  ['website', '公司官网'],
  ['model', '经营模式', ['B2B', 'B2C', '混合', '未知']],
  ['uses', '是否使用海外仓', ['是', '否', '未知']],
  ['products', '主营产品'],
  ['business', '企业经营类型', [lists.企业经营类型]],
  ['platform', '销售平台', [lists.销售平台]],
  ['fulfill', '履约模式', [['FBA', 'WFS', 'FBM', '第三方海外仓', '其他']]],
  ['category', '产品类目', [['家居', '家具', '服装', '电子产品', '汽配', '户外用品', '其他']]],
  ['markets', '主营市场', [countries]],
  ['supply', '主要供货地区', [Object.values(regions).flat()]],
  ['remark', '补充说明', 'area'],
];
const logistics = [
  ['biz', '意向业务板块', [biz]],
  ['service', '意向服务', [Object.keys(serviceMap)]],
  ['mode', '意向运输方式', [lists.意向运输方式]],
  ['dest', '意向国家', [countries]],
  ['cargo', '常见货物属性', [['普货', '带电', '带磁', '液体', '粉末', '其他', '未知']]],
  ['intent', '合作意愿', intent],
  ['intentNote', '意向备注', 'area'],
];
const cooperation = [
  ['providers', '当前物流商'],
  ['satisfaction', '合作满意度', ['满意', '一般', '不满意', '未知']],
  ['coop', '当前合作业务', [Object.keys(serviceMap)]],
  ['pain', '物流痛点', [lists.物流痛点]],
  ['focus', '核心关注点', [['价格', '时效', '稳定性', '服务', '账期', '赔付', '其他']]],
  ['note', '合作补充说明', 'area'],
];
const person = [
  ['name', '联系人姓名'],
  ['phone', '国际电话'],
  ['wechat', '微信号'],
  ['email', '邮箱'],
  ['whatsapp', 'WhatsApp'],
  ['position', '联系人职位'],
  ['pref', '偏好沟通方式', ['电话', '微信', '邮件', 'WhatsApp', '其他']],
  ['valid', '联系有效性', ['未验证', '有效', '失效'], true],
];
const scale = [
  ['cat', '规模分类', Object.keys(cats), true],
  ['min', '货量下限/数值', 'number', true],
  ['max', '货量上限', 'number'],
  ['unit', '计量单位', cats.其他, true],
  ['period', '统计周期', ['日', '周', '月', '年', '常态存量'], true],
  ['freq', '出货频率', ['每日', '每周', '每月', '不定期', '未知']],
  ['vs', '数据来源', ['客户提供', '销售预估', '未知'], true],
  ['note', '备注'],
];
function validate(l) {
  const over = (x, max) => String(x || '').trim().length > max;
  for (const [k, n, m] of [
    ['name', '客户名称', 200],
    ['short', '公司简称', 100],
    ['reg', '注册编号', 64],
    ['address', '公司地址', 300],
    ['website', '官网', 500],
    ['products', '主营产品', 200],
    ['providers', '当前物流商', 300],
    ['ref', '来源单号', 100],
    ['referrer', '推荐人', 100],
    ['note', '合作补充说明', 500],
    ['intentNote', '意向备注', 500],
    ['remark', '补充说明', 500],
  ])
    if (over(l[k], m)) return [n + '最多 ' + m + ' 字', k];
  if (!l.name || !l.source) return ['请填写客户名称和一级来源', 'name'];
  if (l.reg && !l.register) return ['请选择注册国家/地区', 'register'];
  if (l.reg && l.register === '中国') {
    const alphabet = '0123456789ABCDEFGHJKLMNPQRTUWXY',
      a = [...l.reg.toUpperCase()].map((x) => alphabet.indexOf(x));
    if (a.length !== 18 || a.includes(-1) || a.reduce((s, x, i) => s + x * (i === 17 ? 1 : 3 ** i % 31), 0) % 31)
      return ['请输入有效的18位统一社会信用代码', 'reg'];
  }
  if (l.region && !regions[l.country]?.includes(l.region)) return ['地区与所在国家不匹配', 'region'];
  if (l.website && (!URL.canParse(l.website) || !/^https?:\/\//i.test(l.website)))
    return ['请输入合法的 HTTP 或 HTTPS 地址', 'website'];
  if (l.channel && !D.channels[l.source]?.includes(l.channel)) return ['渠道与首次来源不匹配', 'channel'];
  if (l.pain?.includes('其他') && !l.note) return ['请补充其他物流痛点说明', 'note'];
  if (l.cargo?.includes('未知') && l.cargo.length > 1) return ['未知不能与已知属性同时选择', 'cargo'];
  const seen = new Set();
  for (let i = 0; i < l.contacts.length; i++) {
    const p = l.contacts[i],
      key = 'c' + i;
    for (const [k, n] of person)
      if (over(p[k], { phone: 32, whatsapp: 32, email: 254, wechat: 64 }[k] || 100))
        return [n + '超过允许长度', key + k];
    if (!identifiers(p).length) return ['每位联系人至少填写一种联系方式', key + 'phone'];
    for (const n of ['phone', 'whatsapp'])
      if (p[n] && (!/^\+[1-9]\d{6,14}$/.test(phone(p[n])) || (n === 'whatsapp' && !p[n].startsWith('+'))))
        return ['请输入有效号码，WhatsApp 请包含国际区号', key + n];
    if (p.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(p.email)) return ['邮箱格式错误', key + 'email'];
    const id = identifiers(p).join('|');
    if (seen.has(id)) return ['联系方式完全重复，请选择已有联系人', key + 'phone'];
    seen.add(id);
  }
  for (let i = 0; i < l.volumes.length; i++) {
    const v = l.volumes[i],
      key = 'v' + i;
    if (
      !cats[v.cat]?.includes(v.unit) ||
      !v.period ||
      !['销售预估', '客户提供', '未知'].includes(v.vs) ||
      (v.cat !== '其他' && (v.cat === '海外仓库存') !== (v.period === '常态存量')) ||
      !scale[4][2].includes(v.period)
    )
      return ['请核对货量分类、单位、周期和数据来源', key + 'cat'];
    for (const k of ['min', 'max'])
      if (k === 'min' || v.max) {
        if (!/^\d{1,15}(\.\d{1,3})?$/.test(v[k] || '')) return ['货量须为非负数，最多3位小数', key + k];
        if (['柜', '件', '单', '托盘', 'SKU'].includes(v.unit) && !Number.isInteger(+v[k]))
          return ['柜、单、件、托盘和 SKU 必须为整数', key + k];
      }
    if (v.max && +v.max < +v.min) return ['货量上限不得小于下限', key + 'max'];
    if (over(v.note, 200)) return ['备注最多200字', key + 'note'];
    const id = [v.cat, v.unit, v.period].join('/');
    if (seen.has(id)) return ['规模重复，请编辑已有记录', key + 'cat'];
    seen.add(id);
  }
}
const summary = (v) => v.cat + ' ' + v.min + (v.max ? '–' + v.max : '') + ' ' + v.unit + '/' + v.period;
function form(old) {
  if (old?.life === '已转化') return toast('已转化线索不可编辑');
  const l = old || fresh(),
    schema = [
      ['name', '客户名称', 'text', true],
      ...(old
        ? [
            ['source', '首次来源', 'read'],
            ['channel', '来源渠道', 'read'],
          ]
        : [
            ['source', '一级来源', optsFor('首次来源'), true],
            ['channel', '来源渠道', Object.values(D.channels).flat()],
            ...(manager() ? [['owner', '负责人', targets(), false]] : []),
          ]),
      ['ref', '来源单号'],
      ['referrer', '推荐人'],
    ];
  const group = (s) => s.map(([k, n, t, r]) => [k, n, lists[n] ? [optsFor(n, l[k])] : t, r]);
  const blocks = [
    ['企业基础与经营画像', group(company)],
    ['初步物流意向', group(logistics)],
    ['物流合作画像', group(cooperation)],
  ];
  const grid = (s, x) => '<div class="grid">' + fields(s, x) + '</div>';
  const parts = (type, s, p) =>
    '<div id="' +
    type +
    '"></div><button type="button" class="b add" id="add' +
    type +
    '">＋ 新增' +
    p +
    '</button>';
  modal(
    old ? '编辑线索' : '新建线索',
    () =>
      grid(schema, l) +
      head('联系人', small('每人至少填写一种联系方式，最多 20 人')) +
      parts('contacts', person, '联系人') +
      blocks
        .map(
          ([n, s], i) =>
            '<details><summary>' +
            n +
            '</summary>' +
            grid(s, l) +
            '</details>' +
            (i === 1
              ? '<details><summary>常态货量概况</summary>' + parts('volumes', scale, '货量记录') + '</details>'
              : ''),
        )
        .join('') +
      '<div id="review"></div>',
    (f) => {
      const data = values(f, [...schema, ...blocks.flatMap((b) => b[1])]);
      if (!data) return;
      const x = { ...l, ...data };
      for (const [key, s] of [
        ['contacts', person],
        ['volumes', scale],
      ]) {
        x[key] = [];
        for (const [i, el] of [...$(key).children].entries()) {
          const prefix = key[0] + i,
            v = values(
              f,
              s.map(([k, ...rest]) => [prefix + k, ...rest]),
            );
          if (!v) return;
          const item = Object.fromEntries(s.map(([k]) => [k, v[prefix + k]]));
          item.id = el.dataset.id;
          if (key === 'contacts') {
            item.primary = el.querySelector('input[type=radio]').checked;
            const before = l.contacts.find((c) => c.id === item.id);
            if (before && String(identifiers(before)) !== String(identifiers(item))) item.valid = '未验证';
          }
          x[key].push(item);
        }
      }
      if (!old) {
        x.owner = manager() ? data.owner : who;
        x.origin = x.line = line(x.owner) || '天图';
        x.state = x.owner ? '已分配' : '待分配';
        x.assigned = x.owner ? now() : '';
        x.created = now();
      }
      const error = validate(x);
      if (error) return warn(...error);
      const changed =
        !old ||
        ['name', 'short', 'reg', 'register'].some((k) => (x[k] || '') !== (old[k] || '')) ||
        JSON.stringify(x.contacts.map(identifiers)) !== JSON.stringify(old.contacts.map(identifiers));
      if (changed) {
        const t = check(x, old);
        if (t) return warn(t);
      }
      if (changed || !x.contacts.some((p) => p.valid === '有效')) x.verify = '未验证';
      if (!old && x.owner && full(x.owner)) return warn('负责人已达持有上限');
      if (x.basis && x.confirmed !== old?.confirmed) audit(x, '查重确认', '不同主体 · ' + x.basis);
      touch(x, old ? '编辑' : '创建', '', old?.name, x.name);
      if (old) Object.assign(old, x);
      else {
        D.rows.unshift(x);
        tab = x.owner === who ? '我的线索' : '团队线索';
        query = {};
        page = 1;
      }
      commit('保存成功');
    },
    '保存',
    true,
  );
  const add = (key, obj = {}) => {
    const box = $(key),
      c = key === 'contacts',
      s = c ? person : scale;
    if (box.children.length >= 20) return warn('最多20条记录');
    const el = document.createElement('section');
    el.className = 'block';
    el.dataset.id = obj.id || uid(c ? 'LC' : 'V');
    el.innerHTML =
      bar(
        c
          ? '<label><input type="radio" name="primary" ' +
              (obj.primary || !box.children.length ? 'checked' : '') +
              '> 主要联系人</label>'
          : '规模记录',
        '<button type="button" class="b link danger">移除</button>',
      ) + grid(s, { valid: '未验证', vs: '销售预估', ...obj });
    box.append(el);
    const index = () =>
      [...box.children].forEach((a, i) =>
        a.querySelectorAll('.field [name]').forEach((n) => {
          n.dataset.k ||= n.name;
          n.name = key[0] + i + n.dataset.k;
        }),
      );
    index();
    el.querySelector('button').onclick = () => {
      if (c && el.querySelector('input').checked) return warn('请先指定其他主要联系人，至少保留一人');
      el.remove();
      index();
    };
    if (!c) {
      const [cat, unit, period] = el.querySelectorAll('select');
      cat.onchange = () => {
        unit.innerHTML = '<option value="">请选择单位</option>' + opts(cats[cat.value] || [], unit.value);
        period.innerHTML =
          '<option value="">请选择周期</option>' +
          opts(
            cat.value === '海外仓库存' ? ['常态存量'] : scale[4][2].slice(0, cat.value === '其他' ? 5 : 4),
            period.value,
          );
      };
      cat.onchange();
    }
  };
  for (const k of ['contacts', 'volumes']) {
    l[k].forEach((p) => add(k, p));
    $('add' + k).onclick = () => add(k);
  }
  if (!l.contacts.length) add('contacts');
  const f = $('editor').elements;
  if (!old)
    f.source.onchange = () => {
      f.channel.innerHTML = '<option value="">请选择来源渠道</option>' + opts(D.channels[f.source.value] || []);
    };
  if (!old) f.source.onchange();
  const sync = (e) => {
    const selected = new FormData($('editor')).getAll('biz'),
      bad = Array.from(f.service).filter(
        (n) => !selected.length || (serviceMap[n.value] >= 0 && !selected.includes(biz[serviceMap[n.value]])),
      );
    if (e && bad.some((n) => n.checked) && !confirm('取消该板块将清除不匹配的意向服务，是否继续？')) {
      e.target.checked = true;
      return;
    }
    for (const n of f.service) {
      n.disabled = bad.includes(n);
      if (n.disabled) n.checked = false;
    }
  };
  for (const n of f.biz) n.onchange = sync;
  sync();
}

function move(rows, k) {
  const assign = ['分配', '转移'].includes(k),
    back = k === '退回公海';
  edit(
    k,
    [
      ...(assign ? [['to', '目标负责人', targets(), true]] : []),
      ...(back ? [['why', '退回原因', ['暂无开发计划', '非当前业务方向', '精力不足', '其他'], true]] : []),
      ...(k === '领取' ? [] : [['reason', '操作原因', 'area', !back && k !== '分配']]),
    ],
    {},
    (v) => {
      if (v.reason?.length > 200 || (back && v.why === '其他' && !v.reason))
        return warn('请填写 1～200 字原因', 'reason');
      if (rows.length > 100) return warn('单次最多100条');
      const to = k === '领取' ? who : v.to || '',
        report = [];
      for (const l of rows) {
        const error =
          !activeLead(l) || !visible(l)
            ? '无权执行'
            : k === '领取' && l.state !== '公海中'
              ? '线索已被领取，请刷新列表'
              : (l.state === '已分配') !== !['领取', '分配'].includes(k)
                ? '归属状态不符'
                : to && (!targets().includes(to) || l.owner === to)
                  ? '所选负责人不可用'
                  : to && full(to)
                    ? '负责人持有量已达上限'
                    : '';
        if (!error) {
          const before = l.owner || l.state;
          if (!to || k === '转移') closeTasks(l, k);
          l.owner = to;
          l.state = to ? '已分配' : '公海中';
          l.assigned = to ? now() : '';
          if (to) l.line = line(to);
          else l.pooled = now();
          if (k === '领取') l.claimed = now();
          touch(l, k, [v.why, v.reason].filter(Boolean).join(' · '), before, to || l.state);
        } else audit(l, k, error, '', '', '失败');
        report.push([esc(l.name), error || '成功']);
      }
      focusId = null;
      selected.clear();
      const n = report.filter((r) => r[1] === '成功').length;
      commit(k + '完成', () =>
        modal(k + '结果 · 成功 ' + n + '，失败 ' + (rows.length - n), () =>
          table(['客户名称', '处理结果'], report),
        ),
      );
    },
    rows.map((l) => l.name).join('、') + (k === '转移' ? '。原未完成计划将取消，请新负责人重新建立计划。' : ''),
    '确认' + k,
  );
}
function closeTasks(l, reason) {
  pending(l).forEach((t) => Object.assign(t, { state: '已取消', reason, closed: now() }));
}
function change(l, k, s, fn, note = '') {
  edit(
    k,
    s,
    {},
    (v) => {
      const before = [l.life, l.grade, l.verify].join(' / ');
      const err = fn(v);
      if (err) return warn(err);
      touch(l, k, v.reason || v.content || v.text || '', before, [l.life, l.grade, l.verify].join(' / '));
      if (!activeLead(l)) {
        closeTasks(l, k);
        tab = l.life === '已转化' ? '已转化线索' : '无效线索';
        query = {};
      }
      commit(k + '成功');
    },
    note,
    '确认' + k,
  );
}
const taskLabel = (t) => t.due + ' · ' + t.text + ' · ' + t.id;
function follow(l, t, mode = '新增跟进') {
  if (!activeLead(l) || l.state !== '已分配') return toast('仅可跟进已分配的有效线索');
  const follow = mode === '新增跟进',
    cs = l.contacts.map((p, i) => (p.name || '未具名') + ' · ' + (i + 1)),
    open = pending(l);
  const schema = [
    ...(follow
      ? [
          ['method', '跟进方式', methods, true],
          ['person', '联系人', cs],
          ['result', '联系结果', results, true],
          ['done', '完成计划', open.map(taskLabel)],
          ['content', '跟进内容', 'area', true],
        ]
      : []),
    ['due', '下次跟进时间', 'datetime-local', !follow],
    ['text', '下次跟进事项', 'area', !follow],
  ];
  edit(
    mode,
    schema,
    follow ? { done: t ? taskLabel(t) : '' } : t || {},
    (v) => {
      if (v.content?.length > 2000 || v.text.length > 500) return warn('跟进内容最多2000字，计划事项最多500字');
      if (!!v.due !== !!v.text || (v.due && v.due <= now().slice(0, 16)))
        return warn('请同时填写未来时间和跟进事项', 'due');
      const done = open.find((p) => taskLabel(p) === v.done);
      if (done) Object.assign(done, { state: '已完成', closed: now(), by: who });
      if (v.due) {
        const task = { due: v.due + ':00', text: v.text, state: '待完成', owner: l.owner, notified: false };
        if (!follow && t) Object.assign(t, task);
        else l.tasks.push({ ...task, id: uid('T') });
      }
      if (follow) {
        const p = l.contacts[cs.indexOf(v.person)];
        if (v.result === '联系方式失效' && p) {
          p.valid = '失效';
          if (!l.contacts.some((x) => x.valid === '有效')) l.verify = '未验证';
        }
        l.history.unshift({ ...v, id: uid('F'), who, time: now() });
        l.contact = v.result;
        if (l.life === '待跟进') l.life = '跟进中';
      }
      touch(l, mode, '', '', v.result || v.due);
      commit('已保存');
    },
    l.name,
  );
}
const reason = (v, max = 200) => (!v.reason || v.reason.length > max ? '请填写 1～' + max + ' 字说明' : '');
const reasonField = [['reason', '原因说明', 'area', true]];
function processLead(l, k) {
  if (l.life === '已转化') return toast('已转化线索不可编辑');
  const s = (arr, fn, note) => change(l, k, arr, fn, note);
  if (k === '评级')
    return s(
      [
        ['grade', '线索等级', grades, true],
        ['reason', '评级理由', 'area', true],
      ],
      (v) => {
        if (reason(v)) return reason(v);
        l.grade = v.grade;
      },
      '评级只表示开发优先级，D 级不会自动退回或标记无效。',
    );
  if (k === '确认有效')
    return s(
      [
        ['identity', '企业身份核实结果', 'area', true],
        ['reason', '开发价值说明', 'area', true],
        ['valid', '确认有效的联系人', [l.contacts.map((p, i) => i + 1 + ' · ' + (p.name || '未具名'))], true],
      ],
      (v) => {
        if (v.identity.length > 500 || reason(v, 500)) return '核实结果与开发价值说明分别限 1～500 字';
        v.valid.forEach((x) => (l.contacts[parseInt(x) - 1].valid = '有效'));
        l.verify = '已验证有效';
        l.identity = v.identity;
      },
      l.name,
    );
  if (k === '持续培育' || k === '重新激活')
    return s(
      [],
      () => {
        l.life = k === '持续培育' ? k : '跟进中';
      },
      l.name + ' · ' + l.life + ' → ' + (k === '持续培育' ? k : '跟进中'),
    );
  if (k === '标记无效')
    return s(
      [
        ['why', '无效原因', ['虚假信息', '无有效联系方式', '非目标客户', '企业停止经营', '其他'], true],
        ...reasonField,
      ],
      (v) => {
        if (reason(v, 500)) return reason(v, 500);
        if (v.why === '无有效联系方式' && l.contacts.some((p) => p.valid !== '失效'))
          return '请核实所有联系人，仍有未验证或有效联系人';
        Object.assign(l, {
          life: '已无效',
          verify: '已确认无效',
          invalid: now(),
          reason: v.why + ' · ' + v.reason,
        });
      },
      '暂时联系不上、暂无需求或意愿低不能单独作为无效依据。',
    );
  if (k === '恢复')
    return edit(
      '恢复线索',
      reasonField,
      {},
      (v) => {
        const x = { ...l },
          err = reason(v, 500) || check(x, l);
        if (err) return warn(err);
        Object.assign(l, {
          life: '待跟进',
          state: '待分配',
          owner: '',
          assigned: '',
          verify: '未验证',
          grade: '未评级',
          contact: '未联系',
        });
        l.contacts.forEach((p) => (p.valid = '未验证'));
        touch(l, k, v.reason, '已无效', '待分配');
        focusId = null;
        tab = '团队线索';
        query = {};
        commit('已恢复至待分配');
      },
      l.name,
      '确认恢复',
      () => '<div id="review"></div>',
    );
}

function convert(l, request = {}) {
  if (request.opportunityActions?.length)
    return modal('422 · 转化请求未执行', () => info('请在客户转化成功后单独创建或关联商机'));
  if (l.life === '已转化')
    return modal(
      request.requestId && request.requestId === l.conversion?.requestId
        ? '线索转化成功'
        : '线索已转化，请查看转化记录',
      () => customerLinks(l),
    );
  const valid = l.contacts.filter((p) => p.name?.trim() && p.valid === '有效' && identifiers(p).length);
  if (
    !visible(l) ||
    !can('关联客户') ||
    !(manager() || l.owner === who) ||
    l.state !== '已分配' ||
    !['跟进中', '持续培育'].includes(l.life)
  )
    return modal('暂不能转化', () => info('请核对权限、分配状态并完成首次跟进'));
  if (l.verify !== '已验证有效' || !l.name.trim() || l.name.length > 200 || !valid.length)
    return modal('暂不能转化', () => info('请先核实企业名称并验证至少一个具名有效联系人'));
  if (line(l.owner) !== l.line || db.config.disabled.includes(l.owner))
    return modal('暂不能转化', () => info('请先调整负责人'));
  if (fault === '查重异常') return modal('暂不能转化', () => info('查重服务暂不可用，请重试'));
  const hits = matches(l);
  if (hits.some((h) => !h.allowed)) return modal('转化客户', () => info('已存在客户资源，请联系管理员处理'));
  const confirmed = hits.filter((h) => h.same),
    cs = hits.filter((h) => h.customer && (h.same || !l.confirmed)),
    strong = cs.filter((h) => h.same);
  if (confirmed.some((h) => !h.customer) || strong.length > 1)
    return modal('暂不能转化', () => info('存在主体冲突，请由管理人员核实'));
  const suspected = hits.filter((h) => !h.same && !l.confirmed);
  if (suspected.length && !manager())
    return modal('暂不能转化', () => info('疑似重复，请由管理人员核实并填写判断依据'));
  const choices = valid.map((p, i) => p.name + ' · ' + (i + 1)),
    targets = (strong.length ? strong : cs).map((h) => h.x),
    labels = targets.map((c) => c.name + ' · ' + c.id),
    task = {
      conversionId: uid('CV'),
      requestId: uid('REQ'),
      leadId: l.id,
      version: l.version,
      conversionStatus: 'PENDING',
    };
  const modes = [...(strong.length ? [] : ['创建客户']), ...(labels.length ? ['关联已有客户'] : [])];
  function showForm(mode, selected = labels.length === 1 ? labels[0] : '', saved = {}) {
    const existing = mode === '关联已有客户',
      target = existing ? targets[labels.indexOf(selected)] : null;
    const differences = target
      ? [
          ['short', '简称'],
          ['type', '客户类型'],
          ['source', '首次来源'],
          ['name', '客户名称'],
        ].filter(([k]) => l[k] && target[k] && l[k] !== target[k])
      : [];
    const schema = [
      ['name', '已核实名称', 'read'],
      ['mode', '转化方式', modes, true],
      ...(existing
        ? [
            ['target', '目标客户', labels, true],
            ...differences.map(([k, t]) => [
              'keep_' + k,
              t + ' · ' + target[k] + ' ← ' + l[k],
              ['保留主档', '保留候选'],
              true,
            ]),
          ]
        : [['type', '客户类型', db.config.dict.type, true]]),
      ...(suspected.length ? [['basis', '主体核实依据（1–200 字）', 'area', true]] : []),
      ['contacts', '选择有效联系人（最多 20 人）', [choices], true],
    ];
    edit(
      '转化客户',
      schema,
      { type: l.type || '未知', contacts: [choices[0]], ...saved, name: l.name, mode, target: selected },
      (v, form) => {
        if (form.querySelector('[name=opportunityActions]')?.value)
          return warn('422 · 请在客户转化成功后单独创建或关联商机');
        if (v.contacts.length > 20 || new Set(v.contacts).size !== v.contacts.length)
          return warn('请勾选 1–20 个不同联系人');
        if (v.basis?.length > 200) return warn('依据最多 200 字');
        if (existing && !target) return warn('请选择目标客户');
        if (!existing && !db.config.grants.新建.includes(String(role === 3 ? 2 : role === 0 ? 0 : 1)))
          return warn('无新建客户权限');
        const payload = JSON.stringify(v);
        if (task.payload && task.payload !== payload) return warn('请求内容已变化，请关闭后重新发起');
        task.payload = payload;
        if (fault === '查重异常') return warn('查重服务暂不可用，请重试');
        if (fault === '联系人关联失败') {
          fault = '';
          task.conversionStatus = 'FAILED';
          return warn('线索转化未完成，请重试');
        }
        const persist = () => {
          const fresh = get(storageKey, null);
          if (fresh.version !== db.version) {
            const other = fresh.leadCenter.rows.find((x) => x.id === l.id);
            return warn(other?.life === '已转化' ? '线索已转化，请查看转化记录' : '数据已更新，请刷新后重新核实');
          }
          const c =
            target ||
            Object.assign(empty(uid('GC'), who), {
              name: l.name,
              short: l.short,
              type: v.type,
              source: l.source,
              group: l.owner,
              region: db.config.dict.region.includes(l.region) ? l.region : '',
              owners: [ownership(l.line, l.owner === '陈宇' ? '华东区' : '华南区', l.owner)],
            });
          if (!target) db.rows.unshift(c);
          const contactIds = [];
          for (const item of v.contacts) {
            const p = valid[choices.indexOf(item)];
            let contact = c.contacts.find((x) => identityContacts(x).some((n) => identityContacts(p).includes(n)));
            if (!contact) {
              contact = {
                id: uid('CT'),
                name: p.name,
                phone: p.phone,
                email: p.email,
                wechat: p.wechat,
                whatsapp: p.whatsapp,
                title: p.position,
                primary: c.contacts.length ? '否' : '是',
                status: '未知',
                roles: [],
              };
              c.contacts.push(contact);
            }
            contactIds.push(contact.id);
          }
          c.leads = unique([...c.leads, l.id]);
          c.logs.unshift({
            what: target ? '关联已有客户' : '线索转化建档',
            obj: c.id,
            by: who,
            time: stamp(),
            result: '成功',
            before: '',
            after: task.conversionId,
          });
          c.leadProfiles ??= [];
          c.leadProfiles.push({
            id: l.id,
            no: l.no,
            source: l.source,
            biz: l.biz,
            dest: l.dest,
            mode: l.mode,
            pain: l.pain,
            volumes: l.volumes.map(summary),
            time: l.created,
          });
          const at = now();
          Object.assign(l, {
            life: '已转化',
            customer: c.id,
            converted: at,
            convertedBy: who,
            conversion: {
              conversionId: task.conversionId,
              requestId: task.requestId,
              version: task.version,
              leadId: l.id,
              customerId: c.id,
              conversionMode: target ? 'LINK_CUSTOMER' : 'CREATE_CUSTOMER',
              conversionStatus: 'SUCCESS',
              convertedAt: at,
              convertedBy: who,
              owner: l.owner,
              line: l.line,
              org: team(l.owner),
              contactIds: unique(contactIds),
              basis: v.basis,
              fieldDecisions: Object.fromEntries(
                differences.map(([k]) => [k, v['keep_' + k] === '保留候选' ? 'CANDIDATE' : 'KEEP']),
              ),
            },
          });
          closeTasks(l, '转化');
          touch(l, '转化客户', v.basis || '', '', c.id);
          tab = '已转化线索';
          focusId = l.id;
          query = {};
          view = '客户概览';
          commit('线索转化成功', () =>
            modal(
              '线索转化成功',
              () => info(c.name + ' · ' + c.id + '　客户已保存，可稍后处理商机。') + customerLinks(l),
            ),
          );
        };
        if (fault === '转化响应超时') {
          fault = '';
          task.conversionStatus = 'PROCESSING';
          modal('转化处理中', () => info('正在查询原请求 · ' + task.requestId));
          sheet.oncancel = (e) => e.preventDefault();
          sheet.querySelectorAll('button').forEach((b) => (b.disabled = true));
          setTimeout(() => {
            sheet.oncancel = null;
            sheet.querySelectorAll('button').forEach((b) => (b.disabled = false));
            persist();
          }, 1500);
          return;
        }
        persist();
      },
      (existing
        ? '核实为同一主体后关联，保留原负责人、主档、账户与结算资料。'
        : '仅建立当前业务归属。商机和开户在转化后单独办理。') +
        (suspected.length
          ? ' 疑似匹配 ' + suspected.map((h) => h.x.name).join('、') + '。选择新建即确认不同主体。'
          : ''),
      '确认转化',
      () => row(tag(l.no, 'blue'), show(l.line), show(l.owner), small(task.requestId)),
      true,
    );
    $('editor').onchange = (e) => {
      if (['mode', 'target'].includes(e.target.name)) {
        const fd = new FormData($('editor'));
        showForm(fd.get('mode'), fd.get('target') || undefined, { contacts: fd.getAll('contacts') });
      }
    };
  }
  showForm(modes.at(-1));
}
function leadGo(t, p) {
  const r = role === 3 ? 2 : role === 0 ? 0 : 1;
  sessionStorage.setItem('crm-role-p0', r);
  sessionStorage.setItem('op-role', r);
  sessionStorage.setItem('crm-sales', who);
  window.top.location.href = '../?tab=' + t + '&' + new URLSearchParams(p);
}
function customerLinks(l) {
  const c = db.rows.find((c) => sourceRows(db, c).includes(l));
  if (!c || !can('关联客户')) return small('无权限查看相关记录');
  const entitled = (o) => role === 3 || (role === 0 && o.org === '华南区') || o.rep === who;
  const allowed =
    c.owners.some((o) => active(o) && entitled(o)) &&
    can('创建商机') &&
    db.config.grants.商机.includes(String(role === 0 ? 0 : role === 3 ? 2 : 1));
  const ops = c.deals.filter((d) => d.refs?.includes(l.id) && entitled({ ...d, rep: d.owner }));
  const start = (action) => leadGo('opportunities', { customer: c.id, lead: l.id, action });
  return row(
    c.owners.some(entitled)
      ? primary('查看客户', () => leadGo('customers', { customer: c.id, view: '来源线索' }))
      : small('无权限查看相关记录'),
    allowed ? btn('创建商机', () => start('create'), '', 'plus') : '',
    allowed ? btn('关联已有商机', () => start('link')) : '',
    allowed && db.config.grants.历史补录.includes(String(role === 3 ? 2 : role === 0 ? 0 : 1))
      ? link('补录历史关联', () => start('history'))
      : '',
    ...ops.map((d) =>
      link(d.id + ' · ' + d.name + ' · ' + d.stage + ' · ' + d.status, () =>
        leadGo('opportunities', { id: d.id }),
      ),
    ),
  );
}

const views = ['我的线索', '团队线索', '全部线索', '线索公海', '已转化线索', '无效线索'];
function rows(t) {
  return D.rows
    .filter(visible)
    .filter(
      (l) =>
        [
          mine(l),
          activeLead(l) && l.state !== '公海中',
          activeLead(l),
          activeLead(l) && l.state === '公海中',
          l.life === '已转化',
          l.life === '已无效',
        ][views.indexOf(t)],
    );
}
const arr = (x) => (Array.isArray(x) ? x.slice(0, 2).join('、') + (x.length > 2 ? ' +' + (x.length - 2) : '') : x);
const display = (x) => (Array.isArray(x) ? x.join('、') : x);
const pairs = (l, s) => Object.fromEntries(s.map(([k, n]) => [n, display(l[k])]));
const poolCols = {
  客户名称: 'name',
  客户类型: 'type',
  所在地区: 'region',
  意向业务: 'biz',
  意向国家: 'dest',
  线索等级: 'grade',
  入池时间: 'pooled',
};
function columns() {
  return tab === '线索公海' && !manager()
    ? poolCols
    : {
        客户名称: 'name',
        线索编号: 'no',
        生命周期: 'life',
        线索等级: 'grade',
        主要联系人: (l) => main(l).name,
        ...(can('联系方式')
          ? {
              联系方式: (l) =>
                identifiers(main(l))
                  .map((x) => x.slice(2))
                  .join(' / '),
            }
          : {}),
        意向业务: 'biz',
        意向国家: 'dest',
        常态货量: (l) =>
          l.volumes.length
            ? summary(l.volumes[0]) + (l.volumes.length > 1 ? ' +' + (l.volumes.length - 1) : '')
            : '',
        负责人: (l) => l.owner || l.state,
        归属状态: 'state',
        联系状态: 'contact',
        验证结果: 'verify',
        最近跟进时间: last,
        下次跟进时间: next,
        客户类型: 'type',
        企业经营类型: 'business',
        运输方式: 'mode',
        合作意愿: 'intent',
        所属团队: (l) => team(l.owner) || l.line,
        首次来源: 'source',
        创建时间: 'created',
        ...(tab === '线索公海'
          ? { 入池时间: 'pooled' }
          : tab === '已转化线索'
            ? { 转化时间: 'converted' }
            : tab === '无效线索'
              ? { 无效时间: 'invalid' }
              : {}),
        主营产品: 'products',
        销售平台: 'platform',
        主营市场: 'markets',
      };
}
const cell = (l, k, v) => (limited(l) && !poolCols[k] ? '' : typeof v === 'function' ? v(l) : l[v]);
function filters() {
  const base = [
    ['name', '客户名称'],
    ['type', '客户类型', [types]],
    ['biz', '意向业务', [biz]],
    ['dest', '意向国家', [countries]],
    ['grade', '线索等级', [grades]],
  ];
  const range = (k, n) => [
    [k + 'From', n + '起', 'datetime-local'],
    [k + 'To', n + '止', 'datetime-local'],
  ];
  if (tab === '线索公海' && !manager()) return [...base, ...range('pooled', '入池时间')];
  return [
    base[0],
    ['no', '线索编号'],
    ...(can('联系方式') ? [['keyword', '联系人 / 联系方式']] : []),
    ...base.slice(1),
    ['life', '生命周期', [stages]],
    ['state', '归属状态', [['待分配', '已分配', '公海中']]],
    ['contact', '联系状态', [['未联系', ...results]]],
    ['verify', '验证结果', [['未验证', '已验证有效', '已确认无效']]],
    ['owner', '负责人', [targets()]],
    ['team', '所属团队', [unique(targets().map(team))]],
    ['origin', '来源业务线', [scope()]],
    ['source', '一级来源', [D.dict.首次来源]],
    ['intent', '合作意愿', [intent]],
    ['business', '企业经营类型', [D.dict.企业经营类型]],
    ['platform', '销售平台', [D.dict.销售平台]],
    ['mode', '运输方式', [D.dict.意向运输方式]],
    ...range('created', '创建时间'),
    ...range('last', '跟进时间'),
    ...range('pooled', '入池时间'),
    ...range('converted', '转化时间'),
  ];
}
function filtered() {
  const key = { 线索公海: 'pooled', 已转化线索: 'converted', 无效线索: 'invalid' }[tab] || 'created';
  return rows(tab)
    .filter((l) =>
      Object.entries(query).every(([k, v]) => {
        if (!v?.length) return true;
        if (limited(l) && !Object.values(poolCols).includes(k) && !k.startsWith('pooled')) return false;
        if (k === 'name') return normal(l.name).includes(normal(v));
        if (k === 'keyword')
          return l.contacts.some(
            (p) =>
              normal(p.name).includes(normal(v)) ||
              identifiers(p).some((s) => [phone(v), normal(v), v].includes(s.slice(2))),
          );
        if (k === 'no') return l.no === v;
        if (/From$|To$/.test(k)) {
          const a = k.replace(/From$|To$/, ''),
            time = a === 'last' ? last(l) : l[a];
          return time && (k.endsWith('To') ? time < v : time >= v);
        }
        return v.some((x) => [k === 'team' ? team(l.owner) : l[k]].flat().includes(x));
      }),
    )
    .sort((a, b) => String(b[key] || '').localeCompare(a[key] || '') || b.id.localeCompare(a.id));
}
function navigate(t) {
  sheet.close();
  focusId = null;
  tab = t;
  page = 1;
  more = false;
  selected.clear();
  query = {};
  render();
  scrollTo(0, 0);
}
function open(l, t = '客户概览') {
  sheet.close();
  focusId = l.id;
  view = t;
  render();
  scrollTo(0, 0);
}
function operations(l) {
  if (l.life === '已转化') return customerLinks(l);
  if (l.life === '已无效') return manager() ? btn('恢复', () => processLead(l, '恢复')) : '';
  const assigned = l.state === '已分配';
  return row(
    ...(assigned
      ? [
          primary('新增跟进', () => follow(l), 'plus'),
          ...(can('联系方式') ? [btn('编辑', () => form(l))] : []),
          btn('评级', () => processLead(l, '评级')),
          ...(l.life === '待跟进'
            ? []
            : ['确认有效', l.life === '持续培育' ? '重新激活' : '持续培育'].map((k) =>
                btn(k, () => processLead(l, k)),
              )),
          btn('转化客户', () => convert(l)),
          btn('退回公海', () => move([l], '退回公海')),
        ]
      : l.state === '公海中'
        ? [primary('领取', () => move([l], '领取'))]
        : []),
    ...(manager() ? (assigned ? ['转移', '回收'] : ['分配']).map((k) => btn(k, () => move([l], k))) : []),
    ...(!limited(l) ? [btn('标记无效', () => processLead(l, '标记无效'), 'danger')] : []),
  );
}
const logs = (items) =>
  table(
    ['操作时间', '动作', '操作人', '变更前', '变更后', '结果', '原因', '请求编号'],
    items.map((e) => [
      e.time,
      show(e.action),
      esc(e.who),
      show(e.before),
      show(e.after),
      e.result,
      show(e.reason),
      e.request,
    ]),
  );
function identitySummary(l) {
  const hits = matches(l);
  return panel(
    '集团主体查重',
    fault === '查重异常'
      ? info('查重服务暂不可用，请重试')
      : hits.some((h) => !h.allowed)
        ? info(duplicate)
        : hits.length
          ? row(
              ...hits.map((h) =>
                h.customer
                  ? link((h.same ? '已有客户' : '疑似客户') + ' · ' + h.x.name, () =>
                      leadGo('customers', { customer: h.x.id }),
                    )
                  : tag('已有线索 · ' + h.x.name, 'amber'),
              ),
            )
          : small('未发现重复主体'),
  );
}
function detail(l) {
  const nav = ['客户概览', '联系人', can('跟进记录') && '跟进记录', '归属记录', '操作日志'].filter(Boolean);
  const editable = activeLead(l) && l.state === '已分配';
  const history = () =>
    panel(
      '跟进计划',
      table(
        ['到期时间', '事项', '负责人', '状态', '处理记录', '操作'],
        l.tasks.map((t) => [
          t.due,
          show(t.text),
          t.owner,
          status(t.state === '待完成' && t.due < now() ? '超期' : t.state),
          show(t.reason || t.closed),
          editable && t.state === '待完成'
            ? row(
                link('完成', () =>
                  change(
                    l,
                    '完成计划',
                    [],
                    () => {
                      Object.assign(t, { state: '已完成', closed: now(), by: who });
                    },
                    t.text,
                  ),
                ),
                link('改期', () => follow(l, t, '改期')),
                link('取消', () =>
                  change(l, '取消计划', reasonField, (v) => {
                    if (reason(v)) return reason(v);
                    Object.assign(t, { reason: v.reason, state: '已取消', closed: now() });
                  }),
                ),
              )
            : '',
        ]),
        '暂无跟进计划',
      ),
      editable ? btn('新建计划', () => follow(l, null, '新建计划')) : '',
    ) +
    panel(
      '跟进记录',
      l.history.length
        ? '<div class="timeline">' +
            l.history
              .map(
                (f) =>
                  '<article>' +
                  row(show(f.time), tag(f.method, 'blue'), show(f.who), show(f.result), show(f.person)) +
                  '<p>' +
                  esc(f.content) +
                  '</p>' +
                  small(f.id) +
                  '</article>',
              )
              .join('') +
            '</div>'
        : no('暂无跟进记录'),
    );
  return (
    panel(
      '',
      bar(
        row('<h2>' + esc(l.name) + '</h2>', status(l.life), tag(l.grade, 'amber')),
        small(l.no + ' · 版本 ' + l.version),
      ),
      operations(l),
    ) +
    (l.life === '已转化'
      ? panel(
          '转化记录',
          kv({
            转化客户:
              db.rows.find(
                (c) =>
                  sourceRows(db, c).includes(l) &&
                  c.owners.some((o) => role === 3 || (role === 0 && o.org === '华南区') || o.rep === who),
              )?.name || '无权限查看相关记录',
            转化时间: l.converted,
            转化人: l.convertedBy,
            原负责人: l.conversion?.owner || l.owner,
            原组织: l.conversion?.org,
            转化编号: l.conversion?.conversionId,
            转化方式: l.conversion
              ? l.conversion.conversionMode === 'LINK_CUSTOMER'
                ? '关联已有客户'
                : '新建客户'
              : '—',
          }),
        )
      : activeLead(l)
        ? identitySummary(l)
        : '') +
    tabs(nav, view, (t) => open(l, t)) +
    (view === '客户概览'
      ? panel(
          '来源与归属',
          kv({
            负责人: l.owner || l.state,
            管理业务线: l.line,
            所属团队: team(l.owner) || l.line,
            归属状态: l.state,
            联系状态: l.contact,
            验证结果: l.verify,
            跟进次数: l.history.length,
            下次跟进时间: next(l),
            首次来源: l.source,
            来源渠道: l.channel || l.legacy,
            来源业务线: l.origin,
            来源单号: l.ref,
            推荐人: l.referrer,
            获取时间: l.acquired || l.created,
            创建人: l.by,
            更新时间: l.updated,
            归属开始时间: l.assigned,
            最近领取时间: l.claimed,
            最近入池时间: l.pooled,
            企业身份核实结果: l.identity,
            ...(l.life === '已无效'
              ? { 无效原因: l.reason, 无效时间: l.invalid }
              : l.life === '已转化'
                ? { 转化人员: l.convertedBy, 转化时间: l.converted }
                : {}),
          }),
        ) +
        panel('企业基础与经营画像', kv(pairs(l, company))) +
        panel('初步物流意向', kv(pairs(l, logistics))) +
        panel(
          '常态货量概况',
          table(
            ['规模分类', '数值 / 区间', '单位', '周期', '出货频率', '数据来源', '备注'],
            l.volumes.map((v) => [
              v.cat,
              show(v.min + (v.max ? ' – ' + v.max : '')),
              v.unit,
              v.period,
              show(v.freq),
              v.vs,
              show(v.note),
            ]),
            '暂无货量记录',
          ),
        ) +
        panel('物流合作画像', kv(pairs(l, cooperation)))
      : view === '联系人'
        ? panel(
            '联系人',
            l.contacts
              .map(
                (p) =>
                  '<div class="block">' +
                  row(tag(p.primary ? '主要联系人' : '联系人', 'blue'), status(p.valid)) +
                  kv(
                    pairs(
                      p,
                      person.filter(
                        ([k]) => can('联系方式') || !['phone', 'wechat', 'email', 'whatsapp'].includes(k),
                      ),
                    ),
                  ) +
                  '</div>',
              )
              .join(''),
          )
        : view === '跟进记录'
          ? history()
          : panel(
              view,
              logs(
                l.logs.filter(
                  (e) =>
                    view === '操作日志' ||
                    ['创建', '分配', '转移', '领取', '退回公海', '回收', '恢复'].includes(e.action),
                ),
              ),
            ))
  );
}
function tasks() {
  const items = D.rows
    .filter((l) => visible(l) && activeLead(l) && l.owner)
    .flatMap((l) => pending(l).map((t) => [l, t]))
    .sort((a, b) => a[1].due.localeCompare(b[1].due));
  modal(
    '跟进待办',
    () =>
      table(
        ['客户名称', '跟进事项', '到期时间', '状态', '处理'],
        items.map(([l, t]) => [
          link(l.name, () => open(l, '跟进记录')),
          show(t.text),
          t.due,
          status(t.due < now() ? '超期' : t.due === now() ? '待跟进' : '待完成'),
          link('新增跟进', () => follow(l, t)),
        ]),
        '暂无待办',
      ),
    null,
    '',
    true,
  );
}
function render() {
  links.clear();
  const l = D.rows.find((x) => x.id === focusId && visible(x) && !limited(x)),
    nav = views.filter((t) => manager() || t !== '团队线索'),
    due = D.rows
      .filter(mine)
      .flatMap(pending)
      .filter((t) => t.due <= now()).length;
  const top = bar(
    row(
      l ? btn('返回列表', () => navigate(tab), '', 'back') : '',
      '<h1>' + (l ? '线索详情' : '线索管理') + '</h1>',
    ),
    row(
      btn('本地演示', simulation, 'link'),
      select('role', personas, personas[role], ''),
      role !== 4 ? btn('跟进待办' + (due ? ' · ' + due : ''), tasks) : '',
      !l && can('导入') && ['我的线索', '团队线索'].includes(tab) ? btn('导入', importer, '', 'up') : '',
      !l && can('导出') && (manager() || tab !== '线索公海') ? btn('导出', exporter, '', 'down') : '',
      !l && role !== 4 && ['我的线索', '团队线索'].includes(tab) ? primary('新建线索', () => form(), 'plus') : '',
    ),
  );
  root.innerHTML =
    top +
    (role === 4
      ? settings()
      : l
        ? detail(l)
        : tabs(
            nav,
            tab,
            navigate,
            nav.map((t) => rows(t).length),
          ) + list());
  root.querySelector('[name=role]').onchange = (e) => {
    role = e.target.selectedIndex;
    sessionStorage.leadV1Role = role;
    who = names[role];
    sessionStorage.setItem('crm-sales', who);
    navigate('我的线索');
  };
  if (!$('search')) return;
  $('search').onsubmit = (e) => {
    e.preventDefault();
    const q = values(e.target, filters());
    if (!q) return;
    if (
      Object.keys(q).some(
        (k) => k.endsWith('From') && q[k] && q[k.replace('From', 'To')] && q[k] > q[k.replace('From', 'To')],
      )
    )
      return toast('开始时间不得晚于结束时间');
    query = q;
    page = 1;
    selected.clear();
    more = false;
    render();
  };
  root.querySelector('[name=size]').onchange = (e) => {
    size = +e.target.value;
    page = 1;
    render();
  };
  const checks = [...root.querySelectorAll('[data-check]')];
  const set = (nodes, b) => {
    for (const n of nodes) b ? selected.add(n.dataset.check) : selected.delete(n.dataset.check);
    render();
  };
  checks.forEach((n) => (n.onchange = () => set([n], n.checked)));
  if ($('all')) $('all').onchange = (e) => set(checks, e.target.checked);
}
function list() {
  const s = filters(),
    n = s[1][0] === 'no' ? (s[2][0] === 'keyword' ? 3 : 2) : 1,
    data = filtered(),
    max = Math.max(1, Math.ceil(data.length / size));
  page = Math.min(max, page);
  const slice = data.slice((page - 1) * size, page * size),
    cols = columns(),
    optional = ['主营产品', '销售平台', '主营市场'],
    keys = Object.keys(cols).filter((k) => !optional.includes(k) || get('lead-columns', []).includes(k)),
    multi = ['我的线索', '团队线索', '全部线索'].includes(tab) || (manager() && tab === '线索公海');
  const selectCols = () =>
    edit('显示可选列', [['cols', '附加字段', [optional]]], { cols: get('lead-columns', []) }, (v) => {
      localStorage.setItem('lead-columns', JSON.stringify(v.cols));
      sheet.close();
      render();
    });
  const filter =
    '<form class="box" id="search"><div class="filters">' +
    fields(s.slice(0, n), query, true) +
    row(
      '<button class="b primary">' + icon('find') + '查询</button>',
      btn('重置', () => navigate(tab)),
      btn(
        '更多筛选',
        () => {
          $('advanced').hidden = !$('advanced').hidden;
          $('advanced').previousElementSibling.querySelector('.link').textContent = $('advanced').hidden
            ? '更多筛选'
            : '收起筛选';
        },
        'link',
      ),
    ) +
    '</div><div id="advanced" hidden><div class="grid four">' +
    fields(s.slice(n), query, true) +
    '</div><button class="b primary">应用筛选</button></div>' +
    row(
      ...s
        .filter(([k]) => query[k]?.length)
        .map(([k, t]) =>
          btn(
            t +
              ' · ' +
              (Array.isArray(query[k]) && query[k].length > 2
                ? '已选 ' + query[k].length + ' 项'
                : display(query[k])) +
              ' ×',
            () => {
              delete query[k];
              page = 1;
              selected.clear();
              render();
            },
            'link',
          ),
        ),
    ) +
    '</form>';
  const selectedRows = data.filter((x) => selected.has(x.id));
  const tools = bar(
    row(
      '<strong>线索列表</strong>',
      tag(data.length + ' 条', 'blue'),
      selectedRows.length
        ? row(
            '已选 ' + selectedRows.length,
            ...(manager() ? ['分配', '转移', '退回公海'] : ['退回公海']).map((k) =>
              btn('批量' + k, () => move(selectedRows, k)),
            ),
          )
        : '',
    ),
    row(
      small('持有 ' + D.rows.filter(mine).length + ' / ' + (D.limits[line(who)] || '—')),
      tab !== '线索公海' ? btn('显示列', selectCols, '', 'col') : '',
    ),
  );
  const body = slice
    .map(
      (l) =>
        '<tr class="record">' +
        (multi
          ? '<td><input type="checkbox" data-check="' +
            l.id +
            '" ' +
            (selected.has(l.id) ? 'checked' : '') +
            '></td>'
          : '') +
        keys
          .map((k) => {
            const x = cell(l, k, cols[k]);
            return (
              '<td class="' +
              (k === '客户名称' ? 'name' : '') +
              '" title="' +
              esc(display(x)) +
              '">' +
              (k === '客户名称' && !limited(l)
                ? link(x, () => open(l))
                : k === '生命周期'
                  ? tag(
                      x,
                      { 待跟进: 'amber', 跟进中: 'blue', 持续培育: 'violet', 已转化: 'green', 已无效: 'red' }[x],
                    )
                  : k === '线索等级' && x && x !== '未评级'
                    ? tag(x, 'amber')
                    : k === '下次跟进时间' && x && x < now()
                      ? tag('超期', 'red') + ' ' + show(x)
                      : show(arr(x))) +
              '</td>'
            );
          })
          .join('') +
        '<td class="actions">' +
        (limited(l)
          ? link('领取', () => move([l], '领取'))
          : activeLead(l)
            ? row(
                l.owner
                  ? link('新增跟进', () => follow(l))
                  : l.state === '公海中'
                    ? link('领取', () => move([l], '领取'))
                    : link('分配', () => move([l], '分配')),
                link('更多 ⌄', () => modal(l.name, () => operations(l))),
              )
            : link('查看详情', () => open(l))) +
        '</td></tr>',
    )
    .join('');
  return (
    filter +
    '<section class="box list">' +
    tools +
    '<div class="scroll data ' +
    (!multi ? 'plain' : '') +
    '"><table><thead><tr>' +
    (multi
      ? '<th><input type="checkbox" id="all" ' +
        (slice.length && slice.every((x) => selected.has(x.id)) ? 'checked' : '') +
        '></th>'
      : '') +
    keys.map((k) => '<th>' + k + '</th>').join('') +
    '<th>操作</th></tr></thead><tbody>' +
    body +
    '</tbody></table></div>' +
    (!body ? no('暂无符合条件的线索') : '') +
    bar(
      small('共 ' + data.length + ' 条'),
      row(
        select('size', ['20', '50', '100'], String(size), ''),
        '条 / 页',
        btn(
          '上一页',
          () => {
            page--;
            render();
          },
          '',
          '',
          page === 1,
        ),
        page + ' / ' + max,
        btn(
          '下一页',
          () => {
            page++;
            render();
          },
          '',
          '',
          page === max,
        ),
      ),
    ) +
    '</section>'
  );
}

function importer() {
  const headers = [
    '客户名称',
    '一级来源',
    '联系人姓名',
    '国际电话',
    '微信号',
    '邮箱',
    'WhatsApp',
    '注册国家/地区',
    '注册编号',
    '获取时间',
    '规模分类',
    '货量下限/数值',
    '货量上限',
    '单位',
    '统计周期',
    '数据来源',
  ];
  let loaded = [],
    task = uid('IMP');
  const schema = manager() ? [['owner', '批次负责人', targets()]] : [];
  function scan(owner) {
    const ok = [],
      bad = [];
    for (const [n, r, formula] of loaded) {
      const [
        name,
        src,
        p,
        phone,
        wechat,
        email,
        whatsapp,
        register,
        reg,
        acquired,
        cat,
        min,
        max,
        unit,
        period,
        vs,
      ] = r;
      const l = {
        ...fresh(),
        name,
        source: src,
        owner,
        line: line(owner) || '天图',
        origin: line(owner) || '天图',
        register,
        reg,
        acquired,
        assigned: owner ? now() : '',
        state: owner ? '已分配' : '待分配',
        contacts: [{ name: p, phone, wechat, email, whatsapp, id: uid('LC'), primary: true, valid: '未验证' }],
        volumes: r.slice(10).some(Boolean) ? [{ id: uid('V'), cat, min, max, unit, period, vs }] : [],
      };
      const err = formula
        ? '不接受公式'
        : !optsFor('首次来源').includes(src)
          ? '一级来源无效'
          : register && !countries.includes(register)
            ? '注册地区无效'
            : acquired && (!Number.isFinite(Date.parse(acquired)) || Date.parse(acquired) > Date.now())
              ? '获取时间无效或晚于当前时间'
              : validate(l)?.[0] || check(l) || (owner && full(owner) ? '持有数量已达上限' : '');
      if (err) bad.push([n, err]);
      else {
        ok.push(l);
        D.rows.push(l);
      }
    }
    D.rows.splice(D.rows.length - ok.length, ok.length);
    return { ok, bad };
  }
  function report({ ok, bad }) {
    const count = bad.filter((r) => /重复|已有|存在|公海/.test(r[1])).length;
    return (
      head('可导入 ' + ok.length + ' · 重复或疑似 ' + count + ' · 其他错误 ' + (bad.length - count)) +
      (bad.length ? table(['原始行号', '失败原因'], bad) : '')
    );
  }
  edit(
    '批量导入线索',
    schema,
    {},
    (v) => {
      if (!loaded.length) return warn('请先选择有效文件');
      if (D.imports[task]) return warn('任务已处理');
      const { ok, bad } = scan(manager() ? v.owner : who);
      if (fault === '查重异常') return warn('查重服务暂不可用，请重试');
      for (const l of ok) {
        touch(l, '创建', task);
        D.rows.unshift(l);
      }
      D.imports[task] = { by: who, success: ok.length, bad };
      query = {};
      page = 1;
      tab = ok[0]?.owner === who ? '我的线索' : '团队线索';
      commit('导入完成', () =>
        modal(
          '导入结果 · 成功 ' + ok.length + '，失败 ' + bad.length,
          () =>
            small(task) +
            report({ ok, bad }) +
            (bad.length ? btn('下载失败明细', () => file('线索导入失败明细', ['原始行号', '失败原因'], bad)) : ''),
        ),
      );
    },
    '仅解析「线索」工作表。最多 1000 条、10 MB。客户名称、一级来源和至少一种联系方式必填。',
    '确认导入',
    () =>
      row(
        btn('下载模板', () => file('线索', headers, [])),
        '<input id="upload" type="file" accept=".xlsx">',
      ) +
      small('一级来源　' + optsFor('首次来源').join(' / ')) +
      '<div id="preview"></div>',
  );
  const preview = () => {
    $('preview').innerHTML = report(scan(manager() ? $('editor').elements.owner.value : who));
  };
  if (manager()) $('editor').elements.owner.onchange = preview;
  $('upload').onchange = async (e) => {
    loaded = [];
    task = uid('IMP');
    $('preview').innerHTML = '';
    $('error').textContent = '';
    const f = e.target.files[0];
    if (!f || !/[.]xlsx$/i.test(f.name) || f.size > 10485760) return warn('请选择 10 MB 以内的 .xlsx 文件');
    try {
      const book = await excel();
      await book.xlsx.load(await f.arrayBuffer());
      if (!e.target.isConnected || e.target.files[0] !== f) return;
      const s = book.getWorksheet('线索');
      if (!s || s.columnCount !== headers.length || headers.some((h, i) => s.getRow(1).getCell(i + 1).text !== h))
        return warn('模板不匹配，请重新下载');
      if (s.actualRowCount > 1001) return warn('单文件最多1000条');
      s.eachRow((r, n) => {
        if (n > 1)
          loaded.push([
            n,
            headers.map((_, i) => r.getCell(i + 1).text.trim()),
            headers.some((_, i) => r.getCell(i + 1).type === 6),
          ]);
      });
      preview();
    } catch {
      loaded = [];
      warn('文件损坏或模板错误');
    }
  };
}
function exporter() {
  const data = filtered(),
    cols = columns();
  if (!data.length) return toast('暂无可导出数据');
  if (data.length > 10000) return toast('超过10000条，请缩小查询范围');
  const job = { id: uid('EXP'), role, tab, query, ids: data.map((l) => l.id), time: Date.now() };
  modal(
    '导出线索',
    () =>
      info(tab + ' · ' + data.length + ' 条，导出当前授权字段，任务有效期 24 小时。') +
      small(Object.keys(cols).join('、')) +
      D.exports
        .filter((j) => j.role === role && j.tab === tab && Date.now() - j.time < 86400000)
        .map((j) => link('下载 ' + j.id, () => download(j)))
        .join(''),
    () => {
      D.exports.unshift(job);
      audit(
        null,
        '导出',
        tab +
          ' · ' +
          data.length +
          ' 条 · ' +
          Object.keys(query)
            .filter((k) => query[k].length)
            .join('、'),
      );
      commit('导出任务已生成', () => download(job));
    },
    '生成并下载',
  );
}
function download(j) {
  if (
    !can('导出') ||
    j.role !== role ||
    Date.now() - j.time >= 86400000 ||
    get(storageKey, null).version !== db.version
  )
    return warn('授权已变化或文件已过期');
  const cols = columns(),
    data = rows(j.tab).filter((l) => j.ids.includes(l.id));
  if (data.length !== j.ids.length) return warn('数据范围已变化，请重新导出');
  return file(
    '线索列表',
    Object.keys(cols),
    data.map((l) => Object.entries(cols).map(([k, v]) => display(cell(l, k, v)) ?? '')),
  );
}
function settings() {
  const nav = ['来源与字典', '持有上限', '角色权限', '操作日志'],
    t = section || nav[0];
  const changeDict = (k, x) =>
    edit(
      x ? '编辑字典项' : '新增字典项',
      [
        ['name', '显示名称', 'text', true],
        ['order', '排序', 'number', true],
        ['state', '状态', ['启用', '停用'], true],
        ...(k === '首次来源' ? [['channels', '所属渠道（顿号分隔）']] : []),
      ],
      {
        name: x,
        order: x ? D.dict[k].indexOf(x) + 1 : D.dict[k].length + 1,
        state: D.disabled.includes(k + x) ? '停用' : '启用',
        channels: D.channels[x]?.join('、'),
      },
      (v) => {
        if (x !== v.name && D.dict[k].includes(v.name)) return warn('名称已存在');
        if (!Number.isInteger(+v.order) || v.order < 1) return warn('排序须为正整数');
        if (x) D.dict[k].splice(D.dict[k].indexOf(x), 1);
        D.dict[k].splice(v.order - 1, 0, v.name);
        if (k === '首次来源') D.channels[v.name] = unique(v.channels.split('、').map((x) => x.trim()));
        D.disabled = D.disabled.filter((y) => y !== k + x);
        if (v.state === '停用') D.disabled.push(k + v.name);
        audit(null, '配置变更', k, x, v.name + ' · ' + v.state);
        commit('已更新');
      },
    );
  return (
    tabs(nav, t, (x) => {
      section = x;
      render();
    }) +
    (t === '操作日志'
      ? panel(t, logs(D.logs))
      : t === '持有上限'
        ? panel(
            t,
            table(
              ['业务线', '每人持有上限', '操作'],
              lines.map((k) => [
                k,
                D.limits[k],
                link('编辑', () =>
                  edit(k + '持有上限', [['num', '每人持有上限', 'number', true]], { num: D.limits[k] }, (v) => {
                    if (!Number.isInteger(+v.num) || v.num < 1 || v.num > 100000)
                      return warn('请输入 1～100000 的整数');
                    audit(null, '配置变更', k, D.limits[k], v.num);
                    D.limits[k] = +v.num;
                    commit('上限已更新');
                  }),
                ),
              ]),
            ),
          )
        : t === '角色权限'
          ? panel(
              t,
              table(
                ['独立授权', '授权角色', '操作'],
                Object.entries(D.permissions).map(([k, a]) => [
                  k,
                  show(a.map((i) => personas[i]).join('、')),
                  link('设置', () =>
                    edit(
                      k,
                      [['roles', '授权角色', [personas.slice(0, 4)]]],
                      { roles: a.map((i) => personas[i]) },
                      (v) => {
                        D.permissions[k] = v.roles.map((n) => personas.indexOf(n));
                        audit(null, '配置变更', k, a.join(), v.roles.join());
                        commit('已更新');
                      },
                    ),
                  ),
                ]),
              ),
            )
          : Object.keys(D.dict)
              .map((k) =>
                panel(
                  k,
                  row(
                    ...D.dict[k].map((x) =>
                      btn(x + (D.disabled.includes(k + x) ? ' · 已停用' : ''), () => changeDict(k, x), 'chip'),
                    ),
                  ),
                  btn('新增', () => changeDict(k), '', 'plus'),
                ),
              )
              .join(''))
  );
}
function simulation() {
  edit(
    '本地演示',
    [['fault', '模拟异常', ['查重异常', '联系人关联失败', '转化响应超时', '保存失败']]],
    { fault },
    (v) => {
      fault = v.fault;
      sheet.close();
      toast(fault || '已恢复正常');
    },
    '浏览器内模拟分配、权限、查重、通知与客户转化。销售主管管理天图华南组，销售总监演示跨业务线专项授权。CRM 管理员仅配置及审计。',
    '应用',
  );
}
const params = new URLSearchParams(location.search);
if (location.pathname.includes('/settings/')) role = 4;
who = names[role];
const initial = D.rows.find((l) => l.id === params.get('id') && visible(l) && !limited(l));
if (initial) open(initial);
else render();
if (params.has('reminder') && role !== 4) tasks();
window.addEventListener('storage', (e) => {
  if (e.key === storageKey && !sheet.open) {
    db = read();
    D = db.leadCenter;
    render();
  }
});
function scanDue() {
  const due = D.rows
    .filter(mine)
    .flatMap(pending)
    .filter((t) => !t.notified && t.due <= now());
  if (!due.length || sheet.open || get(storageKey, null).version !== db.version) return;
  due.forEach((t) => (t.notified = true));
  db.version++;
  localStorage.setItem(storageKey, JSON.stringify(db));
  toast('有 ' + due.length + ' 条跟进计划已到期');
}
setInterval(() => {
  scanDue();
  if (!sheet.open && !root.querySelector('input:focus,select:focus') && $('advanced')?.hidden) render();
}, 60000);
