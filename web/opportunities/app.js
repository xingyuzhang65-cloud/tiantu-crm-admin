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
  tab = '我的商机',
  view = '概览',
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
  if (el) {
    const det = el.closest('details');
    if (det) det.open = true;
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
      if (kind === 'file')
        return (
          '<label class="field full"><span>' +
          esc(label) +
          '</span><input type="file" name="' +
          key +
          '" multiple></label>'
        );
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
    if (kind === 'file') {
      const files = unique(fd.getAll(k).map((x) => x.name));
      if (files.length) v[k] = files;
      continue;
    }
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
    if (
      !multi &&
      val.length >
        ({
          name: 100,
          content: 2000,
          outcome: 1000,
          reason: 500,
          evidence: 1000,
          remark: 1000,
          special: 1000,
          solution: 1000,
          region: 200,
          category: 200,
        }[k.replace(/^r\d+_/, '')] || 500)
    )
      return warn(label + '超出长度限制', k);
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
    () =>
      (note ? info(note) : '') +
      extra() +
      '<div class="grid">' +
      fields(schema, v, title === '筛选商机') +
      '</div>',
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
  rows.forEach((v) => s.addRow(v));
  s.getRow(1).height = 26;
  s.getRow(1).eachCell((cell) => {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0754CB' } };
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  });
  const a = document.createElement('a');
  const buffer = await book.xlsx.writeBuffer();
  if (!mgr() || get(storageKey, {}).version !== db.version) return toast('权限或数据已变更，请刷新后重新导出');
  a.href = URL.createObjectURL(new Blob([buffer]));
  a.download = title + '.xlsx';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 3000);
}

const stages = ['需求确认', '方案制定', '询价报价', '商务谈判', '待成交'],
  states = ['全部', '进行中', '已暂停', '已赢单', '已输单'],
  sources = {
    销售主动挖掘: ['主动开发', '线索培育', '客户经营', '客户召回'],
    客户主动需求: ['主动咨询', '主动询价'],
    外部转介绍: ['客户推荐', '合作伙伴推荐'],
    集团内部推荐: ['跨部门', '跨板块'],
    市场活动: ['展会', '营销活动'],
    数据挖掘: ['询价分析', '出货分析', '客户行为分析'],
    其他: ['其他'],
  },
  types = ['新客户', '增量业务', '新国家', '新服务', '新渠道', '客户召回', '续约', '其他'],
  losses = ['价格', '时效', '服务', '账期', '运力', '竞争对手', '客户取消', '无响应', '重复误建', '其他'],
  services = {
    头程: ['海运整柜', '海运拼箱', '空运', '快递', '铁路', '卡航', '双清包税'],
    海外仓: ['一件代发', '仓储中转', '退货换标', '仓配一体'],
    尾程: ['卡派', '快递派送', '自提', '专车'],
  },
  countries =
    '美国 加拿大 英国 德国 法国 意大利 西班牙 荷兰 波兰 日本 澳大利亚 墨西哥 巴西 越南 中国 新加坡 阿联酋 韩国 印度 泰国 比利时'.split(
      ' ',
    ),
  money = 'CNY USD EUR GBP CAD AUD JPY HKD MXN'.split(' '),
  units = '票 单 箱 KG CBM 柜 托盘 件'.split(' '),
  period = ['一次', '日', '周', '月', '年'],
  today = () => stamp().slice(0, 10),
  params = new URLSearchParams(location.search),
  roleNames = ['销售主管', '销售', '销售总监', '业务支持', '渠道人员', '系统管理员'],
  names = [...actors.slice(0, 4), '渠道专员', '管理员'];
let role = Number(
    sessionStorage.getItem('op-role') ??
      (Number(sessionStorage.getItem('crm-role-p0')) < 4 ? sessionStorage.getItem('crm-role-p0') : 5) ??
      0,
  ),
  mode = params.get('view') === 'board' ? '商机看板' : '商机列表',
  filter = '进行中',
  queue = '我发出的';
if (role > 5) role = 5;
if (sessionStorage.getItem('crm-sales') === '王芳') names[1] = '王芳';
const who = () => names[role],
  mgr = () => [0, 2].includes(role),
  live = (d) => d.status === '进行中',
  openDeal = (d) => live(d) || d.status === '已暂停',
  reqs = (d) => d.items.filter((r) => !r.inactive),
  own = (c, d) => c.owners.find((o) => o.id === d.own),
  team = (d) => role === 2 || (role === 0 && d.org === '华南区'),
  control = (d) => team(d) || (role < 3 && who() === d.owner),
  scope = (d) => d.helpers.find((x) => x.person === who())?.rights || [],
  visible = (d) => control(d) || scope(d).length > 0,
  allowed = (o) =>
    active(o) && (role === 2 || (role === 0 && o.org === '华南区') || (role < 3 && o.rep === who())),
  all = () => db.rows.flatMap((c) => c.deals.map((d) => ({ c, d }))),
  pending = (d) => d.tasks.filter((t) => !t.state).sort((x, y) => x.due.localeCompare(y.due)),
  history = (c, d) => c.follows.filter((f) => f.dealId === d.id).sort((x, y) => y.time.localeCompare(x.time)),
  risk = (c, d) =>
    openDeal(d)
      ? [
          live(d) && pending(d)[0]?.due < stamp() && '跟进超期',
          live(d) && d.close && d.close < today() && '成交超期',
          (!reps.includes(d.owner) || db.config.disabled.includes(d.owner)) && '负责人异常',
          !d.handed && d.own && own(c, d)?.rep !== d.original && '客户归属待确认',
        ].filter(Boolean)
      : [],
  number = () => 'OP' + today().replaceAll('-', '') + String(++db.opSeq).padStart(8, '0'),
  base = () => ({
    items: [],
    tasks: [],
    helpers: [],
    events: [],
    persons: [],
    proofs: [],
    docs: [],
    refs: [],
    status: '进行中',
    stage: stages[0],
    method: '手工创建',
    entered: stamp(),
    created: stamp(),
    updated: stamp(),
    by: who(),
    pausedMs: 0,
  }),
  ownerInfo = (o, owner = o.rep) => ({
    own: o.id,
    line: o.line,
    org: owner === '陈宇' ? '华东区' : owner === o.rep ? o.org : '华南区',
    owner,
    original: o.rep,
  }),
  dept = (d) => (d.org === '华东区' ? '华东销售部' : '华南销售部');
db.opSeq ??= 0;
db.opRefs ??= [];
db.opSettings ??= { days: '90', disabled: [], logs: [], mandatory: [] };
const cfg = db.opSettings,
  enabled = (a) => a.filter((x) => !cfg.disabled.includes(x));
for (const { c, d } of all()) {
  const o = own(c, d) || c.owners[0] || {};
  if (!d.items)
    Object.assign(d, {
      ...base(),
      created: '',
      updated: '',
      entered: '',
      by: '',
      method: '历史导入',
      ...ownerInfo(o),
      ...d,
      legacy: true,
      status: d.status === '赢单' ? '已赢单' : d.status,
    });
}
function log(d, action, change = {}) {
  d.updated = stamp();
  d.events.unshift({ id: uid('REQ'), at: d.updated, by: who(), action, change: structuredClone(change) });
}
function save(msg, d, change = {}) {
  if (d) log(d, msg, change);
  try {
    if (get(storageKey, {}).version !== db.version) throw Error('客户归属已变更，请刷新后重新操作');
    db.version++;
    localStorage.setItem(storageKey, JSON.stringify(db));
  } catch (e) {
    modal('保存未完成', () => info(e.message) + btn('刷新数据', () => location.reload()));
    return;
  }
  sheet.close();
  render();
  toast(msg);
}
function demo() {
  const customers = db.rows.filter(
    (c) => c.legacy && Number(c.legacy) <= 100112 && c.owners.some((o) => active(o) && o.org === '华南区'),
  );
  if (!customers.length) return;
  const samples = [
    '美国西岸整柜补货',
    '英国仓一件代发',
    '加拿大快递派送',
    '美国东岸拼箱专线',
    '德国仓退货换标',
    '美国电商小包',
    '英国旺季备货',
    '德国站仓配一体',
    '加拿大卡车派送',
    '美国 FBA 海运',
    '日本航空专线',
    '英国本地派送',
  ];
  samples.forEach((name, i) => {
    const c = customers[i % customers.length],
      o = c.owners.find((o) => active(o) && o.org === '华南区'),
      n = i % 5,
      kind = [
        '头程',
        '海外仓',
        '尾程',
        '头程',
        '海外仓',
        '头程',
        '头程',
        '海外仓',
        '尾程',
        '头程',
        '头程',
        '尾程',
      ][i],
      country = [
        '美国',
        '英国',
        '加拿大',
        '美国',
        '德国',
        '美国',
        '英国',
        '德国',
        '加拿大',
        '美国',
        '日本',
        '英国',
      ][i],
      service = services[kind][[0, 0, 1, 1, 2, 3, 1, 3, 0, 1, 2, 1][i]],
      r = {
        id: uid('RQ'),
        kind,
        country,
        service,
        summary: name + '，确认旺季备货节奏及交付时效',
        qty: String([8, 1500, 320, 85, 600][n]),
        unit: ['柜', '单', '票', 'CBM', '件'][n],
        period: '月',
        ...(n > 0
          ? {
              solution: service + ' · 分批交付，周度对账',
              ...(kind === '头程'
                ? {
                    transport: service.includes('海运') ? '海运' : service,
                    container: service.includes('整柜') ? '40HQ' : '',
                  }
                : kind === '海外仓'
                  ? { match: '按平台订单就近匹配当地仓库' }
                  : { region: country + '主要城市', delivery: service }),
            }
          : {}),
      },
      d = {
        ...base(),
        ...ownerInfo(o, i === 6 || i === 7 ? '李强' : '张晓明'),
        id: number(),
        demo: true,
        name,
        stage: stages[n],
        type: types[i % 6],
        source: i % 2 ? '客户主动需求' : '销售主动挖掘',
        category: i % 2 ? '主动询价' : '客户经营',
        items: [r],
        created: stamp(-12 - i),
        entered: stamp(-n - 1),
        close: stamp(i === 1 ? -1 : 4 + i).slice(0, 10),
        by: '张晓明',
      };
    if (n >= 3)
      d.proofs.push({
        id: uid('EXT'),
        ids: [r.id],
        quoted: stamp(-3),
        until: stamp(14),
        evidence: '客户邮件确认已收到分区报价单',
        used: true,
      });
    if (i === 0)
      d.helpers.push(
        { person: '徐宁', rights: ['查看', '跟进', '询价'] },
        { person: '渠道专员', rights: ['查看'] },
      );
    if (i < 6)
      d.tasks.push({
        id: uid('PL'),
        action: [
          '核实目的港及首批柜量',
          '确认入仓排期',
          '发送分区报价',
          '跟进账期',
          '收集确认邮件',
          '确认收货区域',
        ][i],
        due: stamp(i === 2 ? -1 : i + 1),
        person: d.owner,
      });
    if (i >= 9) {
      d.status = states[i - 7];
      d.frozen = stamp();
      d.reason = '客户调整采购计划';
      if (i === 10)
        Object.assign(d, { stage: stages[4], won: today(), evidence: '客户已书面确认合作', basis: '书面确认' });
    }
    log(d, '演示样例初始化');
    c.deals.unshift(d);
  });
}
if (!db.opDemo) {
  demo();
  db.opDemo = true;
  if (get(storageKey, {}).version === db.version) {
    db.version++;
    try {
      localStorage.setItem(storageKey, JSON.stringify(db));
    } catch {
      db.version--;
      toast('演示数据未持久化，存储空间不足');
    }
  }
}
const qty = (r) => (r.qty ? r.qty + ' ' + r.unit + '/' + r.period : ''),
  vol = (d) => {
    let g = {};
    for (const r of reqs(d))
      if (r.qty) {
        const k = r.unit + '/' + r.period;
        g[k] = (g[k] || 0) + Number(r.qty);
      }
    return Object.entries(g)
      .map(([k, v]) => Number(v.toFixed(3)) + ' ' + k)
      .join('；');
  },
  risks = (c, d) =>
    risk(c, d)
      .map((t) => tag(t, 'red'))
      .join('') || tag('正常', 'green'),
  goto = (c, d) => {
    sheet.close();
    focusId = d.id;
    view = '概览';
    render();
    window.scrollTo(0, 0);
  },
  go = (t, p) => {
    if (t === 'customers') sessionStorage.setItem('crm-role-p0', role);
    window.top.location.href = '../?tab=' + t + '&' + new URLSearchParams(p);
  };

