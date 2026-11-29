/* =============================================================
 * 电子佐飨 · 数据层 store.js
 * 纯逻辑，无 DOM 依赖，可被 jsdom / node 直接测试
 * 存储：localStorage key = dzzx_db_v1
 * ============================================================= */
(function (root) {
  'use strict';

  var DB_KEY = 'dzzx_db_v1';

  /* ---------- 常量表 ---------- */

  // 电子榨菜标签（固定六项，随机筛选依据）
  var SNACK_TAGS = [
    '工作（带脑子）',
    '工作（不带脑子）',
    '下饭',
    '家务',
    '助眠',
    '随便看看'
  ];

  // 五个时态分区
  var STAGES = [
    { k: 'now', label: '现在时', icon: '▶' },
    { k: 'future', label: '将来时', icon: '⏳' },
    { k: 'past', label: '过去时', icon: '📦' },
    { k: 'dig', label: '挖一挖', icon: '⛏' },
    { k: 'drop', label: '已放弃', icon: '🚫' }
  ];

  // 普通时态（不含「已放弃」——放弃是终态，不参与时态迁移）
  var ACTIVE_STAGES = ['now', 'future', 'past', 'dig'];

  // 五维评分，各 20 分，满分 100
  var SCORE_KEYS = [
    { k: 'production', label: '制作' },
    { k: 'music', label: '配乐' },
    { k: 'plot', label: '剧情' },
    { k: 'staging', label: '演出' },
    { k: 'personal', label: '个人' }
  ];

  // 观看途径（番）
  var CHANNELS = [
    { k: 'online', label: '在线看' },
    { k: 'cloud', label: '下载并留存至网盘' },
    { k: 'disk', label: '下载并留存至硬盘' }
  ];

  var SECTIONS = ['snacks', 'anime', 'screen', 'others', 'friends'];

  var KINDS = {
    screen: ['电影', '电视剧'],
    others: ['游戏实况', '纪录片', '综合', '其他']
  };

  // 哪些栏目有评分系统
  var SCORABLE = { anime: true, screen: true, others: false };

  /* ---------- 工具 ---------- */

  function uid(prefix) {
    return (prefix || 'id') + '_' + Date.now().toString(36) + '_' +
      Math.random().toString(36).slice(2, 8);
  }

  function nowISO() {
    return new Date().toISOString();
  }

  function today() {
    var d = new Date();
    var m = String(d.getMonth() + 1).padStart(2, '0');
    var day = String(d.getDate()).padStart(2, '0');
    return d.getFullYear() + '-' + m + '-' + day;
  }

  function fmtStamp(iso) {
    if (!iso) return '';
    var d = new Date(iso);
    if (isNaN(d.getTime())) return String(iso);
    var p = function (n) { return String(n).padStart(2, '0'); };
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) +
      ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
  }

  function clone(o) {
    return JSON.parse(JSON.stringify(o));
  }

  /* ---------- 数据库 ---------- */

  function emptyDB() {
    return {
      version: 1,
      snacks: [],
      anime: [],
      screen: [],
      others: [],
      friends: [],
      digPick: {},            // { 栏目: 条目id }  挖一挖「今天挖这个」的定格结果
      lastExportAt: '',       // 上次导出备份的时间，用来提醒「该备份了」
      updatedAt: nowISO()
    };
  }

  var db = emptyDB();

  function storage() {
    try {
      return root.localStorage || null;
    } catch (e) {
      return null;
    }
  }

  function load() {
    var s = storage();
    if (!s) { db = emptyDB(); return db; }
    var raw = null;
    try { raw = s.getItem(DB_KEY); } catch (e) { raw = null; }
    if (!raw) { db = emptyDB(); return db; }
    try {
      var parsed = JSON.parse(raw);
      db = migrate(parsed);
    } catch (e) {
      console.warn('[dzzx] 数据解析失败，已重建空库', e);
      db = emptyDB();
    }
    return db;
  }

  function migrate(obj) {
    var base = emptyDB();
    if (!obj || typeof obj !== 'object') return base;
    SECTIONS.forEach(function (sec) {
      base[sec] = Array.isArray(obj[sec]) ? obj[sec] : [];
    });
    base.version = 1;
    base.updatedAt = obj.updatedAt || nowISO();
    base.digPick = (obj.digPick && typeof obj.digPick === 'object') ? obj.digPick : {};
    base.lastExportAt = obj.lastExportAt || '';
    // 字段补全，兼容早期数据
    ['anime', 'screen', 'others'].forEach(function (sec) {
      base[sec] = base[sec].map(function (it) { return normalizeItem(sec, it); });
    });
    base.snacks = base.snacks.map(function (it) { return normalizeSnack(it); });
    base.friends = base.friends.map(function (it) {
      return normalizeFriend(it);   // 含 thoughts / rewatchCount 补全，并把早期的 refId 迁成 refs
    });
    return base;
  }

  function save() {
    db.updatedAt = nowISO();
    var s = storage();
    if (!s) return false;
    try {
      s.setItem(DB_KEY, JSON.stringify(db));
      return true;
    } catch (e) {
      console.error('[dzzx] 保存失败', e);
      return false;
    }
  }

  function getDB() { return db; }

  function resetDB() {
    db = emptyDB();
    save();
    return db;
  }

  /* ---------- 结构工厂 ---------- */

  function emptyScore() {
    var s = {};
    SCORE_KEYS.forEach(function (k) { s[k.k] = null; });
    return s;
  }

  function normalizeSnack(it) {
    it = it || {};
    return {
      id: it.id || uid('sn'),
      title: it.title || '',
      tags: Array.isArray(it.tags) ? it.tags.filter(function (t) {
        return SNACK_TAGS.indexOf(t) >= 0;
      }) : [],
      where: it.where || '',      // 在哪看：B站/YouTube/播客...
      length: it.length || '',    // 单集时长/体量
      note: it.note || '',        // 一句话备注
      thoughts: Array.isArray(it.thoughts) ? it.thoughts : [],
      pickCount: Number(it.pickCount || 0),   // 被随机抽中次数
      lastPickedAt: it.lastPickedAt || '',
      createdAt: it.createdAt || nowISO()
    };
  }

  function normalizeItem(sec, it) {
    it = it || {};
    var out = {
      id: it.id || uid(sec),
      title: it.title || '',
      stage: STAGES.map(function (s) { return s.k; }).indexOf(it.stage) >= 0 ? it.stage : 'now',
      kind: it.kind || (sec === 'screen' ? '电影' : (sec === 'others' ? '综合' : '')),
      intro: it.intro || '',              // 介绍语（将来时 / 挖一挖，转移后保留）
      startDate: it.startDate || '',
      endDate: it.endDate || '',
      finished: !!it.finished,
      // 番：观看途径
      channel: it.channel || '',
      subGroup: it.subGroup || '',        // 字幕组（网盘 / 硬盘 时可填）
      diskName: it.diskName || '',        // 存在哪个硬盘
      // 影视剧：观看方式与资源
      watchPlace: it.watchPlace || '',    // cinema | online
      hasDownload: !!it.hasDownload,
      storedAt: it.storedAt || '',        // 存在哪了（不填字幕组）
      score: Object.assign(emptyScore(), it.score || {}),
      rewatch: !!it.rewatch,              // 过去时：是否想二刷
      thoughts: Array.isArray(it.thoughts) ? it.thoughts : [],
      createdAt: it.createdAt || nowISO(),
      archivedAt: it.archivedAt || '',
      promotedAt: it.promotedAt || ''
    };
    return out;
  }

  function newItem(sec, patch) {
    return normalizeItem(sec, Object.assign({}, patch || {}));
  }

  /* ---------- 通用 CRUD ---------- */

  function list(sec) {
    return Array.isArray(db[sec]) ? db[sec] : [];
  }

  function get(sec, id) {
    return list(sec).filter(function (x) { return x.id === id; })[0] || null;
  }

  function add(sec, data) {
    var it = sec === 'snacks' ? normalizeSnack(data)
      : sec === 'friends' ? normalizeFriend(data)
        : normalizeItem(sec, data);
    if (sec !== 'snacks' && sec !== 'friends') applyFinishRule(it);
    db[sec].unshift(it);
    save();
    return it;
  }

  function update(sec, id, patch) {
    var it = get(sec, id);
    if (!it) return null;
    var prev = { finished: !!it.finished };
    Object.keys(patch || {}).forEach(function (k) {
      if (k === 'id' || k === 'thoughts' || k === 'createdAt') return;
      it[k] = patch[k];
    });
    if (sec !== 'snacks' && sec !== 'friends') applyFinishRule(it, prev);
    save();
    return it;
  }

  function remove(sec, id) {
    var before = list(sec).length;
    db[sec] = list(sec).filter(function (x) { return x.id !== id; });
    if (db.digPick && db.digPick[sec] === id) delete db.digPick[sec];   // 定格的条目被删掉就别留着
    save();
    return db[sec].length < before;
  }

  /* ---------- 感想（带时间戳，详情页末尾按时间显示） ---------- */

  function addThought(sec, id, text) {
    var it = get(sec, id);
    if (!it || !String(text || '').trim()) return null;
    var t = { id: uid('th'), at: nowISO(), text: String(text).trim() };
    if (!Array.isArray(it.thoughts)) it.thoughts = [];
    it.thoughts.push(t);
    save();
    return t;
  }

  function removeThought(sec, id, thoughtId) {
    var it = get(sec, id);
    if (!it) return false;
    var n = it.thoughts.length;
    it.thoughts = it.thoughts.filter(function (t) { return t.id !== thoughtId; });
    save();
    return it.thoughts.length < n;
  }

  // 按时间正序（旧 → 新），详情页尾部时间轴用
  function thoughtsSorted(it) {
    return (it && Array.isArray(it.thoughts) ? it.thoughts.slice() : [])
      .sort(function (a, b) { return new Date(a.at) - new Date(b.at); });
  }

  /* ---------- 评分 ---------- */

  // 每项 0~20，五项填满才给总分
  function scoreInfo(score) {
    var filled = 0, sum = 0;
    SCORE_KEYS.forEach(function (k) {
      var v = score ? score[k.k] : null;
      if (v === null || v === undefined || v === '') return;
      var n = Number(v);
      if (isNaN(n)) return;
      filled++;
      sum += Math.max(0, Math.min(20, n));
    });
    return {
      filled: filled,
      need: SCORE_KEYS.length,
      complete: filled === SCORE_KEYS.length,
      total: filled === SCORE_KEYS.length ? Math.round(sum * 10) / 10 : null,
      partial: Math.round(sum * 10) / 10
    };
  }

  function clampScore(v) {
    if (v === null || v === undefined || v === '') return null;
    var n = Number(v);
    if (isNaN(n)) return null;
    return Math.max(0, Math.min(20, n));
  }

  /* ---------- 时态流转 ---------- */

  // 勾选「已看完」→ 自动归档到过去时
  /**
   * 归档规则
   * @param {object} it   条目
   * @param {object|null} prev 修改前的快照，只需要 { finished }。null = 新建。
   *
   * 只有「原本勾了已看完、现在取消勾选」才把过去时退回现在时。
   * 单纯指定 stage='past'（导入、编辑页选时态、批量录入）必须尊重——
   * 否则条目会被静默改成 now，用户在过去时里就再也找不到它（表现为「内容不见了」）。
   *
   * 「已放弃」是终态，优先级高于归档规则：放弃的条目一定没看完，
   * 所以要先把 finished 清掉，否则会被下面的归档逻辑又推回过去时。
   */
  function applyFinishRule(it, prev) {
    if (it.stage === 'drop') {
      it.finished = false;
      it.archivedAt = '';
      return it;
    }
    if (it.finished) {
      if (it.stage !== 'past') it.stage = 'past';
      if (!it.endDate) it.endDate = today();
      if (!it.archivedAt) it.archivedAt = nowISO();
    } else {
      if (prev && prev.finished) it.stage = 'now';   // 取消「已看完」→ 退回现在时
      it.archivedAt = '';
    }
    return it;
  }

  function finish(sec, id) {
    var it = get(sec, id);
    if (!it) return null;
    it.finished = true;
    applyFinishRule(it);
    save();
    return it;
  }

  // 将来时 / 挖一挖 → 现在时：套用现在时格式，保留介绍语
  function promote(sec, id) {
    var it = get(sec, id);
    if (!it) return null;
    it.stage = 'now';
    it.finished = false;
    it.archivedAt = '';
    it.promotedAt = nowISO();
    if (!it.startDate) it.startDate = today();
    // intro 原样保留，不清空
    save();
    return it;
  }

  // 过去时 → 挪回现在时（二刷开始）
  function reopen(sec, id) {
    var it = get(sec, id);
    if (!it) return null;
    it.finished = false;
    it.stage = 'now';
    it.archivedAt = '';
    it.endDate = '';
    it.startDate = today();
    save();
    return it;
  }

  function moveStage(sec, id, stage) {
    var it = get(sec, id);
    if (!it) return null;
    it.stage = stage;
    if (stage === 'past') {
      it.finished = true;
      applyFinishRule(it);
    } else if (it.finished) {
      it.finished = false;
      it.archivedAt = '';
    }
    save();
    return it;
  }

  /* ---------- 列表查询 ---------- */

  function byStage(sec, stage) {
    return list(sec).filter(function (x) { return x.stage === stage; });
  }

  // 过去时排序：timeline（时间轴）| rewatch（只看想二刷）| score（按评分）
  function pastList(sec, mode) {
    var arr = byStage(sec, 'past').slice();
    if (mode === 'rewatch') {
      return arr.filter(function (x) { return x.rewatch; })
        .sort(function (a, b) {
          return new Date(b.archivedAt || b.endDate || 0) - new Date(a.archivedAt || a.endDate || 0);
        });
    }
    if (mode === 'score') {
      return arr.sort(function (a, b) {
        var sa = scoreInfo(a.score), sb = scoreInfo(b.score);
        var va = sa.complete ? sa.total : -1;
        var vb = sb.complete ? sb.total : -1;
        if (vb !== va) return vb - va;
        return new Date(b.archivedAt || 0) - new Date(a.archivedAt || 0);
      });
    }
    // timeline：按归档 / 看完时间倒序
    return arr.sort(function (a, b) {
      var ka = a.archivedAt || a.endDate || a.createdAt || 0;
      var kb = b.archivedAt || b.endDate || b.createdAt || 0;
      return new Date(kb) - new Date(ka);
    });
  }

  /* ---------- 挖一挖：随机挖一个 ---------- */

  /** 「今天挖这个」的定格结果。失效（已删除 / 已转走时态）时返回 null，只读、不写盘 */
  function getDigPick(sec) {
    var id = db.digPick && db.digPick[sec];
    if (!id) return null;
    var it = get(sec, id);
    if (!it || it.stage !== 'dig') return null;
    return it;
  }

  function setDigPick(sec, id) {
    if (!db.digPick) db.digPick = {};
    if (id) db.digPick[sec] = id; else delete db.digPick[sec];
    save();
    return getDigPick(sec);
  }

  function clearDigPick(sec) {
    if (!db.digPick) db.digPick = {};
    delete db.digPick[sec];
    save();
    return null;
  }

  /**
   * 从某栏目的挖一挖里随机一条
   * @param {string} sec 栏目（anime/screen/others）
   * @param {string} excludeId 当前结果，尽量不重复
   */
  function randomDig(sec, excludeId) {
    var pool = byStage(sec, 'dig').filter(function (x) { return x.id !== excludeId; });
    if (!pool.length) pool = byStage(sec, 'dig');
    if (!pool.length) return null;
    return pool[Math.floor(Math.random() * pool.length)];
  }

  /* ---------- 电子榨菜随机 ---------- */

  /**
   * 按标签随机一条电子榨菜
   * @param {string[]} tags 选中的标签，空数组 = 全部候选
   * @param {string} mode 'any'（命中任一标签）| 'all'（必须含全部标签）
   * @param {string} excludeId 上一次结果，尽量不重复
   */
  function candidates(tags, mode) {
    var sel = (tags || []).filter(function (t) { return SNACK_TAGS.indexOf(t) >= 0; });
    var all = list('snacks');
    if (!sel.length) return all.slice();
    return all.filter(function (s) {
      var st = s.tags || [];
      if (mode === 'all') {
        return sel.every(function (t) { return st.indexOf(t) >= 0; });
      }
      return sel.some(function (t) { return st.indexOf(t) >= 0; });
    });
  }

  function randomSnack(tags, mode, excludeId) {
    var pool = candidates(tags, mode);
    if (!pool.length) return null;
    var usable = pool.length > 1 && excludeId
      ? pool.filter(function (s) { return s.id !== excludeId; })
      : pool;
    var picked = usable[Math.floor(Math.random() * usable.length)];
    if (picked) {
      picked.pickCount = Number(picked.pickCount || 0) + 1;
      picked.lastPickedAt = nowISO();
      save();
    }
    return picked;
  }

  function tagStat() {
    var map = {};
    SNACK_TAGS.forEach(function (t) { map[t] = 0; });
    list('snacks').forEach(function (s) {
      (s.tags || []).forEach(function (t) {
        if (map[t] !== undefined) map[t]++;
      });
    });
    return map;
  }

  /* ---------- 动画友人帐（作品友人帐） ---------- */

  function baseTitle(s) {
    return String(s || '').replace(/[（(].*?[）)]/g, '').trim();
  }

  function normalizeFriend(it) {
    it = it || {};
    var refs = (it.refs || []).map(function (r) {
      return {
        id: r.id || r.refId || '',
        section: r.section || r.refSection || 'anime',
        title: r.title || '',
        score: r.score || null
      };
    });
    // 兼容旧数据：只有 refId 没有 refs 时补成一条源记录
    if (!refs.length && (it.refId || it.refSection)) {
      refs.push({
        id: it.refId || '',
        section: it.refSection || 'anime',
        title: it.title || '',
        score: it.score || null
      });
    }
    var primary = refs[0] || { id: '', section: 'anime' };
    var title = it.title || '';
    // 有来源记录时，标题统一按基名（去括号）显示，方便多季合并
    if (refs.length && title) title = baseTitle(title);
    return {
      id: it.id || uid('fr'),
      title: title,
      refs: refs,
      refId: primary.id,                // 兼容旧读取
      refSection: primary.section,      // 兼容旧读取
      reason: it.reason || '',          // 一句话总结
      quote: it.quote || '',            // 名台词 / 寄语
      rewatchCount: Number(it.rewatchCount || 0),
      planRewatch: !!it.planRewatch,    // 是否计划二刷
      isFavorite: !!it.isFavorite,      // 是否本命番
      score: it.score || null,          // 收录时的总分快照
      since: it.since || '',            // 结缘时间（空表示记不清）
      thoughts: Array.isArray(it.thoughts) ? it.thoughts : [],
      createdAt: it.createdAt || nowISO()
    };
  }

  // 从「番」里收录进友人帐：相同基名（忽略括号内容）合并为一个条目
  function enroll(sec, id, extra) {
    var src = get(sec, id);
    if (!src) return null;
    var bt = baseTitle(src.title);
    var exist = list('friends').filter(function (f) {
      return baseTitle(f.title) === bt || f.refs.some(function (r) { return baseTitle(r.title) === bt; });
    })[0];
    if (exist) {
      var already = exist.refs.some(function (r) { return r.id === id; });
      if (!already) {
        var si = scoreInfo(src.score);
        exist.refs.push({
          id: src.id,
          section: sec,
          title: src.title,
          score: si.complete ? si.total : null
        });
        save();
      }
      return exist;
    }
    var si = scoreInfo(src.score);
    var f = normalizeFriend(Object.assign({
      title: bt,
      refs: [{ id: src.id, section: sec, title: src.title, score: si.complete ? si.total : null }],
      refId: src.id,
      refSection: sec,
      score: si.complete ? si.total : null,
      reason: '',
      since: ''
    }, extra || {}));
    db.friends.unshift(f);
    save();
    return f;
  }

  function isEnrolled(id) {
    return list('friends').some(function (f) {
      return f.refs.some(function (r) { return r.id === id; });
    });
  }

  function bumpRewatch(id, delta) {
    var f = get('friends', id);
    if (!f) return null;
    f.rewatchCount = Math.max(0, Number(f.rewatchCount || 0) + (delta === undefined ? 1 : delta));
    save();
    return f;
  }

  /* ---------- 导入导出 ---------- */

  function exportJSON() {
    return JSON.stringify(db, null, 2);
  }

  /* ---------- 备份提醒 ---------- */

  /** 真的导出（复制 / 下载）之后调用，记下时间 */
  function markExported() {
    db.lastExportAt = nowISO();
    save();
    return db.lastExportAt;
  }

  /** 距上次导出多少天；从未导出返回 null */
  function daysSinceExport() {
    if (!db.lastExportAt) return null;
    var ms = Date.now() - new Date(db.lastExportAt).getTime();
    if (isNaN(ms) || ms < 0) return null;
    return Math.floor(ms / 86400000);
  }

  /** 库里有没有内容（没内容就不必催着备份） */
  function hasAnyData() {
    return SECTIONS.some(function (sec) { return list(sec).length > 0; });
  }

  function importJSON(text, mergeMode) {
    if (text == null) return { ok: false, msg: '粘贴框是空的，先粘贴备份 JSON' };
    var raw = String(text);
    // 去除 UTF-8 BOM（从某些编辑器/网页复制会带来）
    if (raw.charCodeAt(0) === 0xFEFF) raw = raw.slice(1);
    raw = raw.trim();
    if (!raw) return { ok: false, msg: '粘贴框是空的，先粘贴备份 JSON' };
    // 去掉 markdown 代码块围栏：```json ... ``` 或 ``` ... ```
    var fence = raw.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
    if (fence) raw = fence[1].trim();
    var incoming;
    try {
      incoming = JSON.parse(raw);
    } catch (e) {
      return { ok: false, msg: '不是合法的 JSON：' + (e.message || e) };
    }
    if (typeof incoming !== 'object' || incoming === null || Array.isArray(incoming)) {
      return { ok: false, msg: '不是备份 JSON（应是 {snacks:[],anime:[],...} 这样的对象）' };
    }
    var norm = migrate(incoming);
    if (mergeMode === 'merge') {
      SECTIONS.forEach(function (sec) {
        var ids = {};
        db[sec].forEach(function (x) { ids[x.id] = true; });
        norm[sec].forEach(function (x) {
          if (!ids[x.id]) db[sec].push(x);
        });
      });
    } else {
      db = norm;
    }
    save();
    return { ok: true, msg: '导入完成' };
  }

  function stats() {
    var stageCounts = function (sec) {
      var o = {};
      STAGES.forEach(function (s) { o[s.k] = byStage(sec, s.k).length; });
      return o;
    };
    return {
      snacks: list('snacks').length,
      friends: list('friends').length,
      anime: stageCounts('anime'),
      screen: stageCounts('screen'),
      others: stageCounts('others')
    };
  }

  /* ---------- 进入密码（本地防随手打开） ---------- */
  var PWD_KEY = 'dzzx_pwd_v1';
  var PWD_SALT = 'dzzx@2026';
  function hashPwd(s) {
    s = String(s == null ? '' : s);
    var h = 5381;
    var src = PWD_SALT + s;
    for (var i = 0; i < src.length; i++) { h = ((h << 5) + h + src.charCodeAt(i)) >>> 0; }
    // 再扰动一次，避免纯数字密码过短
    h = (h ^ (h >>> 13)) >>> 0;
    return h.toString(36);
  }
  function hasPassword() { try { return !!localStorage.getItem(PWD_KEY); } catch (e) { return false; } }
  function setPassword(p) { try { localStorage.setItem(PWD_KEY, hashPwd(p)); return true; } catch (e) { return false; } }
  function verifyPassword(p) { try { return localStorage.getItem(PWD_KEY) === hashPwd(p); } catch (e) { return false; } }
  function clearPassword() { try { localStorage.removeItem(PWD_KEY); return true; } catch (e) { return false; } }

  /* ---------- 导出 ---------- */

  root.DZZX = {
    DB_KEY: DB_KEY,
    SNACK_TAGS: SNACK_TAGS,
    STAGES: STAGES,
    SCORE_KEYS: SCORE_KEYS,
    CHANNELS: CHANNELS,
    KINDS: KINDS,
    SCORABLE: SCORABLE,
    SECTIONS: SECTIONS,
    // 基础
    uid: uid, nowISO: nowISO, today: today, fmtStamp: fmtStamp, clone: clone,
    load: load, save: save, getDB: getDB, resetDB: resetDB, emptyDB: emptyDB,
    // CRUD
    list: list, get: get, add: add, update: update, remove: remove,
    newItem: newItem, normalizeItem: normalizeItem, normalizeSnack: normalizeSnack,
    // 感想
    addThought: addThought, removeThought: removeThought, thoughtsSorted: thoughtsSorted,
    // 评分
    scoreInfo: scoreInfo, clampScore: clampScore, emptyScore: emptyScore,
    // 流转
    applyFinishRule: applyFinishRule, finish: finish, promote: promote,
    reopen: reopen, moveStage: moveStage, byStage: byStage, pastList: pastList,
    // 挖一挖随机
    getDigPick: getDigPick, setDigPick: setDigPick, clearDigPick: clearDigPick, randomDig: randomDig,
    // 榨菜随机
    candidates: candidates, randomSnack: randomSnack, tagStat: tagStat,
    // 友人帐
    enroll: enroll, isEnrolled: isEnrolled, bumpRewatch: bumpRewatch, baseTitle: baseTitle,
    // 数据
    exportJSON: exportJSON, importJSON: importJSON, stats: stats,
    markExported: markExported, daysSinceExport: daysSinceExport, hasAnyData: hasAnyData,
    // 进入密码
    hasPassword: hasPassword, setPassword: setPassword, verifyPassword: verifyPassword, clearPassword: clearPassword
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = root.DZZX;
  }
})(typeof window !== 'undefined' ? window : globalThis);
