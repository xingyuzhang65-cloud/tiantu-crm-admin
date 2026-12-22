// Customer center prototype. Source records remain intact, edits use a versioned overlay.
export const storageKey = 'tt.crm.customers.p0.v1';
export const lines = ['天图', '安速', '海外仓'],
  orgs = ['华南区', '华东区'],
  reps = ['张晓明', '李强', '王芳', '陈宇'];
export const teams = { 华南区: ['张晓明', '李强', '王芳'], 华东区: ['张晓明', '陈宇'] };
export const roles = ['销售主管', '销售', '销售总监', '业务支持', '客服', '财务', '集团管理人员', '系统管理员'];
export const actors = ['张晓明', '李强', '赵琳', '徐宁', '林雨', '周敏', '刘总', '管理员'];
export const grants = {
  新建: '012',
  编辑: '012',
  分配: '02',
  公海: '012',
  跟进: '012',
  商机: '012',
  询价: '0123',
  开户: '012',
  审批: '5',
  经营: '0126',
  营收: '256',
  毛利: '25',
  应收: '025',
  结算变更: '25',
  导入: '02',
  导出: '0125',
  配置: '7',
  联系方式: '01234',
  联系人: '01234',
  财务: '025',
  日志: '0127',
  团队: '02',
};
export const dictionary = {
  type: ['直客', '同行', '未知'],
  industry: ['跨境电商', '生产制造', '贸易', '物流服务', '零售'],
  source: ['自主开发', '展会', '客户转介绍', '线索转化', '独立开发', '已登记'],
  region: [
    '广东深圳',
    '广东广州',
    '广东东莞',
    '广东佛山',
    '浙江宁波',
    '浙江义乌',
    '浙江杭州',
    '江苏苏州',
    '福建厦门',
    '上海',
    '山东青岛',
    '河南郑州',
    '香港',
    '境外',
  ],
  country: [
    '美国',
    '英国',
    '德国',
    '法国',
    '加拿大',
    '日本',
    '韩国',
    '澳大利亚',
    '荷兰',
    '马来西亚',
    '墨西哥',
    '阿联酋',
    '新加坡',
    '中国',
  ],
  origin: ['华南', '华东', '华北', '华中', '西南', '东北', '西北'],
  mode: ['海运', '空运', '铁路', '国际快递'],
  cargo: ['普货', '带电', '带磁', '液体'],
  service: ['包税', '清关', '保险', '提货', '尾程派送'],
  focus: ['价格', '时效', '稳定性', '服务质量'],
  unit: ['CBM', 'KG', '柜', '单', '票'],
  business: ['一件代发', '中转', '暂存', 'FBA补货', '退换货'],
  extra: ['换标', '贴标', '分拣', '重新包装'],
  last: ['快递', '卡车', '自提'],
  whFocus: ['仓储成本', '出库时效', '库存准确性'],
  channel: ['电话', '微信', '邮件', '拜访', '会议', 'WhatsApp'],
};
export const maps = {
  product: {
    海卡: '海运',
    海派: '海运',
    整柜: '海运',
    拼箱: '海运',
    空派: '空运',
    中欧班列: '铁路',
    快递专线: '国际快递',
  },
  warehouse: {
    洛杉矶仓: '美国',
    新泽西仓: '美国',
    伯明翰仓: '英国',
    汉堡仓: '德国',
    多伦多仓: '加拿大',
    悉尼仓: '澳大利亚',
  },
};
export const stamp = (delta = 0) => {
  let t = new Date(Date.now() + delta * 86400000);
  return new Date(t - t.getTimezoneOffset() * 60000).toISOString().slice(0, 16).replace('T', ' ');
};
export const uid = (p) => p + crypto.randomUUID().slice(0, 8).toUpperCase();
export const norm = (x) =>
  String(x || '')
    .normalize('NFKC')
    .replace(/\s/g, '')
    .toLowerCase();