const typeschema = (k, country) => {
  const avg = [
      ['weight', '平均重量 · KG'],
      ['cube', '平均体积 · CBM'],
    ],
    tri = ['是', '否', '未知'];
  return k === '头程'
    ? [
        ['transport', '运输方式', ['海运', '空运', '铁路', '卡航', '快递']],
        ['origin', '起运国家', countries],
        ['port', '起运港 / 交仓地'],
        ['dest', '目的港'],
        ['region', '目的仓 / 派送区域'],
        ['container', '柜型', ['20GP', '40GP', '40HQ', '45HQ']],
        ['channels', '意向渠道', [['美森', '以星', '普船', 'UPS', 'FedEx', 'DHL']]],
        ['cargo', '货物属性', [['普货', '带电', '带磁', '液体', '易碎']]],
        ['category', '主要品类'],
        ...avg,
        ...price('current', '当前合作价格', units),
        ['customs', '清关方式'],
        ['tax', '税费方式'],
        ['dispatch', '派送方式'],
        ['provider', '现合作服务商'],
      ]
    : k === '海外仓'
      ? [
          ['warehouse', '意向仓库', [country ? [country + ' · 01 仓', country + ' · 02 仓'] : []]],
          ['match', '仓库匹配说明'],
          ['inQty', '月入库柜数'],
          ['boxes', '月入库箱数'],
          ['sku', 'SKU 数量'],
          ['inventory', '平均库存件数'],
          ['storage', '仓储体积 · CBM'],
          ['days', '平均存储天数'],
          ['daily', '日均出库单量'],
          ['pieces', '月出库件数'],
          ['peak', '峰值日单量'],
          ['outMode', '出库模式', ['一件代发', '批量出库', '中转']],
          ['last', '尾程渠道'],
          ['vas', '增值服务', [['贴标', '退换货', '拆柜', '打托', '换标', '质检', '拆包', '组套', '退货']]],
          ['platform', '销售平台', [['Amazon', 'Walmart', 'TikTok', 'eBay', 'Shopify', '其他']]],
          ['platformNote', '其他平台说明'],
          ['api', '需要系统对接', tri],
          ...price('store', '目标仓租', ['CBM/天', '托盘/天', '件/天']),
          ...price('handling', '目标操作费', ['单', '件', '箱', '柜']),
        ]
      : k === '尾程'
        ? [
            ['pickup', '提货地点'],
            ['region', '派送区域'],
            ['delivery', '派送方式', ['卡派', '快递派送', '自提', '专车', '快递', '卡车']],
            ['address', '地址类型', ['住宅', '商业', 'FBA仓', '第三方仓']],
            ...avg,
            ['appointment', '预约要求', tri],
            ['extra', '特殊服务', [['尾板', '搬运', '上楼', '签收', '大件']]],
          ]
        : [];
};
function price(k, t, u) {
  return [
    [k, t],
    [k + 'Currency', t + '币种', money],
    [k + 'Unit', t + '计价单位', u],
  ];
}
const rschema = (r) => [
  ['kind', '业务类型', Object.keys(services), true],
  ['country', '目的国家 / 地区', countries],
  ['service', '服务类型', services[r.kind] || []],
  ['launch', '预计业务启动日', 'date'],
  ['summary', '需求摘要', 'area', true],
  ['qty', '预计业务量'],
  ['unit', '计量单位', units],
  ['period', '业务量周期', period],
  ['unknown', '业务量未知原因'],
  ['solution', '方案摘要', 'area'],
  ...typeschema(r.kind, r.country),
  ...price('target', '目标价格', units),
  ['transit', '目标时效 · 天'],
  ['settle', '期望结算方式', ['现结', '账期', '预付']],
  ['credit', '期望账期 · 天'],
  ['special', '特殊要求', 'area'],
];
const decimal = (v, p, positive = false) =>
  /^\d+(\.\d+)?$/.test(v) &&
  v.split('.')[0].length <= 18 - p &&
  (v.split('.')[1]?.length || 0) <= p &&
  (!positive || Number(v) > 0);
function invalid(r, old) {
  if (r.launch && r.launch < today() && r.launch !== old.launch) return '预计业务启动日不得早于今天';
  if (
    r.qty &&
    (!decimal(r.qty, ['KG', 'CBM'].includes(r.unit) ? 3 : 0, true) || !r.unit || !r.period || r.unknown)
  )
    return '业务量必须是正数，计数用整数，KG / CBM 最多三位小数。请补齐单位、周期并清空未知原因';
  for (const k of ['target', 'current', 'store', 'handling'])
    if (r[k] && (!decimal(r[k], 4) || !r[k + 'Currency'] || !r[k + 'Unit']))
      return '价格应为非负数，最多四位小数，并选择币种和计价单位';
  for (const k of [
    'inQty',
    'boxes',
    'sku',
    'inventory',
    'days',
    'daily',
    'pieces',
    'peak',
    'transit',
    'credit',
    'weight',
    'cube',
    'storage',
  ])
    if (
      r[k] &&
      !decimal(
        r[k],
        ['weight', 'cube', 'storage'].includes(k) ? 3 : 0,
        !['credit', 'inQty', 'boxes', 'daily', 'pieces', 'peak', 'inventory', 'sku', 'storage'].includes(k),
      )
    )
      return rschema(r).find((x) => x[0] === k)[1] + '数值或精度有误';
  if (+r.days > 3650) return '预计存储天数不得超过3650天';
  if (r.platform?.includes('其他') && !r.platformNote) return '请填写其他平台说明';
  if (+r.credit > 3650 || +r.transit > 3650 || (+r.credit && r.settle !== '账期'))
    return '时效或账期不能超过3650天，非账期结算请留空账期';
}
const srcschema = (s) => [
    ['source', '业务来源', enabled(Object.keys(sources)), true],
    ['category', '来源细分', sources[s] || [], true],
    ['channel', '触达渠道', ['企业微信', '电话', '邮件', '网站', '客户端', '线下', '其他']],
    ['occurred', '来源发生时间', 'datetime-local'],
    ['note', '来源说明', 'area'],
  ],
  srcError = (v) =>
    v.occurred > stamp() ? '来源时间不得晚于当前时间' : v.source === '其他' && !v.note ? '请填写来源说明' : '',
  normalize = (s) => s.trim().replace(/\s+/g, ' ').toLowerCase(),
  similar = (a, b) =>
    normalize(a.name) === normalize(b.name) ||
    reqs(a).some(
      (x) =>
        x.country &&
        x.service &&
        reqs(b).some((y) => x.kind === y.kind && x.country === y.country && x.service === y.service),
    ),
  bound = (c, d, r) =>
    [...d.proofs, ...c.quotes.filter((q) => q.op === d.id), ...d.docs].some((x) => x.ids?.includes(r.id)),
  pref = (a, i) => a.map(([k, ...rest]) => ['r' + i + '_' + k, ...rest]),
  reason = ['reason', '操作原因', 'area', true];
const ownershipLabel = (o) => o.line + ' · ' + o.org + ' · ' + (o.rep || o.state);
const hasRole = (key) => db.config.grants[key]?.includes(String(role));
const sourceAllowed = (c, l) =>
  !!l &&
  sourceRows(db, c).includes(l) &&
  canReadLead(l, role, who()) &&
  c.owners.some(allowed) &&
  hasRole('商机') &&
  db.leadCenter.permissions.创建商机.includes(role === 2 ? 3 : role === 0 ? 0 : who() === '王芳' ? 2 : 1);
