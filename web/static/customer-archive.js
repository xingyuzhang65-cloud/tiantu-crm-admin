(function () {
  const { snapshot, ownerName } = window.__TIANTU_CUSTOMER_ARCHIVES__;
  const statuses = [
    { label: '已签收', tone: 'green', event: '目的仓签收，POD 已回传', documents: '装箱单已核；已回传签收凭证', age: 12 },
    { label: '运输中', tone: 'blue', event: '已离开起运地，干线运输中', documents: '装箱单、发票已核；等待目的段资料', age: 4 },
    { label: '待发运', tone: 'gray', event: '已登记发运，等待交仓', documents: '待核对发运批次资料', age: 0 },
    { label: '异常', tone: 'red', event: '等待处理', documents: '跟进异常资料', age: 2 },
  ];

  const profileFields = [
    ['region', '所在地'], ['channel', '经营渠道'], ['markets', '主营国家'],
    ['cargo', '主营货物'], ['route', '常用线路'], ['backup', '备选线路'], ['service', '合作服务'],
    ['frequency', '发货频率'], ['qualifications', '出口资质'], ['documents', '资料要求'], ['delivery', '交付偏好'],
  ];

  const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
  const number = value => Number(value).toLocaleString('zh-CN', { maximumFractionDigits: 1 });
  const currency = value => '¥' + Number(value).toLocaleString('zh-CN', { maximumFractionDigits: 0 });
  const signed = value => (value > 0 ? '+' : '') + number(value);
  const badge = (label, tone = 'blue') => `<span class="badge badge-${tone}">${escape(label)}</span>`;
  const empty = label => `<p class="archive-empty">${escape(label)}</p>`;
  const date = (days, base = snapshot) => new Date(Date.parse(base + 'T00:00:00Z') + days * 86400000).toISOString().slice(0, 10);

  function fields(entries) {
    return `<dl class="archive-fields">${entries.map(([label, value]) => `<div><dt>${escape(label)}</dt><dd>${escape(value === undefined || value === null || value === '' ? '—' : value)}</dd></div>`).join('')}</dl>`;
  }

  function section(id, title, body, subtitle = '') {
    return `<section id="${id}" class="archive-section panel"><div class="archive-section-heading"><h2>${title}</h2>${subtitle ? `<span>${subtitle}</span>` : ''}</div>${body}</section>`;
  }

  function shipmentRows(customer, profile) {
    let sequence = 0;
    const activeDays = Math.max(1, profile.counts[0] + profile.counts[1]);
    return statuses.flatMap((status, key) => Array.from({ length: profile.counts[key] }, (_, index) => {
      const booked = date(-status.age - index);
      const arrival = date(key === 0 ? 6 + index % 3 : key === 3 ? 5 + index : 7 + index, booked);
      return {
        id: `YS-${String(customer.id).padStart(6, '0')}-${String(++sequence).padStart(2, '0')}`,
        booked, arrival, status, key,
        event: key === 3 ? profile.exception : status.event,
        volume: profile.volume[1] ? Math.max(0.1, profile.volume[1] / activeDays * (1 + (index % 3 - 1) * 0.12)) : null,
      };
    })).sort((a, b) => b.booked.localeCompare(a.booked) || a.id.localeCompare(b.id));
  }

  function volumeCard(profile) {
    const [previous, current] = profile.volume;
    const delta = Math.round((current - previous) * 10) / 10;
    const percent = previous ? Math.round(delta / previous * 1000) / 10 : null;
    const label = percent === null ? (current ? '本期新增出货' : '两期暂无出货') : signed(percent) + '%';
    const tone = delta < 0 ? 'red' : delta > 0 ? 'green' : 'gray';
    const maximum = Math.max(previous, current, 1);
    return section('archive-volume', '货量环比', `<div class="archive-emphasis">${badge(label, tone)} <span>变化 ${signed(delta)} m³</span></div>
      <div class="archive-bars">${[["10 月", previous], ["11 月", current]].map(([month, amount], index) => `<div><span>${month}</span><div class="archive-track"><i class="${index ? 'current' : ''}" style="width:${amount / maximum * 100}%"></i></div><strong>${number(amount)} m³</strong></div>`).join('')}</div>
      <p class="archive-note">按实际出运体积统计。${previous === 0 ? '上期为 0，环比百分比无计算基数。' : '环比 =（本期 − 上期）÷ 上期。'}</p>`, '2026 年 · 完整自然月');
  }

  function orderCard(profile, shipments) {
    const completed = shipments.length ? Math.round(profile.counts[0] / shipments.length * 1000) / 10 : null;
    const breakdown = statuses.map((status, key) => `<a class="archive-order-status" href="#archive-shipments" data-order-filter="${key}">${badge(status.label, status.tone)}<strong>${profile.counts[key]} 票</strong></a>`).join('');
    return section('archive-orders', '近30天订单', `<div class="archive-emphasis"><strong>${shipments.length} <small>票</small></strong><span>${completed === null ? '暂无订单' : '签收占比 ' + number(completed) + '%'}</span></div>
      <div class="archive-order-breakdown">${breakdown}</div>
      <p class="archive-note">按客户下单日统计，状态取截至 ${snapshot} 的最新记录。</p>`, `${date(-29)} 至 ${snapshot}`);
  }

  function opportunityCard(customer, profile) {
    if (!profile.opportunity) return section('archive-opportunity', '商机', empty('暂无进行中的商机'));
    const [name, stage, amount, probability, close, action] = profile.opportunity;
    return section('archive-opportunity', '商机', `<div class="archive-title-row"><h3>${escape(name)}</h3>${badge(stage)}</div>
      ${fields([['预计金额', currency(amount)], ['预计赢率', probability + '%'], ['加权金额', currency(amount * probability / 100)], ['预计成交', close.length === 5 ? '2026-' + close : close], ['负责人', ownerName(customer.owner)]])}
      <p class="archive-next"><strong>下一步</strong> ${escape(action)}</p>`, ['已赢单','已失单'].includes(stage) ? '已结束 1 项' : '进行中 1 项');
  }

  function creditCard(profile) {
    if (!profile.credit) return section('archive-credit', '授信概况', empty('暂无已审批的授信记录'));
    const [limit, used, overdue, term] = profile.credit;
    const available = Math.max(0, limit - used);
    const utilization = limit ? Math.round(used / limit * 1000) / 10 : 0;
    const status = overdue ? badge('存在逾期', 'red') : limit ? badge('无逾期', 'green') : badge('额度为零', 'gray');
    return section('archive-credit', '授信概况', `<div class="archive-title-row"><h3>${term ? `${term} 天账期` : '暂无账期'}</h3>${status}</div>
      ${fields([['授信额度', currency(limit)], ['已占用', currency(used)], ['可用额度', currency(available)], ['逾期金额', currency(overdue)]])}
      ${limit ? `<div class="archive-credit-bar"><span>额度使用率 ${number(utilization)}%</span><div class="archive-track"><i class="${overdue ? 'risk' : 'current'}" style="width:${Math.min(100, utilization)}%"></i></div></div>` : ''}`, '人民币 CNY');
  }

  function quotationCard(customer, profile) {
    if (!profile.quote) return section('archive-quotes', '报价记录', empty('暂无报价记录'));
    const [amount, tradeTerm, state] = profile.quote;
    const issued = state === '已失效' ? '2026-11-18' : '2026-12-02';
    const validUntil = state === '已失效' ? '2026-11-30' : '2026-12-16';
    const statusTone = state === '已接受' ? 'green' : state === '已失效' ? 'gray' : 'yellow';
    const latest = `<tr><td>YS-BJ-${customer.id}-02<br><small>V2 · ${issued}</small></td><td>${escape(profile.route)}<br><small>${escape(profile.cargo)}</small></td><td>${escape(tradeTerm)}<br><small>${escape(profile.service)}</small></td><td>${currency(amount)} CNY</td><td>${validUntil}</td><td>${badge(state, statusTone)}</td></tr>`;
    const original = `<tr><td>YS-BJ-${customer.id}-01<br><small>V1 · ${date(-3, issued)}</small></td><td>${escape(profile.route)}<br><small>初次报价</small></td><td>${escape(tradeTerm)}</td><td>${currency(Math.round(amount * 1.04 / 10) * 10)} CNY</td><td>${issued}</td><td>${badge('已被 V2 替代', 'gray')}</td></tr>`;
    return section('archive-quotes', '报价记录', `<div class="table-wrap"><table class="archive-table"><thead><tr><th>报价单／版本</th><th>线路与货物</th><th>条款与服务</th><th>报价金额</th><th>有效期至</th><th>状态</th></tr></thead><tbody>${latest}${original}</tbody></table></div>`, '含历史版本');
  }

  function shipmentTable(profile, records) {
    if (!records.length) return empty('暂无匹配运单');
    return `<div class="table-wrap"><table class="archive-table"><thead><tr><th>运单／下单日</th><th>线路与货物</th><th>状态／到达时间</th><th>运踪节点</th><th>资料状态</th></tr></thead><tbody>${records.map(record => `<tr>
      <td>${escape(record.id)}<br><small>${record.booked}</small></td>
      <td>${escape(profile.route)}<br><small>${escape(profile.cargo)}${record.volume ? ` · ${number(record.volume)} m³` : ''}</small></td>
      <td>${badge(record.status.label, record.status.tone)}<br><small>${record.key === 0 ? '实到' : '预计'} ${record.arrival}</small></td>
      <td>${escape(record.event)}</td><td>${escape(record.status.documents)}</td>
    </tr>`).join('')}</tbody></table></div>`;
  }

  function shipmentCard(profile, shipments) {
    if (!shipments.length) return section('archive-shipments', '最近运单', empty('近 30 天暂无运单记录'));
    const options = statuses.map((status, index) => `<option value="${index}">${status.label}（${profile.counts[index]}）</option>`).join('');
    const body = `<div class="archive-table-tools"><label for="archive-shipment-filter">运单状态</label><select id="archive-shipment-filter"><option value="recent">最近 5 票</option><option value="all">全部 ${shipments.length} 票</option>${options}</select><span id="archive-shipment-count" aria-live="polite"></span></div><div id="archive-shipment-table"></div>`;
    return section('archive-shipments', '最近运单', body, `近 30 天 ${shipments.length} 票`);
  }

  function notices(profile) {
    const [previous, current] = profile.volume;
    const change = previous ? Math.round((current - previous) / previous * 1000) / 10 : null;
    const items = [];
    if (profile.credit?.[2]) items.push(['archive-credit', `逾期 ${currency(profile.credit[2])}，复核回款安排`]);
    if (profile.counts[3]) items.push(['archive-shipments', `${profile.counts[3]} 票异常，查看运踪节点与待补资料`, 3]);
    if (change !== null && change <= -20) items.push(['archive-volume', `货量下降 ${number(Math.abs(change))}%，核对近期发运计划`]);
    if (profile.quote?.[2] === '已失效') items.push(['archive-quotes', '最近一版报价已失效，复核是否重新报价']);
    if (!items.length && profile.opportunity) items.push(['archive-opportunity', profile.opportunity[5]]);
    return items.length ? `<div class="archive-notices"><strong>待关注</strong><ul>${items.map(([id, label, filter]) => `<li><a href="#${id}"${filter === undefined ? '' : ` data-order-filter="${filter}"`}>${escape(label)}</a></li>`).join('')}</ul></div>` : '';
  }

  function editableValues(customer, profile, legacyFields) {
    const original = Object.fromEntries(legacyFields);
    return {
      company_name: customer.company_name || customer.customer_name,
      contact_name: customer.contact_name,
      source_description: customer.source_description,
      mobile: customer.mobile ?? original['电话'],
      email: customer.email || original['邮箱'],
      region: profile?.region,
      channel: profile?.channel,
      markets: profile?.markets?.join('、'),
      cargo: profile?.cargo || customer.main_category,
      route: profile?.route || customer.usual_routes,
      backup: profile?.backup,
      service: profile?.service,
      frequency: original['发货频率'] || customer.shipping_frequency,
      qualifications: original['出口资质'],
      documents: profile?.documents,
      delivery: profile?.delivery,
      ...customer.archive_details,
    };
  }

  function editArchive(values, save) {
    const inputs = [
      ['company_name', '公司名称', 'text', true], ['contact_name', '主要联系人'],
      ['mobile', '电话', 'tel'], ['email', '邮箱', 'email'], ['source_description', '来源说明'], ...profileFields,
    ];
    const controls = inputs.map(([key, label, type = 'text', required]) => {
      const value = values[key] === '-' ? '' : values[key];
      const attrs = key === 'markets' ? ' placeholder="多个国家用顿号或逗号分隔"' : '';
      return `<label class="archive-edit-field"><span>${escape(label)}${required ? ' *' : ''}</span><input name="${key}" type="${type}" value="${escape(value)}"${required ? ' required' : ''}${attrs}></label>`;
    }).join('');
    window.openModal(`<h3>编辑档案</h3><form id="archiveEditForm"><div class="archive-edit-grid">${controls}</div><div class="modal-actions"><button type="button" class="btn btn-outline" onclick="closeModal()">取消</button><button type="submit" class="btn btn-primary">保存档案</button></div></form>`);
    const form = document.getElementById('archiveEditForm');
    form.elements.company_name.focus();
    form.elements.company_name.addEventListener('input', event => event.target.setCustomValidity(''));
    form.addEventListener('submit', event => {
      event.preventDefault();
      const values = Object.fromEntries(Array.from(new FormData(form), ([key, value]) => [key, value.trim()]));
      if (!values.company_name) {
        form.elements.company_name.setCustomValidity('请输入公司名称');
        form.elements.company_name.reportValidity();
        return;
      }
      values.markets = Array.from(new Set(values.markets.split(/[、,，]+/).map(country => country.trim()).filter(Boolean))).join('、');
      if (save(values)) window.closeModal();
    });
  }

  function conversionRecords(customer) {
    const contacts=(customer.contacts || []).filter(person=>person.id!==customer.primary_contact_id);
    const extras=window.__TIANTU_CUSTOMER_ARCHIVES__.extraOpportunities(customer.id);
    const extraContacts=contacts.length ? section('archive-contacts','其他联系人',
      contacts.map(person=>fields([['姓名',person.name],['手机号',person.mobile],['邮箱',person.email]])).join('')) : '';
    const extraDeals=extras.length ? section('archive-extra-deals','其他商机',
      extras.map(({value})=>fields([['商机名称',value[0]],['当前阶段',value[1]],['预计金额',currency(value[2])],
        ['预计赢率',value[3]+'%'],['预计成交日',value[4]],['下一步',value[5]]])).join(''),
      `<a target="_top" href="/tiantu-crm-admin/web/?tab=customer-operations&amp;view=opportunities&amp;customer=${Number(customer.id)}">商机管理</a>`) : '';
    return extraContacts+extraDeals;
  }

  function render(root, customer, profile, legacyFields = [], save) {
    const values = editableValues(customer, profile, legacyFields);
    const shipments = profile ? shipmentRows(customer, profile) : [];
    const detailFields = profileFields.map(([key, label]) => [label, values[key] || (key === 'markets' ? '未登记' : '')]);
    const openingQuery = new URLSearchParams({ customer: customer.id });
    const openingLink = '<a class="btn archive-opening-button" target="_top" href="/tiantu-crm-admin/web/deals/?' + escape(openingQuery) + '">发起开户</a>';
    const editButton = save ? '<button type="button" class="btn archive-edit-button" id="archive-edit-button">编辑档案</button>' : '';
    root.classList.add('customer-archive');
    root.innerHTML = `<div class="archive-intro"><div><h2>客户档案</h2>${profile ? `<span>演示数据 · 截至 ${snapshot}</span>` : ''}</div><div class="archive-intro-actions">${profile ? '<nav aria-label="客户档案导航"><a href="#archive-profile">基本资料</a><a href="#archive-volume">业务指标</a><a href="#archive-opportunity">商机与授信</a><a href="#archive-quotes">报价与运单</a></nav>' : ''}<a class="btn btn-outline btn-sm" target="_top" href="/tiantu-crm-admin/web/?tab=customer-operations&amp;customer=${customer.id}">客户运营</a>${openingLink}${editButton}</div></div>
      ${profile ? notices(profile) : ''}
      ${section('archive-profile', '企业资料与运输偏好', fields([
        ['客户编号', customer.id], ['客户类型', (customer.tags || [])[1]], ['客户归属', ownerName(customer.owner)],
        ['客户来源', customer.source], ...(customer.acquisition_channel ? [['获客渠道', customer.acquisition_channel]] : []), ['来源说明', values.source_description], ['主要联系人', values.contact_name], ['电话', values.mobile], ['邮箱', values.email], ...detailFields,
      ]))}
      ${conversionRecords(customer)}
      ${profile ? `<div class="archive-columns">${volumeCard(profile)}${orderCard(profile, shipments)}</div>
      <div class="archive-columns">${opportunityCard(customer, profile)}${creditCard(profile)}</div>
      ${quotationCard(customer, profile)}${shipmentCard(profile, shipments)}` : (window.__TIANTU_CUSTOMER_ARCHIVES__.opportunityFor(customer.id) ? opportunityCard(customer, {opportunity:window.__TIANTU_CUSTOMER_ARCHIVES__.opportunityFor(customer.id)}) : '')}`;

    if (save) root.querySelector('#archive-edit-button').addEventListener('click', () => editArchive(values, save));

    const filter = root.querySelector('#archive-shipment-filter');
    if (!filter) return;
    const count = root.querySelector('#archive-shipment-count');
    const table = root.querySelector('#archive-shipment-table');
    function showShipments() {
      const records = filter.value === 'recent' ? shipments.slice(0, 5) : filter.value === 'all' ? shipments : shipments.filter(record => record.key === Number(filter.value));
      count.textContent = `显示 ${records.length} 票`;
      table.innerHTML = shipmentTable(profile, records);
    }
    filter.addEventListener('change', showShipments);
    root.querySelectorAll('[data-order-filter]').forEach(link => link.addEventListener('click', () => {
      filter.value = link.dataset.orderFilter;
      showShipments();
    }));
    showShipments();
  }

  window.crmArchiveShipments = shipmentRows;
  window.renderCustomerArchive = render;
})();