export const unique = (a) => [...new Set(a.flat().filter(Boolean))];
export const volume = (v) => (v?.qty !== '' && v?.qty != null && v.unit ? v.qty + ' ' + v.unit : '');
export const active = (o) => o.state === '已分配';
export const first = (arr) => arr[0] || {};
export const latest = (c) =>
  c.follows
    .map((f) => f.time)
    .sort()
    .at(-1);
export const plans = (c) =>
  c.follows.filter((f) => f.next && !f.done).sort((a, b) => a.next.localeCompare(b.next));
export const stateOf = (o) =>
  o.account ? '已开户' : o.apps[0]?.state === '创建失败' ? '审批通过 · 创建失败' : o.apps[0]?.state || '未开户';
export function ownership(line, org, rep) {
  return {
    id: uid('OW'),
    line,
    org,
    dept: org === '华东区' ? '华东销售部' : '华南销售部',
    rep,
    state: rep ? '已分配' : '待分配',
    since: rep ? stamp() : '',
    apps: [],
    life: '潜在客户',
    activity: '未开展业务',
    coop: '未合作',
  };
}
export function empty(id, by) {
  return {
    id,
    group: by,
    created: stamp(),
    by,
    updated: stamp(),
    editor: by,
    grade: '未评级',
    tags: [],
    owners: [],
    contacts: [],
    ship: [],
    wh: [],
    follows: [],
    deals: [],
    quotes: [],
    logs: [],
    leads: [],
  };
}
export function account(line, num) {
  return {
    id: 'AC' + num,
    code: ['TT', 'AS', 'WH'][lines.indexOf(line)] + num,
    state: '正常',
    opened: stamp(),
    finance: [],
  };
}
export function seed(r, i, p = {}) {
  const id = 'GC' + String(r.id).padStart(6, '0'),
    c = empty(id, r.owner || ''),
    demo = r.id === 1;
  const old = Number(r.id) <= 100112,
    date = r.created_at?.slice(0, 16) || stamp();
  Object.assign(c, {
    legacy: r.id,
    name: r.company_name || r.customer_name,
    type: r.tags?.find((t) => ['直客', '同行'].includes(t)) || '直客',
    grade: /^[SABC]$/.test(r.tags?.[0]) ? r.tags[0] + '级' : '未评级',
    tags: old && i % 3 === 0 ? ['重点客户'] : [],
    source: r.source_lead_id ? '线索转化' : r.source,
    region: p.region || '',
    industry: old ? dictionary.industry[i % 4] : '',
    created: date,
    updated: date,
    leads: unique([r.source_lead_id, r.source_lead_ids || []]),
  });
  const o = ownership(demo ? '安速' : lines[i % 3], r.owner === '王芳' && i % 2 ? '华东区' : '华南区', r.owner);
  if (!o.rep) o.state = r.id === 7 ? '待分配' : '公海中';
  if (o.rep) o.since = date;
  c.owners.push(o);
  if (r.contact_name)
    c.contacts.push({
      id: uid('CT'),
      name: r.contact_name,
      phone: r.masked_mobile || '',
      primary: '是',
      roles: ['业务对接人'],
      status: '在职',
    });
  if (r.latest_follow?.content)
    c.follows.push({
      id: uid('FU'),
      own: o.id,
      person: c.contacts[0]?.name,
      contact: c.contacts[0]?.id,
      channel: '电话',
      content: r.latest_follow.content,
      time: (r.last_followup_at || date).slice(0, 16),
      by: r.latest_follow.created_by || r.owner,
      created: date,
    });
  if (p.opportunity)
    c.deals.push({
      id: 'SJ' + r.id,
      own: o.id,
      name: p.opportunity[0],
      stage: p.opportunity[1],
      amount: p.opportunity[2],
      next: p.opportunity[5],
      status: r.ownership_status === 'CLOSED_CUSTOMER' && !demo ? '赢单' : '进行中',
    });
  if (p.quote)
    c.quotes.push({
      id: 'XJ' + r.id,
      own: o.id,
      name: p.route,
      status: p.quote[2],
      amount: p.quote[0],
      time: date,
    });
  if (!old) return c;
  if (p.markets?.length && !demo)
    c.ship.push({
      id: uid('LP'),
      country: p.markets[0],
      mode: '海运',
      product: ['海派'],
      cargo: ['普货'],
      created: date,
      updated: date,
    });
  if (r.latest_order || r.ownership_status === 'CLOSED_CUSTOMER' || demo) {
    Object.assign(o, {
      life: '已成交客户',
      activity: '活跃',
      coop: '合作中',
      account: account(o.line, r.id),
      first: date,
      grade: c.grade,
    });
    o.account.opened = date;
    if (o.line === '海外仓')
      o.wms = {
        id: 'RK' + r.id,
        warehouse: '洛杉矶仓',
        inbound: 620,
        outbound: 511,
        stock: 109,
        orders: 385,
        time: stamp(-2),
      };
    else
      o.oms = {
        id: r.latest_order?.tracking_number || 'YS' + r.id,
        route: p.route || r.usual_routes,
        country: p.markets?.[0],
        product: '海派',
        qty: demo ? 80 : (p.volume?.[0] ?? 12),
        unit: 'CBM',
        kg: demo ? 12800 : 3200,
        count: demo ? 10 : 4,
        containers: 0,
        time: stamp(-2),
        status: '已签收',
      };
    o.account.finance = (o.line === '海外仓' ? ['仓储'] : ['头程', '尾程']).map((fee, j) => ({
      fee,
      entity: o.line + '结算主体',
      method: j ? '现结' : '月结',
      term: j ? '现结' : '30 天',
      currency: 'CNY',
      person: j ? '林霞' : '周敏',
      limit: j ? 0 : 500000,
      available: j ? 0 : 500000 - (r.credit?.balance_due || 0),
      due: j ? 0 : (r.credit?.balance_due ?? 0),
      overdue: 0,
      days: 0,
      risk: '正常',
    }));
    o.account.metrics = {
      month: demo ? 168000 : 56800,
      year: demo ? 1368000 : 278000,
      total: demo ? 2680000 : 469000,
      profit: demo ? 25200 : 8520,
      gross: demo ? 402000 : 70350,
      margin: '15%',
      currency: 'CNY',
    };
  }
  if (demo) {
    const b = ownership('海外仓', '华南区', '李强'),
      t = ownership('天图', '华南区', '张晓明');
    Object.assign(b, {
      account: account('海外仓', '00021'),
      life: '已成交客户',
      activity: '沉睡',
      coop: '暂停合作',
      since: date,
      first: date,
      wms: {
        id: 'CK20260918',
        warehouse: '洛杉矶仓',
        inbound: 0,
        outbound: 0,
        stock: 32,
        orders: 0,
        time: stamp(-80),
      },
    });
    b.account.opened = date;
    t.since = date;
    c.owners.push(b, t);
    c.ship = [
      {
        country: '美国',
        mode: '海运',
        product: ['海卡', '海派'],
        qty: 100,
        unit: 'CBM',
        origin: '华南',
        cargo: ['带电'],
        focus: ['价格', '稳定性'],
        service: ['清关', '尾程派送'],
      },
      { country: '英国', mode: '空运', product: ['空派'], qty: 2000, unit: 'KG', origin: '华南', focus: ['时效'] },
    ].map((v) => ({ ...v, id: uid('LP'), created: date, updated: date }));
    c.wh = [
      {
        id: uid('WP'),
        country: '美国',
        warehouse: '洛杉矶仓',
        business: ['一件代发', 'FBA补货'],
        qty: 5000,
        unit: '单',
        extra: ['换标'],
        last: ['快递'],
        created: date,
        updated: date,
      },
    ];
    c.follows.unshift({
      id: uid('FU'),
      own: o.id,
      channel: '微信',
      person: '陈总',
      contact: c.contacts[0]?.id,
      content: '确认美西补货节奏及英国样品空运需求。',
      outcome: '等待客户确认船期',
      time: stamp(-3),
      next: stamp(-1),
      action: '回访美西补货方案',
      by: '张晓明',
      created: stamp(-3),
    });
    c.qualification = {
      english: 'Sikeda Electronics',
      country: '中国',
      kind: '统一社会信用代码',
      number: 'DEMO-SKD-001',
      address: '深圳市南山区',
      files: '营业执照（演示）.pdf',
    };
    c.quotes.unshift({ id: 'XJ20260817001', own: o.id, name: '深圳 → 洛杉矶', status: '核价中', time: stamp(-1) });
  }
  if (r.id === 3) o.protect = stamp(6);
  if (r.id === 5) o.handover = true;
  if (r.id === 8) c.collab = '李强';
  if (r.id === 2) c.collab = '张晓明';
  return c;
}
export function validateProfile(row, wh, mapping = maps) {
  if (!row.country) return ['country', wh ? '请选择意向国家/地区' : '请选择目的国家/地区'];
  if (wh && !row.business?.length) return ['business', '请选择仓储业务类型'];
  if (wh && row.warehouse && mapping.warehouse[row.warehouse] !== row.country)
    return ['warehouse', '所选仓库与国家/地区不匹配'];
  if (!wh && row.mode && row.product?.some((p) => mapping.product[p] !== row.mode))
    return ['product', '所选产品与运输方式不匹配'];
  const has = row.qty != null && row.qty !== '';
  if (has !== Boolean(row.unit)) return ['qty', '请同时填写业务量及单位'];
  if (has && (!Number.isFinite(+row.qty) || +row.qty < 0)) return ['qty', '业务量不能为负数'];
}
export function transferError(c, o, action, to, config) {
  if (!o || (action === '领取' && o.state !== '公海中')) return '客户已被领取，请刷新后查看';
  if (['退回公海', '转移'].includes(action) !== active(o)) return '归属状态已变更，请刷新后查看';
  if (action === '退回公海') {
    if (c.deals.some((d) => d.own === o.id && ['进行中', '已暂停'].includes(d.status) && !d.handed))
      return '存在未完成交接的进行中商机，请先交接或关闭';
    if (!config.poolRules?.includes(o.line) || !o.handoverChecked)
      return '公海规则未配置或交接校验未完成，请联系管理员';
    if (o.protect > stamp() && !config.exempt) return '保护期至 ' + o.protect + '，暂不可退回';
    if (o.handover) return '业务交接未完成，暂不可退回';
  } else {
    if (!teams[o.org]?.includes(to) || config.disabled.includes(to) || o.rep === to)
      return '所选负责人不可分配，请重新选择';
  }
}
const match = (v, q) => !q || [q].flat().some((x) => [v].flat().includes(x));
const range = (value, a, b) =>
  (!a && !b) || (value != null && value !== '' && (!a || +value >= +a) && (!b || +value <= +b));