function candidates(l) {
  return (
    '<section class="req">' +
    bar(row(tag('来源线索', 'blue'), show(l.no), show(l.name)), small('只读参考')) +
    kv({
      首次来源: l.source,
      意向业务: join(l.biz || []),
      意向国家: join(l.dest || []),
      意向服务: join(l.service || []),
      运输方式: join(l.mode || []),
      常态货量: l.volumes
        .map((x) => x.min + (x.max ? '–' + x.max : '') + ' ' + x.unit + '/' + x.period)
        .join('；'),
      痛点: join(l.pain || []),
      意向备注: l.intentRemark,
    }) +
    small('请确认本次具体需求。候选值不自动组合成线路，区间不折算为单值。') +
    '</section>'
  );
}
function originPanel(c, d) {
  const rows = sourceRows(db, c).filter((l) => d.refs.includes(l.id) && canReadLead(l, role, who()));
  return panel(
    '关联线索',
    table(
      ['线索编号', '关系类型', '获客来源', '转化时间', '关联人', '关联时间', '操作'],
      rows.map((l) => {
        const rel = d.sourceLinks?.find((x) => x.leadId === l.id);
        return [
          show(l.no),
          tag(
            { PRIMARY_CREATION: '原始创建', ADDITIONAL_SOURCE: '补充来源', HISTORICAL_REFERENCE: '历史参考' }[
              rel?.relationType
            ] || (d.from === l.id ? '原始创建' : '历史关联'),
            'blue',
          ),
          show(l.source),
          show(l.converted),
          show(rel?.linkedBy),
          show(rel?.linkedAt),
          link('查看原线索', () => {
            sessionStorage.leadV1Role = role === 2 ? '3' : role === 0 ? '0' : who() === '王芳' ? '2' : '1';
            go('leads', { id: l.id });
          }),
        ];
      }),
      d.refs.length ? '无权限查看相关记录' : '暂无线索来源',
    ),
  );
}
function linkLead(c, l, historical = false, only) {
  if (!sourceAllowed(c, l)) return warn('关联对象不属于当前客户或无关联权限');
  if (historical && !hasRole('历史补录')) return warn('无历史补录授权');
  const deals = c.deals.filter(
    (d) =>
      !d.legacy && control(d) && allowed(own(c, d) || {}) && openDeal(d) !== historical && (!only || only === d),
  );
  const labels = deals.map((d) => d.name + ' · ' + d.id + ' · ' + d.status);
  if (!deals.length)
    return modal(
      '关联已有商机',
      () =>
        info(historical ? '暂无可补录的关闭商机' : '暂无可关联的进行中或已暂停商机') +
        (!historical ? btn('创建商机', () => compose(c, null, null, null, null, l)) : ''),
    );
  edit(
    historical ? '补录历史关联' : '关联已有商机',
    [['target', '同一客户下的商机', labels, true], ...(historical ? [['reason', '补录依据', 'area', true]] : [])],
    { target: only ? labels[0] : '' },
    (v) => {
      const d = deals[labels.indexOf(v.target)];
      if (!sourceAllowed(c, l) || !c.deals.includes(d)) return warn('关联对象不属于当前客户');
      if (get(storageKey, null).version !== db.version) return warn('客户信息或归属已变更，请刷新后重试');
      const before = [...d.refs];
      if (!recordSource(d, l, who(), historical ? 'HISTORICAL_REFERENCE' : 'ADDITIONAL_SOURCE', v.reason)) {
        goto(c, d);
        return toast('已关联该线索，无需重复提交');
      }
      focusId = d.id;
      view = '来源追溯';
      save(historical ? '补录历史关联' : '关联已有商机', d, { before, after: d.refs, reason: v.reason });
    },
    c.name + ' · 仅补充来源关系，原始来源、负责人和商机状态保持不变。',
    '确认关联',
    () => candidates(l),
    true,
  );
}
function editPerson(c, d, x) {
  const p = c.contacts.find((p) => p.id === x.id);
  if (!p || ['离职', '已停用', '停用'].includes(p.status)) return toast('联系人关系已停用');
  edit(
    '编辑商机联系人',
    [
      ['roles', '本次角色', [['业务', '决策人', '采购', '财务', '其他']], true],
      ['main', '主要联系人', ['是', '否'], true],
    ],
    x,
    (v) => {
      if (v.main === '是' && d.persons.some((y) => y !== x && y.main === '是'))
        return warn('只能设置一个主要联系人');
      const before = structuredClone(x);
      Object.assign(x, v);
      save('编辑商机联系人', d, { before, after: x });
    },
    p.name + ' · 仅修改当前商机关系',
  );
}
function compose(customer, old, copy, ref, split, lead) {
  if (!hasRole('商机') || role >= 3) return toast('无商机操作权限');
  if (lead && !sourceAllowed(customer, lead)) return toast('请先完成线索转化并确认承接权限');
  if (ref && !customer.owners.some((x) => x.line === ref.line && x.org === ref.org && allowed(x)))
    return modal(
      '需先建立业务归属',
      () =>
        info('该客户尚无可承接的目标业务归属，请授权人员先建立或分配归属。') +
        btn('查看客户', () => go('customers', { customer: customer.id })),
    );

  const cs = customer ? [customer] : db.rows.filter((c) => c.owners.some(allowed)),
    labels = cs.map((c) => c.name + ' · ' + c.id);
  if (!cs.length) return toast('没有可创建商机的客户');
  let c = customer,
    v = structuredClone(
      old || {
        name: copy?.name || '',
        type: copy?.type,
        source: ref ? '集团内部推荐' : '',
        category: ref ? (ref.line === ref.fromLine ? '跨部门' : '跨板块') : '',
        customer: customer ? labels[0] : '',
        line: ref?.line || copy?.line || customer?.owners.find(allowed)?.line,
        owner: ref?.receiver || '',
      },
    ),
    items = structuredClone(old ? reqs(old) : split ? [split] : copy ? reqs(copy) : []);
  if (!items.length) items.push({ summary: ref?.summary || '' });
  if (!old)
    items.forEach((r) => {
      r.id = uid('RQ');
      delete r.confirmed;
      if (r.launch < today()) r.launch = '';
    });
  let signature = '',
    schema,
    os,
    o;
  function collect() {
    const fd = new FormData($('editor'));
    function readFields(s, p, x) {
      for (const [k, , t] of s)
        if (t !== 'read') x[k] = Array.isArray(t?.[0]) ? fd.getAll(p + k) : String(fd.get(p + k) || '').trim();
    }
    readFields(schema, '', v);
    items.forEach((r, i) => readFields(rschema(r), 'r' + i + '_', r));
  }
  function draw(y = 0, extra = '') {
    os = c?.owners.filter((x) => allowed(x) || (old && x.id === old.own)) || [];
    o = os.find((x) => ownershipLabel(x) === v.line) || os.find((x) => x.line === v.line) || os[0];
    if (old) o = own(c, old) || { line: old.line, org: old.org, rep: '', id: old.own, state: '已分配' };
    if (ref) o = os.find((x) => x.line === ref.line && x.org === ref.org);
    v.line = o ? ownershipLabel(o) : '';
    v.owner ||= ref ? ref.receiver || teams[ref.org][0] : o?.rep;
    schema = [
      ['customer', '集团客户', customer ? 'read' : labels, true],
      ['name', '商机名称', 'text', true],
      ['type', '商机类型', enabled(types), true],
      ['line', '承接业务归属', old || ref ? 'read' : os.map(ownershipLabel), true],
      ['owner', '商机负责人', old || !mgr() || ref ? 'read' : role === 2 ? reps : teams['华南区'], true],
      ['rep', '业务销售代表', 'read'],
      ...(!old && c && hasRole('联系人')
        ? [
            [
              'personChoice',
              '商机联系人（可选）',
              c.contacts
                .filter((p) => !['停用', '已停用', '离职'].includes(p.status))
                .map((p) => p.name + ' · ' + p.id),
            ],
            ['personRole', '本次联系人角色', ['业务', '决策人', '采购', '财务', '其他']],
          ]
        : []),
      ['close', '预计成交日期', 'date'],
      ['start', '预计合作开始日', 'date'],
      [
        'accounts',
        '关联业务账户',
        [os.filter((x) => x.account && x.account.state === '正常').map((x) => x.account.code || x.account.id)],
      ],
      ...(ref || (old && !old.legacy) ? [] : srcschema(v.source)),
    ];
    if (old) v.customer = labels[0];
    if (!old && !ref && o && !v.owner) v.owner = o.rep;
    modal(
      old ? '编辑商机' : split ? '拆分为新商机' : copy ? '复制新建' : '新建商机',
      () =>
        '<div class="grid">' +
        fields(schema, { ...v, rep: o?.rep }) +
        '</div>' +
        (lead
          ? candidates(lead)
          : !customer
            ? row(
                small('尚未建档？'),
                link('前往客户管理', () => go('customers', {})),
                link('转化已有线索', () => go('leads', {})),
              )
            : '') +
        (ref || (old && !old.legacy) ? info('业务来源 · ' + v.source + ' / ' + v.category) : '') +
        (c
          ? small(
              '近期关闭 · ' +
                (c.deals
                  .filter((x) => visible(x) && !openDeal(x))
                  .slice(0, 3)
                  .map((x) => x.name + '（' + x.status + '）')
                  .join('、') || '无'),
            )
          : '') +
        head(
          '业务需求 · ' + items.length + ' / 50',
          btn(
            '添加需求',
            () => {
              if (items.length >= 50) return warn('最多50条');
              collect();
              items.push({ id: uid('RQ') });
              draw(99999);
            },
            '',
            'plus',
          ),
        ) +
        items
          .map(
            (r, i) =>
              '<section class="req">' +
              bar(
                '<b>需求 ' + (i + 1) + '</b>',
                items.length > 1 && !(old && bound(c, old, r))
                  ? link('移除', () => {
                      collect();
                      items.splice(i, 1);
                      draw();
                    })
                  : '',
              ) +
              '<div class="grid">' +
              fields(pref(rschema(r).slice(0, 5), i), prefix(r, i)) +
              '</div><details ' +
              (detailed.has(r.id) ? 'open' : '') +
              '><summary>业务量、方案与' +
              esc(r.kind || '专业') +
              '字段</summary><div class="grid">' +
              fields(pref(rschema(r).slice(5), i), prefix(r, i)) +
              '</div></details></section>',
          )
          .join('') +
        extra,
      submitOp,
      old ? '保存修改' : '查重并保存',
      true,
    );
    const f = $('editor'),
      art = f.querySelector('article');
    art.scrollTop = y;
    if (!old && !ref && f.elements.line?.options.length === 2 && !v.line) f.elements.line.selectedIndex = 1;
    f.onchange = (e) => {
      const k = e.target.name;
      if (!/^(customer|line|source|r\d+_(country|kind))$/.test(k)) return;
      const i = +k.match(/\d+/)?.[0],
        r = items[i],
        before = r?.kind;
      if (
        k.endsWith('_kind') &&
        before &&
        ((old && bound(c, old, r)) || !confirm('切换后将清空原业务类型专属字段'))
      ) {
        e.target.value = before;
        return warn('保留原业务类型，已关联需求不能直接切换');
      }
      collect();
      if (k === 'customer') {
        c = cs[labels.indexOf(v.customer)];
        v.line = '';
        v.accounts = [];
        v.personChoice = '';
        v.personRole = '';
      }
      if (k === 'customer' || k === 'line') v.owner = '';
      if (k === 'source') v.category = '';
      if (k.endsWith('_kind')) {
        for (const [key] of typeschema(before)) delete r[key];
        r.service = '';
      }
      if (k.endsWith('_country')) r.warehouse = '';
      art
        .querySelectorAll('details')
        .forEach((n, i) => (n.open ? detailed.add(items[i].id) : detailed.delete(items[i].id)));
      draw(art.scrollTop);
    };
  }
  function prefix(r, i) {
    return Object.fromEntries(Object.entries(r).map(([k, x]) => ['r' + i + '_' + k, x]));
  }
  const detailed = new Set();
  function submitOp(f) {
    if (get(storageKey, null).version !== db.version) return warn('客户信息或归属已变更，请刷新后重试');
    if (lead && !sourceAllowed(c, lead)) return warn('关联对象不属于当前客户');
    if (old && !live(old)) return warn('只有进行中商机可编辑');
    const data = values(f, schema);
    if (!data) return;
    Object.assign(v, data);
    if (
      !o ||
      !o.id ||
      (!active(o) && !(old?.handed && old.retainAccess?.owner === old.owner)) ||
      !v.owner ||
      !reps.includes(v.owner) ||
      db.config.disabled.includes(v.owner) ||
      !c.owners.includes(o)
    )
      return warn('请确认客户状态、业务归属和有效负责人');
    if ((v.close && v.close < today() && v.close !== old?.close) || (v.start && v.start < v.close))
      return warn('预计成交不得早于今天，预计合作开始日不得早于预计成交');
    if (srcError(v)) return warn(srcError(v));
    const rs = [];
    for (const [i, r] of items.entries()) {
      const z = values(f, pref(rschema(r), i));
      if (!z) return;
      const item = {
        id: r.id,
        ...Object.fromEntries(Object.entries(z).map(([k, x]) => [k.replace(/^r\d+_/, ''), x])),
      };
      const err = invalid(item, old?.items.find((x) => x.id === r.id) || {});
      if (err) return warn('需求 ' + (i + 1) + ' · ' + err);
      rs.push(item);
    }
    if (ref && (!o || o.line !== ref.line)) return warn('请先建立接收板块的客户业务归属');
    const d = {
      ...base(),
      ...old,
      ...v,
      ...ownerInfo(o, v.owner),
      line: o.line,
      org: ref?.org || old?.org || ownerInfo(o, v.owner).org,
      items: [...rs, ...(old?.items.filter((x) => x.inactive) || [])],
      legacy: false,
    };
    delete d.customer;
    if (!old && v.personChoice) {
      const p = c.contacts.find((x) => x.name + ' · ' + x.id === v.personChoice);
      if (!p || !v.personRole) return warn('请确认客户联系人及本次角色');
      d.persons = [{ id: p.id, roles: [v.personRole], main: '否', name: p.name }];
    }
    delete d.personChoice;
    delete d.personRole;
    const hits = c.deals.filter((x) => x !== old && x !== copy && openDeal(x) && similar(d, x));
    if (hits.some((x) => !control(x))) return warn('存在相似业务机会，请联系授权主管处理');
    if ((!old || old.legacy) && hits.length) {
      const sig = JSON.stringify([d.name, rs.map((x) => [x.kind, x.country, x.service]), hits.map((x) => x.id)]);
      if (sig !== signature || !f.elements.diff) {
        signature = sig;
        collect();
        draw(99999, '<div id="duplicates"></div>');
        modalBuild = true;
        $('duplicates').innerHTML =
          info('发现相似商机，如为独立机会请填写差异说明后再次提交') +
          hits
            .map((x) =>
              bar(
                show(x.name) + ' · ' + show(x.owner),
                link('关联已有', () => {
                  if (ref) accept(ref, x);
                  else if (lead) linkLead(c, lead, false, x);
                  else goto(c, x);
                }),
              ),
            )
            .join('') +
          fields([['diff', '差异说明', 'area', true]]);
        modalBuild = false;
        return;
      }
      d.diff = f.elements.diff.value.trim();
      if (!d.diff || d.diff.length > 500) return warn('差异说明需为 1–500 字', 'diff');
    }
    if (old) {
      if (old.legacy) {
        d.originalStage = old.stage;
        d.stage = stages[0];
        d.entered = stamp();
      }
      const err = missing(c, d, stages.indexOf(d.stage));
      if (err.length) return warn('请先回退阶段或补齐 ' + err.join('、'));
      const before = { ...old };
      delete before.events;
      Object.assign(old, d);
      save('编辑商机', old, { before, after: { ...d, events: undefined } });
      return;
    }
    d.id = number();
    if (lead) {
      d.method = '已转化线索创建';
      d.from = lead.id;
      recordSource(d, lead, who(), 'PRIMARY_CREATION');
    }
    if (copy) {
      d.method = '复制新建';
      d.from = copy.id;
      log(copy, split ? '拆分需求' : '复制新建', d.id);
    }
    if (split) {
      split.inactive = '已拆分';
      split.target = d.id;
    }
    c.deals.unshift(d);
    focusId = d.id;
    view = '概览';
    mode = '商机列表';
    if (ref) {
      d.method = '内部推荐';
      d.from = ref.id;
      log(d, '创建商机');
      return accept(ref, d);
    }
    save('创建商机', d, { 差异说明: d.diff, 来源: d.from });
  }
  draw();
}

