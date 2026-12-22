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
} from './model.js';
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
let role = +(sessionStorage.getItem('crm-role-p0') || 0),
  who = role === 1 && sessionStorage.getItem('crm-sales') === '王芳' ? '王芳' : actors[role];
const can = (k) => db.config.grants[k]?.includes(String(role));
const entitled = (k, fn) => (can(k) ? fn() : '');
const nav = [
  '我的客户',
  '协作客户',
  '团队客户',
  '全部客户',
  '客户公海',
  '联系人管理',
  '客户跟进',
  '客户开户',
  '基础配置',
];
function menus() {
  return nav.filter(
    (_, i) =>
      [
        role < 3,
        role < 5,
        can('团队'),
        true,
        can('公海'),
        can('联系人'),
        role < 5,
        can('开户') || can('审批'),
        can('配置'),
      ][i],
  );
}
const scope = (o) =>
  db.config.scope.includes(o.line) &&
  (role !== 1 || teams[o.org].includes(who)) &&
  (role !== 0 || o.org === '华南区' || o.rep === who || (o.state === '公海中' && teams[o.org].includes(who)));
const access = (c, o) =>
  scope(o) &&
  ([0, 2, 6, 7].includes(role) ||
    o.rep === who ||
    c.collab === who ||
    ([3, 4].includes(role) && o.line === '天图' && active(o)) ||
    (role === 5 && (o.account || o.apps.length)));
const owns = (c) => c.owners.filter((o) => access(c, o));
const available = (c) => owns(c).length || (!c.owners.length && (c.by === who || c.group === who || can('团队')));
const pool = (c) => c.owners.filter((o) => scope(o) && o.state === '公海中');
const all = () => db.rows.filter(available);
const links = new Map(),
  modals = new Map();
