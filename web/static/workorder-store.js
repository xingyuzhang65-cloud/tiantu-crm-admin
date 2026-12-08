(() => {
  const stages = {
    pending: ['待处理', 'yellow'],
    working: ['处理中', 'blue'],
    resolved: ['已处理', 'green'],
    closed: ['已关闭', 'gray'],
    withdrawn: ['已撤回', 'gray'],
  };
  const categories = {
    '货物运输': ['运单异常', '时效延误', '破损丢失', '签收异常'],
    '清关问题': ['单证资料', '关税税费', '查验滞留'],
    '费用账单': ['费用异议', '发票开具', '退款处理'],
    '账户服务': ['登录异常', '权限变更', '信息修改'],
    '系统问题': ['页面报错', '操作异常', '功能建议'],
    '其他': [],
  };
  const staff = ['客服王芳', '客服李磊', '财务团队', '研发一组'];
  const company = '演示客户';
  const sampleTickets = [
    { id: 'TK-20240601-001', category: '货物运输', subcategory: '运单异常', state: 'working', handler: staff[0], waybill: 'NBY202608002NL', description: '客户反馈运单跟踪信息超过 48 小时未更新，希望确认货物当前位置及预计到达时间。' },
    { id: 'TK-20240602-002', category: '费用账单', subcategory: '费用异议', state: 'resolved', handler: staff[0], description: '客户反馈关税代垫费用与实际税单金额不一致，申请提供费用明细供核对。', result: '已核对账单与原始税单。请查看更新后的费用明细，确认金额是否一致。' },
    { id: 'TK-20240603-003', category: '账户服务', subcategory: '权限变更', state: 'pending', handler: '', description: '用户反馈账号无法查看客户详情，申请核对访问权限。' },
  ];

  const additionalSamples = [
    {id: "TK-DEMO-001",category: "货物运输",subcategory: "时效延误",state: "working",handler: staff[0],description: "洛杉矶仓预约调整，客户需要更新到仓时间。",reply: "已向派送车队核实，下一次预约为当地周三上午。"},
    {id: "TK-DEMO-002",category: "清关问题",subcategory: "单证资料",state: "working",handler: staff[0],description: "清关代理要求补充产品的英文材质说明，请确认资料格式。",reply: "已收到装箱单，代理正在核对材质说明。"},
    {id: "TK-DEMO-003",category: "货物运输",subcategory: "签收异常",state: "working",handler: staff[0],description: "签收回单只有一个托盘编号，请核实第二托签收情况。",reply: "正在调取收货仓的第二联签收回单。"},
    {id: "TK-DEMO-004",category: "货物运输",subcategory: "破损丢失",state: "working",handler: staff[0],description: "客户拆箱发现两件外箱受压，需要核对交接照片。",reply: "仓库已找到交接记录，正在比对装车照片。"},
    {id: "TK-DEMO-005",category: "费用账单",subcategory: "费用异议",state: "working",handler: staff[0],description: "账单列出两次预约费，客户要求复核收费依据。",reply: "已向派送商索取两次预约的回执。"},
    {id: "TK-DEMO-006",category: "清关问题",subcategory: "查验滞留",state: "working",handler: staff[0],description: "查验结束后尚无放行记录，客户需要确认提货安排。",reply: "已收到查验完成通知，等待代理回传放行单。"},
    {id: "TK-DEMO-007",category: "货物运输",subcategory: "运单异常",state: "working",handler: staff[1],description: "拆柜后有三箱缺少入库扫描，请核对实际件数。",reply: "仓库已开始按箱唛逐箱复核。"},
    {id: "TK-DEMO-008",category: "清关问题",subcategory: "关税税费",state: "working",handler: staff[2],description: "客户需要核实税单币种与账单折算的汇率。",reply: "已取得税单，正在对照付款日期的结算汇率。",from: staff[0]},
    {id: "TK-DEMO-009",category: "系统问题",subcategory: "页面报错",state: "working",handler: staff[3],description: "下载签收文件时页面报错，但其他附件可以下载。",reply: "已复现该票签收文件下载失败，正在检查文件索引。",from: staff[1]},
    {id: "TK-DEMO-010",category: "账户服务",subcategory: "登录异常",state: "working",handler: staff[3],description: "同一员工可以登录网页，移动端登录后却反复返回首页。",reply: "已收到设备版本信息，正在核对登录日志。",from: staff[0]},
    {id: "TK-DEMO-011",category: "货物运输",subcategory: "破损丢失",state: "pending",handler: "",description: "客户反馈提货时少了一箱样品，请仓库核对出库数量。"},
    {id: "TK-DEMO-012",category: "费用账单",subcategory: "发票开具",state: "pending",handler: "",description: "客户需要补开上月运输发票，并希望核对开票抬头。"},
    {id: "TK-DEMO-013",category: "清关问题",subcategory: "单证资料",state: "pending",handler: "",description: "客户提供了新版商业发票，请确认是否已替换申报资料。"},
    {id: "TK-DEMO-014",category: "账户服务",subcategory: "信息修改",state: "pending",handler: "",description: "客户更换账单接收邮箱，申请修改账户通知资料。"},
    {id: "TK-DEMO-015",category: "系统问题",subcategory: "功能建议",state: "pending",handler: "",description: "客户希望导出的运单明细能同时显示客户参考号。"},
    {id: "TK-DEMO-016",category: "其他",subcategory: "",state: "pending",handler: "",description: "客户申请核实节假日期间海外仓的收货窗口。"},
    {id: "TK-DEMO-017",category: "费用账单",subcategory: "退款处理",state: "resolved",handler: staff[2],description: "重复支付了一笔派送费，请协助核对退款。",reply: "已核对重复付款并登记退款，请核对到账金额。",from: staff[0]},
    {id: "TK-DEMO-018",category: "货物运输",subcategory: "签收异常",state: "resolved",handler: staff[1],description: "客户已收货，运单仍显示派送中，请核对回单。",reply: "签收回单已补录，请客户核对签收日期。"},
    {id: "TK-DEMO-019",category: "系统问题",subcategory: "操作异常",state: "resolved",handler: staff[3],description: "批量查询运单后翻到第二页，筛选条件被清空。",reply: "已修正分页时的筛选条件传递，请按原步骤复核。",from: staff[0]},
    {id: "TK-DEMO-020",category: "账户服务",subcategory: "权限变更",state: "resolved",handler: staff[0],description: "新跟单员需要查看本公司月度账单，当前菜单不可见。",reply: "已按客户授权更新该员工的账单查看权限。"},
    {id: "TK-DEMO-021",category: "清关问题",subcategory: "关税税费",state: "closed",handler: staff[2],description: "客户对税单中的计税重量有疑问，请提供计算明细。",reply: "已提供申报重量及税单明细，客户已确认。",from: staff[1]},
    {id: "TK-DEMO-022",category: "费用账单",subcategory: "发票开具",state: "closed",handler: staff[0],description: "客户反馈电子发票抬头写错，申请重新开具。",reply: "更正后的电子发票已提供，客户已核对。"},
    {id: "TK-DEMO-023",category: "货物运输",subcategory: "时效延误",state: "withdrawn",handler: "",description: "客户提交查询后收到新的预约回执，已自行撤回。"},
    {id: "TK-DEMO-024",category: "系统问题",subcategory: "页面报错",state: "withdrawn",handler: "",description: "客户发现浏览器仍在使用旧链接，更换后主动撤回工单。"},
  ];

  function addMissingSamples(db) {
    return new Promise((resolve, reject) => {
      const transaction = db.transaction('tickets', 'readwrite');
      const tickets = transaction.objectStore('tickets');
      const keys = tickets.getAllKeys(IDBKeyRange.bound('TK-DEMO-', 'TK-DEMO-\uffff'));
      keys.onsuccess = () => {
        const existing = new Set(keys.result);
        for (const [index, { reply, from, ...sample }] of additionalSamples.entries()) {
          if (existing.has(sample.id)) continue;
          const createdAt = new Date(2026, 10, 26 + Math.floor(index / 3), 9 + index % 3).getTime();
          const updatedAt = createdAt + (sample.state === 'pending' ? 0 : 7200000);
          const resolution = sample.state === 'resolved' || sample.state === 'closed';
          tickets.add({
            ...sample, company, createdAt, updatedAt, attachments: [],
            handledBy: [from, sample.handler].filter(Boolean),
            replies: reply ? [{ text: reply, author: sample.handler, savedAt: updatedAt, resolution }] : [],
            transfers: from ? [{ from, to: sample.handler, note: '请协助核实客户反馈的问题。', time: createdAt + 3600000 }] : [],
          });
        }
      };
      transaction.oncomplete = resolve;
      transaction.onabort = () => reject(transaction.error || new Error('示例工单载入失败。'));
    });
  }

  function openDatabase() {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open('tiantu-crm-workorders', 1);
      request.onupgradeneeded = () => {
        const tickets = request.result.createObjectStore('tickets', { keyPath: 'id' });
        for (const [index, { result, ...sample }] of sampleTickets.entries()) {
          const timestamp = new Date(2024, 5, index + 1, 10).getTime();
          tickets.add({
            ...sample,
            company,
            createdAt: timestamp,
            updatedAt: timestamp,
            attachments: [],
            handledBy: sample.state === 'resolved' ? [sample.handler] : [],
            replies: result ? [{ text: result, author: sample.handler, savedAt: timestamp, resolution: true }] : [],
            transfers: [],
          });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
      request.onblocked = () => reject(new Error('其他页面正在使用工单数据，请关闭后重试。'));
    });
  }

  const database = openDatabase().then(async db => {
    await addMissingSamples(db);
    return db;
  });
  async function requestTickets(mode, request) {
    const db = await database;
    return new Promise((resolve, reject) => {
      const transaction = db.transaction('tickets', mode);
      const tickets = transaction.objectStore('tickets');
      let result;
      let failure;
      transaction.oncomplete = () => resolve(result);
      transaction.onabort = () => reject(failure || transaction.error || new Error('工单保存失败。'));
      request(tickets, value => { result = value; }, error => {
        failure = error;
        transaction.abort();
      });
    });
  }

  const getTickets = () => requestTickets('readonly', (tickets, done) => {
    const operation = tickets.getAll();
    operation.onsuccess = () => done(operation.result.sort((a, b) => b.updatedAt - a.updatedAt));
  });

  const addTicket = fields => requestTickets('readwrite', (tickets, done) => {
    const now = new Date();
    const day = [now.getFullYear(), now.getMonth() + 1, now.getDate()].map(value => String(value).padStart(2, '0')).join('');
    const prefix = 'TK-' + day + '-';
    const range = IDBKeyRange.bound(prefix, prefix + '\uffff');
    const count = tickets.getAllKeys(range);
    count.onsuccess = () => {
      const largest = Math.max(0, ...count.result.map(key => Number(key.slice(prefix.length)) || 0));
      const ticket = {
        ...fields, id: prefix + String(largest + 1).padStart(3, '0'), company,
        state: 'pending', handler: '', createdAt: now.getTime(), updatedAt: now.getTime(), replies: [], handledBy: [], transfers: [],
      };
      tickets.add(ticket);
      done(ticket);
    };
  });

  const updateTicket = (id, applyChange) => requestTickets('readwrite', (tickets, done, fail) => {
    const operation = tickets.get(id);
    operation.onsuccess = () => {
      const ticket = operation.result;
      try {
        if (!ticket) throw new Error('未找到该工单。');
        applyChange(ticket);
        ticket.updatedAt = Date.now();
        tickets.put(ticket);
        done(ticket);
      } catch (error) {
        fail(error);
      }
    };
  });

  function previousReplies(id) {
    const prefix = 'tiantu_crm_workorder_reply_v1:' + id + ':';
    try {
      return Object.keys(localStorage).filter(key => key.startsWith(prefix)).flatMap(key => {
        try {
          const reply = JSON.parse(localStorage.getItem(key));
          return reply && typeof reply.text === 'string' && Number.isFinite(reply.savedAt) ? [reply] : [];
        } catch {
          return [];
        }
      });
    } catch {
      return [];
    }
  }

  window.crmWorkorders = { stages, categories, staff, getTickets, addTicket, updateTicket, previousReplies };
})();