const quotes = (c, d) => [...d.proofs, ...c.quotes.filter((q) => q.op === d.id)],
  validQ = (q) =>
    q.until >= stamp() && q.quoted <= stamp() && (q.evidence || (q.status === '已对客报价' && q.approved));
const nextUnavailable = (d) => db.config.disabled.includes(d.owner) || !reps.includes(d.owner);
function missing(c, d, n) {
  const a = [];
  if (nextUnavailable(d)) a.push('负责人异常，请主管先交接');
  if (!reqs(d).length) a.push('至少一条有效需求');
  if (n && !d.close) a.push('预计成交日期');
  if (n >= 3 && fault === '报价服务异常') a.push('报价服务异常，暂不能核验');
  reqs(d).forEach((r, i) => {
    const add = (t) => a.push('需求' + (i + 1) + ' · ' + t);
    if (n && (!r.country || !r.service || !r.summary)) add('目的国家、服务及需求摘要');
    if (n >= 2) {
      if (!r.solution) add('方案摘要');
      if (!r.qty && !r.unknown) add('预计业务量或未知原因');
      if (r.kind === '头程' && !r.transport) add('运输方式');
      if (r.service?.includes('整柜') && !r.container) add('柜型');
      if (r.kind === '海外仓' && !r.warehouse?.length && !r.match) add('仓库或匹配说明');
      if (r.kind === '尾程' && (!r.delivery || !r.region)) add('派送区域及方式');
      for (const [k, label] of rschema(r)) if (cfg.mandatory.includes(label) && !r[k]) add(label);
    }
    if (n >= 3 && !quotes(c, d).some((q) => q.ids.includes(r.id) && validQ(q)))
      add('有效对客报价（须覆盖该需求且未过期）');
  });
  return a;
}
function actionDialog(c, d, t, target) {
  if (!control(d)) return toast('无权处理此商机');
  if (
    ['激活', '恢复商机', '纠正赢单', '推进阶段'].includes(t) &&
    (!own(c, d) || !active(own(c, d))) &&
    !(d.handed && d.retainAccess?.owner === d.owner)
  )
    return toast('客户归属已变更，请刷新后重新操作');
  const n = stages.indexOf(d.stage),
    advance = t === '推进阶段',
    win = t === '赢单',
    lost = t === '输单',
    restore = ['恢复商机', '纠正赢单'].includes(t),
    back = t === '回退阶段',
    next = advance ? n + 1 : win ? 5 : 0,
    rs = reqs(d),
    checks = next ? missing(c, d, next) : [],
    labels = rs.map((r, i) => i + 1 + ' · ' + r.summary);
  if (restore && d.docs.some((x) => !x.void)) return toast('请先处理有效履约及财务归因');
  if (restore && c.deals.some((x) => x.from === d.id && x.status !== '已输单'))
    return toast('存在后续替代商机，请先处理归属冲突');
  if (checks.length)
    return modal(
      '阶段完成条件检查',
      () =>
        info('暂不能' + t) +
        checks.map((x) => '<p>• ' + esc(x) + '</p>').join('') +
        row(
          btn('补充资料', () => compose(c, d)),
          btn('询价报价', () => {
            sheet.close();
            view = '询价报价';
            render();
          }),
        ),
    );
  const schema = advance
    ? n === 3
      ? [
          ['pricing', '客户确认的价格 / 依据', 'area', true],
          ['coverage', '服务范围', 'area', true],
          ['sla', '时效要求或不适用说明', 'area', true],
        ]
      : []
    : back
      ? [['stage', '回退至', stages.slice(0, n), true], reason]
      : win
        ? [
            ['confirmed', '客户已确认合作的需求', [labels], true],
            ['won', '成交日期', 'date', true],
            ['basis', '成交依据类型', ['合同', '书面确认', '有效订单', '口头确认', '其他'], true],
            ['evidence', '成交依据说明', 'area', true, '记录客户确认人、合作内容及可追溯依据'],
            ['person', '口头确认人'],
            ['when', '口头确认时间', 'datetime-local'],
            ['files', '成交附件（本地仅记录文件名）', 'file'],
            ['amount', '确认成交金额'],
            ['currency', '成交币种', money],
            ['period', '金额周期', ['一次', '月', '年']],
            ...rs.flatMap((r, i) =>
              r.unit && r.period ? [['won' + i, '需求' + (i + 1) + ' 成交量 · ' + r.unit + '/' + r.period]] : [],
            ),
          ]
        : lost
          ? [
              ['loss', '输单原因', enabled(losses), true],
              ['remark', '关闭说明', 'area', true],
            ]
          : restore
            ? [reason, ['close', '新预计成交日期', 'date', true]]
            : [reason];
  edit(
    advance ? d.stage + ' → ' + stages[next] : t,
    schema,
    { stage: target, won: today() },
    (v) => {
      if (next) {
        const errors = missing(c, d, next);
        if (errors.length) return warn(errors.join('、'));
      }
      if (win) {
        if (v.confirmed.length !== rs.length) return warn('请先取消或拆分未成交需求');
        if (v.won < d.created.slice(0, 10) || v.won > today()) return warn('成交日期应在创建日至今天之间');
        if (v.basis === '口头确认' && (!v.person || !v.when || v.when > stamp()))
          return warn('请补齐口头确认人及实际确认时间');
        if (v.amount && (!decimal(v.amount, 2) || !v.currency || !v.period))
          return warn('请检查非负金额、两位小数、币种和周期');
        for (const [i, r] of rs.entries())
          if (v['won' + i] && !decimal(v['won' + i], ['KG', 'CBM'].includes(r.unit) ? 3 : 0, true))
            return warn('请检查成交量及精度');
        rs.forEach((r, i) => (r.confirmed = v['won' + i]));
      }
      if (restore && v.close < today()) return warn('新预计成交日期不能早于今天');
      const prev = [d.stage, d.status],
        now = stamp();
      if (advance || back) {
        d.stage = back ? v.stage : stages[next];
        d.entered = now;
        d.pausedMs = 0;
        if (n === 2 && advance)
          quotes(c, d)
            .filter(validQ)
            .forEach((q) => (q.used = true));
        if (n === 3 && advance) d.terms = v;
      } else if (win || lost) {
        d.status = win ? '已赢单' : '已输单';
        d.frozen ||= now;
        d.closed = now;
        d.result = { ...v, owner: d.owner, dept: dept(d), line: d.line };
        for (const task of pending(d)) {
          task.state = '已取消';
          task.reason = t;
        }
      } else if (t === '暂停') {
        d.frozen = now;
        d.status = '已暂停';
        d.reason = v.reason;
      } else {
        d.pausedMs += d.frozen ? new Date(now) - new Date(d.frozen) : 0;
        d.frozen = '';
        d.status = '进行中';
        if (restore) {
          d.close = v.close;
          d.result = null;
          d.closed = '';
          rs.forEach((r) => delete r.confirmed);
        }
      }
      save(t, d, {
        prev,
        after: [d.stage, d.status],
        ...v,
        归属: d.result?.owner,
        取消计划: d.tasks.filter((x) => x.reason === t).map((x) => x.id),
      });
    },
    c.name +
      ' · ' +
      d.name +
      ' ｜ ' +
      (advance
        ? '当前资料检查通过，确认进入' + stages[next] + '？'
        : win || lost
          ? '关闭后未完成计划将取消，客户归属及账户保持不变。'
          : d.stage),
    advance ? '确认推进' : '确认' + t,
  );
}
function actions(c, d) {
  const n = stages.indexOf(d.stage),
    op = (t) => () => actionDialog(c, d, t);
  return row(
    ...(control(d)
      ? [
          live(d) ? btn('编辑', () => compose(c, d)) : '',
          live(d) && n > 0 ? btn('回退阶段', op('回退阶段')) : '',
          openDeal(d) ? btn(live(d) ? '暂停' : '激活', op(live(d) ? '暂停' : '激活')) : '',
          openDeal(d) ? btn('输单', op('输单')) : '',
          live(d) && reps.includes(d.owner)
            ? primary(n === 4 ? '赢单' : '推进阶段', op(n === 4 ? '赢单' : '推进阶段'))
            : '',
          d.status === '已输单' ? btn('复制新建', () => compose(c, null, d)) : '',
          !openDeal(d) && mgr()
            ? btn(
                d.status === '已输单' ? '恢复商机' : '纠正赢单',
                op(d.status === '已输单' ? '恢复商机' : '纠正赢单'),
              )
            : '',
        ]
      : []),
  );
}
function follow(c, d, task, old) {
  if (!live(d) || !c.deals.includes(d) || !(control(d) || scope(d).includes('跟进')))
    return toast('无权限跟进该商机');
  if (task?.state) return toast('计划已处理');
  const fa = [
    ['channel', '跟进方式', ['企业微信', '电话', '邮件', '会议', '拜访', '其他'], true],
    ['time', '实际跟进时间', 'datetime-local', true],
    ['content', '跟进内容', 'area', true],
    ['outcome', '跟进结果', 'area'],
    ['files', '跟进附件（本地仅记录文件名）', 'file'],
  ];
  edit(
    old ? '更正跟进' : task ? '完成计划' : '新增跟进',
    old ? [...fa, reason] : fa,
    old || { time: stamp() },
    (v) => {
      if (v.time > stamp()) return warn('实际跟进时间不得晚于现在');
      const before = structuredClone(old);
      const f = old || {
        id: uid('AC'),
        dealId: d.id,
        deal: d.name,
        own: d.own,
        by: who(),
        created: stamp(),
        customerId: c.id,
      };
      Object.assign(f, v);
      if (!old) c.follows.unshift(f);
      if (task) {
        task.state = '已完成';
        task.activity = f.id;
      }
      save(old ? '更正跟进' : task ? '完成计划' : '新增跟进', d, { before, after: f, plan: task?.id });
    },
    task?.action || d.name,
  );
}
function activities(c, d) {
  const can = live(d) && (control(d) || scope(d).includes('跟进'));
  return (
    panel(
      '跟进计划',
      table(
        ['计划时间', '下一步行动', '负责人', '状态', '操作'],
        d.tasks.map((t) => [
          show(t.due),
          show(t.action),
          show(t.person),
          status(t.state || (live(d) && t.due < stamp() ? '跟进超期' : '待完成')),
          can && !t.state
            ? row(
                link('完成', () => follow(c, d, t)),
                link('取消', () =>
                  edit('取消计划', [reason], {}, (v) => {
                    Object.assign(t, v, { state: '已取消' });
                    save('取消计划', d, t);
                  }),
                ),
              )
            : show(t.reason || t.activity),
        ]),
      ),
      can
        ? btn(
            '新增计划',
            () =>
              edit(
                '新增计划',
                [
                  ['action', '下一步行动', 'area', true],
                  ['due', '计划时间', 'datetime-local', true],
                  [
                    'person',
                    '计划负责人',
                    [d.owner, ...d.helpers.filter((h) => h.rights.includes('跟进')).map((h) => h.person)],
                    true,
                  ],
                ],
                { person: d.owner },
                (v) => {
                  if (v.due <= stamp()) return warn('计划时间须晚于当前时间');
                  d.tasks.unshift({ ...v, id: uid('PL') });
                  save('新增计划', d, v);
                },
              ),
            '',
            'plus',
          )
        : '',
    ) +
    panel(
      '商机跟进',
      history(c, d)
        .map(
          (f) =>
            '<section class="req">' +
            bar(
              row(status(f.channel), show(f.time), show(f.by), small(f.id)),
              mgr() && live(d) ? link('更正', () => follow(c, d, null, f)) : '',
            ) +
            '<p>' +
            show(f.content) +
            '</p>' +
            small(f.outcome || '') +
            (f.files?.length ? small('附件 · ' + join(f.files)) : '') +
            '</section>',
        )
        .join('') || no('暂无商机跟进'),
      can ? primary('新增跟进', () => follow(c, d), 'plus') : '',
    )
  );
}
function inquiry(c, d, kind) {
  const rs = reqs(d),
    labels = rs.map((r, i) => i + 1 + ' · ' + r.kind + ' / ' + r.summary),
    pool = c.quotes.filter((q) => !q.op && q.status !== '已作废'),
    titles = pool.map((q) => q.id + ' · ' + q.name);
  const ext = kind === '登记外部报价',
    bind = kind === '关联询价';
  edit(
    kind,
    [
      ['ids', '覆盖需求', [labels], true],
      ...(ext
        ? [
            ['quoted', '报价时间', 'datetime-local', true],
            ['until', '有效截止时间', 'datetime-local', true],
            ['evidence', '对客报价依据及价格说明', 'area', true],
          ]
        : bind
          ? [['target', '选择未关联询价', titles, true]]
          : [
              ['name', '询价主题', 'text', true],
              ['cargo', '货物 / 仓储要求', 'area', true],
              ['mode', '服务方案', 'text', true],
            ]),
    ],
    {
      ids: labels,
      quoted: stamp(),
      name: d.name,
      cargo: rs.map((x) => x.summary).join('；'),
      mode: join(rs.map((x) => x.service)),
    },
    (v) => {
      const ids = v.ids.map((x) => rs[labels.indexOf(x)].id);
      if (ext && (v.until < v.quoted || v.quoted > stamp())) return warn('请检查报价日期与截止时间');
      const q = ext
        ? { ...v, id: uid('EXT') }
        : bind
          ? pool[titles.indexOf(v.target)]
          : { ...v, id: uid('XJ'), time: stamp(), amount: '', status: '待报价', own: d.own };
      Object.assign(q, { ids, op: d.id });
      if (ext) d.proofs.unshift(q);
      else if (!bind) c.quotes.unshift(q);
      save(kind, d, q);
    },
    c.name +
      ' · ' +
      d.id +
      (ext ? ' ｜ 仅作销售进度凭证，不替代系统正式报价。' : ' ｜ 同一询价只能归属一个商机。'),
    ext ? '登记' : '确认提交',
  );
}
function pricing(c, d) {
  const can = live(d) && (control(d) || scope(d).includes('询价'));
  return panel(
    '询价与对客报价',
    table(
      ['编号', '类型 / 状态', '覆盖需求', '报价日期', '有效截止', '金额 / 说明', '操作'],
      quotes(c, d).map((q) => [
        show(q.id),
        status(q.evidence ? (validQ(q) ? '外部报价有效' : '已过期') : q.status),
        show(join(d.items.filter((x) => q.ids.includes(x.id)).map((x) => x.summary))),
        show(q.quoted || q.time),
        show(q.until),
        control(d) ? show(q.evidence || (q.amount && q.currency && q.currency + ' ' + q.amount)) : '—',
        control(d) && live(d) && !q.evidence
          ? row(
              !q.used
                ? link('模拟报价回执', () =>
                    edit(
                      '模拟报价中心回执',
                      [
                        ['status', '报价状态', ['渠道已反馈', '待审批', '已驳回', '已对客报价'], true],
                        ['amount', '对客金额'],
                        ['currency', '币种', money],
                        ['until', '报价有效截止', 'datetime-local'],
                      ],
                      {},
                      (v) => {
                        const approved = v.status === '已对客报价';
                        if (approved && (!v.currency || !decimal(v.amount, 2) || !v.until))
                          return warn('须填写对客金额、币种和有效截止时间');
                        Object.assign(q, {
                          status: v.status,
                          approved,
                          quoted: approved ? stamp() : '',
                          amount: approved ? v.amount : '',
                          currency: approved ? v.currency : '',
                          until: approved ? v.until : '',
                        });
                        save('模拟报价回执', d, q);
                      },
                      '仅供本地校验，渠道价格反馈不能代替对客报价。',
                    ),
                  )
                : '',
              link('解除关联', () =>
                q.used || d.docs.length
                  ? toast('已作为推进或履约依据，不能解除')
                  : edit('解除询价关联', [reason], {}, (v) => {
                      delete q.op;
                      save('解除关联', d, { ...v, id: q.id });
                    }),
              ),
            )
          : '',
      ]),
    ),
    can
      ? row(
          ...['发起询价', '关联询价', ...(control(d) ? ['登记外部报价'] : [])].map((t) =>
            btn(t, () => inquiry(c, d, t), t === '发起询价' ? 'primary' : ''),
          ),
        )
      : '',
  );
}