let serial = 0,
  modalBuild = false,
  timer,
  submit,
  focusId,
  tab = menus()[0],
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
const prefs = () => get('crm-view-v1-' + role, {});
function preference(k, v) {
  localStorage.setItem('crm-view-v1-' + role, JSON.stringify({ ...prefs(), [k]: v }));
}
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
    (el.closest('.mc')?.querySelector('.mc-toggle') || el).focus();
    el.closest('.field')?.classList.add('bad');
  }
}
function log(c, what, obj, before, after, result = '成功') {
  const logs = c ? c.logs : db.logs;
  logs.unshift({ what, obj, before, after, by: who, time: stamp(), result });
}
function save(message = '已保存', after = () => {}, claim = false) {
  const current = get(storageKey, null);
  if (current && current.version !== db.version) {
    db = read();
    sheet.close();
    render();
    if (message === '退回公海结果已生成') {
      const blocked = db.rows.flatMap((c) =>
        c.deals
          .filter((d) => ['进行中', '已暂停'].includes(d.status) && !d.handed && dealAccess(d) && available(c))
          .map((d) => [esc(c.name), show(d.name), status(d.status)]),
      );
      return modal(
        '客户归属已变更，请刷新后重新操作',
        () => info('请重新核对最新待交接项') + table(['客户', '商机', '状态'], blocked),
      );
    }
    toast(claim ? '客户已被领取，请刷新后查看' : '数据已更新，请核对最新状态后重试');
    return;
  }
  try {
    db.version++;
    localStorage.setItem(storageKey, JSON.stringify(db));
  } catch {
    db = read();
    const t = fault === '保存超时' ? '提交结果待确认，请刷新查看' : '保存失败，请重试';
    fault = '';
    warn(t);
    return;
  }
  sheet.close();
  after();
  render();
  toast(message);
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
const dict = (k) => db.config.dict[k] || Object.keys(db.config.maps[k] || {});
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
function setTab(t) {
  tab = t;
  query = {};
  page = 1;
  sort = '';
  search = '';
  section = '';
  more = false;
  selected.clear();
  expanded.clear();
  focusId = null;
  render();
  scrollTo(0, 0);
}
function open(c, t = '客户档案', s = '') {
  sheet.close();
  view = t;
  sub = s;
  focusId = c.id;
  render();
  scrollTo(0, 0);
}
const label = (o) => o.line + ' · ' + o.org;
const ref = (c) => link(c.name, () => open(c));
const target = (c, k) => c.owners.find((o) => o.id === k);
const sourceTitle = (c, k) => (target(c, k) ? label(target(c, k)) : '集团');
const group = (c, k) => owns(c).some((o) => o.id === k) || (!k && available(c));
const dealAccess = (d) =>
  role === 2 ||
  (role === 0 && (d.org === '华南区' || !d.items)) ||
  (role < 3 && d.owner === who) ||
  d.helpers?.some((h) => h.person === who);
const records = (c, key) =>
  c[key].filter((r) => {
    if (!group(c, r.own)) return false;
    if (key === 'deals') return dealAccess(r);
    if (key === 'follows' && r.dealId) return c.deals.some((d) => d.id === r.dealId && dealAccess(d));
    if (key === 'follows' && !r.own) return can('集团跟进');
    return true;
  });
function scoped(c) {
  return {
    ...c,
    owners: owns(c),
    follows: records(c, 'follows'),
    quotes: records(c, 'quotes'),
    deals: records(c, 'deals'),
  };
}
const rolesControl = () =>
  row(
    btn('原型说明', guide, 'link'),
    `<select id="role" aria-label="切换演示角色">${opts(
      roles.map((v, i) => v + ' · ' + (i === role ? who : actors[i])),
      roles[role] + ' · ' + who,
    )}</select>`,
  );
function render() {
  links.clear();
  if (!menus().includes(tab)) {
    tab = menus()[0];
    query = {};
    selected.clear();
  }
  if (!can('毛利')) {
    delete query.g1;
    delete query.g2;
  }
  if (!can('营收')) {
    delete query.r1;
    delete query.r2;
  }
  if (!can('经营')) {
    for (const k of ['actualUnit', 'low', 'high', 'sf', 'st']) delete query[k];
  }
  const c = all().find((v) => v.id === focusId);
  if (!c) focusId = null;
  const top = bar(
    row(
      c
        ? btn(
            '返回列表',
            () => {
              focusId = null;
              render();
            },
            '',
            'back',
          )
        : '',
      '<h1>' + esc(c ? '客户详情' : '客户管理') + '</h1>',
    ),
    row(
      rolesControl(),
      !c && nav.indexOf(tab) < 4
        ? row(
            entitled('导入', () => btn('导入', importSheet, '', 'up')),
            entitled('导出', () => btn('导出', exportSheet, '', 'down')),
            entitled('新建', () => primary('新建客户', () => baseForm(), 'plus')),
          )
        : '',
    ),
  );
  const content = c
    ? detail(c)
    : tabs(
        menus(),
        tab,
        setTab,
        menus().map((t) => (nav.indexOf(t) < 5 ? list(t).length : null)),
      ) + (nav.indexOf(tab) < 5 ? listUI() : workbench());
  root.innerHTML = top + content;
  $('role').onchange = (e) => {
    role = e.target.selectedIndex;
    who = actors[role];
    sessionStorage.setItem('crm-sales', who);
    sessionStorage.setItem('crm-role-p0', role);
    fault = '';
    setTab(menus()[0]);
  };
  bindList();
}
function guide() {
  edit(
    'P0 原型说明与演示环境',
    [
      [
        'error',
        '模拟一次保存异常或切换数据源',
        ['保存失败', '保存超时', 'OMS', 'WMS', '财务中台', '查重异常', '关联数据异常'],
      ],
    ],
    { error: fault },
    (v) => {
      fault = v.error;
      sheet.close();
      render();
      toast(fault ? '已启用异常演示' : '已恢复正常');
    },
    '本机演示数据，按 PRD V1.0 第 2.3 节限定 P0。审批、消息、业务事件与外部单据均为模拟，不会对外发送。',
    '应用',
    () =>
      kv({
        '待确认 01–03': '样例字典和组织。名称仅提示，证件查重拦截。',
        '待确认 04–05': '按业务归属逐条处理。多选共用一个预计量，允许 0。',
        '待确认 06–08': '用样例事件演示成交。联系人姓名必填，每家一个主联系人。权限可切换。',
        '待确认 09–10': '集团一行，按归属展开；XLSX 逐行新增。跟进内容必填，站内提醒。',
        '待确认 11–12': '财务角色模拟审批。仅保留附件名；本机版本校验，不代表真实接口。',
        '待确认 13–14': '经营指标为示例，未做正式迁移。切换角色不会清空演示。',
      }),
  );
}

// A single group row, with ownership-specific actions and filters.
function list(t = tab) {
  return db.rows.filter((c) =>
    t === '客户公海'
      ? pool(c).length
      : available(c) &&
        (t === '我的客户'
          ? owns(c).some((o) => o.rep === who) || (!c.owners.length && c.by === who)
          : t === '协作客户'
            ? c.collab === who
            : t === '团队客户'
              ? owns(c).some((o) => active(o))
              : true),
  );
}
const visibleOwners = (c) => (!focusId && tab === '客户公海' ? pool(c) : owns(c));
const restricted = (c) => tab === '客户公海' && !available(c);
function columns() {
  const cols = {
    客户名称: (c) => c.name,
    集团客户ID: (c) => c.id,
    客户类型: (c) => c.type,
    客户等级: (c) => c.grade,
    标签: (c) => join(c.tags),
    业务线: (c) => join(c.owners.map((o) => o.line)),
    部门: (c) => join(c.owners.map((o) => o.dept)),
    销售代表: (c) => join(c.owners.map((o) => o.rep)),
    主要联系人: (c) => c.contacts.find((x) => x.primary === '是')?.name,
    主要目的国家: (c) => join(c.ship.map((x) => x.country)),
    意向运输产品: (c) => join(c.ship.flatMap((x) => x.product || [])),
    意向仓库: (c) => join(c.wh.map((x) => x.warehouse)),
    已合作业务: (c) => join(c.owners.filter((o) => o.first).map((o) => o.line)),
    生命周期: (c) => join(c.owners.map((o) => o.life)) || '潜在客户',
    活跃状态: (c) => join(c.owners.map((o) => o.activity)),
    客户风险: (c) => c.risk,
    ...(role < 4
      ? {
          商机摘要: (c) =>
            c.deals
              .filter((d) => !d.legacy && dealAccess(d))
              .map((d) => d.name + ' · ' + d.stage + ' / ' + d.status)
              .join('；'),
        }
      : {}),
    最近跟进时间: latest,
    下次跟进时间: (c) => first(plans(c)).next,
    最近出货时间: (c) =>
      c.owners
        .map((o) => o.oms?.time)
        .filter(Boolean)
        .sort()
        .at(-1),
    客户简称: (c) => c.short,
    所属行业: (c) => c.industry,
    来源: (c) => c.source,
    创建时间: (c) => c.created,
    集团负责人: (c) => c.group,
    业务客户编码: (c) => join(c.owners.map((o) => o.account?.code)),
    授权联系方式: (c) => c.contacts.find((x) => x.primary === '是')?.phone,
    运输方式: (c) => join(c.ship.map((x) => x.mode)),
    货物类型: (c) => join(c.ship.flatMap((x) => x.cargo || [])),
    预计业务量: (c) => [...c.ship, ...c.wh].map(volume).filter(Boolean).join(' / '),
    开户状态: (c) => join(c.owners.map(stateOf)),
    归属状态: (c) => join(c.owners.map((o) => o.state)),
    业务合作状态: (c) => join(c.owners.map((o) => o.coop)),
    跟进次数: (c) => c.follows.length,
    本月实际出货量: (c) =>
      c.owners
        .map((o) => volume(o.oms))
        .filter(Boolean)
        .join(' / '),
    仓储业务量: (c) =>
      c.owners
        .filter((o) => o.wms)
        .map((o) => o.wms.orders + ' 单')
        .join(' / '),
    营收: (c) =>
      c.owners
        .filter((o) => o.account?.metrics)
        .map((o) => o.account.metrics.month + ' ' + o.account.metrics.currency)
        .join(' / '),
    毛利: (c) =>
      c.owners
        .filter((o) => o.account?.metrics)
        .map((o) => o.account.metrics.profit + ' ' + o.account.metrics.currency)
        .join(' / '),
    应收余额: (c) =>
      c.owners
        .flatMap((o) => o.account?.finance || [])
        .map((x) => x.due + ' ' + x.currency)
        .join(' / '),
  };
  for (const [perm, names] of Object.entries({
    联系人: ['主要联系人'],
    联系方式: ['授权联系方式'],
    经营: ['最近出货时间', '本月实际出货量', '仓储业务量'],
    营收: ['营收'],
    毛利: ['毛利'],
    应收: ['应收余额'],
  }))
    if (!can(perm)) names.forEach((k) => delete cols[k]);
  if (tab === '客户公海')
    return Object.fromEntries(
      ['客户名称', '集团客户ID', '客户类型', '业务线', '部门', '归属状态', '来源'].map((k) => [k, cols[k]]),
    );
  return cols;
}
const displayed = () => {
  const cols = Object.keys(columns());
  return tab === '客户公海'
    ? cols
    : (prefs().cols || cols.slice(0, cols.indexOf('客户简称'))).filter((k) => cols.includes(k));
};
const listing = (c) => ({ ...scoped(c), owners: visibleOwners(c) });
function filterSchema() {
  return filterDefinitions().map(([key, label, kind, ...flags]) => [
    key,
    label,
    Array.isArray(kind) ? [kind] : kind,
    ...flags,
  ]);
}
function filterDefinitions() {
  const base = [
    ['text', '客户名称 / 集团客户ID', 'search', false, '输入客户名称或 ID'],
    ['type', '客户类型', dict('type')],
    ['line', '业务线', lines],
    ['rep', '销售代表', reps],
  ];
  const org = [
    ['org', '组织', orgs],
    ['dept', '部门', ['华东销售部', '华南销售部']],
    ['source', '客户来源', dict('source')],
  ];
  if (tab === '客户公海') return [...base.slice(0, 3), org[0], ...org.slice(1)];
  const range = (a, b, k, t = 'number') => [
    [a, k + '起', t],
    [b, k + '止', t],
  ];
  return [
    ...base,
    ['code', '业务客户编码'],
    ...org,
    ['industry', '所属行业', dict('industry')],
    ['grade', '客户等级', ['S级', 'A级', 'B级', 'C级', '未评级']],
    ['tag', '客户标签', unique(all().map((c) => c.tags))],
    ['life', '生命周期', ['潜在客户', '已成交客户', '流失客户']],
    ['open', '开户状态', ['未开户', '审批中', '已开户', '已驳回', '审批通过 · 创建失败']],
    ['state', '归属状态', ['待分配', '已分配', '公海中']],
    ['activity', '活跃状态', ['未开展业务', '活跃', '沉睡']],
    ['#', '跨境物流画像'],
    ['country', '目的国家', dict('country')],
    ['mode', '运输方式', dict('mode')],
    ['product', '意向运输产品', dict('product')],
    ['cargo', '货物类型', dict('cargo')],
    ['unit', '预计月出货量单位', dict('unit')],
    ...range('min', 'max', '预计月出货量'),
    ...(can('经营')
      ? [['actualUnit', '实际月出货量单位', ['CBM', 'KG', '柜', '票']], ...range('low', 'high', '实际月出货量')]
      : []),
    ['#', '海外仓画像'],
    ['whCountry', '意向国家', dict('country')],
    ['warehouse', '意向仓库', dict('warehouse')],
    ['business', '仓储业务类型', dict('business')],
    ['extra', '增值服务需求', dict('extra')],
    ['#', '合作与跟进'],
    ['worked', '已合作业务', lines],
    ['potential', '待开发业务', lines],
    ...range('lf', 'lt', '最近跟进', 'date'),
    ...range('nf', 'nt', '下次跟进', 'date'),
    ...(can('经营') ? range('sf', 'st', '最近出货', 'date') : []),
    ...(can('营收') ? range('r1', 'r2', '本月营收 (CNY) ') : []),
    ...(can('毛利') ? range('g1', 'g2', '本月毛利 (CNY) ') : []),
  ];
}
function results() {
  const q = query,
    cols = columns();
  const rows = list().filter((original) => {
    const c = listing(original);
    if (q.text && ![c.name, c.id, c.short].some((x) => norm(x).includes(norm(q.text)))) return false;
    if (
      ['type', 'grade', 'source', 'industry'].some((k) => q[k] && ![q[k]].flat().includes(c[k])) ||
      (q.tag && ![q.tag].flat().some((x) => c.tags.includes(x)))
    )
      return false;
    if (
      [
        'org',
        'dept',
        'rep',
        'line',
        'code',
        'life',
        'open',
        'activity',
        'state',
        'actualUnit',
        'r1',
        'r2',
        'g1',
        'g2',
      ].some((k) => q[k]) &&
      !c.owners.some((o) => matchOwner(o, q))
    )
      return false;
    if (
      (q.worked && !c.owners.some((o) => o.first && [q.worked].flat().includes(o.line))) ||
      (q.potential && !c.owners.some((o) => !o.first && [q.potential].flat().includes(o.line)))
    )
      return false;
    for (const [k, a, b] of [
      ['最近跟进时间', 'lf', 'lt'],
      ['下次跟进时间', 'nf', 'nt'],
      ['最近出货时间', 'sf', 'st'],
    ]) {
      const t = cols[k]?.(c)?.slice(0, 10);
      if ((q[a] && (!t || t < q[a])) || (q[b] && (!t || t > q[b]))) return false;
    }
    return profileMatch(c, q);
  });
  if (cols[sort])
    rows.sort(
      (a, b) =>
        dir *
        String(cols[sort](listing(a)) ?? '').localeCompare(String(cols[sort](listing(b)) ?? ''), 'zh-CN', {
          numeric: true,
        }),
    );
  return rows;
}
function configure() {
  const names = Object.keys(columns()),
    order = displayed();
  const draw = () =>
    modal(
      '显示列与排列顺序',
      () =>
        info('客户名称固定显示。使用上移、下移调整列顺序，设置仅对当前演示角色生效。') +
        '<div id="columns">' +
        [...order, ...names.filter((n) => !order.includes(n))]
          .map((k, i) =>
            bar(
              `<label><input type="checkbox" value="${k}" ${order.includes(k) ? 'checked' : ''} ${i === 0 ? 'disabled' : ''}> ${k}</label>`,
              i
                ? row(
                    btn(
                      '上移',
                      (e, b) => {
                        const p = b.closest('.bar');
                        if (p.previousElementSibling?.previousElementSibling) p.previousElementSibling.before(p);
                      },
                      'link',
                    ),
                    btn(
                      '下移',
                      (e, b) => {
                        const p = b.closest('.bar');
                        if (p.nextElementSibling) p.nextElementSibling.after(p);
                      },
                      'link',
                    ),
                  )
                : '',
            ),
          )
          .join('') +
        '</div>' +
        link('恢复默认列', () => {
          preference('cols', null);
          sheet.close();
          render();
        }),
      () => {
        preference(
          'cols',
          [...sheet.querySelectorAll('input:checked')].map((n) => n.value),
        );
        sheet.close();
        render();
      },
    );
  draw();
}
function listUI() {
  const rows = results(),
    cols = columns(),
    names = displayed(),
    schema = filterSchema(),
    schemes = prefs()['filters' + tab] || {};
  const pages = Math.max(1, Math.ceil(rows.length / size));
  page = Math.min(page, pages);
  const slice = rows.slice((page - 1) * size, page * size);
  const filter = `<form id="filter" class="box"><div class="filters">${fields(schema.slice(0, 4), query, true)}${row(
    '<button class="b primary">' + icon('find') + '查询</button>',
    btn('重置', () => setTab(tab)),
    btn(
      more ? '收起筛选' : '更多筛选',
      () => {
        $('advanced').hidden = more;
        more = !more;
        $('advancedToggle').textContent = more ? '收起筛选' : '更多筛选';
      },
      'link',
    ).replace('type="button"', 'id="advancedToggle" type="button"'),
  )}</div><div id="advanced" ${more ? '' : 'hidden'}><div class="grid four">${fields(schema.slice(4), query, true)}</div>${row(
    '<button class="b primary">应用筛选</button>',
    btn('保存为常用方案', () => {
      const q = readQuery();
      if (q)
        edit('保存常用筛选方案', [['name', '方案名称', 'text', true]], {}, (v) => {
          preference('filters' + tab, { ...schemes, [v.name]: q });
          sheet.close();
          query = q;
          page = 1;
          render();
        });
    }),
  )}</div>${row(
    ...Object.keys(schemes).map((n) =>
      link(n, () => {
        query = { ...schemes[n] };
        page = 1;
        selected.clear();
        render();
      }),
    ),
    ...schema
      .filter(([k]) => query[k])
      .map(([k, l]) =>
        btn(
          l +
            ' · ' +
            (Array.isArray(query[k])
              ? query[k].length > 2
                ? '已选 ' + query[k].length + ' 项'
                : query[k].join('、')
              : query[k]) +
            ' ×',
          () => {
            delete query[k];
            if (k === 'actualUnit') {
              delete query.low;
              delete query.high;
            }
            if (k === 'unit') {
              delete query.min;
              delete query.max;
            }
            page = 1;
            selected.clear();
            render();
          },
          'link',
        ),
      ),
  )}</form>`;
  const batch = selected.size
    ? row(
        small('已选 ' + selected.size + ' 个客户'),
        ...['分配', '转移', '退回公海']
          .filter((k) => can(k === '退回公海' ? '公海' : '分配') && (tab !== '客户公海' || k === '分配'))
          .map((k) =>
            btn('批量' + k, () =>
              move(
                rows.filter((c) => selected.has(c.id)),
                k,
              ),
            ),
          ),
      )
    : '';
  const tools = bar(
    row('<strong>客户列表</strong>', tag(rows.length + ' 家', 'blue'), batch),
    row(
      entitled('新建', () => btn('客户查重', checkName, 'link', 'find')),
      tab !== '客户公海' ? btn('显示列', configure, '', 'col') : '',
    ),
  );
  const body = slice
    .map((c) => {
      const item = listing(c),
        isOpen = expanded.has(c.id),
        hide = restricted(c);
      return `<tr class="record ${isOpen ? 'expanded' : ''}"><td><input aria-label="选择 ${esc(c.name)}" type="checkbox" data-id="${c.id}" ${selected.has(c.id) ? 'checked' : ''}></td>${names
        .map((k) => {
          const v =
            (fault === 'OMS' && ['本月实际出货量', '最近出货时间'].includes(k)) ||
            (fault === 'WMS' && k === '仓储业务量') ||
            (fault === '财务中台' && ['毛利', '营收', '应收余额'].includes(k))
              ? '数据加载失败'
              : cols[k](item);
          if (k === '客户名称')
            return (
              '<td class="name">' +
              row(
                btn(
                  isOpen ? '⌄' : '›',
                  () => {
                    isOpen ? expanded.delete(c.id) : expanded.add(c.id);
                    render();
                  },
                  'arrow',
                ),
                hide ? show(c.name) : ref(c),
              ) +
              '</td>'
            );
          const value = ['生命周期', '活跃状态', '归属状态', '开户状态'].includes(k)
            ? status(v)
            : k === '客户等级'
              ? tag(v, v === 'A级' ? 'amber' : 'blue')
              : k === '业务线'
                ? row(
                    ...unique(item.owners.map((o) => o.line)).map((x) =>
                      tag(x, x === '海外仓' ? 'violet' : x === '安速' ? 'blue' : 'green'),
                    ),
                  )
                : show(v);
          return `<td title="${esc(v)}">${value}</td>`;
        })
        .join('')}<td class="actions">${row(
        tab === '客户公海'
          ? link('领取', () => move([c], '领取'))
          : can('跟进')
            ? link('新增跟进', () => follow(c))
            : link('查看详情', () => open(c)),
        btn('更多 ⌄', () => actions(c), 'link'),
      )}</td></tr>${isOpen ? '<tr><td class="expand" colspan="' + (names.length + 2) + '">' + ownershipTable(c, item.owners, true) + '</td></tr>' : ''}`;
    })
    .join('');
  return (
    filter +
    `<section class="box list">${tools}<div class="scroll data" id="data"><table><thead><tr><th><input type="checkbox" id="selectPage" aria-label="全选本页" ${slice.length && slice.every((c) => selected.has(c.id)) ? 'checked' : ''}></th>${names
      .map(
        (k) =>
          `<th><button ${action(() => {
            dir = sort === k ? -dir : 1;
            sort = k;
            page = 1;
            render();
          })}>${k}<span>${sort === k ? (dir === 1 ? '↑' : '↓') : '↕'}</span></button></th>`,
      )
      .join(
        '',
      )}<th>操作</th></tr></thead><tbody>${body}</tbody></table></div>${!rows.length ? no(Object.values(query).some(Boolean) ? '暂无符合条件的客户' : '暂无客户') : ''}${bar(
      small('共 ' + rows.length + ' 条 · 每个集团客户仅计一次'),
      row(
        select('size', ['10', '20', '50'], String(size), ''),
        small('条 / 页'),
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
        page + ' / ' + pages,
        btn(
          '下一页',
          () => {
            page++;
            render();
          },
          '',
          '',
          page === pages,
        ),
      ),
    )}</section>`
  );
}
function readQuery() {
  const v = values($('filter'), filterSchema());
  if (!v) return;
  for (const [k, x] of Object.entries(v)) if (Array.isArray(x) && !x.length) delete v[k];
  if (((v.min || v.max) && !v.unit) || ((v.low || v.high) && !v.actualUnit))
    return void toast('请选择对应业务量单位');
  for (const [a, b] of [
    ['min', 'max'],
    ['low', 'high'],
    ['r1', 'r2'],
    ['g1', 'g2'],
    ['lf', 'lt'],
    ['nf', 'nt'],
    ['sf', 'st'],
  ])
    if (v[a] && v[b] && (/f$/.test(a) ? v[a] > v[b] : +v[a] > +v[b]))
      return void toast('区间起始值不能大于结束值');
  return v;
}
function bindList() {
  if ($('lookup'))
    $('lookup').onkeydown = (e) => {
      if (e.key === 'Enter') {
        search = e.target.value;
        render();
      }
    };
  if (!$('filter')) return;
  $('filter').onsubmit = (e) => {
    e.preventDefault();
    const q = readQuery();
    if (q) {
      query = q;
      page = 1;
      selected.clear();
      more = false;
      render();
    }
  };
  root.querySelector('[name=size]').onchange = (e) => {
    size = +e.target.value;
    page = 1;
    selected.clear();
    render();
  };
  const checks = root.querySelectorAll('[data-id]');
  function update(arr, checked) {
    const t = $('data').scrollTop;
    arr.forEach((el) => (checked ? selected.add(el.dataset.id) : selected.delete(el.dataset.id)));
    render();
    $('data').scrollTop = t;
  }
  checks.forEach((el) => (el.onchange = () => update([el], el.checked)));
  $('selectPage').onchange = (e) => update(checks, e.target.checked);
  $('selectPage').indeterminate = [...checks].some((el) => el.checked) && !$('selectPage').checked;
}

const baseSchema = () => [
  ['id', '集团客户ID', 'read'],
  ['name', '客户名称', 'text', true],
  ['short', '客户简称'],
  ['type', '客户类型', dict('type'), true],
  ['industry', '所属行业', dict('industry')],
  ['region', '客户所在地区', dict('region')],
  ['source', '客户来源', dict('source')],
  ['sourceNote', '来源说明'],
  ['remark', '客户备注', 'area'],
];
const duplicates = (v, id) =>
  db.rows.filter(
    (c) =>
      c.id !== id &&
      [c.name, ...(db.config.alias ? [c.short] : [])].some(
        (x) => norm(x) && [norm(v.name), norm(v.short)].includes(norm(x)),
      ),
  );
function create(v) {
  const c = Object.assign(empty(uid('GC'), who), v);
  c.owners.push(ownership(db.config.scope[0], orgs[0], who));
  db.rows.unshift(c);
  log(c, '新建客户', c.id, '', c.name + ' · ' + c.type);
  return c;
}
function duplicatePanel(hits) {
  const allowed = hits.filter(available);
  $('dupes').innerHTML =
    info('存在疑似重复客户，请核对。确认同一身份后请使用已有档案。') +
    allowed
      .map((c) =>
        bar(
          show(c.name) + ' · ' + show(c.id),
          link('关联已有客户', () => {
            sheet.close();
            open(c);
          }),
        ),
      )
      .join('') +
    (allowed.length < hits.length
      ? bar(
          '其他部门存在疑似重复客户',
          link('申请授权', () => {
            log(null, '申请客户访问权限', uid('SQ'), '', db.config.path, '待审核');
            save('已提交至' + db.config.path + '（演示）');
          }),
        )
      : '');
}
const linkedVisible = (c) => sourceRows(db, c).filter((l) => canReadLead(l, role, who));
function jumpLead(l) {
  sessionStorage.leadV1Role = role === 2 ? '3' : role === 0 ? '0' : who === '王芳' ? '2' : '1';
  window.top.location.href = '../?tab=leads&id=' + encodeURIComponent(l.id);
}
const leadHits = (v, c) =>
  (db.leadCenter?.rows || []).filter(
    (l) =>
      l.life !== '已转化' &&
      l.id !== c?.invalidRef?.id &&
      ([l.name, l.short].some((n) => norm(n) && [norm(v.name), norm(v.short)].includes(norm(n))) ||
        (v.number && norm(l.reg) === norm(v.number) && l.register === v.country) ||
        l.contacts.some((p) => identityContacts(p).some((id) => identityContacts(v).includes(id)))),
  );
function reviewSubject(v, c, existing = [], inspect = false) {
  if (fault === '查重异常') return '查重服务暂不可用，请重试';
  const leads = leadHits(v, c),
    box = $('dupes') || $('identityReview');
  if (!leads.length && !existing.length) {
    if (box) box.innerHTML = '';
    return '';
  }
  if (existing.some((x) => !available(x)) || leads.some((l) => !canReadLead(l, role, who))) {
    if (box) box.innerHTML = '';
    return '该客户资源已存在，请联系管理员处理';
  }
  const hard = leads.some((l) => v.number && norm(l.reg) === norm(v.number) && l.register === v.country);
  const allInvalid = !existing.length && leads.length === 1 && leads[0].life === '已无效';
  const message = existing.length
    ? '该客户已存在，请查看客户'
    : allInvalid
      ? '已有无效线索，请核实主体'
      : '该客户存在待转化线索，请先处理已有线索';
  if (!box) return message;
  const token = JSON.stringify([v, ...existing.map((x) => x.id), ...leads.map((x) => x.id)]);
  if (box.dataset.token !== token || !box.innerHTML) {
    box.dataset.token = token;
    modalBuild = true;
    box.innerHTML =
      info((hard ? '证件匹配' : '疑似匹配') + ' · ' + message) +
      row(
        ...leads.map((l) => link(l.name + ' · ' + l.life, () => jumpLead(l))),
        ...existing.map((x) =>
          link(x.name, () => {
            sheet.close();
            open(x);
          }),
        ),
      ) +
      (!inspect && can('主体核实') && !hard
        ? '<div class="grid">' +
          fields([
            [
              'choice',
              '主体核实',
              ['同一主体', '不同主体', ...(allInvalid && !c ? ['核实同一主体，直接建档'] : [])],
              true,
            ],
            ['basis', '核实依据（1–200 字）', 'text', true],
          ]) +
          '</div>'
        : '');
    modalBuild = false;
  }
  if (inspect) return '';
  if (hard || !can('主体核实')) return message;
  const choice = box.querySelector('select')?.value,
    basis = box.querySelector('input')?.value.trim();
  if (!choice || !basis || basis.length > 200) return '疑似匹配，请核实并填写 1–200 字依据';
  if (choice === '同一主体') return message;
  if (choice !== '不同主体' && !(allInvalid && !c)) return message;
  return {
    id: leads[0]?.id,
    choice,
    basis,
    by: who,
    time: stamp(),
    targets: [...existing, ...leads].map((x) => x.id),
  };
}
function sourcePanel(c) {
  if (fault === '关联数据异常') return retryPanel();
  const rows = linkedVisible(c);
  const history = rows
    .flatMap((l) => l.history.map((f) => ({ ...f, no: l.no })))
    .sort((a, b) => String(b.time).localeCompare(a.time));
  const canHistory = db.leadCenter.permissions.跟进记录.includes(
    role === 2 ? 3 : role === 0 ? 0 : who === '王芳' ? 2 : 1,
  );
  return (
    panel(
      '来源线索',
      table(
        ['来源编号', '首次来源', '获客时间', '转化时间', '转化人', '原业务归属', '操作'],
        rows.map((l) => [
          show(l.no),
          show(l.source),
          show(l.acquired || l.created),
          show(l.converted),
          show(l.convertedBy),
          show([l.conversion?.line || l.line, l.conversion?.owner || l.owner].join(' / ')),
          link('查看线索', () => jumpLead(l)),
        ]),
        sourceRows(db, c).length ? '无权限查看相关记录' : '暂无线索来源',
      ),
    ) +
    rows
      .map((l) =>
        panel(
          '来源参考 · ' + l.no,
          kv({
            原始名称: l.name,
            客户类型: l.type,
            意向业务: join(l.biz || []),
            意向服务: join(l.service || []),
            意向国家: join(l.dest || []),
            运输方式: join(l.mode || []),
            常态货量: l.volumes
              .map((x) => x.min + (x.max ? '–' + x.max : '') + ' ' + x.unit + '/' + x.period)
              .join('；'),
            物流痛点: join(l.pain || []),
            注册国家候选: l.register,
            注册编号候选: can('编辑') ? l.reg : '',
            保留候选: Object.entries(l.conversion?.fieldDecisions || {})
              .filter((x) => x[1] === 'CANDIDATE')
              .map(([k]) => l[k])
              .join('、'),
          }),
        ),
      )
      .join('') +
    (canHistory && history.length
      ? panel(
          '线索历史',
          info('转化前最后联系时间　' + history[0].time + '　·　仅引用原记录，不计入客户跟进') +
            table(
              ['线索编号', '原跟进编号', '时间', '跟进人', '内容'],
              history.map((x) => [show(x.no), show(x.id), show(x.time), show(x.who), show(x.content)]),
            ),
        )
      : '')
  );
}
function retryPanel() {
  return panel(
    '关联数据获取失败，请重试',
    btn('重试', () => {
      fault = '';
      render();
    }),
  );
}

function checkName() {
  edit(
    '集团客户查重',
    [['name', '客户名称', 'text', true]],
    {},
    (v) => {
      const err = reviewSubject(v, null, duplicates(v), true);
      if (err) return warn(err);
      if (!$('dupes').innerHTML) $('dupes').innerHTML = info('未发现同名客户或线索');
    },
    '集团范围内核对身份。名称相同不自动合并。',
    '查重',
    () => '<div id="dupes"></div>',
  );
}
function baseForm(c) {
  if (c && (!available(c) || !can('编辑'))) return toast('无客户主档编辑权限');
  const schema = baseSchema();
  if (c) {
    schema.find((x) => x[0] === 'source')[2] = 'read';
    schema.find((x) => x[0] === 'sourceNote')[2] = 'read';
  }
  if (c)
    for (const [k, , options] of schema) {
      if (Array.isArray(options) && c[k] && !options.includes(c[k]))
        schema.find((field) => field[0] === k)[2] = [...options, c[k]];
    }
  edit(
    c ? '编辑基础资料' : '新建客户',
    schema,
    c || { id: '保存后自动生成' },
    (v) => {
      const decision =
        !c || v.name !== c.name || v.short !== (c.short || '') ? reviewSubject(v, c, duplicates(v, c?.id)) : '';
      if (typeof decision === 'string' && decision) return warn(decision);
      if (c) {
        if (decision) log(c, '主体核实', c.id, '', JSON.stringify(decision));
        const changed = schema
          .slice(1)
          .filter((x) => x[2] !== 'read')
          .filter(([k]) => (c[k] || '') !== v[k]);
        if (!changed.length) return sheet.close();
        const summary = (x) =>
          changed
            .map(([k, l]) => l + '：' + (x[k] ? (['sourceNote', 'remark'].includes(k) ? '已填写' : x[k]) : '—'))
            .join('，');
        log(c, '编辑基础资料', c.id, summary(c), summary(v));
        Object.assign(c, v, { editor: who, updated: stamp() });
        save('基础资料已更新');
      } else {
        const n = create(v);
        if (decision) {
          if (decision.choice.includes('直接建档')) n.invalidRef = decision;
          log(n, '主体核实', n.id, '', JSON.stringify(decision));
        }
        save('已创建 ' + n.id, () => {
          focusId = n.id;
          view = '客户档案';
          sub = '';
          query = {};
          page = 1;
        });
      }
    },
    c
      ? '变更同步至已授权业务线，不修改销售归属、账户或结算。'
      : '仅客户名称、客户类型必填。保存后可继续完善画像、联系人或直接跟进。',
    '保存',
    () => '<div id="dupes"></div>',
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
  a.href = URL.createObjectURL(new Blob([await book.xlsx.writeBuffer()]));
  a.download = title + '.xlsx';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 3000);
}
function exportSheet() {
  const keys = displayed(),
    rows = results().map(listing),
    cols = columns();
  if (!rows.length) return toast('暂无可导出的客户');
  modal(
    '导出客户',
    () =>
      info('当前筛选结果共 ' + rows.length + ' 家。仅导出当前显示的授权字段。') +
      row(...keys.map((n) => tag(n, 'blue'))),
    async () => {
      if (!can('导出') || get(storageKey, null)?.version !== db.version)
        return warn('授权或数据已更新，请刷新后重新导出');
      await file(
        '客户列表',
        keys,
        rows.map((c) => keys.map((k) => cols[k](c) ?? '')),
      );
      sheet.close();
      toast('已导出 ' + rows.length + ' 家客户');
    },
    '确认导出',
  );
}
function importSheet() {
  const schema = baseSchema(),
    headers = schema.map((x) => x[1]);
  let pending = [],
    failed = [],
    loading = false;
  modal(
    '批量导入客户',
    () =>
      info('使用 .xlsx 模板逐行新增。集团客户ID 留空，客户名称与客户类型必填。重复或不合规的行不会写入。') +
      row(
        btn('下载导入模板', () => file('客户导入模板', headers, []), '', 'down'),
        '<input aria-label="选择文件" type="file" accept=".xlsx" id="upload">',
      ) +
      schema
        .filter((x) => Array.isArray(x[2]))
        .map((x) => small(x[1] + '　' + x[2].join(' / ')))
        .join('') +
      '<div id="preview"></div>',
    () => {
      if (!can('导入')) return warn('无权执行该操作');
      if (loading) return warn('文件校验中，请稍候');
      if (!pending.length) return warn('请先选择含有有效数据的模板');
      pending.forEach(create);
      save('导入成功 ' + pending.length + ' 行，跳过 ' + failed.length + ' 行', () => {
        query = {};
        page = 1;
      });
    },
    '导入有效行',
    true,
  );
  $('upload').onchange = async (e) => {
    const f = e.target.files[0];
    loading = false;
    pending = [];
    failed = [];
    $('preview').textContent = '';
    $('error').textContent = '';
    if (!f || !/[.]xlsx$/i.test(f.name)) return warn('请选择 .xlsx 文件');
    try {
      loading = true;
      const book = await excel();
      await book.xlsx.load(await f.arrayBuffer());
      if (!e.target.isConnected || e.target.files[0] !== f) return;
      const s = book.worksheets[0];
      if (!s || s.columnCount !== 9 || headers.some((h, i) => s.getRow(1).getCell(i + 1).text !== h))
        return warn('文件表头与导入模板不匹配');
      const names = new Set();
      s.eachRow((r, n) => {
        if (n === 1) return;
        const v = Object.fromEntries(schema.map(([k], i) => [k, r.getCell(i + 1).text.trim()]));
        const bad = schema.find(
          ([k, l, kind, required]) => (required && !v[k]) || (Array.isArray(kind) && v[k] && !kind.includes(v[k])),
        );
        if (v.id) failed.push([n, '集团客户ID', '新增时请留空']);
        else if (fault === '查重异常' || leadHits(v).length || duplicates(v).some((x) => !available(x)))
          failed.push([
            n,
            '客户名称',
            fault === '查重异常'
              ? '查重服务暂不可用，请重试'
              : leadHits(v).some((x) => !canReadLead(x, role, who)) || duplicates(v).some((x) => !available(x))
                ? '该客户资源已存在，请联系管理员处理'
                : '存在疑似线索，请先人工核实',
          ]);
        else if (bad) failed.push([n, bad[1], v[bad[0]] ? '不在可选字典内' : '必填项为空']);
        else if (
          duplicates(v).length ||
          names.has(norm(v.name)) ||
          (db.config.alias && v.short && names.has(norm(v.short)))
        )
          failed.push([n, '客户名称', '存在疑似重复客户，请核对']);
        else {
          names.add(norm(v.name));
          if (db.config.alias && v.short) names.add(norm(v.short));
          delete v.id;
          pending.push(v);
        }
      });
      $('preview').innerHTML =
        head('有效 ' + pending.length + ' 行 · 失败 ' + failed.length + ' 行') +
        (failed.length ? table(['行号', '字段', '失败原因'], failed) : '');
    } catch {
      pending = [];
      warn('无法读取文件，请使用下载的模板');
    } finally {
      loading = false;
    }
  };
}
function actions(c) {
  modal(
    c.name,
    () =>
      '<div class="menu">' +
      (restricted(c)
        ? ''
        : link('查看详情', () => open(c)) +
          entitled('编辑', () => link('编辑基础资料', () => baseForm(c))) +
          quick(c)) +
      ['领取', '分配', '转移', '退回公海']
        .filter((k) => eligible(c, k).length)
        .map((k) => link(k, () => move([c], k)))
        .join('') +
      '</div>',
  );
}
function quick(c) {
  return (
    entitled('跟进', () => btn('新增跟进', () => follow(c), 'primary', 'plus')) +
    entitled('商机', () => btn('创建商机', () => opportunity(c))) +
    entitled('询价', () => btn('发起询价', () => opportunity(c, true))) +
    entitled('开户', () => btn('发起开户', () => apply(c)))
  );
}
function eligible(c, k) {
  if (!can(['分配', '转移'].includes(k) ? '分配' : '公海')) return [];
  return visibleOwners(c).filter((o) =>
    k === '领取' ? o.state === '公海中' : k === '分配' ? !active(o) : active(o) && (can('分配') || o.rep === who),
  );
}
function ownershipTable(c, os, compact = false) {
  return table(
    [
      '业务线 / 组织',
      '部门',
      '销售代表',
      '归属状态',
      ...(compact ? [] : ['归属时间', '生命周期', '活跃状态', '合作状态', '业务客户编码', '开户状态', '账户状态']),
      '操作',
    ],
    os.map((o) => [
      show(label(o)),
      show(o.dept),
      show(o.rep),
      status(o.state),
      ...(compact
        ? []
        : [
            show(o.since),
            status(o.life),
            status(o.activity),
            status(o.coop),
            show(o.account?.code),
            status(stateOf(o)),
            status(o.account?.state || '未开通'),
          ]),
      row(
        !compact && active(o) && can('分配')
          ? link('交接核验', () =>
              edit(
                '业务交接核验',
                [
                  ['check', '业务交接结果', ['已核验完成', '尚未完成'], true],
                  ['reason', '核验依据', 'area', true],
                ],
                {},
                (v) => {
                  o.handoverChecked = v.check === '已核验完成';
                  o.handover = !o.handoverChecked;
                  log(c, '交接核验', o.id, '', v.check + ' · ' + v.reason);
                  save('已记录核验结果');
                },
                '仅记录当前归属的业务交接检查，不解除商机及保护期限制。',
                '确认',
                () => previewHandoff(c, o),
              ),
            )
          : '',
        ...['领取', '分配', '转移', '退回公海']
          .filter((k) => eligible(c, k).includes(o))
          .map((k) => link(k, () => move([c], k, o))),
      ),
    ]),
    '暂无业务归属',
  );
}
function previewHandoff(c, o) {
  const ds = c.deals.filter((d) => d.own === o.id && ['进行中', '已暂停'].includes(d.status));
  const plans = c.follows.filter((f) => f.own === o.id && !f.dealId && f.next && !f.done);
  return (
    small(
      '普通计划 ' +
        plans.length +
        ' 条 · ' +
        (o.handoverChecked ? '交接已核验' : '交接未核验') +
        ' · ' +
        (db.config.poolRules?.includes(o.line) ? '公海规则已启用' : '公海规则未配置'),
    ) +
    table(
      ['待交接对象', '负责人', '状态', '计划 / 到期时间'],
      [
        ...ds.map((d) =>
          dealAccess(d)
            ? [
                show(d.name),
                show(d.owner),
                status(d.status),
                show(
                  (d.tasks || [])
                    .filter((t) => !t.state)
                    .map((t) => t.action + ' ' + t.due)
                    .join('；') || (d.handed ? '已独立承接' : '未交接'),
                ),
              ]
            : ['无权限查看相关记录', '—', '—', '—'],
        ),
        ...plans.map((f) => [show(f.action), show(f.assignee || f.by), '客户计划', show(f.next)]),
      ],
      '暂无未关闭商机或普通计划',
    )
  );
}
function move(cs, k, specific) {
  const options = cs.flatMap((c) =>
    eligible(c, k)
      .filter((o) => !specific || specific === o)
      .map((o) => ({ c, o })),
  );
  const need = ['分配', '转移'].includes(k);
  if (!options.length) return toast('没有可' + k + '的业务归属');
  const handoffs =
    k === '转移'
      ? options.flatMap(({ c, o }) =>
          c.deals
            .filter((d) => d.own === o.id && dealAccess(d) && ['已暂停', '进行中'].includes(d.status))
            .map((d) => [
              'op' + d.id,
              d.name +
                ' · ' +
                (d.owner || o.rep) +
                ' · ' +
                d.status +
                ' · 待办 ' +
                (d.tasks || []).filter((t) => !t.state).length,
              ['保留负责人并授权必要客户访问', '随客户转移', '先处理，暂不转移'],
            ]),
        )
      : [];
  const schema = [
    ...(need ? [['rep', '目标销售代表', reps, true]] : []),
    ...handoffs,
    ['reason', '变更原因', 'area', !!handoffs.length],
  ];
  edit(
    (cs.length > 1 ? '批量' : '') + k,
    schema,
    {},
    (v, f) => {
      const ids = new FormData(f).getAll('target'),
        to = k === '领取' ? who : v.rep || '',
        results = cs
          .filter((c) => !options.some((x) => x.c === c && ids.includes(x.o.id)))
          .map((c) => [esc(c.name), '—', '未选择可操作的业务归属']);
      if (!ids.length) return warn('请选择目标业务归属');
      for (const { c, o } of options.filter((x) => ids.includes(x.o.id))) {
        let err = transferError(c, o, k, to, db.config);

        if (k === '退回公海' && err?.includes('进行中商机'))
          err = '存在未完成交接的商机或业务，请处理后重试 · 进行中商机或已暂停商机未交接';
        if (
          k === '领取' &&
          db.config.limit &&
          db.rows
            .flatMap((x) => x.owners)
            .filter((a) => a.rep === who && a.claimed?.startsWith(stamp().slice(0, 10))).length >= +db.config.limit
        )
          err = '已达到今日领取上限';
        const related = c.deals.filter((d) => handoffs.some((x) => x[0] === 'op' + d.id) && d.own === o.id);
        if (
          k === '转移' &&
          c.deals.some((d) => d.own === o.id && ['已暂停', '进行中'].includes(d.status) && !dealAccess(d))
        )
          err = '存在无权限交接的商机，请联系管理员';
        if (related.some((d) => !v['op' + d.id] || v['op' + d.id].startsWith('先处理')))
          err = '请逐条确认商机承接方式';
        if (!err)
          for (const d of related) {
            d.owner ||= o.rep;
            d.tasks ??= [];
            d.helpers ??= [];
            d.events ??= [];
            const previous = d.owner;
            if (v['op' + d.id] === '随客户转移') {
              d.owner = to;
              d.org = o.org;
              d.helpers = d.helpers.filter((h) => h.person !== to);
              d.tasks.filter((t) => !t.state && t.person === previous).forEach((t) => (t.person = to));
            }
            d.original = to;
            d.handed = false;
            d.retainAccess = v['op' + d.id].startsWith('保留')
              ? { owner: d.owner, scope: '当前商机必要客户摘要', by: who, at: stamp() }
              : null;
            d.updated = stamp();
            d.events.unshift({
              id: uid('REQ'),
              by: who,
              at: stamp(),
              action: '客户转移',
              change: { previous, owner: d.owner, reason: v.reason },
            });
          }
        const before = [o.line, o.rep || '—', o.state].join(' / ');
        if (!err) {
          if (['转移', '退回公海'].includes(k)) {
            o.previousRep = o.rep;
            for (const f of c.follows.filter((f) => f.own === o.id && !f.dealId && f.next && !f.done)) {
              f.planId ||= uid('PL');
              if (to) f.assignee = to;
              else {
                f.done = stamp();
                f.cancelReason = v.reason || '客户退回公海';
              }
            }
            o.handoverChecked = false;
          }
          o.rep = to;
          o.state = to ? '已分配' : '公海中';
          o.since = to ? stamp() : '';
          o.claimed = k === '领取' ? stamp() : '';
        }
        log(
          c,
          k,
          o.id,
          before,
          [o.line, o.rep || '—', o.state, v.reason].filter(Boolean).join(' / '),
          err || '成功',
        );
        results.push([esc(c.name), label(o), err ? tag('失败', 'red') + ' ' + esc(err) : status('已完成')]);
      }
      save(
        k + '结果已生成',
        () => {
          selected.clear();
          modal(
            k + '结果',
            () =>
              info(
                '成功 ' +
                  results.filter((x) => x[2].includes('已完成')).length +
                  ' 条 · 失败 ' +
                  results.filter((x) => !x[2].includes('已完成')).length +
                  ' 条',
              ) + table(['客户', '业务归属', '结果'], results),
          );
        },
        k === '领取',
      );
    },
    '仅处理勾选的业务归属。转移时普通计划交给新销售，退回时取消普通计划。商机计划按承接决定处理。',
    '确认' + k,
    () =>
      options
        .map(
          ({ c, o }) =>
            `<label class="pick"><input type="${k === '领取' ? 'radio' : 'checkbox'}" name="target" value="${o.id}" ${options.length === 1 || (cs.length > 1 && eligible(c, k).length === 1) ? 'checked' : ''}>${esc(c.name)}　${esc(label(o))}　${show(o.rep)}　${status(o.state)}</label>` +
            (['退回公海', '转移'].includes(k) ? previewHandoff(c, o) : ''),
        )
        .join(''),
  );
}
function newOwner(c) {
  edit(
    '新增业务归属',
    [
      ['line', '业务线', db.config.scope, true],
      ['org', '所属组织', orgs, true],
      ['rep', '销售代表', reps],
    ],
    {},
    (v) => {
      if (c.owners.some((o) => o.org === v.org && o.line === v.line))
        return warn('该业务线和组织已有归属', 'line');
      if (v.rep && (!teams[v.org].includes(v.rep) || db.config.disabled.includes(v.rep)))
        return warn('所选负责人不可分配，请重新选择', 'rep');
      const o = ownership(v.line, v.org, v.rep);
      c.owners.push(o);
      log(c, '新增业务归属', o.id, '', label(o) + ' ' + o.state + ' ' + o.rep);
      save();
    },
    '销售代表留空时进入待分配，部门由所属组织带入。',
  );
}

function profile(c, wh, r) {
  const key = wh ? 'wh' : 'ship',
    many = (k) => [dict(k)];
  const qty = [
    ['qty', wh ? '预计月业务量' : '预计月出货量', 'number'],
    ['unit', '计量单位 / 月', dict('unit')],
  ];
  const schema = [
    ...(wh
      ? [
          ['country', '意向国家/地区', dict('country'), true],
          ['warehouse', '意向仓库', dict('warehouse')],
          ['business', '仓储业务类型', many('business'), true],
          ...qty,
          ['extra', '增值服务需求', many('extra')],
          ['last', '尾程配送需求', many('last')],
          ['focus', '客户关注点', many('whFocus')],
        ]
      : [
          ['origin', '起运地区', dict('origin')],
          ['country', '目的国家/地区', dict('country'), true],
          ['mode', '运输方式', dict('mode')],
          ['provider', '当前物流服务商'],
          ['product', '意向运输产品', many('product')],
          ['cargo', '主要货物类型', many('cargo')],
          ...qty,
          ['service', '主要服务需求', many('service')],
          ['focus', '客户关注点', many('focus')],
        ]),
    ['note', '需求备注', 'area'],
  ];
  edit(
    (r ? '编辑' : '新增') + (wh ? '海外仓' : '跨境物流') + '画像',
    schema,
    r || {},
    (v) => {
      const error = validateProfile(v, wh, db.config.maps);
      if (error) return warn(error[1], error[0]);
      const item = r || { id: uid(wh ? 'WP' : 'LP'), created: stamp() };
      const summary = (x) =>
        schema
          .filter(([key]) => x[key] != null && String(x[key]) !== '')
          .map(([key, title]) => title + '：' + (String(x[key] ?? '') || '—'))
          .join(' / ');
      log(c, (r ? '编辑' : '新增') + (wh ? '海外仓' : '物流') + '画像', item.id, summary(item), summary(v));
      Object.assign(item, v, { updated: stamp() });
      if (!r) c[key].unshift(item);
      save('画像已保存');
    },
    '多选项共用本条预计量。业务量独立时，请分别新增画像。填写业务量时须同时选择单位。',
  );
  const field = sheet.querySelector(wh ? '[name=country]' : '[name=mode]');
  const sync = () => {
    const key = wh ? 'warehouse' : 'product',
      map = db.config.maps[key];
    sheet.querySelectorAll(wh ? '[name=warehouse] option' : '[name=product]').forEach((n) => {
      const bad = field.value && n.value && map[n.value] !== field.value;
      if (wh) n.hidden = !!bad && !n.selected;
      else n.disabled = !!bad && !n.checked;
    });
  };
  field.onchange = sync;
  sync();
}
function profiles(c) {
  const wh = sub === '海外仓画像',
    name = wh ? '海外仓画像' : '跨境物流画像',
    arr = c[wh ? 'wh' : 'ship'];
  const inherited = (c.leadProfiles || [])
    .filter((p) => linkedVisible(c).some((l) => l.id === p.id))
    .map((p) =>
      panel(
        '线索画像 · ' + p.no,
        kv({
          首次来源: p.source,
          采集时间: p.time,
          意向业务: join(p.biz || []),
          意向国家: join(p.dest || []),
          运输方式: join(p.mode || []),
          常态货量: join(p.volumes),
          物流痛点: join(p.pain || []),
        }),
      ),
    )
    .join('');
  return (
    inherited +
    panel(
      '',
      tabs(['跨境物流画像', '海外仓画像'], name, (t) => open(c, view, t), [c.ship.length, c.wh.length]) +
        head(
          name,
          entitled('编辑', () => primary('新增' + name, () => profile(c, wh), 'plus')),
        ) +
        (!arr.length
          ? no('暂无' + name)
          : arr
              .map(
                (r) =>
                  '<div class="block">' +
                  bar(
                    row(
                      tag(r.country, 'blue'),
                      '<strong>' +
                        show(
                          wh
                            ? r.warehouse || join(r.business)
                            : [r.origin, r.mode, join(r.product || [])].filter(Boolean).join(' · '),
                        ) +
                        '</strong>',
                      tag(volume(r) ? '预计 ' + volume(r) + ' / 月' : '未填写预计量', 'green'),
                    ),
                    entitled('编辑', () => link('编辑', () => profile(c, wh, r))),
                  ) +
                  kv({
                    ...(wh
                      ? {
                          '意向国家/地区': r.country,
                          意向仓库: r.warehouse,
                          仓储业务类型: join(r.business),
                          增值服务需求: join(r.extra || []),
                          尾程配送需求: join(r.last || []),
                        }
                      : {
                          起运地区: r.origin,
                          '目的国家/地区': r.country,
                          运输方式: r.mode,
                          意向运输产品: join(r.product || []),
                          主要货物类型: join(r.cargo || []),
                          主要服务需求: join(r.service || []),
                          当前物流服务商: r.provider,
                        }),
                    客户关注点: join(r.focus || []),
                    需求备注: r.note,
                    更新时间: r.updated,
                  }) +
                  '</div>',
              )
              .join('')),
    )
  );
}
function contact(c, r) {
  const schema = [
    ['id', '联系人ID', 'read'],
    ['company', '所属企业', 'read'],
    ['name', '联系人姓名', 'text', true],
    ['dept', '所属部门'],
    ['title', '职务'],
    ['decision', '决策权限', ['最终决策', '参与决策', '业务执行']],
    ['roles', '联系人角色', [['决策人', '业务对接人', '财务对接人']]],
    ...(can('联系方式')
      ? [
          ['phone', '联系电话'],
          ['wechat', '微信/企业微信'],
          ['whatsapp', 'WhatsApp'],
          ['email', '邮箱', 'email'],
        ]
      : []),
    ['preferred', '首选联系方式', dict('channel')],
    [
      'tz',
      '联系时区',
      [
        'Asia/Shanghai',
        'America/Los_Angeles',
        'America/New_York',
        'Europe/London',
        'Europe/Berlin',
        'Asia/Tokyo',
        'Australia/Sydney',
      ],
    ],
    ['primary', '是否主要联系人', ['是', '否']],
    ['status', '联系人状态', ['在职', '离职', '未知', '已停用']],
  ];
  edit(
    r ? '编辑联系人' : '新增联系人',
    schema,
    { company: c.name, id: '保存后自动生成', primary: c.contacts.length ? '否' : '是', ...r },
    (v) => {
      if (!r || identityContacts(v).join() !== identityContacts(r).join()) {
        const hits = db.rows.filter(
          (x) =>
            x !== c && x.contacts.some((p) => identityContacts(p).some((id) => identityContacts(v).includes(id))),
        );
        const result = reviewSubject(v, c, hits);
        if (typeof result === 'string' && result) return warn(result);
        if (result) log(c, '联系人查重确认', c.id, '', JSON.stringify(result));
      }
      const item = r || { id: uid('CT') };
      if (v.primary === '是') c.contacts.forEach((x) => (x.primary = '否'));
      log(
        c,
        r ? '编辑联系人' : '新增联系人',
        item.id,
        r ? '已有联系人' : '',
        v.primary === '是' ? '主要联系人' : '普通联系人',
      );
      Object.assign(item, v);
      if (!r) c.contacts.push(item);
      save('联系人已保存');
    },
    '本版每家企业保留一个主要联系人，选择“是”将替换当前主要联系人。',
    '保存',
    () => '<div id="identityReview"></div>',
  );
}
function contacts(pairs) {
  return table(
    [
      '联系人',
      '所属企业',
      '角色',
      '职务 / 部门',
      ...(can('联系方式') ? ['联系电话'] : []),
      '联系人状态',
      '最近联系时间',
      '操作',
    ],
    pairs.map(([c, r]) => {
      const last = records(c, 'follows')
        .filter((f) => f.contact === r.id)
        .map((f) => f.time)
        .sort()
        .at(-1);
      return [
        row(
          link(r.name, () =>
            modal('联系人详情', () =>
              kv({
                联系人ID: r.id,
                姓名: r.name,
                所属企业: c.name,
                职务: r.title,
                部门: r.dept,
                决策权限: r.decision,
                角色: join(r.roles || []),
                ...(can('联系方式') ? { 电话: r.phone, 微信: r.wechat, WhatsApp: r.whatsapp, 邮箱: r.email } : {}),
                联系时区: r.tz,
                首选联系方式: r.preferred,
                最近联系时间: last,
              }),
            ),
          ),
          r.primary === '是' ? tag('主要', 'blue') : '',
        ),
        ref(c),
        show(join(r.roles || [])),
        show([r.title, r.dept].filter(Boolean).join(' / ')),
        ...(can('联系方式') ? [show(r.phone)] : []),
        status(r.status),
        show(last),
        entitled('编辑', () =>
          row(
            link('编辑', () => contact(c, r)),
            btn(
              '删除',
              () =>
                modal(
                  '删除联系人',
                  () => info('解除 ' + r.name + ' 与本客户的关系，保留历史跟进及其他企业关系。'),
                  () => {
                    if (c.deals.some((d) => d.persons?.some((x) => x.id === r.id))) r.status = '已停用';
                    else c.contacts = c.contacts.filter((x) => x !== r);
                    log(c, '删除联系人', r.id, '已关联', '已解除');
                    save('已解除关联');
                  },
                  '确认删除',
                ),
              'danger link',
            ),
          ),
        ),
      ];
    }),
    '暂无联系人',
  );
}
const validOwners = (c) => owns(c).filter(active);
function follow(c, plan) {
  if (!can('跟进') || !available(c)) return toast('无权限查看相关记录');
  if (!validOwners(c).length && !can('集团跟进')) return toast('无集团级跟进权限，请先建立业务归属');
  const os = validOwners(c),
    people = can('联系人') ? c.contacts : [],
    deals = records(c, 'deals').filter((d) => d.status === '进行中'),
    names = people.map((p) => p.name + ' · ' + p.id.slice(-4));
  const schema = [
    ['customer', '集团客户', 'read'],
    ['line', '业务归属', [...os.map(label), ...(can('集团跟进') ? ['集团级普通跟进'] : [])], true],
    ['person', '联系人', names],
    ['channel', '跟进方式', dict('channel')],
    ['time', '跟进时间', 'datetime-local', true],
    ['deal', '关联商机', deals.map((d) => d.name + ' · ' + d.id)],
    ['content', '跟进内容', 'area', true],
    ['outcome', '跟进结果'],
    ['next', '下次跟进时间', 'datetime-local'],
    ['action', '下次跟进事项', 'area'],
  ];
  edit(
    plan ? '完成跟进计划' : '新增跟进',
    schema,
    {
      customer: c.name,
      line: os.find((o) => o.id === plan?.own)
        ? label(target(c, plan.own))
        : os.length === 1
          ? label(os[0])
          : !os.length
            ? '集团级普通跟进'
            : '',
      time: stamp(),
      channel: plan?.channel || dict('channel')[0],
    },
    (v) => {
      if (v.time > stamp()) return warn('实际沟通时间不能晚于当前时间', 'time');
      if (!!v.next !== !!v.action) return warn('请同时填写下次跟进时间及事项', 'next');
      if (v.next && v.next <= v.time) return warn('下次跟进时间应晚于本次沟通时间', 'next');
      const o = os.find((o) => label(o) === v.line),
        p = people[names.indexOf(v.person)],
        d = deals.find((d) => d.name + ' · ' + d.id === v.deal);
      if (plan?.done) return warn('计划已处理');
      if (plan && plan.own !== o?.id) return warn('请使用原计划的业务归属');
      if (!o && !can('集团跟进')) return warn('无集团级跟进权限');
      if (
        d &&
        d.owner !== who &&
        ![0, 2].includes(role) &&
        !d.helpers?.some((h) => h.person === who && h.rights.includes('跟进'))
      )
        return warn('无此商机跟进权限');
      if (d && d.own !== o?.id) return warn('请选择该业务归属下的商机', 'deal');
      const f = {
        ...v,
        id: uid('FU'),
        own: o?.id,
        person: p?.name,
        contact: p?.id,
        by: who,
        created: stamp(),
        dealId: d?.id,
      };
      Object.assign(f, { customerId: c.id, planId: v.next ? uid('PL') : null, assignee: o?.rep || who });
      if (d?.tasks && v.next) {
        if (v.next <= stamp()) return warn('计划时间必须晚于当前时间');
        d.tasks.unshift({ id: f.planId, action: v.action, due: v.next, person: d.owner });
        f.next = '';
      }
      c.follows.unshift(f);
      if (plan) {
        plan.done = stamp();
        plan.actual = f.id;
      }
      log(c, '新增跟进', f.id, '', v.channel + ' ' + v.time);
      save(v.next ? '已记录跟进并创建计划' : '跟进已保存', () => {
        if (focusId) view = '客户跟进';
      });
    },
    plan ? plan.action + ' · ' + plan.next : '填写下次跟进时间及事项后生成跟进计划。',
    '保存跟进',
  );
}
function timeline(pairs, mode) {
  const todo = mode !== '跟进记录',
    rows = pairs
      .filter(([, r]) => !todo || (r.next && (mode !== '待办' || !r.done)))
      .sort((a, b) => (todo ? a[1].next.localeCompare(b[1].next) : b[1].time.localeCompare(a[1].time)));
  return !rows.length
    ? no('暂无' + mode)
    : '<div class="timeline">' +
        rows
          .map(([c, f]) => {
            const due = f.next && !f.done && f.next <= stamp(+db.config.leadTime / 1440);
            return (
              '<article>' +
              bar(
                row(
                  '<strong>' + show(todo ? f.next : f.time) + '</strong>',
                  ref(c),
                  tag(sourceTitle(c, f.own), 'blue'),
                  tag(f.dealId ? '商机跟进' : '客户跟进', f.dealId ? 'violet' : 'blue'),
                  small(f.id),
                  todo
                    ? status(f.cancelReason ? '已取消' : f.done ? '已完成' : f.next < stamp() ? '超期' : '待跟进')
                    : tag(f.channel || '跟进'),
                  due ? tag('站内提醒', 'amber') : '',
                ),
                todo && !f.done && can('跟进') ? link('完成跟进', () => follow(c, f)) : '',
              ) +
              '<p>' +
              show(todo ? f.action : f.content) +
              '</p>' +
              small(
                [
                  f.by,
                  can('联系人') ? f.person : '',
                  f.deal,
                  f.outcome,
                  f.next ? '计划 · ' + f.next + ' ' + f.action : '',
                  f.cancelReason
                    ? '取消原因 · ' + f.cancelReason
                    : f.done
                      ? '完成于 ' + f.done + ' · ' + f.actual
                      : f.next
                        ? '负责人 · ' + (f.assignee || f.by)
                        : '',
                ]
                  .filter(Boolean)
                  .join('　/　'),
              ) +
              '</article>'
            );
          })
          .join('') +
        '</div>';
}
function opportunity(c, inquiry = false, navigate = (url) => (window.top.location.href = url)) {
  if (!inquiry) {
    sessionStorage.setItem('op-role', role);
    navigate('../?tab=opportunities&new=1&customer=' + encodeURIComponent(c.id));
    return;
  }
  const os = validOwners(c),
    title = '发起询价';
  edit(
    title,
    [
      ['customer', '集团客户', 'read'],
      ['line', '业务归属', os.map(label), !!os.length],
      ['name', '线路或仓储需求', 'text', true],
      ['mode', '运输方式', dict('mode')],
      ['cargo', '货物说明', 'area'],
    ],
    { customer: c.name, line: os.length === 1 ? label(os[0]) : '' },
    (v) => {
      if (+v.amount < 0) return warn('金额不能为负数', 'amount');
      const item = {
        ...v,
        own: os.find((o) => label(o) === v.line)?.id,
        id: uid('XJ'),
        status: '待受理',
        time: stamp(),
      };
      c.quotes.unshift(item);
      log(c, title, item.id, '', item.status);
      save(title + '成功', () => {
        focusId = c.id;
        view = '询价报价';
      });
    },
    '关联当前集团客户，后续阶段与报价由对应业务模块处理。',
    title,
  );
}
function business(c, quote) {
  if (!quote) {
    if (fault === '关联数据异常') return retryPanel();
    const ds = records(c, 'deals');
    return panel(
      '商机记录',
      table(
        ['商机编号', '名称', '业务板块', '负责人', '阶段', '状态', '最近跟进', '预测金额', '操作'],
        ds.map((d) => [
          show(d.id),
          show(d.name),
          show(d.line || target(c, d.own)?.line),
          show(d.owner || target(c, d.own)?.rep),
          show(d.stage),
          status(d.status),
          show(latest({ follows: records(c, 'follows').filter((f) => f.dealId === d.id) })),
          role === 2 ? show(d.expectedRevenue) : '—',
          link('查看商机', () => {
            sessionStorage.setItem('op-role', role);
            window.top.location.href = '../?tab=opportunities&id=' + encodeURIComponent(d.id);
          }),
        ]),
        c.deals.length ? '无权限查看相关记录' : '暂无商机记录',
      ),
      can('商机') && validOwners(c).length ? primary('创建商机', () => opportunity(c), 'plus') : '',
    );
  }
  const name = quote ? '询价' : '商机',
    rows = records(c, quote ? 'quotes' : 'deals');
  return panel(
    view,
    table(
      [
        name + '编号',
        '业务归属',
        quote ? '需求 / 线路' : '商机名称',
        quote ? '报价金额' : '预计成交日期',
        '状态',
        quote ? '询价时间' : '阶段',
        '操作',
      ],
      rows.map((r) => [
        show(r.id),
        show(sourceTitle(c, r.own)),
        show(r.name),
        !quote ? show(r.close) : r.amount === '' ? '—' : fmt(r.amount),
        status(r.status),
        show(quote ? r.time : r.stage),
        !quote
          ? link('查看商机', () => {
              sessionStorage.setItem('op-role', role);
              window.top.location.href = '../?tab=opportunities&id=' + encodeURIComponent(r.id);
            })
          : link('查看记录', () =>
              modal(name + '记录', () =>
                kv({
                  单号: r.id,
                  客户: c.name,
                  业务归属: sourceTitle(c, r.own),
                  名称: r.name,
                  状态: r.status,
                  金额: fmt(r.amount),
                  ...(quote
                    ? { 货物: r.cargo, 运输方式: r.mode, 询价时间: r.time }
                    : { 阶段: r.stage, 下一步: r.next }),
                }),
              ),
            ),
      ]),
      '暂无' + name + '记录',
    ),
    entitled(name, () => primary(quote ? '发起询价' : '创建商机', () => opportunity(c, quote), 'plus')),
  );
}

// Applications and business accounts are deliberately independent of customer identity.
function apply(c) {
  const os = owns(c),
    entities = unique(os.map((o) => o.line + '业务主体')),
    q = c.qualification || {};
  if (!entities.length) return toast('请先建立授权业务归属');
  const schema = [
    ['customer', '集团客户', 'read'],
    ['entity', '业务主体', entities, true],
    ['english', '企业英文名称'],
    ['country', '注册国家/地区', dict('country'), true],
    ['kind', '企业证件类型', ['统一社会信用代码', '境外企业注册证', '个人证件'], true],
    ['number', '企业证件号码', 'text', true],
    ['address', '企业注册地址'],
    ['reason', '开户原因', 'area'],
  ];
  edit(
    '发起开户',
    schema,
    {
      ...q,
      customer: c.name,
      entity: entities.includes(incoming.get('unit') + '业务主体')
        ? incoming.get('unit') + '业务主体'
        : entities.length === 1
          ? entities[0]
          : '',
    },
    (v) => {
      const match = reviewSubject({ number: v.number, country: v.country }, c);
      if (match) return warn(match);
      const candidates = os.filter((x) => x.line + '业务主体' === v.entity);
      const o =
        candidates.find((x) => x.account || ['审批中', '创建失败'].includes(x.apps[0]?.state)) || candidates[0];
      if (o.account || ['审批中', '创建失败'].includes(o.apps[0]?.state))
        return warn('该主体已有账户或申请：' + stateOf(o), 'entity');
      if (
        db.rows.some(
          (x) =>
            x !== c &&
            [x.qualification, ...x.owners.flatMap((y) => y.apps)].some(
              (a) => a && a.kind === v.kind && norm(a.number) === norm(v.number),
            ),
        )
      )
        return warn(
          db.rows.some(
            (x) =>
              x !== c &&
              !available(x) &&
              [x.qualification, ...x.owners.flatMap((y) => y.apps)].some(
                (a) => a && a.kind === v.kind && norm(a.number) === norm(v.number),
              ),
          )
            ? '该客户资源已存在，请联系管理员处理'
            : '该客户已存在，请查看客户',
          'number',
        );
      if (q.number && (norm(q.number) !== norm(v.number) || q.kind !== v.kind))
        return warn('与已核验企业身份不一致，请先核对', 'number');
      const files = Array.from($('files').files, (f) => f.name).join('、') || q.files;
      if (!files) return warn('请补充资质附件', 'files');
      const a = {
        ...v,
        opportunityId: c.deals.find((d) => d.id === incoming.get('op'))?.id,
        files,
        id: uid('KH'),
        instance: uid('SP'),
        state: '审批中',
        time: stamp(),
        by: who,
      };
      o.apps.unshift(a);
      log(c, '提交开户', a.id, '', a.state);
      save('申请已提交，审批中', () => {
        focusId = c.id;
        view = '开户与合同';
      });
    },
    '演示资料要求待确认。已核验资料可复用，附件仅保存文件名，请使用测试文件。',
    '提交审批',
    () =>
      '<label class="field">资质附件 * ' +
      show(q.files) +
      '<input type="file" multiple id="files" name="files"></label>',
  );
}
function review(c, o, a) {
  const decide = can('审批') && ['审批中', '创建失败'].includes(a.state);
  const schema = [
    [
      'decision',
      '模拟审批结果',
      a.state === '创建失败' ? ['重试创建账户'] : ['通过并创建账户', '驳回', '通过但账户创建失败'],
      true,
    ],
    ['note', '处理原因', 'area'],
  ];
  modal(
    '开户申请详情',
    () =>
      kv({
        客户: c.name,
        申请编号: a.id,
        审批实例: a.instance,
        业务主体: a.entity,
        申请时间: a.time,
        申请人: a.by,
        审批状态: a.state === '创建失败' ? '审批通过 · 账户创建失败' : a.state,
        处理说明: a.note,
        资质附件: a.files,
        企业证件类型: a.kind,
        证件号码: '****' + a.number.slice(-4),
        开户原因: a.reason,
        业务客户编码: o.account?.code,
      }) + (decide ? '<div class="grid">' + fields(schema) + '</div>' : ''),
    decide
      ? (f) => {
          const v = values(f, schema);
          if (!v) return;
          if (v.decision === '驳回' && !v.note) return warn('请填写驳回原因', 'note');
          const before = a.state;
          a.note = v.note;
          a.reviewed = stamp();
          if (v.decision === '驳回') a.state = '已驳回';
          else if (v.decision === '通过但账户创建失败') {
            a.state = '创建失败';
            a.note ||= '账户服务未响应，可按审批实例重试';
          } else {
            a.state = '已开户';
            o.account = account(o.line, uid(''));
            const { english, country, kind, number, address, files } = a;
            c.qualification = { english, country, kind, number, address, files };
          }
          log(c, '开户审批', a.instance, before, stateOf(o));
          save(stateOf(o));
        }
      : null,
    '确认处理',
  );
}
function applications(pairs) {
  return table(
    ['申请编号', '客户', '业务主体', '申请人', '申请时间', '开户状态', '操作'],
    pairs.map(([c, o, a]) => [
      show(a.id),
      ref(c),
      show(a.entity),
      show(a.by),
      show(a.time),
      status(a.state === '创建失败' ? '审批通过 · 创建失败' : a.state),
      link(can('审批') && ['审批中', '创建失败'].includes(a.state) ? '处理' : '查看', () => review(c, o, a)),
    ]),
    '暂无开户申请',
  );
}
function accounts(c) {
  const os = owns(c);
  return (
    panel(
      '业务账户',
      table(
        ['业务主体', '账户ID', '业务客户编码', '开户状态', '开户时间', '账户状态', '操作'],
        os.map((o) => [
          o.line + '业务主体',
          show(o.account?.id),
          show(o.account?.code),
          status(stateOf(o)),
          show(o.account?.opened),
          status(o.account?.state || '未开通'),
          can('审批') && o.account && o.account.state !== '停用'
            ? link('变更状态', () =>
                edit(
                  '账户状态 · ' + o.account.code,
                  [['state', '账户状态', [o.account.state === '正常' ? '冻结' : '正常', '停用'], true]],
                  {},
                  (v) => {
                    log(c, '账户状态', o.account.id, o.account.state, v.state);
                    o.account.state = v.state;
                    save();
                  },
                ),
              )
            : '',
        ]),
      ),
      entitled('开户', () => primary('发起开户', () => apply(c), 'plus')),
    ) +
    panel(
      '企业资质',
      c.qualification
        ? kv({
            企业英文名称: c.qualification.english,
            注册地区: c.qualification.country,
            证件类型: c.qualification.kind,
            证件号码: '****' + c.qualification.number.slice(-4),
            注册地址: c.qualification.address,
            有效附件: c.qualification.files,
          })
        : no('暂无已核验资质'),
    ) +
    panel('开户申请与审批进度', applications(os.flatMap((o) => o.apps.map((a) => [c, o, a]))))
  );
}
const failing = (name) =>
  fault === name
    ? bar(
        tag('数据加载失败', 'red'),
        link('重试', () => {
          fault = '';
          render();
        }),
      )
    : '';
function eventDemo(c) {
  const os = owns(c).filter((o) => !o.first && o.account?.state === '正常');
  edit(
    '模拟首次有效业务',
    [
      ['line', '业务归属', os.map(label), true],
      ['number', '源业务单号', 'text', true],
    ],
    {},
    (v) => {
      const o = os.find((o) => label(o) === v.line);
      if (db.rows.some((x) => x.owners.some((y) => y.event === v.number))) return warn('该事件已处理', 'number');
      log(c, '首次有效业务', o.id, o.life, '已成交客户 · ' + v.number);
      Object.assign(o, { first: stamp(), event: v.number, life: '已成交客户', activity: '活跃', coop: '合作中' });
      save();
    },
    '仅演示源系统已确认的有效事件。开户通过不会触发成交。',
  );
}
function operations(c) {
  const os = owns(c);
  const source = (name, k, fields) =>
    panel(
      name === 'OMS' ? '运输履约 · OMS' : '海外仓业务 · WMS',
      failing(name) ||
        os
          .filter((o) => o[k])
          .map((o) => {
            const r = o[k],
              values = Object.fromEntries(Object.entries(fields).map(([key, l]) => [l, r[key]]));
            return (
              '<div class="block">' +
              bar(
                row(
                  tag(label(o), 'blue'),
                  link(r.id, () =>
                    modal(name + ' · 源单据快照', () =>
                      kv({ 单号: r.id, 业务客户编码: o.account?.code, ...values }),
                    ),
                  ),
                ),
                small('最近单据 ' + r.time),
              ) +
              kv(values) +
              '</div>'
            );
          })
          .join('') ||
        no('暂无' + name + '业务数据'),
    );
  return (
    panel(
      '首次有效业务',
      table(
        ['业务线', '首次有效业务时间', '生命周期', '业务单号'],
        os.map((o) => [label(o), show(o.first), status(o.life), show(o.event)]),
      ),
      os.some((o) => !o.first && o.account?.state === '正常') ? btn('模拟首次有效业务', () => eventDemo(c)) : '',
    ) +
    source('OMS', 'oms', {
      count: '本月出货票数',
      kg: '重量 (KG)',
      qty: '实际体积 (CBM)',
      containers: '柜量',
      country: '目的国家',
      route: '线路',
      product: '产品',
      status: '运踪状态',
    }) +
    source('WMS', 'wms', {
      warehouse: '仓库',
      inbound: '本月入库 (件)',
      outbound: '本月出库 (件)',
      stock: '库存 (件)',
      orders: '本月订单量 (单)',
    })
  );
}
function finance(c) {
  const os = owns(c).filter((o) => o.account);
  return panel(
    '财务信息 · 财务中台',
    failing('财务中台') ||
      os
        .map((o) => {
          const a = o.account,
            m = a.metrics;
          return (
            '<div class="block">' +
            head(o.line + ' · ' + a.code) +
            (m
              ? kv({
                  ...(can('营收')
                    ? {
                        本月营收: fmt(m.month) + ' ' + m.currency,
                        年度营收: fmt(m.year) + ' ' + m.currency,
                        累计营收: fmt(m.total) + ' ' + m.currency,
                      }
                    : {}),
                  ...(can('毛利')
                    ? {
                        本月毛利: fmt(m.profit) + ' ' + m.currency,
                        累计毛利: fmt(m.gross) + ' ' + m.currency,
                        毛利率: m.margin,
                      }
                    : {}),
                })
              : '') +
            table(
              [
                '结算主体',
                '费用类型',
                '外部结算方式',
                '账期',
                '结算币种',
                '财务代表',
                ...(can('应收') ? ['授信额度', '可用授信', '应收余额', '逾期金额', '逾期天数', '财务风险'] : []),
                '变更申请',
              ],
              a.finance.map((x) => [
                x.entity,
                x.fee,
                x.method,
                x.term,
                x.currency,
                x.person,
                ...(can('应收')
                  ? [fmt(x.limit), fmt(x.available), fmt(x.due), fmt(x.overdue), x.days, x.risk]
                  : []),
                x.pending
                  ? tag('审批中', 'amber')
                  : entitled('结算变更', () =>
                      link('申请变更', () =>
                        edit(
                          a.code + ' · ' + x.fee + '结算变更',
                          [
                            ['method', '外部结算方式', ['现结', '月结', '预付'], true],
                            ['term', '账期', 'text', true],
                            ['reason', '申请原因', 'area', true],
                          ],
                          x,
                          (v) => {
                            x.pending = v;
                            log(c, '发起结算变更', a.id, x.fee, '待财务审批');
                            save('已发起申请，原正式配置保持不变');
                          },
                          '由财务中台审批后生效。',
                          '提交申请',
                        ),
                      ),
                    ),
              ]),
              '暂无结算配置',
            ) +
            '</div>'
          );
        })
        .join('') ||
      no('暂无财务数据'),
  );
}
function logs(arr) {
  return table(
    ['操作时间', '动作', '对象ID', '操作人', '变更前', '变更后', '结果'],
    arr.map((x) => [
      x.time,
      x.what,
      show(x.obj),
      show(x.by),
      '<div class="wrap">' + show(x.before) + '</div>',
      '<div class="wrap">' + show(x.after) + '</div>',
      show(x.result),
    ]),
    '暂无操作日志',
  );
}
function detail(c) {
  const s = scoped(c),
    os = s.owners,
    cols = columns();
  const names = [
    '客户档案',
    '客户画像',
    can('联系人') && '联系人',
    role < 3 && '来源线索',
    role < 5 && '客户跟进',
    role < 4 && '商机记录',
    role < 5 && '询价报价',
    (can('开户') || can('审批')) && '开户与合同',
    can('经营') && '经营数据',
    can('财务') && '财务信息',
    can('日志') && '操作日志',
  ].filter(Boolean);
  if (!names.includes(view)) view = names[0];
  const panelBody = () => {
    switch (view) {
      case '来源线索':
        return sourcePanel(c);
      case '客户画像':
        return profiles(c);
      case '联系人':
        return panel(
          '联系人',
          contacts(c.contacts.map((r) => [c, r])),
          entitled('编辑', () => primary('新增联系人', () => contact(c), 'plus')),
        );
      case '客户跟进':
        return panel(
          '',
          tabs(['跟进记录', '客户跟进', '商机跟进', '跟进计划', '待办'], sub || '跟进记录', (t) =>
            open(c, view, t),
          ) +
            timeline(
              s.follows
                .filter((f) => (sub === '客户跟进' ? !f.dealId : sub === '商机跟进' ? !!f.dealId : true))
                .map((r) => [c, r]),
              ['客户跟进', '商机跟进'].includes(sub) ? '跟进记录' : sub || '跟进记录',
            ),
        );
      case '商机记录':
      case '询价报价':
        return business(c, view === '询价报价');
      case '开户与合同':
        return accounts(c);
      case '经营数据':
        return operations(c);
      case '财务信息':
        return finance(c);
      case '操作日志':
        return panel(view, logs(c.logs.filter((l) => !l.obj?.startsWith('OW') || os.some((o) => o.id === l.obj))));
      default:
        return (
          panel(
            '基础资料',
            kv({
              ...Object.fromEntries(baseSchema().map(([k, l]) => [l, c[k]])),
              来源线索: role < 3 ? join(linkedVisible(c).map((l) => l.no)) : '',
              创建人: c.by,
              创建时间: c.created,
              更新人: c.editor,
              更新时间: c.updated,
            }),
            entitled('编辑', () => btn('编辑基础资料', () => baseForm(c))),
          ) +
          panel(
            '业务归属',
            bar(
              row(
                '集团负责人',
                tag(c.group, 'blue'),
                entitled('分配', () =>
                  link('修改', () =>
                    edit(
                      '修改集团负责人',
                      [['group', '集团客户负责人', reps, true]],
                      c,
                      (v) => {
                        log(c, '修改集团负责人', c.id, c.group, v.group);
                        c.group = v.group;
                        save();
                      },
                      '仅变更集团关系协调人，业务线负责人保持不变。',
                    ),
                  ),
                ),
              ),
              entitled('分配', () => btn('新增业务归属', () => newOwner(c), '', 'plus')),
            ) + ownershipTable(c, os),
          )
        );
    }
  };
  const todo = plans(s),
    pending = s.quotes.filter((x) => ['核价中', '待受理'].includes(x.status));
  return (
    '<section class="box hero">' +
    bar(
      row(
        '<h2>' + esc(c.name) + '</h2>',
        tag(c.grade, 'amber'),
        ...c.tags.map((t) => tag(t, 'blue')),
        status(os.some((o) => o.first) ? '已成交客户' : '潜在客户'),
      ),
      row(quick(c)),
    ) +
    row(small(c.id), ...os.map((o) => small(o.line + ' · ' + (o.rep || o.state)))) +
    '<div class="metrics">' +
    [
      ...(can('经营')
        ? [
            ['本月出货量', fault === 'OMS' ? '数据加载失败' : cols['本月实际出货量'](s), '经营数据'],
            ['本月仓储业务量', fault === 'WMS' ? '数据加载失败' : cols['仓储业务量'](s), '经营数据'],
            ['最近出货时间', fault === 'OMS' ? '数据加载失败' : cols['最近出货时间'](s), '经营数据'],
          ]
        : []),
      ...(role < 5
        ? [
            ['最近跟进时间', latest(s), '客户跟进'],
            ['待跟进', todo.length, '客户跟进', '待办'],
            ...(role < 4 ? [['进行中商机', s.deals.filter((x) => x.status === '进行中').length, '商机记录']] : []),
            ['待处理询价', pending.length, '询价报价'],
          ]
        : []),
      ['已合作业务线', cols['已合作业务'](s), '客户档案'],
    ]
      .map(
        ([k, v, t, b]) => `<button ${action(() => open(c, t, b))}>${small(k)}<strong>${show(v)}</strong></button>`,
      )
      .join('') +
    '</div>' +
    (role < 5 && todo.length
      ? row(
          tag(todo[0].next < stamp() ? '超期' : '待跟进', 'amber'),
          link(todo[0].action + ' · ' + todo[0].next, () => open(c, '客户跟进', '待办')),
        )
      : '') +
    '</section>' +
    tabs(names, view, (t) => open(c, t)) +
    panelBody()
  );
}

function choose(title, go) {
  const cs = all(),
    opts = cs.map((c) => c.name + ' · ' + c.id);
  edit(title, [['name', '选择客户', opts, true]], {}, (v) => go(cs[opts.indexOf(v.name)]), '', '下一步');
}
function workbench() {
  if (tab === '基础配置') return config();
  const cs = all().filter(
    (c) =>
      norm(c.name + c.id).includes(norm(search)) ||
      (tab === '联系人管理' && c.contacts.some((p) => norm(p.name).includes(norm(search)))),
  );
  const people = tab === '联系人管理',
    followTab = tab === '客户跟进';
  const add = people
    ? ['编辑', '新增联系人', contact]
    : followTab
      ? ['跟进', '新增跟进', follow]
      : ['开户', '发起开户', apply];
  const controls = bar(
    row(
      `<input type="search" id="lookup" placeholder="客户名称 / 集团客户ID${people ? ' / 联系人' : ''}" value="${esc(search)}">`,
      btn('查询', () => {
        search = $('lookup').value;
        render();
      }),
      link('重置', () => {
        search = '';
        render();
      }),
    ),
    entitled(add[0], () => primary(add[1], () => choose(add[1], add[2]), 'plus')),
  );
  const follows = cs.flatMap((c) => records(c, 'follows').map((f) => [c, f]));
  return panel(
    '',
    controls +
      (people
        ? contacts(
            cs.flatMap((c) =>
              c.contacts.filter((r) => norm(c.name + c.id + r.name).includes(norm(search))).map((r) => [c, r]),
            ),
          )
        : followTab
          ? tabs(
              ['跟进记录', '跟进计划', '待办'],
              section || '跟进记录',
              (t) => {
                section = t;
                render();
              },
              [
                follows.length,
                follows.filter(([, f]) => f.next).length,
                follows.filter(([, f]) => f.next && !f.done).length,
              ],
            ) + timeline(follows, section || '跟进记录')
          : applications(
              cs
                .flatMap((c) => owns(c).flatMap((o) => o.apps.map((a) => [c, o, a])))
                .sort((a, b) => b[2].time.localeCompare(a[2].time)),
            )),
  );
}
function config() {
  const conf = db.config,
    titles = ['基础字典', '查重与归属', '权限配置', '配置日志'],
    current = section || titles[0];
  const labels = {
    type: '客户类型',
    industry: '所属行业',
    source: '客户来源',
    country: '国家/地区',
    region: '客户所在地区',
    origin: '起运地区',
    mode: '运输方式',
    product: '运输产品',
    warehouse: '意向仓库',
    cargo: '货物类型',
    service: '服务需求',
    focus: '客户关注点',
    whFocus: '海外仓关注点',
    business: '仓储业务类型',
    unit: '业务量单位',
    extra: '增值服务',
    last: '尾程配送',
    channel: '跟进方式',
  };
  function update(k, prev, next) {
    log(null, '配置变更', k, prev, next);
    save('配置已更新');
  }
  const schema = [
    ['alias', '客户简称参与疑似匹配', ['是', '否'], true],
    ['path', '跨部门授权申请路径', ['销售主管', '销售总监', '系统管理员'], true],
    ['scope', '可分配业务线', [lines], true],
    ['disabled', '停用人员', [reps]],
    ['poolRules', '已核验公海规则的业务线（演示授权）', [lines]],
    ['exempt', '主动退回豁免保护期', ['是', '否'], true],
    ['limit', '每日领取上限', 'number'],
    ['leadTime', '提前提醒（分钟）', 'number'],
  ];
  return panel(
    '',
    tabs(titles, current, (t) => {
      section = t;
      render();
    }) +
      [
        () =>
          table(
            ['字典', '启用选项', '操作'],
            Object.entries(labels).map(([k, n]) => {
              const mapped = conf.maps[k],
                text = mapped
                  ? Object.entries(mapped)
                      .map(([a, b]) => a + '=' + b)
                      .join('、')
                  : dict(k).join('、');
              return [
                n,
                '<div class="wrap">' + esc(text) + '</div>',
                link('编辑', () =>
                  edit(
                    '编辑' + n,
                    [['text', '启用项', 'area', true]],
                    { text },
                    (v) => {
                      const items = unique(v.text.split('、').map((x) => x.trim()));
                      if (!items.length) return warn('请至少保留一项');
                      if (mapped) {
                        const pairs = items.map((i) => i.split('='));
                        if (pairs.some(([a, b]) => !a || !dict(k === 'product' ? 'mode' : 'country').includes(b)))
                          return warn('请填写有效映射');
                        conf.maps[k] = Object.fromEntries(pairs);
                      } else conf.dict[k] = items;
                      update(n, text, v.text);
                    },
                    '用顿号分隔。移除即停用，历史记录保留。' + (mapped ? '按名称=所属项填写。' : ''),
                  ),
                ),
              ];
            }),
          ),
        () =>
          panel(
            '查重与归属规则',
            kv({
              已核验公海规则: join(conf.poolRules || []) || '未配置',
              集团查重: '名称疑似匹配，企业证件强匹配',
              简称查重: conf.alias ? '是' : '否',
              授权路径: conf.path,
              分配范围: join(conf.scope),
              停用人员: join(conf.disabled),
              每日领取上限: conf.limit || '未设置',
              退回保护期豁免: conf.exempt ? '是' : '否',
              进行中商机: '交接或关闭后可退回',
              提醒提前量: conf.leadTime + ' 分钟',
            }),
            btn('编辑规则', () =>
              edit(
                '查重与归属规则',
                schema,
                { ...conf, alias: conf.alias ? '是' : '否', exempt: conf.exempt ? '是' : '否' },
                (v) => {
                  if ([v.limit, v.leadTime].some((n) => n && (!Number.isInteger(+n) || +n < 0)))
                    return warn('请输入非负整数');
                  const before = schema.map(([k]) => String(conf[k])).join(' / ');
                  Object.assign(conf, v, { exempt: v.exempt === '是', alias: v.alias === '是' });
                  update('归属规则', before, schema.map(([k]) => String(conf[k])).join(' / '));
                },
              ),
            ),
          ),
        () =>
          table(
            ['菜单 / 操作 / 字段', '授权角色', '操作'],
            Object.entries(conf.grants).map(([k, a]) => [
              k,
              show([...a].map((i) => roles[i]).join('、')),
              k === '配置'
                ? '系统管理员'
                : link('授权', () =>
                    edit(
                      '权限配置 · ' + k,
                      [['list', '授权角色', [roles]]],
                      { list: [...a].map((i) => roles[i]) },
                      (v) => {
                        conf.grants[k] = v.list.map((x) => roles.indexOf(x)).join('');
                        update(k, [...a].map((i) => roles[i]).join('、'), v.list.join('、'));
                      },
                    ),
                  ),
            ]),
          ),
        () => logs(db.logs),
      ][titles.indexOf(current)](),
  );
}
const incoming = new URLSearchParams(location.search);
const initial = all().find(
  (c) => c.id === incoming.get('customer') || (c.legacy && String(c.legacy) === incoming.get('customer')),
);
if (initial) {
  focusId = initial.id;
  view = incoming.get('view') || view;
  sub = incoming.get('sub') || '';
}
if (menus().includes(incoming.get('menu'))) tab = incoming.get('menu');
render();
if (initial && incoming.get('op') && can('开户')) {
  const o = owns(initial).find((x) => x.line === incoming.get('unit'));
  if (o && !o.account && initial.deals.some((x) => x.id === incoming.get('op'))) {
    if (!['审批中', '创建失败'].includes(o.apps[0]?.state)) apply(initial);
  }
}
if (initial && incoming.get('createDeal') === '1' && can('商机')) opportunity(initial);
window.addEventListener('storage', (e) => {
  if ([storageKey, 'tiantu_admin_customers'].includes(e.key) && !sheet.open) {
    db = read();
    render();
  }
});
setInterval(() => {
  if (
    !sheet.open &&
    !root.querySelector('input:focus,select:focus') &&
    (tab === '客户跟进' || (focusId && view === '客户跟进'))
  )
    render();
}, 60000);
