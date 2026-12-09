(() => {
  const { stages, categories, staff, getTickets, addTicket, updateTicket, previousReplies } = window.crmWorkorders;
  const templates = [
    ['收到反馈', '您好，感谢您的反馈。我们已收到您的工单，正在为您排查处理中。'],
    ['已定位待修复', '您的问题我们已经定位到原因，正在制定解决方案，预计1-2个工作日内修复。'],
    ['已修复', '您好，该问题已在最新版本中修复，请您刷新页面后重试。如仍有问题请随时联系我们。'],
    ['已转产品评估', '您好，您提出的需求我们已经记录并转交给产品团队评估，评估结果我们会及时同步给您。'],
    ['已处理待确认', '已为您处理完毕，请确认是否还有其他需要帮助的地方。'],
  ];
  const queueFilters = {
    staff: [
      ['我的待办', (ticket, person) => ticket.state === 'working' && ticket.handler === person],
      ['我的经办', (ticket, person) => ticket.handledBy.includes(person)],
      ['组内未分配', ticket => ticket.state === 'pending'],
      ['全量工单库', () => true],
    ],
    client: [
      ['待处理', ticket => ticket.state === 'pending'],
      ['处理中', ticket => ticket.state === 'working'],
      ['全部', () => true],
    ],
  };

  const get = id => document.getElementById(id);
  const mainStatus = get('workorderStatus');
  const detailError = get('ticketDetailError');
  const detailStatus = get('ticketDetailStatus');
  const dialog = get('ticketDialog');
  const replyInput = get('ticketReplyText');
  const staffSelect = get('currentStaff');
  let tickets = [];
  let view = 'staff';
  let selectedFilter = 0;
  let activeTicket;
  let withdrawTicket;
  let saving = false;

  const categoryLabel = ticket => [ticket.category, ticket.subcategory].filter(Boolean).join(' / ');
  const formatTime = timestamp => new Date(timestamp).toLocaleString('zh-CN', { hour12: false });
  const canWork = (ticket, person) => ticket.state === 'working' && ticket.handler === person;
  const visibleTickets = () => {
    const keyword = get('ticketKeyword').value.trim().toLowerCase();
    return tickets.filter(ticket => queueFilters[view][selectedFilter][1](ticket, staffSelect.value)
      && (!get('ticketKind').value || ticket.category === get('ticketKind').value)
      && (!get('ticketState').value || ticket.state === get('ticketState').value)
      && [ticket.id,ticket.waybill,ticket.description,view === 'staff' ? ticket.company : ''].join(' ').toLowerCase().includes(keyword));
  };
  const setStatus = (message, isError = false) => {
    mainStatus.textContent = message;
    mainStatus.classList.toggle('ticket-error', isError);
  };

  function button(label, onClick, primary = false) {
    const control = document.createElement('button');
    control.type = 'button';
    control.className = 'btn btn-sm ' + (primary ? 'btn-primary' : 'btn-outline');
    control.textContent = label;
    control.addEventListener('click', onClick);
    return control;
  }

  function setOptions(select, values, placeholder) {
    select.replaceChildren();
    if (placeholder) select.add(new Option(placeholder, ''));
    for (const value of values) select.add(new Option(value, value));
  }

  function renderList() {
    const admin = view === 'staff';
    get('ticketKeyword').placeholder = admin ? '工单号、运单号、客户或问题描述' : '工单号、运单号或问题描述';
    get('newTicket').hidden = admin;
    get('staffControls').hidden = !admin;
    get('companyColumn').hidden = !admin;
    get('handlerColumn').hidden = !admin;
    for (const tab of document.querySelectorAll('[data-view]')) {
      const selected = tab.dataset.view === view;
      tab.setAttribute('aria-pressed', selected);
      tab.classList.toggle('btn-primary', selected);
      tab.classList.toggle('btn-outline', !selected);
    }

    const filters = get('ticketFilters');
    filters.replaceChildren();
    for (const [index, [label, matches]] of queueFilters[view].entries()) {
      const count = tickets.filter(ticket => matches(ticket, staffSelect.value)).length;
      const filter = button(label + ' ' + count, () => {
        selectedFilter = index;
        setStatus('');
        renderList();
      }, selectedFilter === index);
      filter.setAttribute('aria-pressed', selectedFilter === index);
      filters.append(filter);
    }

    const rows = get('ticketRows');
    rows.replaceChildren();
    const visible = visibleTickets();
    get('exportTickets').disabled = !visible.length;
    if (!visible.length) {
      const cell = rows.insertRow().insertCell();
      cell.colSpan = admin ? 9 : 7;
      cell.className = 'ticket-empty';
      cell.textContent = '当前列表暂无工单。';
    }
    for (const ticket of visible) {
      const row = rows.insertRow();
      row.insertCell().textContent = ticket.id;
      row.insertCell().textContent = categoryLabel(ticket);
      if (admin) row.insertCell().textContent = ticket.company;
      row.insertCell().textContent = ticket.waybill || '—';
      const summary = document.createElement('div');
      summary.className = 'list-summary'; summary.textContent = ticket.description || '—';
      summary.title = summary.textContent;
      row.insertCell().append(summary);
      const [label, color] = stages[ticket.state];
      const badge = document.createElement('span');
      badge.className = 'badge badge-' + color;
      badge.textContent = label;
      row.insertCell().append(badge);
      if (admin) row.insertCell().textContent = ticket.handler || '未分配';
      row.insertCell().textContent = formatTime(ticket.updatedAt);
      const actions = row.insertCell();
      const actionLabel = admin && (ticket.state === 'pending' || canWork(ticket, staffSelect.value)) ? '处理' : '查看';
      actions.append(button(actionLabel, () => openTicket(ticket)));
      if (!admin && ticket.state === 'pending') actions.append(button('撤回', () => askWithdraw(ticket)));
    }
  }

  async function refreshTickets() {
    try {
      tickets = await getTickets();
      renderList();
    } catch {
      setStatus('工单列表读取失败，请刷新页面后重试。', true);
    }
  }

  function downloadFile(file, name) {
    const url = URL.createObjectURL(file);
    const link = document.createElement('a');
    link.href = url;
    link.download = name;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function renderDetails(ticket) {
    const admin = view === 'staff';
    const person = staffSelect.value;
    const context = [ticket.company];
    if (ticket.waybill) context.push('关联运单 ' + ticket.waybill);
    if (ticket.contact) context.push('联系方式 ' + ticket.contact);
    if (admin) context.push('当前处理人 ' + (ticket.handler || '未分配'));
    if (admin && ticket.transfers.length) {
      const latest = ticket.transfers.at(-1);
      context.push(latest.from + ' → ' + latest.to + (latest.note ? '（' + latest.note + '）' : ''));
    }
    get('ticketNumber').textContent = ticket.id + ' · ' + stages[ticket.state][0];
    get('ticketTitle').textContent = categoryLabel(ticket);
    get('ticketContext').textContent = context.join(' · ');
    get('ticketDescription').textContent = ticket.description;
    const attachments = get('ticketAttachments');
    attachments.replaceChildren();
    for (const file of ticket.attachments) {
      const item = document.createElement('li');
      item.append(button(file.name + ' 下载', () => downloadFile(file, file.name)));
      attachments.append(item);
    }
    const replies = [...ticket.replies, ...previousReplies(ticket.id)].sort((a, b) => b.savedAt - a.savedAt);
    const history = get('ticketReplies');
    history.replaceChildren();
    get('ticketReplyHistoryEmpty').textContent = replies.length ? '' : '暂无客服处理说明。';
    for (const reply of replies) {
      const item = document.createElement('li');
      const meta = document.createElement('div');
      meta.className = 'ticket-meta';
      const author = admin ? (reply.author || '客服') : '客服';
      meta.textContent = formatTime(reply.savedAt) + ' · ' + author + ' · ' + (reply.resolution ? '处理结果' : '处理说明');
      const text = document.createElement('p');
      text.textContent = reply.text;
      item.append(meta, text);
      history.append(item);
    }
    get('acceptSection').hidden = !(admin && ticket.state === 'pending');
    get('staffActions').hidden = !(admin && canWork(ticket, person));
    get('clientActions').hidden = admin || ticket.state !== 'resolved';
  }

  function openTicket(ticket) {
    activeTicket = ticket;
    get('ticketReplyForm').reset();
    get('ticketTransferForm').reset();
    setOptions(get('transferTo'), staff.filter(person => person !== staffSelect.value), '请选择转交对象');
    detailError.textContent = '';
    detailStatus.textContent = '';
    renderDetails(ticket);
    dialog.showModal();
  }

  function askWithdraw(ticket) {
    withdrawTicket = ticket;
    get('withdrawMessage').textContent = '确认撤回工单 ' + ticket.id + '？撤回后可在「全部」查看。';
    get('withdrawError').textContent = '';
    get('withdrawDialog').showModal();
  }

  async function submit(button, errorBox, operation, onSuccess) {
    if (saving) return;
    saving = true;
    button.disabled = true;
    errorBox.textContent = '';
    try {
      const result = await operation();
      onSuccess(result);
      await refreshTickets();
    } catch (error) {
      errorBox.textContent = error instanceof Error && error.name === 'Error'
        ? error.message : '工单保存失败，请检查浏览器存储后重试。';
    } finally {
      button.disabled = false;
      saving = false;
    }
  }

  function applyDetailChange(button, update, message) {
    const id = activeTicket.id;
    detailStatus.textContent = '';
    return submit(button, detailError, () => updateTicket(id, update), ticket => {
      activeTicket = ticket;
      renderDetails(ticket);
      detailStatus.textContent = message;
      setStatus(message);
    });
  }

  function requireStatus(ticket, expected) {
    if (ticket.state !== expected) throw new Error('工单状态已变化，请关闭详情并重新查看。');
  }

  function requireHandler(ticket, person) {
    if (!canWork(ticket, person)) throw new Error('当前工单已流转，请关闭详情并重新查看。');
  }

  function markHandled(ticket, person) {
    if (!ticket.handledBy.includes(person)) ticket.handledBy.push(person);
  }

  function syncCategories() {
    const category = get('ticketCategory').value;
    const visible = Boolean(category && category !== '其他');
    get('ticketSubcategoryField').hidden = !visible;
    get('ticketSubcategory').disabled = !visible;
    setOptions(get('ticketSubcategory'), visible ? [...categories[category], '其他'] : [], '请选择');
  }

  const createForm = get('newTicketForm');
  const createError = get('newTicketError');
  const fileInput = get('newTicketFiles');
  const supportedFile = file => /^(image|video)\//.test(file.type) || /\.(xlsx?|pdf|docx?|jpe?g|png|webp|gif|heic|mp4|mov|avi|webm)$/i.test(file.name);
  get('newTicket').addEventListener('click', () => {
    createForm.reset();
    get('selectedFiles').replaceChildren();
    createError.textContent = '';
    syncCategories();
    get('newTicketDialog').showModal();
  });
  get('ticketCategory').addEventListener('change', syncCategories);
  fileInput.addEventListener('change', () => {
    const list = get('selectedFiles');
    list.replaceChildren();
    for (const file of fileInput.files) {
      const item = document.createElement('li');
      item.textContent = file.name + ' (' + Math.ceil(file.size / 1024) + ' KB)';
      list.append(item);
    }
  });

  createForm.addEventListener('submit', event => {
    event.preventDefault();
    const form = new FormData(createForm);
    const category = form.get('category');
    const subcategory = form.get('subcategory') || '';
    const description = form.get('description').trim();
    const files = Array.from(fileInput.files);
    if (!Object.hasOwn(categories, category)) {
      createError.textContent = '请选择问题分类。';
      return;
    }
    if (category !== '其他' && ![...categories[category], '其他'].includes(subcategory)) {
      createError.textContent = '请选择具体问题。';
      return;
    }
    if (description.length < 10 || description.length > 1000) {
      createError.textContent = '问题描述须为 10–1000 字。';
      return;
    }
    if (files.length > 5 || files.some(file => file.size > 20 * 1024 * 1024 || !supportedFile(file))) {
      createError.textContent = '最多上传 5 个图片、视频、Excel、PDF 或 Word 文件，单个不超过 20 MB。';
      return;
    }
    const fields = { category, subcategory, description, waybill: form.get('waybill').trim(), contact: form.get('contact').trim(), attachments: files };
    submit(event.submitter, createError, () => addTicket(fields), ticket => {
      get('newTicketDialog').close();
      selectedFilter = 0;
      setStatus('提交成功，工单号 ' + ticket.id + '。');
    });
  });

  get('acceptTicket').addEventListener('click', event => {
    const person = staffSelect.value;
    applyDetailChange(event.currentTarget, ticket => {
      requireStatus(ticket, 'pending');
      ticket.handler = person;
      ticket.state = 'working';
      markHandled(ticket, person);
    }, '已接单，工单进入处理中。');
  });
  get('ticketReplyForm').addEventListener('submit', event => {
    event.preventDefault();
    detailStatus.textContent = '';
    const text = replyInput.value.trim();
    if (!text) {
      detailError.textContent = '请填写处理说明。';
      replyInput.focus();
      return;
    }
    const resolution = event.submitter.value === 'resolve';
    const person = staffSelect.value;
    submit(event.submitter, detailError, () => updateTicket(activeTicket.id, ticket => {
      requireHandler(ticket, person);
      ticket.replies.push({ text, author: person, savedAt: Date.now(), resolution });
      markHandled(ticket, person);
      if (resolution) ticket.state = 'resolved';
    }), ticket => {
      activeTicket = ticket;
      replyInput.value = '';
      renderDetails(ticket);
      const message = resolution ? '已提交处理结果，等待客户确认。' : '回复已保存，客户可在详情查看。';
      detailStatus.textContent = message;
      setStatus(message);
    });
  });
  get('ticketTransferForm').addEventListener('submit', event => {
    event.preventDefault();
    const person = staffSelect.value;
    const to = get('transferTo').value;
    const note = get('transferNote').value.trim();
    if (!staff.includes(to) || to === person) {
      detailError.textContent = '请选择其他处理人。';
      return;
    }
    applyDetailChange(event.submitter, ticket => {
      requireHandler(ticket, person);
      ticket.handler = to;
      ticket.transfers.push({ from: person, to, note, time: Date.now() });
      markHandled(ticket, person);
    }, '已转交给' + to + '。');
  });

  get('confirmResolved').addEventListener('click', event => applyDetailChange(event.currentTarget, ticket => {
    requireStatus(ticket, 'resolved');
    ticket.state = 'closed';
  }, '已确认解决，工单已关闭。'));
  get('reopenTicket').addEventListener('click', event => applyDetailChange(event.currentTarget, ticket => {
    requireStatus(ticket, 'resolved');
    ticket.state = 'working';
  }, '工单已重开，返回原处理人。'));
  get('confirmWithdraw').addEventListener('click', event => {
    submit(event.currentTarget, get('withdrawError'), () => updateTicket(withdrawTicket.id, ticket => {
      requireStatus(ticket, 'pending');
      ticket.state = 'withdrawn';
    }), () => {
      get('withdrawDialog').close();
      setStatus('工单已撤回。');
    });
  });

  get('exportTickets').addEventListener('click', () => {
    const quote = value => {
      const text = String(value ?? '');
      const safe = /^\s*[=+\-@]|^[\t\r\n]/.test(text) ? "'" + text : text;
      return '"' + safe.replaceAll('"', '""') + '"';
    };
    const records = [['工单编号', '问题分类', '客户', '关联运单', '状态', '处理人', '提交时间', '更新时间', '问题描述']];
    for (const ticket of visibleTickets()) {
      records.push([ticket.id, categoryLabel(ticket), ticket.company, ticket.waybill, stages[ticket.state][0], ticket.handler,
        formatTime(ticket.createdAt), formatTime(ticket.updatedAt), ticket.description]);
    }
    const csv = '\ufeff' + records.map(row => row.map(quote).join(',')).join('\r\n');
    downloadFile(new Blob([csv], { type: 'text/csv;charset=utf-8' }), '工单报表.csv');
  });

  for (const [label, text] of templates) {
    get('ticketTemplates').append(button(label, () => {
      replyInput.value = text;
      replyInput.focus();
      detailError.textContent = '';
      detailStatus.textContent = '';
    }));
  }
  for (const control of document.querySelectorAll('[data-close]')) {
    control.addEventListener('click', () => { if (!saving) get(control.dataset.close).close(); });
  }
  for (const panel of document.querySelectorAll('dialog')) {
    panel.addEventListener('cancel', event => { if (saving) event.preventDefault(); });
  }
  for (const control of document.querySelectorAll('[data-view]')) {
    control.addEventListener('click', () => {
      if (view === control.dataset.view) return;
      view = control.dataset.view;
      selectedFilter = 0;
      setStatus('');
      refreshTickets();
    });
  }
  staffSelect.addEventListener('change', () => {
    selectedFilter = 0;
    setStatus('');
    refreshTickets();
  });
  setOptions(get('ticketKind'), Object.keys(categories), '全部');
  get('ticketState').add(new Option('全部',''));
  for (const [key, [label]] of Object.entries(stages)) get('ticketState').add(new Option(label,key));
  get('ticketQuery').addEventListener('input', renderList);
  get('ticketQuery').addEventListener('submit', e => { e.preventDefault(); renderList(); });
  get('ticketQuery').addEventListener('reset', event => {
    event.preventDefault();
    for (const id of ['ticketKeyword','ticketKind','ticketState']) get(id).value = '';
    renderList();
  });
  setOptions(staffSelect, staff);
  setOptions(get('ticketCategory'), Object.keys(categories), '请选择');
  const requestedTicket = new URLSearchParams(location.search).get('ticket');
  if (requestedTicket) selectedFilter = queueFilters.staff.length - 1;
  refreshTickets().then(() => {
    if (!requestedTicket) return;
    const ticket = tickets.find(t => t.id === requestedTicket);
    if (ticket) openTicket(ticket);
    else setStatus('未找到指定工单。',true);
  });
})();