export function profileMatch(c, q) {
  return (
    (![q.country, q.mode, q.product, q.cargo, q.min, q.max, q.unit].some(Boolean) ||
      c.ship.some(
        (f) =>
          ['country', 'mode', 'product', 'cargo', 'unit'].every((k) => match(f[k], q[k])) &&
          range(f.qty, q.min, q.max),
      )) &&
    (![q.whCountry, q.warehouse, q.business, q.extra].some(Boolean) ||
      c.wh.some(
        (f) => match(f.country, q.whCountry) && ['warehouse', 'business', 'extra'].every((k) => match(f[k], q[k])),
      ))
  );
}
export function matchOwner(o, q) {
  return (
    ['line', 'org', 'dept', 'rep', 'state', 'activity', 'life'].every((k) => match(o[k], q[k])) &&
    match(stateOf(o), q.open) &&
    (!q.code || norm(o.account?.code).includes(norm(q.code))) &&
    (!q.actualUnit ||
      (o.oms &&
        [q.actualUnit].flat().some((unit) => {
          const key = { CBM: 'qty', KG: 'kg', 柜: 'containers', 票: 'count' }[unit];
          return !!key && range(o.oms[key], q.low, q.high);
        }))) &&
    range(o.account?.metrics?.month, q.r1, q.r2) &&
    range(o.account?.metrics?.profit, q.g1, q.g2)
  );
}
// V1.2 — derive activity and source views from stable IDs.
export function sourceRows(db, c) {
  return (db.leadCenter?.rows || []).filter(
    (l) =>
      l.life === '已转化' &&
      (l.customer === c.id ||
        (l.customer != null && c.legacy != null && String(l.customer) === String(c.legacy)) ||
        (!l.customer && c.leads.some((id) => String(id) === String(l.id)))),
  );
}
export function canReadLead(l, role, actor) {
  return role === 2 || (role === 0 && l.line === '天图') || (role === 1 && l.owner === actor);
}
export function sharedLoad(data) {
  if (!data.leadCenter) data.leadCenter = seedLeadCenter();
  data.config.grants.集团跟进 ??= '02';
  data.config.grants.主体核实 ??= '02';
  data.config.grants.历史补录 ??= '2';
  data.config.dict.type = unique([...data.config.dict.type, '未知']);
  for (const c of data.rows) {
    const history = new Set(sourceRows(data, c).flatMap((l) => l.history.map((f) => f.id)));
    c.follows = c.follows.filter((f) => !history.has(f.id));
  }
  return data;
}
export function recordSource(d, l, actor, type, reason = '') {
  if (d.refs.includes(l.id)) return false;
  d.refs.push(l.id);
  d.sourceLinks ??= [];
  d.sourceLinks.push({
    relationId: uid('REL'),
    conversionId: l.conversion?.conversionId || l.id,
    opportunityId: d.id,
    leadId: l.id,
    relationType: type,
    linkedAt: stamp(),
    linkedBy: actor,
    reason,
  });
  if (type === 'PRIMARY_CREATION') d.sourceLeadId = l.id;
  return true;
}
export function identityContacts(person) {
  return ['phone', 'wechat', 'email', 'whatsapp'].flatMap((k) => {
    let v = norm(person[k]);
    if (!v || v.includes('*')) return [];
    if (['phone', 'whatsapp'].includes(k)) v = v.replace(/[()\-]/g, '').replace(/^\+86/, '');
    return [k + '=' + v];
  });
}