function relationships(c, d) {
  const can = live(d) && control(d),
    people = [...reps, '徐宁', '渠道专员'].filter((x) => x !== d.owner && !d.helpers.some((y) => y.person === x));
  return (
    panel(
      '商机归属',
      kv({ 负责人: d.owner, 部门: dept(d), 业务板块: d.line, 客户负责人: own(c, d)?.rep }),
      mgr() && openDeal(d)
        ? btn('转移 / 确认承接', () =>
            edit(
              '商机交接',
              [['owner', '承接人', role === 2 ? reps : teams['华南区'], true], reason],
              { owner: d.owner },
              (v) => {
                if (get(storageKey, null).version !== db.version) return warn('客户归属已变更，请刷新后重新操作');
                if (db.config.disabled.includes(v.owner)) return warn('承接人已停用');
                const before = d.owner;
                d.owner = v.owner;
                d.handed = true;
                d.retainAccess = {
                  owner: v.owner,
                  scope: '当前商机必要客户摘要',
                  by: who(),
                  at: stamp(),
                  reason: v.reason,
                };
                d.original = own(c, d)?.rep;
                d.org = v.owner === '陈宇' ? '华东区' : '华南区';
                d.helpers = d.helpers.filter((x) => x.person !== v.owner);
                pending(d).forEach((t) => {
                  if (!d.helpers.some((x) => x.person === t.person && x.rights.includes('跟进')))
                    t.person = d.owner;
                });
                save('商机交接', d, { before, ...v, dept: dept(d) });
              },
              '确认后授予承接人当前商机及必要客户摘要访问权，可独立承接公海客户的此商机；未完成计划随负责人转移。',
            ),
          )
        : '',
    ) +
    panel(
      '协作人员',
      table(
        ['姓名', '权限', '备注', '操作'],
        d.helpers.map((x) => [
          esc(x.person),
          show(join(x.rights)),
          show(x.memo),
          can
            ? link('移除', () => {
                d.helpers.splice(d.helpers.indexOf(x), 1);
                pending(d)
                  .filter((t) => t.person === x.person)
                  .forEach((t) => (t.person = d.owner));
                save('移除协作人', d, x);
              })
            : '',
        ]),
      ),
      can
        ? btn('添加协作人', () =>
            edit(
              '添加协作人',
              [
                ['person', '姓名', people, true],
                ['rights', '协作权限', [['查看', '跟进', '询价']], true],
                ['memo', '协作备注'],
              ],
              { rights: ['查看'] },
              (v) => {
                if (v.person === '渠道专员' && v.rights.some((x) => x !== '查看'))
                  return warn('渠道人员仅可查看需求摘要');
                d.helpers.push(v);
                save('添加协作人', d, v);
              },
            ),
          )
        : '',
    ) +
    panel(
      '内部推荐',
      refTable(db.opRefs.filter((x) => x.from === d.id || x.target === d.id)),
      live(d) ? btn('发起推荐', () => refer(c, d)) : '',
    )
  );
}
function contacts(c, d) {
  const ps = c.contacts.filter(
      (p) => !['离职', '已停用', '停用'].includes(p.status) && !d.persons.some((x) => x.id === p.id),
    ),
    labels = ps.map((p) => p.name + ' · ' + p.id);
  return (
    panel(
      c.name,
      kv({
        集团客户编号: c.id,
        客户类型: c.type,
        承接业务归属: own(c, d) ? ownershipLabel(own(c, d)) : '—',
        客户负责人: own(c, d)?.rep,
        客户来源: c.source,
        行业: c.industry,
        业务账户: d.accounts?.join('、'),
      }),
      c.owners.some(allowed)
        ? row(
            link('前往客户维护', () => go('customers', { customer: c.id })),
            link('查看客户画像', () => go('customers', { customer: c.id, view: '客户画像' })),
          )
        : '',
    ) +
    panel(
      '商机联系人',
      table(
        ['姓名', '角色', '主要联系人', '状态', '操作'],
        d.persons.map((x) => {
          const p = c.contacts.find((p) => p.id === x.id);
          return [
            show(p?.name || x.name),
            show(join(x.roles)),
            show(x.main),
            show(p?.status || '已停用'),
            control(d) && live(d)
              ? row(
                  link('编辑', () => editPerson(c, d, x)),
                  link('解除', () => {
                    d.persons.splice(d.persons.indexOf(x), 1);
                    save('解除联系人', d, x);
                  }),
                )
              : '',
          ];
        }),
      ),
      control(d) && live(d)
        ? btn('关联联系人', () =>
            !ps.length
              ? toast('暂无可关联联系人，请先在客户档案维护')
              : edit(
                  '关联客户联系人',
                  [
                    ['person', '客户联系人', labels, true],
                    ['roles', '角色', [['业务', '决策人', '采购', '财务', '其他']], true],
                    ['main', '主要联系人', ['是', '否'], true],
                  ],
                  { main: '否' },
                  (v) => {
                    if (v.main === '是' && d.persons.some((x) => x.main === '是'))
                      return warn('只能设置一个主要联系人');
                    const p = ps[labels.indexOf(v.person)];
                    d.persons.push({ ...v, id: p.id, name: p.name });
                    save('关联联系人', d, v);
                  },
                ),
          )
        : '',
    )
  );
}
function matchDocument(c, x) {
  const key = (z) => [z.system, z.type, z.id].join('|'),
    bound = c.deals.find((a) => a.docs?.some((y) => key(y) === key(x) && !y.void));
  if (bound) return '该单据已有归因，未重复关联';
  const matches = c.deals
    .filter((a) => a.status === '已赢单' && a.line === x.line && !a.legacy)
    .flatMap((a) =>
      reqs(a)
        .filter((r) => {
          const start = r.launch || a.start || a.result?.won || a.won;
          const diff = (Date.parse(x.time) - Date.parse(start)) / 86400000;
          return (
            diff >= 0 &&
            diff <= Number(cfg.days) &&
            x.service &&
            x.country &&
            x.service === r.service &&
            x.country === r.country &&
            x.kind === r.kind
          );
        })
        .map((r) => ({ a, r })),
    );
  if (matches.length !== 1) {
    c.pendingDocs ||= [];
    if (!c.pendingDocs.some((y) => key(y) === key(x))) c.pendingDocs.push(x);
    return '未匹配唯一需求，已进入待归因';
  }
  const { a, r } = matches[0];
  a.docs.push({ ...x, ids: [r.id], method: '自动匹配' });
  log(a, '自动匹配', x);
  c.pendingDocs = c.pendingDocs?.filter((y) => key(y) !== key(x));
  return '已自动归因';
}
function orders(c, d) {
  const o = own(c, d),
    pool = [
      ...(c.pendingDocs || []).filter((x) => x.line === d.line),
      o?.oms && { ...o.oms, kind: '头程', system: 'OMS', type: '运输订单' },
      ...['入库', '出库'].map(
        (t, i) =>
          o?.wms && {
            ...o.wms,
            kind: '海外仓',
            system: 'WMS',
            type: t,
            qty: i ? o.wms.outbound : o.wms.inbound,
            unit: '件',
          },
      ),
    ].filter((x) => x && !/取消|作废/.test(x.status)),
    key = (x) => [x.system, x.type, x.id].join(' · '),
    rs = reqs(d),
    labels = rs.map((x) => x.summary + ' · ' + x.id);
  function attach() {
    if (!pool.length) return toast('该客户在当前板块暂无可关联的有效单据');
    edit(
      '人工归因',
      [['doc', '有效业务单据', pool.map(key), true], ['target', '对应需求', labels, true], reason],
      {},
      (v) => {
        const x = pool.find((x) => key(x) === v.doc),
          r = rs[labels.indexOf(v.target)];
        if (x.kind !== r.kind) return warn('单据与需求业务类型不匹配');
        if (c.deals.some((a) => a.docs?.some((z) => key(z) === key(x) && !z.void)))
          return warn('已存在归因，请先解除原关联');
        d.docs.push({ ...x, ids: [r.id], reason: v.reason });
        c.pendingDocs = c.pendingDocs?.filter((y) => key(x) !== key(y));
        save('人工归因', d, v);
      },
    );
  }
  return (
    panel(
      '成交结果',
      kv({
        状态: d.status,
        关闭时间: d.closed,
        成交依据: d.result?.basis || d.basis,
        说明: d.result?.evidence || d.evidence || d.result?.remark,
        输单原因: d.result?.loss,
        成交金额: d.result?.amount && [d.result.amount, d.result.currency, d.result.period].join(' / '),
        成交负责人: d.result?.owner,
        实际收入: '未获取',
      }),
    ) +
    panel(
      '业务账户与开户',
      table(
        ['板块', '账户', '状态', '操作'],
        c.owners
          .filter((x) => allowed(x))
          .map((x) => [
            esc(x.line),
            show(x.account?.code),
            status(stateOf(x)),
            link(x.account ? '查看账户' : x.apps[0]?.state === '审批中' ? '查看原申请' : '发起开户', () =>
              go('customers', { customer: c.id, view: '开户与合同', op: d.id, unit: x.line }),
            ),
          ]),
      ),
    ) +
    panel(
      '履约与业务归因',
      table(
        ['业务单据', '需求', '业务量', '归因状态', '操作'],
        d.docs.map((x) => [
          esc(key(x)),
          show(x.ids[0]),
          show(x.qty + ' ' + x.unit),
          status(x.cancelled ? '已作废' : x.void ? '已解除' : live(d) ? '成交依据' : '已关联'),
          !x.void && mgr()
            ? row(
                x.sim
                  ? link('模拟作废', () => {
                      x.void = true;
                      x.cancelled = true;
                      save('源单据作废', d, x);
                    })
                  : '',
                link('解除', () =>
                  x.finance
                    ? toast('请先处理财务归因')
                    : edit('解除归因', [reason], {}, (v) => {
                        x.void = true;
                        save('解除归因', d, { ...v, doc: key(x) });
                      }),
                ),
              )
            : '',
        ]),
      ),
      row(
        live(d) || d.status === '已赢单' ? btn('关联业务单据', attach) : '',
        d.status === '已赢单' && mgr()
          ? btn('模拟订单回传', () =>
              edit(
                '模拟订单回传',
                [
                  ['id', '源单据编号', 'text', true],
                  ['target', '带入服务与国家', labels, true],
                  ['time', '业务日期', 'date', true],
                  ['qty', '实际业务量', 'text', true],
                  ['unit', '计量单位', units, true],
                ],
                { target: labels[0], time: today(), id: uid('DEMO') },
                (v) => {
                  const r = rs[labels.indexOf(v.target)];
                  if (!decimal(v.qty, ['KG', 'CBM'].includes(v.unit) ? 3 : 0, true) || v.time > today())
                    return warn('请检查日期、数量及单位精度');
                  const x = {
                    ...v,
                    system: r.kind === '海外仓' ? 'WMS' : 'OMS',
                    type: r.kind === '海外仓' ? '入库' : r.kind === '尾程' ? '尾程订单' : '运输订单',
                    line: d.line,
                    kind: r.kind,
                    service: r.service,
                    country: r.country,
                    sim: true,
                  };
                  delete x.target;
                  save(matchDocument(c, x));
                },
                '模拟未携带商机编号的订单。仅唯一命中已赢单需求时自动归因。',
              ),
            )
          : '',
      ),
    ) +
    panel(
      '待归因单据',
      table(
        ['单据', '国家', '服务', '日期'],
        (c.pendingDocs || [])
          .filter((x) => x.line === d.line)
          .map((x) => [show(key(x)), show(x.country), show(x.service), show(x.time)]),
        '暂无待归因单据',
      ),
    )
  );
}
function detail(c, d) {
  const n = stages.indexOf(d.stage),
    s = [
      '概览',
      '来源追溯',
      '客户及联系人',
      '业务需求',
      '跟进',
      '询价报价',
      '协作',
      ...(control(d) ? ['成交及业务转化', '操作日志'] : []),
    ];
  const header =
    bar(
      row(
        btn(
          '返回',
          () => {
            focusId = null;
            render();
          },
          '',
          'back',
        ),
        '<h2>' + show(d.name) + '</h2>',
        status(d.status),
        d.demo ? tag('演示', 'violet') : '',
      ),
      actions(c, d),
    ) +
    panel(
      '',
      bar(row(show(d.id), show(c.name), tag(d.line, 'blue')), risks(c, d)) +
        '<div class="track">' +
        stages
          .map(
            (t, i) =>
              '<div class="' +
              (i === n ? 'here' : i < n ? 'past' : '') +
              '">' +
              (i < n ? '✓' : i + 1) +
              '　' +
              t +
              '</div>',
          )
          .join('') +
        '</div>' +
        kv({
          商机负责人: d.owner,
          预计成交日期: d.close,
          最近跟进: history(c, d)[0]?.time,
          下次跟进: pending(d)[0]?.due,
        }),
    ) +
    tabs(s, view, (t) => {
      view = t;
      render();
    });
  let content = '';
  if (view === '概览') {
    const secs = d.entered
      ? Math.max(0, Math.floor((new Date(d.frozen || stamp()) - new Date(d.entered) - d.pausedMs) / 60000))
      : null;
    content =
      panel(
        '商机信息',
        kv({
          商机类型: d.type,
          业务来源: d.source,
          来源细分: d.category,
          创建方式: d.method,
          预计合作开始日: d.start,
          所在部门: dept(d),
          创建时间: d.created,
          更新时间: d.updated,
          阶段进入时间: d.entered,
          有效停留:
            secs === null
              ? ''
              : Math.floor(secs / 1440) +
                ' 天 ' +
                Math.floor((secs % 1440) / 60) +
                ' 小时 ' +
                (secs % 60) +
                ' 分钟',
          下一步行动: pending(d)[0]?.action,
          暂停原因: d.status === '已暂停' ? d.reason : '',
          ...(d.terms
            ? { 确认价格: control(d) ? d.terms.pricing : '—', 服务范围: d.terms.coverage, 时效: d.terms.sla }
            : {}),
        }),
      ) +
      panel(
        '有效需求 · ' + reqs(d).length,
        table(
          ['业务类型', '目的国家', '服务', '需求摘要', '预计业务量'],
          reqs(d).map((r) => [
            tag(r.kind, 'blue'),
            show(r.country),
            show(r.service),
            show(r.summary),
            show(qty(r)),
          ]),
        ),
        link('查看明细', () => {
          view = '业务需求';
          render();
        }),
      ) +
      (live(d)
        ? panel(
            '当前阶段 · ' + d.stage,
            info(
              [
                '补齐目的国家、服务、需求摘要和预计成交日期。',
                '补齐各需求方案、业务量或未知原因及对应业务字段。',
                '每条有效需求均须有未过期的有效对客报价。',
                '记录客户确认的价格依据、服务范围与时效。',
                '确认所有需求已成交，未成交部分请先拆分或取消。',
              ][n],
            ),
            link('查看跟进计划', () => {
              view = '跟进';
              render();
            }),
          )
        : '');
  } else if (view === '业务需求')
    content = d.items
      .map((r, i) =>
        panel(
          '需求 ' + (i + 1) + ' · ' + r.kind + ' / ' + r.id,
          kv(
            Object.fromEntries(
              rschema(r)
                .filter(([k]) => control(d) || !/target|current|store|handling/i.test(k))
                .map(([k, l]) => [l, Array.isArray(r[k]) ? join(r[k]) : r[k]]),
            ),
          ) + kv({ 成交量: r.confirmed, 拆分至: r.target, 取消说明: r.reason }),
          row(
            status(r.inactive || '有效'),
            live(d) && control(d) && !r.inactive && reqs(d).length > 1
              ? row(
                  link('拆分', () => compose(c, null, d, null, r)),
                  link('取消需求', () =>
                    edit('取消需求', [reason], {}, (v) => {
                      r.inactive = '已取消';
                      r.reason = v.reason;
                      save('取消需求', d, r);
                    }),
                  ),
                )
              : '',
          ),
        ),
      )
      .join('');
  else if (view === '来源追溯')
    content =
      panel(
        '业务来源',
        kv({
          业务来源: d.source,
          来源细分: d.category,
          触达渠道: d.channel,
          来源发生时间: d.occurred,
          来源说明: d.note,
          创建方式: d.method,
          原始来源编号: d.from,
          创建人: d.by,
        }),
        mgr() && live(d)
          ? btn('修正来源', () => {
              edit(
                '修正来源',
                [
                  ['source', '业务来源', enabled(Object.keys(sources)), true],
                  ['category', '来源细分', Object.values(sources).flat(), true],
                  ['note', '来源说明'],
                  reason,
                ],
                d,
                (v) => {
                  if (!sources[v.source].includes(v.category) || srcError(v))
                    return warn('请核对来源、细分及说明');
                  const before = [d.source, d.category, d.note];
                  Object.assign(d, { source: v.source, category: v.category, note: v.note });
                  save('修正来源', d, { before, ...v });
                },
              );
            })
          : '',
      ) + originPanel(c, d);
  else if (view === '跟进') content = activities(c, d);
  else if (view === '协作') content = relationships(c, d);
  else if (view === '客户及联系人') content = contacts(c, d);
  else if (view === '询价报价') content = pricing(c, d);
  else if (view === '成交及业务转化') content = orders(c, d);
  else
    content = panel(
      '操作日志',
      table(
        ['时间', '操作人', '动作', '请求编号', '变更'],
        d.events.map((x) => [
          esc(x.at),
          esc(x.by),
          esc(x.action),
          esc(x.id),
          link('查看', () => modal(x.action, () => '<pre>' + esc(JSON.stringify(x.change, null, 2)) + '</pre>')),
        ]),
      ),
    );
  return header + content;
}

