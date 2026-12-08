(function () {
  const storageKey = 'tiantu_crm_account_openings_v1';
  const roleKey = 'tiantu_crm_opening_role';
  const systems = { tiantu: '天图', ansu: '安速' };
  const roles = { support: '跟单', sales: '销售', finance: '财务' };
  const statuses = {
    draft: ['草稿', 'gray'], review: ['待财务审核', 'yellow'], returned: ['退回补件', 'red'],
    approved: ['待登记开户', 'blue'], opened: ['已开户', 'green'],
  };
  const levels = ['vip', '普通客户', '基础价格'];
  const switches = ['启用', '停用'];
  const contractOptions = ['未签订', '已签订'];
  const outsideTerms = ['现结', '周结', '半月结', '月结15天', '月结30天'];
  const insideTerms = ['现结', '周结', '半月结', '月结10天', '月结15天', '月结30天'];
  const companies = ['青岛天图', '深圳天图', '上海天图', '中山天图', '东莞天图', '义乌天图', '厦门天图', '宁波天图', '苏州天图', '广州天图', '汕头天图', '福州天图'];
  const field = (key, label, required = false, options) => ({ key, label, required, options });
  const forms = {
    tiantu: [
      field('customerName', '客户名称', true), field('level', '客户等级', true, levels),
      field('outsideTerm', '外部结算方式', true, outsideTerms), field('insideTerm', '内部结算方式', true, insideTerms),
      field('sales', '销售代表', true), field('finance', '财务代表', true),
      field('support', '跟单代表', true), field('businessUnit', '所属公司', true, companies),
      field('login', '登录账号', true), field('credit', '信用额度', true, 'number'),
      field('region', '省/市/区'), field('address', '详细地址', true),
      field('overdue', '逾期锁单', true, switches), field('bot', '机器人催款', true, ['开启', '关闭']),
      field('push', '推单类型', true, ['全量推单', '按需推单', '关闭推单']),
      field('billing', '计费时间节点', true, ['下单时间', '收货时间', '出库时间']),
      field('contract', '签订合同', true, contractOptions), field('remark', '备注', false, 'textarea'),
    ],
    ansu: [
      field('customerName', '客户简称', true), field('businessUnit', '经营单位', true),
      field('support', '跟单', true), field('sales', '业务员', true),
      field('paymentTerm', '账期', true), field('overdue', '逾期扣货', true, switches),
      field('finance', '财务', true), field('level', '客户等级', true),
      field('billing', '计费时间节点', true), field('showPrices', '展示单价与运费', true, ['是', '否']),
      field('contract', '签订合同', true, contractOptions),
    ],
  };
  const certification = {
    tiantu: [field('company', '公司名', true), field('tax', '统一社会信用代码', true), field('representative', '公司法人'), field('certPhone', '联系人电话', false, 'tel'), field('ansuDomain', '安速子域名')],
    ansu: [field('company', '公司名称', true), field('representative', '公司法人', true), field('address', '详细地址', true), field('tax', '营业执照号码', true)],
  };
  const commonContacts = [field('name', '联系人', true), field('phone', '联系电话', true, 'tel'), field('email', '邮箱', false, 'email'), field('address', '地址')];
  const tiantuContacts = [field('name', '联系人', true), field('position', '职务'), field('phone', '手机号', true, 'tel'), field('email', '邮箱', false, 'email'), field('qq', 'QQ'), field('wechat', '微信号'), field('address', '详细地址')];
  const extras = [field('shipper', '货物发送人', false, 'textarea'), field('notifyParty', '境外通知人', false, 'textarea')];
  const defaults = {
    tiantu: { credit: '0', bot: '开启', push: '全量推单', contract: '未签订' },
    ansu: { paymentTerm: '现结', overdue: '停用', level: '普通客户', billing: '拣货时间', showPrices: '是', contract: '未签订' },
  };
  const reviewChecks = [
    ['identityChecked', '已核对营业执照、主体名称及登记号码'],
    ['contactChecked', '已核对联系人及合同签订状态'],
    ['billingChecked', '已核对结算、计费和逾期处理设置'],
  ];
  const $ = id => document.getElementById(id);
  const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
  const now = () => new Date().toLocaleString('sv-SE').slice(0, 16);
  const customerName = customer => customer?.company_name || customer?.customer_name || '';
  const ownerName = customer => customer?.owner ? window.__TIANTU_CUSTOMER_ARCHIVES__.ownerName(customer.owner) : '';
  const pill = status => '<span class="badge badge-' + statuses[status][1] + '">' + statuses[status][0] + '</span>';
  const customers = new Map();
  const query = new URLSearchParams(location.search);
  let role = sessionStorage.getItem(roleKey) || 'support';
  if (!roles[role]) role = 'support';
  let records = [];
  let selectedStatus = 'all';
  let page = 1;
  let record;
  let pendingFile;
  let action;
  let busy = false;
  let toastTimer;
  const pageSize = 10;

  function seedRecords() {
    const examples = [
      [100102, 'tiantu', 'draft'], [100104, 'tiantu', 'review'], [100106, 'ansu', 'returned'],
      [100107, 'tiantu', 'approved'], [2, 'ansu', 'opened'], [1, 'tiantu', 'opened'],
    ];
    return examples.map(([customerId, system, status], index) => {
      const customer = customers.get(customerId);
      const company = customerName(customer);
      const date = '2026-12-0' + (5 - index % 4) + ' 10:30';
      const subject = { ...defaults[system], customerName: company, company, sales: ownerName(customer), support: '跟单演示员', finance: '财务演示员', level: '普通客户' };
      if (status !== 'draft') Object.assign(subject, {
        businessUnit: system === 'tiantu' ? '深圳天图' : '安速演示经营单位',
        outsideTerm: '月结15天', insideTerm: '月结10天', address: '演示注册地址',
        tax: 'DEMO-REG-' + index, representative: '演示法人', overdue: '停用',
        login: 'demo-opening-' + (index + 1), billing: system === 'tiantu' ? '收货时间' : '拣货时间',
        group: '演示对接群', contract: '已签订', contractRef: 'DEMO-HT-' + index,
      });
      const approval = ['approved', 'opened'].includes(status) ? { outsideTerm: subject.outsideTerm, insideTerm: subject.insideTerm, paymentTerm: subject.paymentTerm, credit: subject.credit, at: date } : null;
      const activation = status === 'opened' ? { code: 'DEMO-KH-' + index, login: subject.login, at: date } : null;
      const events = [{ event: '保存草稿', who: '跟单', at: date }];
      if (status !== 'draft') events.unshift({ event: '提交开户申请', who: '跟单', at: date });
      const reason = status === 'returned' ? '执照图片缺少右下角，请上传完整证照。' : '';
      if (reason) events.unshift({ event: '退回补件', who: '财务', at: date, note: reason });
      if (approval) events.unshift({ event: '审核通过', who: '财务', at: date });
      if (activation) events.unshift({ event: '登记账号启用', who: '财务', at: date, note: activation.code });
      return { id: 'opening-demo-' + (index + 1), number: 'KH-20261205-' + String(index + 1).padStart(3, '0'), customerId, system, status, subject,
        contacts: [{ name: customer?.contact_name || '演示联系人', phone: customer?.mobile || '+1 202-555-010' + index }],
        license: status === 'draft' ? null : { name: '演示营业执照.png', sample: true }, approval, activation, reason, events, version: 0, updatedAt: date };
    });
  }

  function readRecords() {
    const saved = localStorage.getItem(storageKey);
    return saved ? JSON.parse(saved) : seedRecords();
  }

  function isEditable(item) {
    return role !== 'finance' && ['draft', 'returned'].includes(item.status);
  }

  function renderList() {
    $('openingTabs').innerHTML = Object.entries({ ...statuses, all: ['全部'] }).map(([key, [label]]) => {
      const count = key === 'all' ? records.length : records.filter(item => item.status === key).length;
      return '<button type="button" data-status="' + key + '" aria-pressed="' + (selectedStatus === key) + '">' + label + '<span>' + count + '</span></button>';
    }).join('');
    const keyword = $('openingSearch').value.trim().toLowerCase();
    const system = $('openingSystem').value;
    const filtered = records.filter(item => (selectedStatus === 'all' || selectedStatus === item.status) && (!system || system === item.system)
      && (!$('openingContract').value || item.subject.contract === $('openingContract').value)
      && (!keyword || [item.subject.sales, item.subject.support, item.subject.businessUnit, item.number, item.subject.customerName, item.subject.company, item.activation?.code, item.activation?.login].join(' ').toLowerCase().includes(keyword)))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt) || b.number.localeCompare(a.number));
    const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
    page = Math.max(1, Math.min(page, pages));
    $('openingRows').innerHTML = filtered.slice((page - 1) * pageSize, page * pageSize).map(item => (
      '<tr><td><div class="deal-customer">' + escape(item.subject.customerName || item.subject.company || '未填写客户名称') + '</div>'
      + '<small>' + escape(item.activation?.code || item.subject.company || '—') + '</small></td><td class="deal-number">' + escape(item.number) + '</td>'
      + '<td>' + systems[item.system] + '</td><td>' + pill(item.status) + '</td><td>' + escape(item.subject.sales || '—') + '<small>' + escape(item.subject.support || '—') + '</small></td>'
      + '<td>' + escape(item.subject.businessUnit || '—') + '</td><td>' + escape((item.system === 'tiantu' ? item.subject.outsideTerm : item.subject.paymentTerm) || '—') + '</td>'
      + '<td>' + escape(item.subject.contract || '—') + '</td><td class="deal-date">'
      + escape(item.updatedAt) + '</td><td><button class="btn btn-outline btn-sm" type="button" data-open="' + escape(item.id) + '">' + (isEditable(item) ? '继续办理' : '查看详情') + '</button></td></tr>'
    )).join('') || '<tr><td class="deals-empty" colspan="10">暂无符合条件的开户申请</td></tr>';
    $('openingCount').textContent = '共 ' + filtered.length + ' 条';
    $('openingPage').textContent = '第 ' + page + ' / ' + pages + ' 页';
    $('openingPrev').disabled = page === 1;
    $('openingNext').disabled = page >= pages;
    $('newOpening').disabled = role === 'finance';
  }

  function control(descriptor, value = '', prefix = 'f.') {
    const { key, label, required, options } = descriptor;
    const name = escape(prefix + key);
    const choices = Array.isArray(options) ? [...new Set([...options, ...(value ? [value] : [])])] : null;
    const labelText = '<span>' + escape(label) + (required ? ' <b>*</b>' : '') + '</span>';
    const content = choices ? '<select name="' + name + '"><option value="">请选择</option>' + choices.map(choice => '<option value="' + escape(choice) + '"' + (choice === value ? ' selected' : '') + '>' + escape(choice) + '</option>').join('') + '</select>'
      : options === 'textarea' ? '<textarea name="' + name + '">' + escape(value) + '</textarea>'
      : '<input name="' + name + '" type="' + (options || 'text') + '" value="' + escape(value) + '"' + (options === 'number' ? ' min="0" step="0.01"' : '') + '>';
    return '<label class="deal-form-field' + (options === 'textarea' ? ' wide' : '') + '">' + labelText + content + '</label>';
  }

  function valuesGrid(descriptors, data, prefix, edit) {
    if (!edit) return '<dl class="deal-info">' + descriptors.map(({ key, label }) => '<div><dt>' + escape(label) + '</dt><dd>' + escape(data[key] || '—') + '</dd></div>').join('') + '</dl>';
    return '<div class="deal-form-grid">' + descriptors.map(descriptor => control(descriptor, data[descriptor.key], prefix)).join('') + '</div>';
  }

  function section(id, title, content, action = '') {
    return '<section class="deal-section" id="' + id + '"><div class="opening-section-heading"><h3>' + title + '</h3>' + action + '</div>' + content + '</section>';
  }

  function getCertification(system, subject) {
    return certification[system].concat(subject.contract === '已签订' ? [field('contractRef', '合同编号或签署凭证', true)] : []);
  }

  function contactFields(system) { return system === 'tiantu' ? tiantuContacts : commonContacts; }

  function renderContacts(edit) {
    const group = record.system === 'ansu' ? valuesGrid([field('group', '客户群名称', true)], record.subject, 'f.', edit) : '';
    const rows = record.contacts.map((contact, index) => '<div class="opening-contact"><div class="opening-section-heading"><strong>联系人 ' + (index + 1) + '</strong>'
      + (edit && record.contacts.length > 1 ? '<button class="btn btn-outline btn-sm" type="button" data-remove-contact="' + index + '">移除此联系人</button>' : '') + '</div>'
      + valuesGrid(contactFields(record.system), contact, 'c.' + index + '.', edit) + '</div>').join('');
    return section('openingContacts', '联系人', group + (rows || '<p>暂无联系人</p>'), edit ? '<button type="button" class="btn btn-outline btn-sm" id="addContact">＋ 新增联系人</button>' : '');
  }

  function renderLicense(edit) {
    const currentName = pendingFile?.name || record.license?.name || '';
    const button = record.license?.id && !pendingFile ? '<button class="btn btn-outline btn-sm" type="button" id="viewLicense">下载执照</button>' : '';
    return '<div class="opening-license"><strong>营业执照' + (edit ? ' <b>*</b>' : '') + '</strong>'
      + (edit ? '<input type="file" id="licenseInput" accept="image/jpeg,image/png,.jpg,.jpeg,.png" aria-label="上传营业执照"><small>JPG / PNG，单个文件不超过 5 MB。</small>' : '')
      + '<span id="licenseName">' + escape(currentName || '暂无文件') + '</span>' + button + '</div>';
  }

  function renderLinkage(edit) {
    const customer = customers.get(record.customerId);
    if (!edit) return section('openingLinkage', '开户系统', valuesGrid([field('system', '开户系统'), field('crm', 'CRM 客户')], { system: systems[record.system], crm: customerName(customer) || (record.customerId ? '客户档案不可用' : '未关联') }, '', false));
    const options = '<option value="">不关联 CRM 客户</option>' + [...customers].map(([id, customer]) => '<option value="' + id + '"' + (id === record.customerId ? ' selected' : '') + '>' + escape(customerName(customer)) + '</option>').join('');
    return section('openingLinkage', '开户系统', '<div class="deal-form-grid"><label class="deal-form-field"><span>开户系统 <b>*</b></span><select id="targetSystem" name="system">'
      + Object.entries(systems).map(([id, name]) => '<option value="' + id + '"' + (id === record.system ? ' selected' : '') + '>' + name + '</option>').join('')
      + '</select></label><label class="deal-form-field"><span>关联 CRM 客户</span><select id="linkedCustomer" name="customerId">' + options + '</select></label></div>');
  }

  function actionButton(key, label, primary) {
    return '<button type="button" class="btn ' + (primary ? 'btn-primary' : 'btn-outline') + '" data-opening-action="' + key + '">' + label + '</button>';
  }

  function renderDrawer(scroll = 0) {
    const edit = isEditable(record);
    const steps = ['资料填写', '财务审核', '登记开户', '通知客户'];
    const active = { draft: 0, returned: 0, review: 1, approved: 2, opened: 3 }[record.status];
    const completed = (index) => index < active || Boolean(record.notification);
    $('openingNumber').textContent = record.number || '';
    $('openingTitle').textContent = record.number ? record.subject.customerName || '开户申请' : '发起客户开户';
    $('openingSubtitle').textContent = systems[record.system] + ' · ' + statuses[record.status][0];
    $('openingError').hidden = true;
    const stepper = '<ol class="deal-steps opening-steps" aria-label="开户流程">' + steps.map((step, i) => '<li class="' + (completed(i) ? 'done' : i === active ? 'active' : '') + '">' + step + '</li>').join('') + '</ol>';
    const returned = record.status === 'returned' ? '<div class="deal-notice warning">退回原因：' + escape(record.reason) + '</div>' : '';
    const approved = record.approval && section('openingApproval', '审核结果', valuesGrid([
      field('approvedOutside', record.system === 'tiantu' ? '核准外部结算方式' : '核准账期'),
      ...(record.system === 'tiantu' ? [field('insideTerm', '核准内部结算方式'), field('credit', '核准信用额度')] : []),
      field('at', '审核时间'), field('note', '审核备注'),
    ], { ...record.approval, approvedOutside: record.approval.outsideTerm || record.approval.paymentTerm }, '', false));
    const activation = record.activation && section('openingActivation', '开户及通知结果', valuesGrid([field('code', '客户编码'), field('login', '登录账号'), field('at', '启用登记时间'), field('notified', '通知记录')], {
      ...record.activation, notified: record.notification ? record.notification.at + ' · ' + record.notification.channel : '待跟单确认通知',
    }, '', false));
    const history = record.events.length ? section('openingHistory', '操作记录', '<ul class="deal-timeline">' + record.events.map(event => '<li><strong>' + escape(event.event) + '</strong><small>' + escape(event.at) + ' · ' + escape(event.who) + '</small>' + (event.note ? '<p>' + escape(event.note) + '</p>' : '') + '</li>').join('') + '</ul>') : '';
    $('openingBody').innerHTML = stepper + returned + (activation || '') + (approved || '') + renderLinkage(edit && record.status === 'draft')
      + section('openingBasic', '基础信息', valuesGrid(forms[record.system], record.subject, 'f.', edit))
      + section('openingCertification', '认证资料', valuesGrid(getCertification(record.system, record.subject), record.subject, 'f.', edit) + renderLicense(edit))
      + renderContacts(edit) + (record.system === 'ansu' ? section('openingOther', '其他信息', valuesGrid(extras, record.subject, 'f.', edit)) : '') + history;
    $('openingBody').scrollTop = scroll;
    let buttons = '';
    if (edit) buttons = actionButton('draft', '保存草稿') + actionButton('submit', record.status === 'returned' ? '补件后提交' : '提交财务审核', true);
    if (role === 'finance' && record.status === 'review') buttons = actionButton('return', '退回补件') + actionButton('approve', '审核通过', true);
    if (role === 'finance' && record.status === 'approved') buttons = actionButton('activate', '登记账号启用', true);
    if (role === 'support' && record.status === 'opened' && !record.notification) buttons = actionButton('notify', '登记已通知客户', true);
    const hint = record.status === 'review' ? '待财务审核' : record.status === 'approved' ? '待财务登记账号启用' : record.status === 'opened' && !record.notification ? '待跟单通知客户' : '';
    $('openingFooter').innerHTML = '<small>' + escape(hint) + '</small>' + actionButton('close', '关闭') + buttons;
    if (!$('openingDrawer').open) $('openingDrawer').showModal();
  }

  function collectDraft() {
    const fields = new FormData($('openingForm'));
    const subject = { ...record.subject };
    const contacts = record.contacts.map(contact => ({ ...contact }));
    for (const [key, value] of fields) {
      const parts = key.split('.');
      if (parts[0] === 'f') subject[parts[1]] = value.trim();
      if (parts[0] === 'c') contacts[Number(parts[1])][parts[2]] = value.trim();
    }
    return { ...record, subject, contacts };
  }

  function useCustomer(item, id) {
    const customer = customers.get(id);
    if (!customer) return { ...item, customerId: null };
    const previous = customers.get(item.customerId);
    const subject = { ...item.subject };
    const priorName = customerName(previous);
    if (!subject.customerName || subject.customerName === priorName) subject.customerName = customerName(customer);
    if (!subject.company || subject.company === priorName) subject.company = customerName(customer);
    if (!subject.sales || subject.sales === ownerName(previous)) subject.sales = ownerName(customer);
    if (!subject.region || subject.region === previous?.archive_details?.region) subject.region = customer.archive_details?.region || window.__TIANTU_CUSTOMER_ARCHIVES__.profiles[id]?.region || '';
    const [first = {}, ...rest] = item.contacts;
    const contacts = [{ ...first,
      name: !first.name || first.name === previous?.contact_name ? customer.contact_name || '' : first.name,
      phone: !first.phone || first.phone === previous?.mobile ? customer.mobile || '' : first.phone,
      email: !first.email || first.email === previous?.archive_details?.email ? customer.archive_details?.email || '' : first.email,
    }, ...rest];
    return { ...item, customerId: id, subject, contacts };
  }

  function openRecord(id) {
    const item = records.find(entry => entry.id === id);
    if (!item) return;
    record = structuredClone(item);
    pendingFile = null;
    renderDrawer();
  }

  function newRecord(customerId = null) {
    if (role === 'finance') { toast('开户申请由销售或跟单发起'); return; }
    const system = 'tiantu';
    record = useCustomer({ status: 'draft', system, subject: { ...defaults[system] }, contacts: [{}], events: [] }, Number(customerId));
    pendingFile = null;
    renderDrawer();
  }

  function validateFile(file) {
    if (!/\.(jpe?g|png)$/i.test(file.name) || (file.type && !['image/jpeg', 'image/png'].includes(file.type))) throw new Error('营业执照请选择 JPG 或 PNG 图片');
    if (!file.size || file.size > 5 * 1024 * 1024) throw new Error('营业执照文件须大于 0 且不超过 5 MB');
  }

  function fileDatabase() {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open('tiantu-crm-opening-files', 1);
      request.onupgradeneeded = () => request.result.createObjectStore('licenses');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(new Error('无法读取本地文件存储，请重试'));
    });
  }

  async function putFile(id, file) {
    const db = await fileDatabase();
    try {
      await new Promise((resolve, reject) => {
        const tx = db.transaction('licenses', 'readwrite');
        if (file) tx.objectStore('licenses').put(file, id);
        else tx.objectStore('licenses').delete(id);
        tx.oncomplete = resolve;
        tx.onabort = tx.onerror = () => reject(new Error('营业执照未能保存，请重试'));
      });
    } finally { db.close(); }
  }

  async function downloadLicense() {
    try {
      const db = await fileDatabase();
      let file;
      try {
        file = await new Promise((resolve, reject) => {
          const request = db.transaction('licenses').objectStore('licenses').get(record.license.id);
          request.onsuccess = () => resolve(request.result);
          request.onerror = reject;
        });
      } finally { db.close(); }
      if (!file) throw new Error('此浏览器中找不到已保存的营业执照');
      const url = URL.createObjectURL(file);
      const link = document.createElement('a');
      link.href = url;
      link.download = record.license.name;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) { showError('openingError', error); }
  }

  function validateSubmission(item, file) {
    const needed = forms[item.system].concat(getCertification(item.system, item.subject), item.system === 'ansu' ? [field('group', '客户群名称', true)] : []);
    const missing = needed.find(({ key, required }) => required && !item.subject[key]);
    if (missing) throw new Error('请填写或选择「' + missing.label + '」');
    if (item.system === 'tiantu' && (!Number.isFinite(Number(item.subject.credit)) || Number(item.subject.credit) < 0)) throw new Error('信用额度须为大于或等于 0 的金额');
    if (!file && !item.license) throw new Error('请上传营业执照');
    item.contacts = item.contacts.filter(contact => Object.values(contact).some(Boolean));
    if (!item.contacts.length || item.contacts.some(contact => !contact.name || !contact.phone)) throw new Error('请为每位联系人填写姓名和联系电话，至少保留一位联系人');
    if (item.contacts.some(contact => contact.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact.email))) throw new Error('请检查联系人邮箱格式');
  }

  function verifyCurrent(items, item, allowed) {
    const saved = items.find(entry => entry.id === item.id);
    if (!saved || saved.version !== item.version || !allowed.includes(saved.status)) throw new Error('申请已更新，请关闭后重新打开');
    return saved;
  }

  const normalized = value => String(value || '').replace(/\s+/g, '').toUpperCase();
  function verifyUnique(items, item) {
    const tax = normalized(item.subject.tax);
    const duplicate = items.find(other => other.id !== item.id && other.system === item.system
      && ((tax && normalized(other.subject.tax) === tax) || (item.customerId && item.customerId === other.customerId)));
    if (duplicate) throw new Error('该客户在' + systems[item.system] + '已有开户申请 ' + duplicate.number);
  }

  function appendEvent(item, event, note = '') {
    const at = now();
    return { ...item, updatedAt: at, version: (item.version || 0) + 1, events: [{ event, note, who: roles[role], at }, ...item.events] };
  }

  function saveRecord(items, item) {
    const exists = items.some(entry => entry.id === item.id);
    records = exists ? items.map(entry => entry.id === item.id ? item : entry) : [...items, item];
    try { localStorage.setItem(storageKey, JSON.stringify(records)); }
    catch (error) { records = items; throw error; }
  }

  async function saveDraft(submit) {
    if (!isEditable(record) || busy) return;
    let stagedId = '';
    busy = true;
    $('openingError').hidden = true;
    try {
      let draft = collectDraft();
      const list = readRecords();
      if (draft.id) verifyCurrent(list, draft, ['draft', 'returned']);
      if (submit) validateSubmission(draft, pendingFile);
      else if (!draft.subject.customerName && !draft.subject.company) throw new Error('保存草稿前请填写客户名称');
      verifyUnique(list, draft);
      if (pendingFile) {
        validateFile(pendingFile);
        stagedId = crypto.randomUUID();
        await putFile(stagedId, pendingFile);
        draft.license = { id: stagedId, name: pendingFile.name };
      }
      const latest = readRecords();
      if (draft.id) verifyCurrent(latest, draft, ['draft', 'returned']);
      verifyUnique(latest, draft);
      if (!draft.id) {
        const day = now().slice(0, 10).replaceAll('-', '');
        const prefix = 'KH-' + day + '-';
        const next = Math.max(0, ...latest.filter(item => item.number.startsWith(prefix)).map(item => Number(item.number.slice(prefix.length)))) + 1;
        draft.id = crypto.randomUUID();
        draft.number = prefix + String(next).padStart(3, '0');
      }
      const previousAttachment = record.license?.id;
      const event = submit ? (draft.status === 'returned' ? '补件后提交财务审核' : '提交财务审核') : '保存草稿';
      draft = appendEvent({ ...draft, status: submit ? 'review' : draft.status }, event);
      saveRecord(latest, draft);
      pendingFile = null;
      stagedId = '';
      if (previousAttachment && previousAttachment !== draft.license?.id) putFile(previousAttachment, null).catch(() => {});
      record = draft;
      renderList();
      renderDrawer();
      toast(submit ? '已提交财务审核' : '开户草稿已保存');
    } catch (error) {
      if (stagedId) putFile(stagedId, null).catch(() => {});
      showError('openingError', error);
    } finally { busy = false; }
  }

  function openReview(key) {
    const config = {
      return: ['退回补件', [field('reason', '退回原因及补件要求', true, 'textarea')]],
      approve: ['审核通过', record.system === 'ansu'
        ? [field('paymentTerm', '核准账期', true), field('note', '审核备注', false, 'textarea')]
        : [field('outsideTerm', '核准外部结算方式', true, outsideTerms), field('insideTerm', '核准内部结算方式', true, insideTerms), field('credit', '核准信用额度', true, 'number'), field('note', '审核备注', false, 'textarea')]],
      activate: ['登记账号启用', [field('code', '客户编码', true), field('login', '登录账号', true)]],
      notify: ['登记已通知客户', [field('channel', '通知方式', true, ['客户群', '邮件', '电话', '其他']), field('note', '通知备注', false, 'textarea')]],
    };
    if (!config[key]) return;
    const [title, fields] = config[key];
    action = key;
    $('reviewTitle').textContent = title;
    $('reviewError').hidden = true;
    const checks = key === 'approve' ? '<div class="opening-review-checks">' + reviewChecks.map(([id, label]) => '<label><input type="checkbox" name="' + id + '"> ' + label + '</label>').join('') + '</div>' : '';
    const hint = key === 'activate' ? '<p class="deal-form-hint">填写目标系统中已启用的客户编码和登录账号。</p>' : key === 'notify' ? '<p class="deal-form-hint">在客户收到开户结果后登记通知方式。</p>' : '';
    $('reviewBody').innerHTML = hint + checks + valuesGrid(fields, key === 'approve' || key === 'activate' ? record.subject : {}, '', true);
    $('reviewSubmit').textContent = title;
    $('reviewDialog').showModal();
  }

  function review(event) {
    event.preventDefault();
    $('reviewError').hidden = true;
    try {
      const list = readRecords();
      const requiredStatus = { return: 'review', approve: 'review', activate: 'approved', notify: 'opened' }[action];
      const actor = action === 'notify' ? 'support' : 'finance';
      if (!requiredStatus || role !== actor) throw new Error('当前身份无法办理此操作');
      let item = verifyCurrent(list, record, [requiredStatus]);
      const data = Object.fromEntries([...new FormData($('reviewForm'))].map(([key, value]) => [key, value.trim()]));
      if (action === 'return') {
        if (!data.reason) throw new Error('请填写退回原因及补件要求');
        item = appendEvent({ ...item, status: 'returned', reason: data.reason }, '退回补件', data.reason);
      } else if (action === 'approve') {
        if (reviewChecks.some(([key]) => !data[key])) throw new Error('请完成全部财务核对项');
        verifyUnique(list, item);
        const required = item.system === 'ansu' ? ['paymentTerm'] : ['outsideTerm', 'insideTerm', 'credit'];
        if (required.some(key => !data[key])) throw new Error('请填写核准的结算和授信设置');
        if (item.system === 'tiantu' && (!Number.isFinite(Number(data.credit)) || Number(data.credit) < 0)) throw new Error('核准信用额度须为大于或等于 0 的金额');
        const { paymentTerm, outsideTerm, insideTerm, credit, note } = data;
        item = appendEvent({ ...item, status: 'approved', approval: { paymentTerm, outsideTerm, insideTerm, credit, note, at: now() } }, '审核通过', note);
      } else if (action === 'activate') {
        if (!data.code || !data.login) throw new Error('请填写客户编码和登录账号');
        verifyUnique(list, item);
        const matchingAccount = list.some(other => other.id !== item.id && other.system === item.system && other.activation
          && (normalized(other.activation.code) === normalized(data.code) || normalized(other.activation.login) === normalized(data.login)));
        if (matchingAccount) throw new Error('客户编码或登录账号在该系统中已登记');
        item = appendEvent({ ...item, status: 'opened', activation: { code: data.code, login: data.login, at: now() } }, '登记账号启用', data.code);
      } else {
        if (item.notification || !data.channel) throw new Error('请选择通知方式，已登记的通知无需重复办理');
        item = appendEvent({ ...item, notification: { channel: data.channel, at: now() } }, '登记已通知客户', [data.channel, data.note].filter(Boolean).join(' · '));
      }
      saveRecord(list, item);
      record = item;
      $('reviewDialog').close();
      renderList();
      renderDrawer();
      toast('开户办理结果已保存');
    } catch (error) { showError('reviewError', error); }
  }

  function showError(id, error) {
    $(id).hidden = false;
    $(id).textContent = error.message || '操作未保存，请重试';
  }

  function toast(message) {
    $('openingToast').textContent = message;
    $('openingToast').hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { $('openingToast').hidden = true; }, 2600);
  }

  function wireEvents() {
    $('openingRole').value = role;
    $('openingRole').addEventListener('change', event => { role = event.target.value; sessionStorage.setItem(roleKey, role); renderList(); });
    $('openingTabs').addEventListener('click', event => {
      const button = event.target.closest('[data-status]');
      if (!button) return;
      selectedStatus = button.dataset.status;
      page = 1;
      renderList();
      $('openingTabs').querySelector('[data-status="' + selectedStatus + '"]').focus();
    });
    for (const [id, name] of [['openingSearch', 'input'], ['openingSystem', 'change'], ['openingContract','change']]) $(id).addEventListener(name, () => { page = 1; renderList(); });
    $('openingReset').addEventListener('click', () => { $('openingSearch').value = ''; $('openingSystem').value = ''; $('openingContract').value = ''; selectedStatus = 'all'; page = 1; renderList(); });
    for (const [id, move] of [['openingPrev', -1], ['openingNext', 1]]) $(id).addEventListener('click', () => { page += move; renderList(); });
    $('openingRows').addEventListener('click', event => { const button = event.target.closest('[data-open]'); if (button) openRecord(button.dataset.open); });
    $('newOpening').addEventListener('click', () => newRecord(query.get('customer')));
    $('closeOpening').addEventListener('click', () => { if (!busy) $('openingDrawer').close(); });
    $('openingDrawer').addEventListener('cancel', event => { if (busy) event.preventDefault(); });
    $('openingFooter').addEventListener('click', event => {
      const button = event.target.closest('[data-opening-action]');
      if (!button || busy) return;
      const key = button.dataset.openingAction;
      if (key === 'close') $('openingDrawer').close();
      else if (key === 'draft' || key === 'submit') saveDraft(key === 'submit');
      else openReview(key);
    });
    $('openingBody').addEventListener('click', event => {
      const remove = event.target.closest('[data-remove-contact]');
      if (event.target.id === 'viewLicense') downloadLicense();
      if (!isEditable(record) || (event.target.id !== 'addContact' && !remove)) return;
      const scroll = $('openingBody').scrollTop;
      record = collectDraft();
      if (remove) record.contacts.splice(Number(remove.dataset.removeContact), 1);
      else record.contacts.push({});
      renderDrawer(scroll);
      if (!remove) $('openingBody').querySelector('[name="c.' + (record.contacts.length - 1) + '.name"]').focus();
    });
    $('openingBody').addEventListener('change', event => {
      if (!isEditable(record)) return;
      if (event.target.id === 'licenseInput') {
        const file = event.target.files[0];
        if (!file) return;
        try { validateFile(file); pendingFile = file; $('licenseName').textContent = file.name; $('openingError').hidden = true; $('viewLicense')?.remove(); }
        catch (error) { event.target.value = ''; showError('openingError', error); }
      } else if (event.target.id === 'targetSystem' || event.target.id === 'linkedCustomer' || event.target.name === 'f.contract') {
        const scroll = $('openingBody').scrollTop;
        record = collectDraft();
        if (event.target.id === 'targetSystem') {
          const system = event.target.value;
          const oldDefaults = defaults[record.system];
          const subject = { ...record.subject };
          for (const [key, value] of Object.entries(defaults[system])) {
            if (!subject[key] || subject[key] === oldDefaults[key]) subject[key] = value;
          }
          if (system === 'tiantu' && !['下单时间', '收货时间', '出库时间'].includes(subject.billing)) subject.billing = '';
          if (system === 'ansu' && !subject.billing) subject.billing = defaults.ansu.billing;
          record = { ...record, system, subject };
        }
        if (event.target.id === 'linkedCustomer') record = useCustomer(record, Number(event.target.value));
        renderDrawer(scroll);
      }
    });
    $('openingForm').addEventListener('submit', event => event.preventDefault());
    $('reviewForm').addEventListener('submit', review);
    for (const id of ['closeReview', 'cancelReview']) $(id).addEventListener('click', () => $('reviewDialog').close());
    window.addEventListener('storage', event => { if (event.key === storageKey) { records = readRecords(); renderList(); } });
  }

  async function init() {
    try {
      let page = 1;
      let result;
      do {
        const response = await fetch('/api/crm/customers?tab=all&page=' + page++ + '&page_size=100');
        result = await response.json();
        if (!result.ok) throw new Error('客户档案载入失败，请刷新重试');
        for (const customer of result.records) customers.set(Number(customer.id), customer);
      } while (customers.size < result.total && result.records.length);
      records = readRecords();
      wireEvents();
      renderList();
      if (query.has('opening')) openRecord(query.get('opening'));
      else if (query.has('customer')) {
        const id = Number(query.get('customer'));
        const matching = records.find(item => item.customerId === id && item.status !== 'opened');
        if (matching) openRecord(matching.id);
        else newRecord(id);
      }
    } catch (error) {
      $('newOpening').disabled = true;
      $('openingRows').innerHTML = '<tr><td colspan="10" class="deals-empty">' + escape(error.message || '开户列表载入失败，请刷新重试') + '</td></tr>';
    }
  }

  init();
})();
