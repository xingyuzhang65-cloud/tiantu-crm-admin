(function () {
  const snapshot = '2026-12-05';

  // 货量按相邻两个完整自然月统计。订单按「已签收、运输中、待发运、异常」记录。
  const profiles = {
    1: {
      markets: ['美国', '英国'], region: '广东深圳', channel: 'Amazon 北美站、英国站', cargo: '耳机、充电器、带电样品', route: '深圳盐田 → 洛杉矶 → 美西 FBA 仓', backup: '深圳 → 伦敦（样品空运）', service: '海运整拼柜、到仓预约、签收回传',
      documents: '按货型复核 UN38.3 测试摘要、运输鉴定书及装箱资料', delivery: '到港后预约 FBA，回传 ISA 和 POD',
      volume: [42.8, 48.6], counts: [5, 3, 1, 1], credit: [500000, 120000, 0, 30],
      opportunity: ['美西 FBA 冬季补货', '方案确认', 350000, 70, '12-18', '确认洛杉矶到仓预约窗口及备用船期'], quote: [19860, 'FOB', '已接受'], exception: '待补本批次电池运输鉴定资料',
    },
    2: {
      markets: ['德国'], region: '浙江义乌', channel: '欧洲分销、零售备货', cargo: '日用百货、收纳用品', route: '义乌 → 杜伊斯堡 → 德国分拨仓', backup: '宁波 → 汉堡（海运）', service: '中欧班列、短驳配送、分批拼箱',
      documents: '按分批装箱单核对 SKU、箱号和件数', delivery: '分批入仓并逐托盘核收',
      volume: [110.4, 129.9], counts: [7, 4, 1, 0], credit: [450000, 350000, 0, 30],
      opportunity: ['德国春季百货备货', '已报价', 280000, 55, '12-23', '确认分两批发车的截单日期'], quote: [28600, 'DAP', '待客户确认'],
    },
    3: {
      markets: ['荷兰'], region: '浙江宁波', channel: '欧洲经销商、大件工程订单', cargo: '机械配件、木箱设备', route: '宁波北仑 → 鹿特丹 → 荷兰客户仓', backup: '宁波 → 安特卫普', service: '海运整柜、港到门、到港拆柜',
      documents: '核对木箱标识、货物材质及设备用途说明', delivery: '设备卸柜前与预约收货仓确认叉车规格',
      volume: [201, 137], counts: [3, 4, 1, 2], credit: [320000, 280000, 68000, 45],
      opportunity: ['荷兰仓散件改整柜', '商务谈判', 420000, 45, '12-19', '确认查验资料补齐，并与财务核对逾期余额'], quote: [43800, 'DAP', '待客户确认'], exception: '目的港查验，等待材质与用途说明',
    },
    4: {
      markets: ['德国'], region: '德国北莱茵-威斯特法伦州', channel: 'Amazon 德国站', cargo: '家居和户外零售品', route: '深圳 → 汉堡 → 德国 FBA 仓', backup: '上海 → 鹿特丹 → 德国转运仓', service: '欧洲海运、海外仓中转、预约入仓',
      documents: '按商品包装核对 FNSKU、箱唛和送仓资料', delivery: '收仓预约改期时同步新的送达窗口',
      volume: [30.8, 33.4], counts: [3, 2, 0, 1], credit: [160000, 85000, 0, 30],
      opportunity: ['德国站新增家居 SKU', '已报价', 110000, 45, '12-24', '等卖家确认首批 SKU、托盘数及送仓编号'], quote: [43800, 'DAP', '待客户确认'], exception: '原收仓窗口取消，待确认新预约',
    },
    5: {
      markets: ['法国'], region: '广东广州', channel: '欧洲服装批发、品牌代工', cargo: '针织成衣、样衣', route: '广州 → 巴黎 → 法国分拨仓', backup: '南沙 → 鹿特丹（大货海运）', service: '样衣空运、大货海运、按款分拣',
      documents: '装箱单区分款号、尺码和样衣件数', delivery: '先分开样品与大货，再确认分批出库计划',
      volume: [22.8, 13.2], counts: [2, 1, 0, 1], credit: [100000, 95000, 52000, 45],
      opportunity: ['春夏样衣分批空运', '待复核', 65000, 30, '12-22', '跟进回款及试单预付款安排'], quote: [16800, 'FCA', '已失效'], exception: '分拨预约调整，等待仓库回传可收时间',
    },
    6: {
      markets: ['日本', '韩国'], region: '浙江杭州', channel: '日韩品牌分销', cargo: '智能配件、消费电子样品', route: '杭州 → 大阪 → 日本客户仓', backup: '上海 → 仁川（韩国空运）', service: '空运样品、末端配送、节点通知',
      documents: '逐 SKU 核对带电属性及电池随附方式', delivery: '向对接人回传发车、到仓及签收节点',
      volume: [5.1, 5.1], counts: [1, 1, 0, 0], credit: null,
      opportunity: ['日本经销试单', '需求确认', 32000, 30, '12-17', '确认样品清单和收货窗口'], quote: [7600, 'DAP', '待客户确认'],
    },
    7: {
      markets: ['德国'], region: '广东东莞', channel: '工厂出口、欧洲经销', cargo: '塑胶制品和注塑配件', route: '历史线路：东莞 → 汉堡', backup: '未确认', service: '历史需求为海运拼箱及仓到门',
      documents: '恢复合作前确认商品材质和装箱明细', delivery: '档案归入公司池，等待重新评估',
      volume: [0, 0], counts: [0, 0, 0, 0], credit: null,
    },
    8: {
      markets: ['美国'], region: '广东深圳', channel: 'TikTok Shop、美国独立站', cargo: '轻小件日用品', route: '深圳 → 洛杉矶 → 美国住宅地址', backup: '香港 → 芝加哥（小包空运）', service: '一件代发、尾程轨迹、退件处理',
      documents: '发件清单包含邮编、箱件信息和 SKU', delivery: '试跑先核对首扫和末端妥投率',
      volume: [0, 8.2], counts: [2, 1, 1, 0], credit: null,
      opportunity: ['美国轻小件试跑', '试单中', 78000, 50, '12-20', '复核首批妥投时效并确认扩量'], quote: [12600, 'DAP', '已接受'],
    },
    9: {
      markets: ['德国'], region: '福建厦门', channel: '欧洲家居经销', cargo: '折叠收纳架、轻型家居', route: '厦门 → 汉堡 → 德国分拨仓', backup: '厦门 → 鹿特丹', service: '普船、快船比选，送分拨仓',
      documents: '核对折叠后的外箱尺寸、毛重和叠放限制', delivery: '比较两版船期后确认买家收仓时间',
      volume: [16.5, 14.5], counts: [1, 1, 0, 0], credit: [50000, 15000, 0, 30],
      opportunity: ['德国仓收纳架补仓', '已报价', 92000, 40, '12-16', '明确快船与普船两种到门方案的适用批量'], quote: [18400, 'DAP', '待客户确认'],
    },
    10: {
      markets: [], region: '广东佛山', channel: '同行贸易代理', cargo: '贸易杂货', route: '未开展运输', backup: '未确认', service: '合作已暂停',
      documents: '待补委托方资料和货物权属说明', delivery: '资料复核前保持暂停',
      volume: [0, 0], counts: [0, 0, 0, 0], credit: [0, 0, 0, null],
    },
  };

  const additions = [
    {
      id: 100101, name: '深圳澜屿智能科技有限公司', contact: '周经理', owner: '张晓明', ownership: 'CLOSED_CUSTOMER', stage: 'active', grade: 'A',
      markets: ['美国'], region: '广东深圳', channel: 'Amazon 美国站、品牌独立站', cargo: '智能门铃及安防配件', route: '深圳盐田 → 长滩 → 洛杉矶海外仓', backup: '香港 → 洛杉矶（补货空运）', service: '头程海运、海外仓备货、美西卡派',
      documents: '按 SKU 复核电池随附方式及对应运输资料', delivery: '港后提柜拆柜，按仓库预约分两批派送并回传 POD',
      volume: [54.2, 72.8], counts: [8, 5, 2, 1], credit: [360000, 198000, 0, 30],
      opportunity: ['美西安防套装补仓', '商务谈判', 286000, 75, '12-19', '确认四周补货节奏及海外仓入仓费'], quote: [24780, 'DAP', '已接受'], exception: '海外仓取消原卸货窗口，待重新预约',
    },
    {
      id: 100102, name: '宁波栖原家居用品有限公司', contact: '沈经理', owner: '李强', ownership: 'MY_CUSTOMER', stage: 'quoted', grade: 'B',
      markets: ['加拿大'], region: '浙江宁波', channel: 'Wayfair、北美零售分销', cargo: '平板家具、金属置物架', route: '宁波北仑 → 温哥华 → 列治文仓', backup: '宁波 → 西雅图 → 温哥华转卡', service: '海运整柜、提拆、加拿大末端卡派',
      documents: '核对最大单件尺寸、木质包装标识及整柜装载图', delivery: '仓库要求带升降尾板车辆并提前确认证件',
      volume: [86, 93.5], counts: [4, 3, 1, 0], credit: [260000, 72000, 0, 45],
      opportunity: ['加拿大春季家具整柜', '已报价', 214000, 60, '12-22', '确认装柜方案和仓库卸货时段'], quote: [41300, 'DAP', '待客户确认'],
    },
    {
      id: 100103, name: '义乌禾集日用贸易有限公司', contact: '刘经理', owner: '李强', ownership: 'EXPIRING_PROTECTION', stage: 'nurturing', grade: 'B',
      markets: ['波兰'], region: '浙江义乌', channel: '欧洲商超、区域代理', cargo: '厨房日用品、多 SKU 百货', route: '义乌 → 马拉舍维奇 → 波兰分拨仓', backup: '宁波 → 格但斯克（海运）', service: '中欧班列拼箱、分票报关、欧洲卡派',
      documents: '按箱键匹配货号、材质、件数和申报品名', delivery: '先分清商超与分销仓地址，交接时逐票签收',
      volume: [38.4, 28.6], counts: [3, 2, 0, 1], credit: [100000, 28000, 0, 30],
      opportunity: ['波兰商超二期补货', '已报价', 142000, 45, '12-16', '回收客户对两种运输时效的反馈'], quote: [19600, 'DAP', '待客户确认'], exception: '换装后部分托盘箱唛待核对',
    },
    {
      id: 100104, name: '广州棠合服饰有限公司', contact: '何主管', owner: '王芳', ownership: 'CLOSED_CUSTOMER', stage: 'active', grade: 'A',
      markets: ['法国'], region: '广东广州', channel: '欧洲快时尚品牌、DTC', cargo: '针织衫、服饰配件、样衣', route: '广州 → 巴黎 → 法国电商仓', backup: '南沙 → 勒阿弗尔（常规大货）', service: '加急空派、海空分拨、退货集运',
      documents: '标明款号、尺码、目的仓和商业发票版本', delivery: '新品按上架日倒推入库窗口，异常件单独回传',
      volume: [16.7, 23.1], counts: [8, 3, 2, 0], credit: [180000, 82000, 0, 30],
      opportunity: ['法国新品上架补货', '方案确认', 168000, 80, '12-15', '锁定两批航空舱位并确认款号级装箱清单'], quote: [25800, 'FCA', '已接受'],
    },
    {
      id: 100105, name: '厦门屿风户外用品有限公司', contact: '陈主管', owner: '王芳', ownership: 'MY_CUSTOMER', stage: 'trial', grade: 'B',
      markets: ['澳大利亚'], region: '福建厦门', channel: '澳洲连锁零售、独立站', cargo: '露营折叠椅、帐篷', route: '厦门 → 悉尼 → 新南威尔士仓', backup: '厦门 → 墨尔本', service: '海运拼箱、澳洲门到仓',
      documents: '出运前确认包装材质及进口方申报要素', delivery: '按零售仓托盘尺寸排货，拆箱照片随签收回传',
      volume: [0, 18.2], counts: [1, 2, 1, 0], credit: null,
      opportunity: ['澳洲露营季首批铺货', '试单中', 87000, 65, '12-21', '比较首票总时效和零售仓收货反馈'], quote: [17300, 'DAP', '已接受'],
    },
    {
      id: 100106, name: '佛山映陶建材有限公司', contact: '罗经理', owner: '张晓明', ownership: 'MY_CUSTOMER', stage: 'receding', grade: 'B',
      markets: ['阿联酋'], region: '广东佛山', channel: '中东工程商、经销商', cargo: '瓷砖样板、卫浴配件、石材', route: '南沙 → 杰贝阿里 → 迪拜项目仓', backup: '盐田 → 杰贝阿里', service: '海运整柜、装柜监装、重货卸货',
      documents: '核验每托重量、受力方向及柜内加固记录', delivery: '项目仓安排叉车，同步卸货顺序与到场回执',
      volume: [125, 91], counts: [3, 2, 1, 1], credit: [240000, 207000, 43000, 45],
      opportunity: ['迪拜项目二期建材运输', '待复核', 270000, 35, '12-20', '确定补款节点后更新柜量和卸货计划'], quote: [38200, 'FOB', '已失效'], exception: '卸货设备承重待项目仓确认',
    },
    {
      id: 100107, name: '苏州砺启工业部件有限公司', contact: '许主管', owner: '李强', ownership: 'CLOSED_CUSTOMER', stage: 'active', grade: 'A',
      markets: ['德国'], region: '江苏苏州', channel: '德国 OEM 与售后配件', cargo: '工业泵、机加工部件', route: '上海 → 法兰克福 → 斯图加特工厂', backup: '太仓 → 汉堡（常规整柜）', service: '紧急工业空运、木箱货收派',
      documents: '逐票附件号清单、用途说明和木箱标识', delivery: '工厂到门时优先保障生产线停机件',
      volume: [27.5, 29.3], counts: [7, 2, 1, 0], credit: [280000, 115000, 0, 30],
      opportunity: ['德国售后备件年度框架', '商务谈判', 320000, 70, '12-29', '确认空海运分流条件和对账周期'], quote: [30400, 'FCA', '已接受'],
    },
    {
      id: 100108, name: '青岛沐湾包装材料有限公司', contact: '赵经理', owner: '', ownership: 'COMPANY_POOL', stage: 'contacted', grade: 'C',
      markets: ['日本'], region: '山东青岛', channel: '日本商超供应商', cargo: '纸浆模塑托盘、环保包装', route: '青岛 → 横滨 → 关东分拨仓', backup: '青岛 → 大阪', service: '近洋拼箱、预约送仓',
      documents: '整理货物材质、箱规与码垛要求', delivery: '首票前确认日文唛头与卸货条件',
      volume: [0, 0], counts: [0, 0, 0, 0], credit: null,
      opportunity: ['关东包装材料首票试运', '需求确认', 41000, 25, '12-25', '确认试运体积和工厂提货日期'], quote: [8200, 'FOB', '待客户确认'],
    },
    {
      id: 100109, name: '泉州云径鞋业有限公司', contact: '郭主管', owner: '王芳', ownership: 'MY_CUSTOMER', stage: 'quoted', grade: 'B',
      markets: ['马来西亚'], region: '福建泉州', channel: 'Shopee、东南亚经销', cargo: '运动鞋、鞋服配件', route: '厦门 → 巴生港 → 吉隆坡电商仓', backup: '厦门 → 新加坡 → 马来西亚转运', service: '东南亚海派、整批分拨、末端签收',
      documents: '同款分尺码核对箱标和件数', delivery: '分平台建入仓批次，月底按平台账单拆分核对',
      volume: [21.5, 25.9], counts: [4, 2, 1, 0], credit: [120000, 54000, 0, 30],
      opportunity: ['马来西亚双旦补仓', '已报价', 96000, 60, '12-12', '确认平台活动入仓截单时间'], quote: [13500, 'DAP', '待客户确认'],
    },
    {
      id: 100110, name: '东莞临帆跨境供应链有限公司', contact: '唐经理', owner: '张晓明', ownership: 'CLOSED_CUSTOMER', stage: 'active', grade: 'A', type: '同行',
      markets: ['美国'], region: '广东东莞', channel: '跨境货代、海外仓同行合作', cargo: '家居百货、平台卖家拼柜货', route: '东莞 → 长滩 → 洛杉矶拆柜仓 → 亚马逊仓', backup: '洛杉矶港提柜 → 私人仓中转', service: '尾程提柜、拆柜打托、FBA 预约派送',
      documents: '核对 DO、柜号、箱件清单、PO 和 ISA', delivery: '拆柜差异回传，按预约送仓并回传签收凭证',
      volume: [198, 231], counts: [11, 6, 2, 2], credit: [600000, 390000, 58000, 30],
      opportunity: ['美西尾程提拆派框架', '商务谈判', 520000, 70, '12-28', '确认拆柜与卡派分段报价和异常件结算方式'], quote: [68700, '尾程服务', '待客户确认'], exception: '拆柜点数差异，待客户确认短少明细',
    },
    {
      id: 100111, name: '杭州沧禾宠物用品有限公司', contact: '林经理', owner: '', ownership: 'COMPANY_POOL', stage: 'new', grade: 'C',
      markets: ['英国'], region: '浙江杭州', channel: 'Amazon 英国站、独立站', cargo: '宠物窝、牵引绳、玩具', route: '宁波 → 费利克斯托 → 英国履约仓', backup: '上海 → 伦敦（样品空运）', service: '英国海运拼箱、海外仓一件代发',
      documents: '确认包装尺寸、材质和首票收货信息', delivery: '待确认日常发货频率与退货接收仓',
      volume: [0, 0], counts: [0, 0, 0, 0], credit: null,
      opportunity: ['英国宠物用品试单', '需求确认', 52000, 20, '12-27', '分配负责人后收集 SKU 装箱数据'], quote: null,
    },
    {
      id: 100112, name: '郑州青屿跨境电商有限公司', contact: '马主管', owner: '李强', ownership: 'EXPIRING_PROTECTION', stage: 'negotiating', grade: 'B',
      markets: ['墨西哥'], region: '河南郑州', channel: '墨西哥 Mercado Libre、品牌独立站', cargo: '车载收纳用品、非带电配件', route: '郑州 → 墨西哥城 → 墨西哥电商仓', backup: '上海 → 曼萨尼约（海运大货）', service: '墨西哥空派、海空组合、末端预约',
      documents: '核对进口商信息、申报要素及分仓清单', delivery: '当地分仓时按收货单关联货号与件数',
      volume: [12.6, 19.4], counts: [3, 2, 1, 1], credit: [90000, 26000, 0, 30],
      opportunity: ['墨西哥城首批拆分入仓', '商务谈判', 136000, 55, '12-18', '等待进口方确认申报资料及两处仓地址'], quote: [22100, 'DAP', '待客户确认'], exception: '当地分仓地址更新，待确认收货单',
    },
  ];

  const ownershipLabels = { MY_CUSTOMER: '我的客户', COMPANY_POOL: '公司池', EXPIRING_PROTECTION: '即将掉保', CLOSED_CUSTOMER: '成交客户' };
  const ownerIds = { 张晓明: 1, 李强: 2, 王芳: 3 };
  const customers = additions.map(profile => {
    profiles[profile.id] = profile;
    const closed = profile.ownership === 'CLOSED_CUSTOMER';
    const quoted = profile.quote && !closed;
    const lastFollowup = '2026-12-04 14:30';
    const [previous, current] = profile.volume;
    return {
      id: profile.id, customer_name: profile.name, company_name: profile.name, contact_name: profile.contact,
      hot_contact: { name: profile.contact }, mobile: '', masked_mobile: '',
      source: closed ? '已登记' : '独立开发', tags: [profile.grade, profile.type || '直客', '演示'],
      follow_status: closed ? 'CLOSED' : quoted ? 'QUOTED' : 'INITIAL_VISIT',
      follow_status_label: closed ? '成交' : quoted ? '报价' : '初访',
      ownership_status: profile.ownership, ownership_label: ownershipLabels[profile.ownership],
      owner: profile.owner, owner_id: ownerIds[profile.owner] || null, pool_name: profile.owner ? '' : '客户公海（默认）',
      latest_follow: { content: profile.opportunity[5], created_by: profile.owner || '系统' },
      last_followup_at: lastFollowup, protect_expire_at: closed || !profile.owner ? null : profile.ownership === 'EXPIRING_PROTECTION' ? '2026-12-08 18:00' : '2026-12-28 18:00',
      closed_at: closed ? '2026-09-16 10:00' : null, created_at: '2026-09-02 09:30',
      credit: profile.credit ? { balance_due: profile.credit[1] } : null, latest_order: null,
      lifecycle_status: profile.stage, avg_monthly_volume: (previous + current) / 2,
      avg_monthly_revenue: profile.quote ? profile.quote[0] * profile.counts[0] : 0,
      volume_mom: previous ? Math.round((current - previous) / previous * 100) : 0,
      monthly_order_count: profile.counts.reduce((total, value) => total + value, 0),
      main_category: profile.cargo, usual_routes: profile.route,
    };
  });

  const ownerDisplayNames = new Map([['张晓明', '天朗'], ['李强', '天茵'], ['王芳', '天然']]);
  const ownerName = owner => ownerDisplayNames.get(owner) || owner || '未分配';

  const opportunityKey = id => 'tiantu_crm_primary_opportunity_' + id;
  function storedOpportunity(id) {
    return JSON.parse(localStorage.getItem(opportunityKey(id)) || 'null');
  }
  function opportunityFor(id) {
    return storedOpportunity(id)?.value || profiles[id]?.opportunity || null;
  }
  function extraOpportunities(id) {
    return Object.keys(localStorage).filter(key=>key.startsWith('tiantu_crm_operations_deal_'))
      .map(key=>JSON.parse(localStorage.getItem(key))).filter(row=>row?.customer===Number(id) && row.value);
  }
  function opportunityHistory(id) {
    return storedOpportunity(id)?.history || [];
  }
  function saveOpportunity(id, value) {
    const history = opportunityHistory(id);
    history.push({at:new Date().toLocaleString('sv-SE'),stage:value[1],action:value[5]});
    localStorage.setItem(opportunityKey(id), JSON.stringify({...storedOpportunity(id),value,history}));
    if (profiles[id]) profiles[id].opportunity = value;
  }
  for (const [id,profile] of Object.entries(profiles)) {
    const saved = storedOpportunity(id);
    if (saved) profile.opportunity = saved.value;
  }

  window.__TIANTU_CUSTOMER_ARCHIVES__ = { snapshot, customers, profiles, ownerName, opportunityFor, extraOpportunities, opportunityHistory, saveOpportunity };
})();