function refer(c, d, x) {
  const a = [
    ['line', '接收板块', lines, true],
    ['org', '接收部门', orgs, true],
    ['receiver', '指定接收人', reps],
    ['summary', '需求摘要', 'area', true],
  ];
  edit(
    x ? '补充后重新提交' : '发起内部推荐',
    x ? a.slice(-1) : a,
    x || { summary: reqs(d)[0]?.summary },
    (v) => {
      const ref = x || {
        id: uid('TJ'),
        from: d.id,
        cid: c.id,
        by: who(),
        fromLine: d.line,
        dept: dept(d),
        time: stamp(),
      };
      if (v.receiver && !teams[v.org].includes(v.receiver)) return warn('接收人不属于该部门');
      Object.assign(ref, v, { state: '待处理' });
      if (!x) db.opRefs.unshift(ref);
      save('提交推荐', d, ref);
    },
    c.name + ' · 推荐不改变现有客户及商机归属。',
  );
}
function accept(x, d) {
  if (x.state !== '待处理') return warn('该推荐已处理');
  Object.assign(x, { target: d.id, state: '已接受', handler: who(), accepted: stamp() });
  save('接受推荐', d, x);
}
function refTable(arr) {
  return table(
    ['推荐编号', '需求摘要', '推荐人', '接收板块 / 部门', '接收人', '状态', '处理说明', '承接进度', '操作'],
    arr.map((x) => {
      const c = db.rows.find((y) => y.id === x.cid),
        d = c.deals.find((a) => a.id === x.from),
        target = c.deals.find((a) => a.id === x.target),
        handle = x.state === '待处理' && (x.receiver === who() || team(x)),
        by = x.by === who(),
        choices = c.deals.filter((a) => a.id !== x.from && control(a) && a.line === x.line && openDeal(a)),
        labels = choices.map((a) => a.name + ' · ' + a.id);
      const change = (t, state) =>
        link(t, () =>
          edit(t + '推荐', [reason], {}, (v) => {
            Object.assign(x, { state, reason: v.reason, handler: who() });
            save(t + '推荐', d, x);
          }),
        );
      return [
        esc(x.id),
        esc(x.summary),
        esc(x.by),
        show(x.line + ' / ' + x.org),
        show(x.receiver),
        status(x.state),
        show(x.reason),
        target ? show((visible(target) ? target.id + ' · ' : '') + target.stage + ' / ' + target.status) : '',
        row(
          handle
            ? row(
                team(x)
                  ? link('分配', () =>
                      edit('分配接收人', [['receiver', '接收人', teams[x.org], true]], x, (v) => {
                        Object.assign(x, v);
                        save('分配推荐', d, x);
                      }),
                    )
                  : '',
                link('接受', () =>
                  modal(
                    '接受推荐',
                    () =>
                      info(c.name + ' · ' + x.summary) +
                      row(
                        btn('新建商机', () => compose(c, null, null, x)),
                        ...choices.map((a, i) => link('关联 ' + labels[i], () => accept(x, a))),
                      ),
                  ),
                ),
                change('退回', '已退回'),
                change('拒绝', '已拒绝'),
              )
            : '',
          by && x.state === '已退回' ? link('补充', () => refer(c, d, x)) : '',
          by && ['已退回', '待处理'].includes(x.state) ? change('取消', '已取消') : '',
        ),
      ];
    }),
  );
}
const heads = [
  '商机名称',
  '商机编号',
  '客户名称',
  '阶段',
  '状态',
  '预计成交日期',
  '风险',
  '负责人',
  '业务板块',
  '目的国',
  '服务',
  '业务量',
  '业务来源',
  '来源细分',
  '类型',
  '创建方式',
  '部门',
  '客户负责人',
  '最近跟进',
  '下次跟进',
  '创建时间',
  '更新时间',
];
const data = (c, d) => [
  d.name,
  d.id,
  c.name,
  d.stage,
  d.status,
  d.close,
  risk(c, d).join('、') || '正常',
  d.owner,
  d.line,
  join(reqs(d).map((x) => x.country)),
  join(reqs(d).map((x) => x.service)),
  vol(d),
  d.source,
  d.category,
  d.type,
  d.method,
  dept(d),
  own(c, d)?.rep,
  history(c, d)[0]?.time,
  pending(d)[0]?.due,
  d.created,
  d.updated,
];
function advanced(rows) {
  const a = [3, 6, 7, 8, 9, 10, 12, 13, 14, 15, 16].map((i) => [
    'f' + i,
    heads[i],
    [unique(rows.map((x) => String(x.values[i] || '').split('、')))],
  ]);
  edit(
    '筛选商机',
    [
      ['start', '创建日期从', 'date'],
      ['end', '创建日期至', 'date'],
      ['min', '预计成交从', 'date'],
      ['max', '预计成交至', 'date'],
      ...a,
    ],
    query,
    (v) => {
      if ((v.end && v.start > v.end) || (v.max && v.min > v.max)) return warn('开始日期不能晚于结束日期');
      query = v;
      page = 1;
      sheet.close();
      render();
    },
    '同项满足任一选项，不同项须同时满足。',
    '应用筛选',
  );
}
function board(rows) {
  return (
    '<div class="board">' +
    stages
      .map((s, i) => {
        const list = rows.filter((x) => x.d.stage === s);
        return (
          '<section data-stage="' +
          i +
          '">' +
          bar('<b>' + s + '</b>', tag(String(list.length), 'blue')) +
          list
            .map(
              ({ c, d }) =>
                '<div class="opcard" draggable="' +
                control(d) +
                '" data-id="' +
                esc(d.id) +
                '">' +
                bar(tag(d.line, 'blue'), small(d.owner)) +
                link(d.name, () => goto(c, d)) +
                small(c.name) +
                '<p>' +
                show(vol(d)) +
                '</p>' +
                bar(small(d.close || '成交日期待定'), risks(c, d)) +
                '</div>',
            )
            .join('') +
          '</section>'
        );
      })
      .join('') +
    '</div>'
  );
}
root.ondragstart = (e) => {
  const node = e.target.closest('[data-id]');
  if (node) e.dataTransfer.setData('text/plain', node.dataset.id);
};
root.ondragover = (e) => {
  if (e.target.closest('[data-stage]')) e.preventDefault();
};
root.ondrop = (e) => {
  e.preventDefault();
  const n = Number(e.target.closest('[data-stage]')?.dataset.stage),
    x = all().find((x) => x.d.id === e.dataTransfer.getData('text/plain'));
  if (!x || !control(x.d) || !live(x.d) || !stages[n]) return;
  const i = stages.indexOf(x.d.stage);
  if (i === n) return;
  if (n > i + 1) return toast('请按相邻阶段逐步推进');
  actionDialog(x.c, x.d, n < i ? '回退阶段' : '推进阶段', stages[n]);
};
function list(rows) {
  const views = [...(role < 3 ? ['我的商机'] : []), ...(mgr() ? ['团队商机'] : []), '全部商机', '协作商机'],
    isBoard = mode === '商机看板';
  if (!views.includes(tab)) tab = views[0];
  const baseRows = rows
    .filter(
      ({ d }) =>
        tab === '全部商机' ||
        (tab === '协作商机' ? scope(d).length : tab === '我的商机' ? d.owner === who() : team(d)),
    )
    .map(({ c, d }) => ({ c, d, values: data(c, d) }));
  const pool = baseRows.filter(
    ({ values: v }) =>
      (!search ||
        v[1].toLowerCase().startsWith(search) ||
        [v[0], v[2]].some((y) => y.toLowerCase().includes(search))) &&
      Object.entries(query).every(
        ([k, x]) =>
          !x.length ||
          (k.startsWith('f')
            ? x.some((y) => String(v[+k.slice(1)]).split('、').includes(y))
            : k === 'start'
              ? v[20] >= x
              : k === 'end'
                ? v[20] && v[20].slice(0, 10) <= x
                : k === 'min'
                  ? v[5] >= x
                  : v[5] && v[5] <= x),
      ),
  );
  const match = (s) => pool.filter(({ d }) => s === '全部' || d.status === s),
    arr = match(isBoard ? '进行中' : filter),
    last = Math.max(1, Math.ceil(arr.length / size));
  page = Math.min(last, page);
  const reset = () => {
    search = '';
    query = {};
    page = 1;
    render();
  };
  return (
    panel(
      '',
      tabs(views, tab, (t) => {
        tab = t;
        reset();
      }) +
        bar(
          row(
            '<input id="kw" type="search" maxlength="100" placeholder="商机编号、名称或客户名称" value="' +
              esc(search) +
              '">',
            primary(
              '查询',
              () => {
                search = $('kw').value.trim().toLowerCase();
                page = 1;
                render();
              },
              'find',
            ),
            btn(
              '筛选' + (Object.values(query).some((x) => x.length) ? ' · 已应用' : ''),
              () => advanced(baseRows),
              '',
              'filter',
            ),
            link('重置', reset),
          ),
          row(
            mgr()
              ? btn(
                  '导出',
                  () =>
                    arr.length > 50000
                      ? toast('请缩小筛选范围')
                      : !arr.length
                        ? toast('没有可导出的数据')
                        : file(
                            '商机列表',
                            heads,
                            arr.map((x) => x.values.map((y) => y || '—')),
                          ),
                  '',
                  'down',
                )
              : '',
            role < 3 && hasRole('商机') ? primary('新建商机', () => compose(), 'plus') : '',
          ),
        ),
    ) +
    (isBoard
      ? board(arr)
      : panel(
          '',
          tabs(
            states,
            filter,
            (t) => {
              filter = t;
              page = 1;
              render();
            },
            states.map((s) => match(s).length),
          ) +
            table(
              heads,
              arr
                .slice((page - 1) * size, page * size)
                .map(({ c, d, values: v }) =>
                  v.map((x, i) =>
                    i === 0
                      ? link(x, () => goto(c, d))
                      : i === 3
                        ? tag(x, 'blue')
                        : i === 4
                          ? status(x)
                          : i === 6
                            ? risks(c, d)
                            : show(x),
                  ),
                ),
              baseRows.length ? '未查询到符合条件的商机' : '暂无商机',
            ) +
            bar(
              small('共 ' + arr.length + ' 条'),
              row(
                select('size', ['20', '50', '100'], String(size), ''),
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
                page + ' / ' + last,
                btn(
                  '下一页',
                  () => {
                    page++;
                    render();
                  },
                  '',
                  '',
                  page === last,
                ),
              ),
            ),
        ))
  );
}
function render() {
  links.clear();
  serial = 0;
  const rows = all().filter(({ d }) => visible(d)),
    item = rows.find((x) => x.d.id === focusId);
  const reminders = rows
    .filter(({ d }) => !d.legacy && d.owner === who() && live(d))
    .flatMap(({ c, d }) => [
      ...pending(d)
        .filter((t) => t.due <= stamp())
        .map((t) => ({ c, d, id: t.id + t.due, title: '跟进到期', note: t.action, time: t.due })),
      ...(d.close && d.close < today()
        ? [{ c, d, id: d.id + d.close, title: '成交超期', note: '请更新预计成交日期', time: d.close }]
        : []),
    ]);
  const title = bar(
    row('<h1>商机管理</h1>', tag('P0 · 本地演示', 'blue')),
    row(
      role < 3
        ? btn('提醒 · ' + reminders.length, () =>
            modal(
              '我的到期提醒',
              () =>
                table(
                  ['提醒', '商机', '日期', '事项'],
                  reminders.map((t) => [
                    tag(t.title, 'red'),
                    link(t.d.name, () => goto(t.c, t.d)),
                    esc(t.time),
                    esc(t.note),
                  ]),
                  '暂无到期提醒',
                ),
              null,
              '',
              true,
            ),
          )
        : '',
      select(
        'role',
        roleNames.map((t, i) => t + ' · ' + names[i]),
        roleNames[role] + ' · ' + who(),
        '',
      ),
      link('演示设置', () =>
        edit(
          '演示设置',
          [['fault', '模拟异常', ['正常', '加载失败', '报价服务异常', '保存失败', '保存超时']]],
          { fault },
          (v) => {
            fault = v.fault;
            sheet.close();
            render();
          },
          '本地样例与客户、线索共享浏览器数据。权限及跨系统回执为原型演示。',
        ),
      ),
    ),
  );
  let html = '';
  if (role === 5)
    html = panel(
      '商机配置',
      kv({
        版本: cfg.logs.length + 1,
        订单匹配窗口: cfg.days + ' 天',
        已停用: join(cfg.disabled),
        方案附加条件: join(cfg.mandatory),
      }) +
        info(stages.join(' → ')) +
        table(
          ['生效时间', '操作人', '变更记录'],
          cfg.logs.map((x) => [x.time, x.by, show(x.text)]),
        ),
      primary('修改配置', () =>
        edit(
          '商机配置',
          [
            ['days', '订单归因窗口 · 天', 'number', true],
            ['disabled', '停用来源、类型或输单原因', [unique([...Object.keys(sources), ...types, ...losses])]],
            ['mandatory', '方案附加必填', [['目标价格', '目标时效 · 天', '预计业务启动日']]],
          ],
          cfg,
          (v) => {
            if (!/^\d+$/.test(v.days) || +v.days < 1 || +v.days > 365) return warn('窗口为1–365天');
            cfg.logs.unshift({ time: stamp(), by: who(), text: JSON.stringify(v) });
            Object.assign(cfg, v);
            save('配置发布成功');
          },
          '五个主阶段及四个状态固定。',
          '发布',
        ),
      ),
    );
  else if (role === 4)
    html = panel(
      '已授权需求摘要',
      table(
        ['业务类型', '需求摘要'],
        rows.flatMap(({ d }) => reqs(d).map((r) => [esc(r.kind), esc(r.summary)])),
      ),
    );
  else if (fault === '加载失败')
    html = panel(
      '加载失败，请重试',
      btn('重试', () => {
        fault = '';
        render();
      }),
    );
  else if (item?.d.legacy)
    html = panel(
      '历史商机待校验',
      kv({ 编号: item.d.id, 商机名称: item.d.name, 原阶段: item.d.stage, 状态: item.d.status }) +
        info('缺失核心资料，补录前不计入正式漏斗。'),
      row(
        btn('返回列表', () => {
          focusId = null;
          render();
        }),
        live(item.d) && control(item.d) ? primary('补录', () => compose(item.c, item.d)) : '',
      ),
    );
  else if (item) html = detail(item.c, item.d);
  else {
    const legacy = rows.filter((x) => x.d.legacy),
      nav = ['商机列表', '商机看板', '商机推荐', ...(legacy.length ? ['待校验'] : [])];
    if (!nav.includes(mode)) mode = nav[0];
    html =
      tabs(nav, mode, (t) => {
        mode = t;
        page = 1;
        render();
      }) +
      (mode === '商机推荐'
        ? panel(
            '',
            tabs(['我发出的', '待我处理的', ...(mgr() ? ['部门推荐'] : [])], queue, (t) => {
              queue = t;
              render();
            }) +
              refTable(
                db.opRefs.filter((x) =>
                  queue === '我发出的'
                    ? x.by === who()
                    : queue === '待我处理的'
                      ? x.state === '待处理' && (x.receiver === who() || team(x))
                      : team(x),
                ),
              ),
          )
        : mode === '待校验'
          ? panel(
              '历史商机待校验',
              info('核心资料缺失，不计入正式漏斗。') +
                table(
                  ['原编号', '名称', '客户', '原阶段', '操作'],
                  legacy.map(({ c, d }) => [
                    show(d.id),
                    show(d.name),
                    show(c.name),
                    show(d.stage),
                    control(d) && live(d) ? link('补录', () => compose(c, d)) : show(d.status),
                  ]),
                ),
            )
          : list(rows.filter((x) => !x.d.legacy)));
  }
  root.innerHTML = title + html;
  if ($('kw'))
    $('kw').onkeydown = (e) => {
      if (e.key === 'Enter') $('kw').nextElementSibling.click();
    };
}
root.onchange = (e) => {
  if (e.target.name === 'role') {
    role = e.target.selectedIndex;
    sessionStorage.setItem('op-role', role);
    focusId = null;
    tab = '我的商机';
    mode = '商机列表';
    query = {};
    search = '';
    queue = '我发出的';
    filter = '进行中';
    page = 1;
    render();
  }
  if (e.target.name === 'size') {
    size = +e.target.value;
    page = 1;
    render();
  }
};
focusId = params.get('id');
if (params.get('view') === 'quote') view = '询价报价';
render();
if (focusId && !all().some((x) => x.d.id === focusId && visible(x.d))) toast('无权查看或商机不存在');
if (params.has('lead')) {
  const c = db.rows.find((x) => x.id === params.get('customer')),
    l = db.leadCenter.rows.find((x) => x.id === params.get('lead')),
    action = params.get('action');
  if (!l || l.life !== '已转化') toast('请先完成线索转化');
  else if (!c || !sourceAllowed(c, l)) toast('关联对象不属于当前客户或无关联权限');
  else if (action === 'create') compose(c, null, null, null, null, l);
  else if (['link', 'history'].includes(action)) linkLead(c, l, action === 'history');
} else if (params.get('new') === '1' && role < 3) {
  const c = db.rows.find((c) => c.id === params.get('customer') && c.owners.some(allowed));
  if (c) compose(c);
  else toast('该客户暂无可承接的业务归属');
}
window.addEventListener('storage', (e) => {
  if (e.key === storageKey) toast('数据已更新，请刷新后操作');
});

setInterval(() => {
  if (!sheet.open && !root.contains(document.activeElement)) render();
}, 900000);