function seedLeadCenter() {
  const who = '演示初始化',
    get = (k, d) => JSON.parse(localStorage.getItem(k) || 'null') ?? d;
  const now = () => new Date(Date.now() + 28800000).toISOString().slice(0, 19).replace('T', ' ');
  const people = ['张晓明', '李强', '王芳', '陈宇'],
    groups = ['天图', '天图', '安速', '海外仓'],
    team = (n) => ['天图华南组', '天图华南组', '安速销售组', '海外仓销售组'][people.indexOf(n)],
    line = (n) => groups[people.indexOf(n)];
  const stages = ['待跟进', '跟进中', '持续培育', '已转化', '已无效'],
    grades = ['A', 'B', 'C', 'D', '未评级'],
    biz = ['头程物流', '海外仓', '尾程物流'],
    serviceMap = { 头程运输: 0, 仓储: 1, 一件代发: 1, 海外中转: 1, 退换货: 1, 尾程派送: 2, 其他: -1 };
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
  const activeLead = (l) => stages.indexOf(l.life) < 3;

  const ref = window.__TIANTU_CRM_REFERENCE__,
    hist = get('tiantu_admin_lead_followups', {});
  const rows = get('tiantu_admin_leads', ref.leads).map((x) => {
    const l = fresh(),
      at = (t) => t?.replace('T', ' ').slice(0, 19),
      old = hist[x.id] || ref.lead_details?.[x.id]?.follow_ups || [];
    Object.assign(l, {
      id: String(x.id),
      no: 'XS' + String(x.id).padStart(6, '0'),
      name: x.company_name,
      type: x.company_name?.includes('同行') ? '同行' : '直客',
      owner: x.owner || '',
      line: line(x.owner) || '天图',
      origin: line(x.owner) || '天图',
      state: x.lead_status === 0 ? '公海中' : x.owner ? '已分配' : '待分配',
      life: x.lead_status === 2 ? '已转化' : x.lead_status === 3 ? '已无效' : x.follow_count ? '跟进中' : '待跟进',
      created: at(x.created_at),
      by: x.owner || '历史导入',
      source: lists.首次来源.includes(x.source) ? x.source : '历史资源',
      channel: '',
      legacy: x.source,
      pooled: at(x.created_at),
      assigned: x.owner ? at(x.created_at) : '',
      grade: grades.includes(x.grade) ? x.grade : '未评级',
      country: x.country,
      version: 1,
      contacts: [
        {
          id: uid('LC'),
          name: x.contact_name,
          phone: x.contact_mobile,
          email: x.email,
          primary: true,
          valid: '未验证',
        },
      ],
      customer: x.customer_id,
      converted: at(x.converted_at),
      invalid: at(x.invalid_at),
    });
    l.history = old
      .filter((f) => f.content && !['新建', '新建线索'].includes(f.status))
      .map((f) => ({
        id: f.id || uid('F'),
        time: at(f.created_at),
        content: f.content,
        method: f.method || f.follow_type,
        who: f.created_by || x.owner,
      }))
      .sort((a, b) => String(b.time).localeCompare(a.time));
    if (!l.history.length && x.latest_follow?.content)
      l.history.push({ id: uid('F'), time: at(x.last_followed), content: x.latest_follow.content, who: x.owner });
    if (l.history.length) l.contact = '已联系';
    if (x.next_follow_at && activeLead(l) && l.owner)
      l.tasks.push({
        id: uid('T'),
        state: '待完成',
        owner: l.owner,
        due: at(x.next_follow_at),
        text: x.next_task || '回访客户',
      });
    if (l.id === '6')
      Object.assign(l, {
        biz: ['头程物流', '海外仓'],
        service: ['头程运输', '一件代发'],
        dest: ['美国', '英国'],
        mode: ['海运'],
        grade: 'A',
        volumes: [
          { id: uid('V'), cat: '海运拼箱', min: '200', unit: 'CBM', period: '月', vs: '客户提供', note: '美国' },
          { id: uid('V'), cat: '一件代发', min: '300', unit: '单', period: '日', vs: '销售预估' },
        ],
      });
    return l;
  });
  for (const [i, name] of [
    '深圳朗森户外用品有限公司',
    '广州禾光家居贸易有限公司',
    '东莞远航电子有限公司',
    '宁波蓝湾服饰有限公司',
    '佛山青木供应链有限公司',
  ].entries()) {
    const l = fresh(),
      owner = ['张晓明', '张晓明', '', '李强', '李强'][i];
    Object.assign(l, {
      name,
      owner,
      version: 1,
      state: owner ? '已分配' : '待分配',
      type: i === 4 ? '同行' : '直客',
      source: '市场活动',
      channel: '展会',
      contacts: [
        {
          id: uid('LC'),
          name: '林经理',
          email: 'demo' + i + '@example.com',
          primary: true,
          valid: i === 0 ? '有效' : '未验证',
        },
      ],
      biz: ['头程物流'],
      dest: ['美国'],
      mode: ['海运'],
      assigned: owner ? now() : '',
      created: stamp(-i - 1) + ':00',
    });
    if (i === 0 || i === 3)
      Object.assign(l, {
        life: i ? '持续培育' : '跟进中',
        verify: i ? '未验证' : '已验证有效',
        contact: '已联系',
        grade: i ? 'B' : 'A',
        history: [
          {
            id: uid('F'),
            method: '微信',
            content: '已核实企业信息，了解美国海运需求。',
            who: owner,
            time: stamp(-1) + ':00',
          },
        ],
      });
    if (i === 4)
      Object.assign(l, { life: '已无效', verify: '已确认无效', invalid: now(), reason: '企业停止经营' });
    rows.push(l);
  }
  return {
    rows,
    limits: { 天图: 100, 安速: 100, 海外仓: 100 },
    dict: structuredClone(lists),
    channels: structuredClone(channels),
    disabled: [],
    permissions: {
      导入: [0, 1, 2, 3],
      导出: [0, 3],
      联系方式: [0, 1, 2, 3],
      跟进记录: [0, 1, 2, 3],
      关联客户: [0, 1, 2, 3],
      创建商机: [0, 1, 2, 3],
    },
    logs: [],
    imports: {},
    exports: [],
  };
}
