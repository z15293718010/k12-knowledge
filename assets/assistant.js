/* 难点攻坚 AI 小助手：纯静态离线规则引擎。
   基于 data/assistant.json（本库原创讲解、易错辨析、阶梯例题、题库原题与变式）组卷；
   作答状态与弱点清单仅保存在本页内存 state，绝不写 localStorage / sessionStorage / Cookie，
   不计时、不记分、不排名、不上传数据，也不调用任何外部接口。 */
(function () {
  'use strict';

  var DATA_URL = 'data/assistant.json';
  var LETTERS = ['A', 'B', 'C', 'D'];
  var CAUSES = ['概念混淆', '计算失误', '审题偏差', '条件不会用', '前置缺口'];
  var STOPWORDS = ['帮我', '我想', '我要', '请', '练一练', '练练', '练习', '出题', '专项', '突破', '难点', '易错点',
    '易错', '混淆', '辨析', '巩固', '弱点', '薄弱', '补一补', '补漏', '前置', '知识', '知识点', '总把', '搞混',
    '不会', '做错', '错了', '一下', '一些', '一点', '的', '了', '和', '与', '给', '来', '怎么', '什么', '为什么', '吗', '？', '?'];
  var LANG_WORDS = {
    en: ['英语口语', '英语入门', '生活英语', '小语种英语'],
    ja: ['日语', '日文', '假名'], ko: ['韩语', '韩文', '谚文'],
    fr: ['法语'], de: ['德语'], es: ['西班牙语', '西语'],
    it: ['意大利语', '意语'], pt: ['葡萄牙语', '葡语'],
    ru: ['俄语'], ar: ['阿拉伯语'], th: ['泰语'],
    vi: ['越南语'], id: ['印尼语', '印度尼西亚语']
  };
  var SUBJECT_WORDS = {
    math: ['数学', '代数', '几何', '函数', '方程'],
    chinese: ['语文', '古诗', '文言文', '作文', '阅读'],
    english: ['英语', '单词', '语法', '时态', '从句'],
    physics: ['物理', '力学', '电学', '浮力', '光学'],
    chemistry: ['化学', '方程式', '元素', '溶液', '酸碱性'],
    biology: ['生物', '细胞', '光合作用', '遗传', '生态'],
    history: ['历史', '朝代', '革命', '战争', '丝绸之路'],
    geography: ['地理', '气候', '季风', '地形', '板块'],
    science: ['科学', '天气', '动植物', '磁铁', '电路'],
    morality: ['道德与法治', '法治', '政治', '宪法', '国情']
  };

  var subjects = window.CnmSubjects || { catalog: {}, keys: [], known: function () { return false; } };
  var state = {
    data: null,
    topics: Object.create(null),
    explanations: Object.create(null),
    items: [],
    byTopic: Object.create(null),
    langItems: [],
    langIndex: [],
    langLessons: [],
    confusionCards: [],
    langMode: false,
    weak: Object.create(null),
    sets: 0,
    seed: 20261222,
    filter: { subject: '', stage: '', keyword: '', kind: 'difficulty', count: 5 },
    loadError: ''
  };
  var dom = {};

  /* ---------------- 工具 ---------------- */
  function clear(node) {
    while (node && node.firstChild) node.removeChild(node.firstChild);
  }
  function el(tag, attrs, kids) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (key) {
        var value = attrs[key];
        if (value == null || value === false) return;
        if (key === 'class') node.className = value;
        else if (key === 'text') node.textContent = String(value);
        else if (key === 'on' && typeof value === 'function') node.addEventListener(attrs.event || 'click', value);
        else node.setAttribute(key, value === true ? '' : String(value));
      });
    }
    var list = Array.isArray(kids) ? kids : (kids == null ? [] : [kids]);
    list.forEach(function (child) {
      if (child == null || child === false) return;
      node.appendChild(typeof child === 'string' || typeof child === 'number'
        ? document.createTextNode(String(child)) : child);
    });
    return node;
  }
  function norm(value) {
    return String(value == null ? '' : value).trim().toLowerCase().replace(/[\s_\-/·—]+/g, '');
  }
  function byText(a, b) { return String(a).localeCompare(String(b), 'zh-CN'); }
  function subjectName(key) {
    return subjects.catalog[key] ? subjects.catalog[key].name : (key || '未标注学科');
  }
  function topicLink(topicId, item) {
    if (item && item.langCode) {
      var url = 'languages.html?lang=' + encodeURIComponent(item.langCode)
        + '&lesson=' + encodeURIComponent(item.lessonId || 'L01') + '&tab=words';
      return el('a', { href: url, 'data-no-subject': 'true', text: '回到小语种词表 →' });
    }
    var t = state.topics[topicId];
    var k12Url = t ? 'explore/?subject=' + encodeURIComponent(t.subject || 'math') + '#' + encodeURIComponent(topicId)
      : 'explore/#' + encodeURIComponent(topicId);
    return el('a', { href: k12Url, text: '查看讲解与思维导图 →' });
  }
  function hashSeed(str) {
    var h = 2166136261;
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }
  function shuffle(list, seed) {
    var arr = list.slice();
    var s = seed >>> 0;
    for (var i = arr.length - 1; i > 0; i--) {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      var j = s % (i + 1);
      var tmp = arr[i]; arr[i] = arr[j]; arr[j] = tmp;
    }
    return arr;
  }
  function kindLabel(item) {
    if (item.langCode) return '小语种 · ' + (item.direction === 'lang2zh' ? '词义辨认' : '目标语表达');
    if (item.type === 'pitfall') return '易错辨析';
    if (item.type === 'breakthrough') return '阶梯突破 · ' + item.level;
    if (item.kind === 'variant') return '变式巩固';
    if (item.kind === 'quiz') return '章节自测';
    return '课标巩固';
  }
  function kindClass(item) {
    if (item.type === 'pitfall') return 'asst-tag--pitfall';
    if (item.type === 'breakthrough') return 'asst-tag--breakthrough';
    if (item.kind === 'variant') return 'asst-tag--variant';
    return '';
  }
  function modeLabel(mode) {
    return {
      difficulty: '按难点综合出题', pitfall: '易错辨析专项',       breakthrough: '阶梯突破例题',
      variant: '变式巩固专项', prereq: '前置知识补漏', weak: '弱点专攻',
      lang: '小语种专项'
    }[mode] || '专项练习';
  }

  /* ---------------- 数据装载 ---------------- */
  function buildIndex(data) {
    state.data = data;
    state.topics = Object.create(null);
    state.explanations = Object.create(null);
    state.byTopic = Object.create(null);
    state.items = [];
    (data.topicIndex || []).forEach(function (t) { state.topics[t.id] = t; });
    (data.explanations || []).forEach(function (e) { state.explanations[e.topicId] = e; });

    function add(item) {
      state.items.push(item);
      if (!state.byTopic[item.topicId]) state.byTopic[item.topicId] = [];
      state.byTopic[item.topicId].push(item);
    }
    (data.pitfalls || []).forEach(function (p) {
      add({
        uid: p.id, type: 'pitfall', topicId: p.topicId, topicName: p.topicName,
        subject: p.subject, stage: p.stage, chapter: p.chapter,
        title: p.title, wrong: p.wrong, whyWrong: p.whyWrong,
        negative: p.negative, positive: p.positive, reviewStatus: p.reviewStatus
      });
    });
    (data.choices || []).forEach(function (q) {
      add({
        uid: q.kind + ':' + q.id, type: 'choice', kind: q.kind,
        topicId: q.topicId, topicName: q.topicName, subject: q.subject,
        stage: q.stage, grade: q.grade, chapter: q.chapter,
        stem: q.stem, options: q.options, answer: q.answer,
        hint: q.hint, analysis: q.analysis, reviewStatus: q.reviewStatus
      });
    });
    (data.breakthroughs || []).forEach(function (e) {
      add({
        uid: e.id, type: 'breakthrough', level: e.level,
        topicId: e.topicId, topicName: e.topicName, subject: e.subject,
        stage: e.stage, chapter: e.chapter, prompt: e.prompt, hint: e.hint,
        breakthrough: e.breakthrough, mistake: e.mistake,
        analysis: e.analysis, answer: e.answer, reviewStatus: e.reviewStatus
      });
    });
    // 小语种练习池：独立于 K12 正典题目池，仅在小语种模式下使用
    state.langIndex = data.languageIndex || [];
    state.langLessons = data.languageLessons || [];
    state.confusionCards = data.confusionCards || [];
    state.langItems = (data.languageItems || []).map(function (q) {
      return {
        uid: 'lang:' + q.id, type: 'choice', kind: 'langWord', direction: q.direction,
        topicId: 'lng:' + q.wordId, topicName: q.langName + ' · ' + q.word,
        subject: '小语种', stage: '', chapter: q.langName + ' · ' + q.lessonTitle,
        langCode: q.langCode, langName: q.langName, lessonId: q.lessonId,
        lessonTitle: q.lessonTitle, wordId: q.wordId,
        stem: q.stem, options: q.options, answer: q.answer,
        hint: q.hint, analysis: q.analysis, reviewStatus: q.reviewStatus
      };
    });
  }

  function fillSelects() {
    var sel = dom.subject;
    subjects.keys.forEach(function (key) {
      if (!subjects.catalog[key]) return;
      sel.appendChild(el('option', { value: key, text: subjects.catalog[key].name }));
    });
    if (dom.lang) {
      state.langIndex.forEach(function (l) {
        dom.lang.appendChild(el('option', { value: l.code, text: l.name + '（' + l.nativeName + '）' }));
      });
    }
    var st = state.data.stats || {};
    dom.stats.textContent = '已索引 ' + (st.topics || 0) + ' 个知识点 · ' + (st.practiceTotal || 0)
      + ' 项练习（易错辨析 ' + (st.pitfalls || 0) + ' / 阶梯例题 ' + (st.breakthroughs || 0)
      + ' / 选择题含变式 ' + (st.choices || 0) + '）；另含小语种 '
      + (st.languageItems || 0) + ' 题 · ' + (st.languages || 0) + ' 语种';
    updatePoolHint();
  }

  function currentFilter() {
    return {
      subject: dom.subject.value,
      stage: dom.stage.value,
      keyword: dom.keyword.value.trim(),
      kind: dom.kind.value,
      count: Number(dom.count.value) || 5
    };
  }

  function updatePoolHint() {
    if (!state.data) return;
    if (state.langMode) {
      var code = dom.lang ? dom.lang.value : '';
      var lid = dom.langLesson ? dom.langLesson.value : '';
      var lpool = state.langItems.filter(function (it) {
        return (!code || it.langCode === code) && (!lid || it.lessonId === lid);
      });
      dom.poolHint.textContent = '小语种范围可匹配 ' + lpool.length + ' 题（共 '
        + state.langItems.length + ' 题 · ' + state.confusionCards.length + ' 张易混辨析卡）';
      return;
    }
    var f = currentFilter();
    var pool = filterItems(state.items, f.subject, f.stage, f.keyword);
    dom.poolHint.textContent = '当前范围可匹配 ' + pool.length + ' 项练习（共 '
      + state.items.length + ' 项）';
  }

  /* ---------------- 检索与组卷 ---------------- */
  function filterItems(items, subject, stage, keyword) {
    var kw = norm(keyword);
    return items.filter(function (it) {
      if (subject && it.subject !== subject) return false;
      if (stage && it.stage !== stage) return false;
      if (!kw) return true;
      var hay = norm([it.topicName, it.chapter, it.title, it.stem, it.prompt, it.wrong].join(' '));
      return hay.indexOf(kw) >= 0;
    });
  }

  function queryNgrams(text) {
    var cleaned = String(text || '');
    STOPWORDS.forEach(function (w) { cleaned = cleaned.split(w).join(' '); });
    cleaned = cleaned.replace(/[^\u4e00-\u9fa5A-Za-z0-9]+/g, ' ');
    var grams = [];
    cleaned.split(/\s+/).forEach(function (seg) {
      for (var n = 2; n <= 4; n++) {
        for (var i = 0; i + n <= seg.length; i++) grams.push(seg.slice(i, i + n));
      }
    });
    var uniq = Array.from(new Set(grams));
    uniq.sort(function (a, b) { return b.length - a.length; });
    return uniq.slice(0, 36);
  }

  function scoreTopics(query, subject, stage) {
    var grams = queryNgrams(query);
    var q = norm(query);
    if (!grams.length) return [];
    var out = [];
    (state.data.topicIndex || []).forEach(function (t) {
      if (subject && t.subject !== subject) return;
      if (stage && t.stage !== stage) return;
      var name = norm(t.name), chapter = norm(t.chapter), desc = norm(t.desc);
      var score = 0;
      if (name.length >= 2 && q.indexOf(name) >= 0) score += 30 + name.length * 3;
      grams.forEach(function (g) {
        var gn = norm(g), weight = g.length >= 3 ? 3 : 2;
        if (name.indexOf(gn) >= 0) score += weight * 4;
        if (chapter.indexOf(gn) >= 0) score += weight;
        if (desc.indexOf(gn) >= 0) score += weight * 0.4;
      });
      if (score >= 6) out.push({ id: t.id, score: score });
    });
    out.sort(function (a, b) { return b.score - a.score; });
    return out.slice(0, 4).map(function (x) { return x.id; });
  }

  function detectSubject(query) {
    var order = subjects.keys.slice().sort(function (a, b) {
      return (SUBJECT_WORDS[b] || []).join('').length - (SUBJECT_WORDS[a] || []).join('').length;
    });
    for (var i = 0; i < order.length; i++) {
      var key = order[i];
      var words = SUBJECT_WORDS[key] || [];
      for (var j = 0; j < words.length; j++) {
        if (query.indexOf(words[j]) >= 0) return key;
      }
    }
    return '';
  }

  function detectLang(query) {
    var codes = Object.keys(LANG_WORDS);
    for (var i = 0; i < codes.length; i++) {
      var words = LANG_WORDS[codes[i]];
      for (var j = 0; j < words.length; j++) {
        if (query.indexOf(words[j]) >= 0) return codes[i];
      }
    }
    return /小语种|外语入门|多语种/.test(query) ? '*' : '';
  }

  function parseIntent(query) {
    var text = String(query || '').trim();
    var mode = '';
    if (/前置|先补|基础没|没学会|补漏|先学/.test(text)) mode = 'prereq';
    else if (/弱点|薄弱|做错|错了|总错|总把|搞混|不会的|再练/.test(text)) mode = 'weak';
    else if (/突破|拔高|难题|阶梯/.test(text)) mode = 'breakthrough';
    else if (/易错|混淆|辨析|坑|区别/.test(text)) mode = 'pitfall';
    else if (/变式|换一版|换个角度/.test(text)) mode = 'variant';
    else if (/出题|练|专项|复习|巩固/.test(text)) mode = 'difficulty';
    var langCode = detectLang(text);
    var subject = detectSubject(text);
    var topicIds = langCode ? [] : scoreTopics(text, '', '');
    return { mode: mode, subject: subject, topicIds: topicIds, langCode: langCode, text: text };
  }

  function rankOf(item) {
    if (item.type === 'pitfall') return 0;
    if (item.type === 'choice' && item.kind === 'variant') return 2;
    if (item.type === 'choice') return 1;
    return 3;
  }

  function poolFor(opts) {
    if (opts.langMode || state.langMode) {
      var code = opts.langCode || (dom.lang ? dom.lang.value : '');
      var lid = opts.lessonId || (dom.langLesson ? dom.langLesson.value : '');
      var kw = norm(opts.keyword || '');
      var lpool = state.langItems.filter(function (it) {
        if (code && code !== '*' && it.langCode !== code) return false;
        if (lid && it.lessonId !== lid) return false;
        if (kw && norm(it.stem + ' ' + it.chapter + ' ' + it.topicName).indexOf(kw) < 0) return false;
        return true;
      });
      if (opts.mode === 'weak') {
        var weakLang = Object.keys(state.weak).filter(function (id) { return id.indexOf('lng:') === 0; });
        var wset = Object.create(null);
        weakLang.forEach(function (id) { wset[id] = true; });
        var hit = lpool.filter(function (it) { return wset[it.topicId]; });
        if (hit.length) lpool = hit;
      }
      return lpool;
    }
    var base = filterItems(state.items, opts.subject || '', opts.stage || '', opts.keyword || '');
    var topics = opts.topicIds || [];
    var topicSet = Object.create(null);
    topics.forEach(function (id) { topicSet[id] = true; });
    var focused = topics.length ? base.filter(function (it) { return topicSet[it.topicId]; }) : base;
    var pool = focused.length ? focused : base;

    if (opts.mode === 'pitfall') {
      pool = pool.filter(function (it) { return it.type === 'pitfall'; });
    } else if (opts.mode === 'breakthrough') {
      var bt = pool.filter(function (it) { return it.type === 'breakthrough'; });
      var ch = pool.filter(function (it) { return it.type === 'choice' && it.kind === 'variant'; });
      pool = bt.concat(ch);
    } else if (opts.mode === 'variant') {
      pool = pool.filter(function (it) { return it.type === 'choice' && it.kind === 'variant'; });
      if (!pool.length) pool = base.filter(function (it) { return it.type === 'choice'; });
    } else if (opts.mode === 'prereq') {
      var preIds = Object.create(null);
      var targets = topics.length ? topics : Object.keys(state.weak);
      targets.forEach(function (id) {
        var t = state.topics[id];
        (t && t.prereq ? t.prereq : []).forEach(function (pid) { preIds[pid] = true; });
      });
      var preList = Object.keys(preIds);
      var preSet = Object.create(null);
      preList.forEach(function (id) { preSet[id] = true; });
      var preItems = state.items.filter(function (it) { return preSet[it.topicId]; });
      var preFocus = preItems.filter(function (it) {
        return (!opts.subject || it.subject === opts.subject) && (!opts.stage || it.stage === opts.stage);
      });
      pool = preFocus.length ? preFocus : preItems;
      if (!pool.length) {
        pool = focused.filter(function (it) { return it.type === 'pitfall' || (it.type === 'choice' && it.kind !== 'variant'); });
      }
    } else if (opts.mode === 'weak') {
      var weakIds = Object.keys(state.weak);
      var weakSet = Object.create(null);
      weakIds.forEach(function (id) { weakSet[id] = true; });
      pool = state.items.filter(function (it) { return weakSet[it.topicId]; });
      var extraPre = Object.create(null);
      weakIds.forEach(function (id) {
        var t = state.topics[id];
        (t && t.prereq ? t.prereq : []).forEach(function (pid) { extraPre[pid] = true; });
      });
      pool = pool.concat(state.items.filter(function (it) {
        return extraPre[it.topicId] && it.type === 'pitfall';
      }));
    } else {
      // difficulty：易错辨析 / 课标巩固 / 变式 / 阶梯突破 composites
      var pf = pool.filter(function (it) { return it.type === 'pitfall'; });
      var ch2 = pool.filter(function (it) { return it.type === 'choice' && it.kind !== 'variant'; });
      var va = pool.filter(function (it) { return it.type === 'choice' && it.kind === 'variant'; });
      var bt2 = pool.filter(function (it) { return it.type === 'breakthrough'; });
      if (pf.length + ch2.length + va.length + bt2.length) {
        pool = pf.concat(ch2, va, bt2);
      }
    }
    return pool;
  }

  function composeSet(pool, count, seed) {
    if (!pool.length) return [];
    var shuffled = shuffle(pool, seed);
    var picked = [];
    var usedUid = Object.create(null);
    var usedTopic = Object.create(null);
    // 第一轮优先覆盖不同知识点，避免同一题连出
    shuffled.forEach(function (it) {
      if (picked.length >= count) return;
      if (usedUid[it.uid] || usedTopic[it.topicId]) return;
      usedUid[it.uid] = true;
      usedTopic[it.topicId] = true;
      picked.push(it);
    });
    shuffled.forEach(function (it) {
      if (picked.length >= count) return;
      if (usedUid[it.uid]) return;
      usedUid[it.uid] = true;
      picked.push(it);
    });
    picked.sort(function (a, b) {
      return rankOf(a) - rankOf(b) || byText(a.topicId, b.topicId);
    });
    return picked;
  }

  /* ---------------- 对话基础 ---------------- */
  function scrollFeed() {
    dom.feed.scrollTop = dom.feed.scrollHeight;
  }
  function pushMsg(role, paragraphs, chips) {
    var bubble = el('div', { class: 'asst-bubble' });
    (Array.isArray(paragraphs) ? paragraphs : [paragraphs]).forEach(function (p) {
      bubble.appendChild(el('p', { text: String(p) }));
    });
    if (chips && chips.length) {
      var row = el('div', { class: 'asst-chips' });
      chips.forEach(function (c) {
        row.appendChild(el('button', {
          type: 'button', class: 'asst-chip', text: c.label,
          on: function () { c.onClick ? c.onClick() : handleAsk(c.label); }
        }));
      });
      bubble.appendChild(row);
    }
    var msg = el('div', { class: 'asst-msg' + (role === 'user' ? ' asst-msg--user' : '') }, [
      el('div', { class: 'asst-avatar', text: role === 'user' ? '我' : '助', 'aria-hidden': 'true' }),
      bubble
    ]);
    dom.feed.appendChild(msg);
    scrollFeed();
    return msg;
  }

  function summarizeTargets(opts) {
    if (opts.langMode || state.langMode) {
      var code = opts.langCode || (dom.lang ? dom.lang.value : '');
      var lobj = state.langIndex.filter(function (l) { return l.code === code; })[0];
      var les = state.langLessons.filter(function (x) {
        return x.id === (opts.lessonId || (dom.langLesson ? dom.langLesson.value : ''));
      })[0];
      return (lobj ? lobj.name : '小语种') + (les ? ' · ' + les.title : ' · 全部主题')
        + (opts.keyword ? ' · 「' + opts.keyword + '」' : '');
    }
    var bits = [];
    if (opts.subject) bits.push(subjectName(opts.subject));
    if (opts.stage) bits.push(opts.stage);
    if (opts.keyword) bits.push('「' + opts.keyword + '」');
    var names = (opts.topicIds || []).slice(0, 2).map(function (id) {
      return state.topics[id] ? state.topics[id].name : '';
    }).filter(Boolean);
    if (names.length && !opts.keyword) bits.push('「' + names.join('、') + '」');
    return bits.join(' · ') || '全学科全学段';
  }

  function generateSet(opts, intro) {
    var pool = poolFor(opts);
    if (!pool.length) {
      pushMsg('assistant', [
        '这个范围内暂时没有可直接组卷的原创练习。',
        opts.mode === 'weak'
          ? '先去完成几道题，把做错的知识点加入「本次弱点清单」，再点「只练这些弱点」。'
          : '可以放宽学科、学段或关键词，或试试「按难点综合出题」。'
      ], [
        { label: '按难点综合出题', onClick: function () { generateSet({ mode: 'difficulty' }); } },
        { label: '查看全部讲解', onClick: function () { location.href = 'explore/'; } }
      ]);
      return null;
    }
    state.sets += 1;
    state.seed = (state.seed + 7919 * state.sets) >>> 0;
    var items = composeSet(pool, opts.count || 5, state.seed ^ hashSeed(opts.mode + '|' + (opts.keyword || '')));
    if (!items.length) {
      pushMsg('assistant', '当前范围没有可用题目，请更换筛选条件。');
      return null;
    }
    pushMsg('assistant', intro || ('已按「' + modeLabel(opts.mode) + '」从本库原创内容中为你组好 '
      + items.length + ' 项练习，范围：' + summarizeTargets(opts)
      + '。每题可逐级展开提示，先自己想再看解析；做错会自动进入右侧「本次弱点清单」。'));
    var card = renderCard(items, opts, state.sets);
    dom.feed.appendChild(card);
    scrollFeed();
    return card;
  }

  /* ---------------- 练习卡 ---------------- */
  function renderCard(items, opts, setNo) {
    var cardState = {
      items: items, opts: opts, idx: 0,
      answers: items.map(function () { return { interacted: false, reveal: 0, correct: null, cause: '' }; })
    };
    var card = el('article', { class: 'asst-card', 'aria-label': modeLabel(opts.mode) + '练习卡' });
    var head = el('div', { class: 'asst-card-head' }, [
      el('span', { class: 'asst-card-title', text: '专项练习 · 第 ' + setNo + ' 组' }),
      el('span', { class: 'asst-tag', text: modeLabel(opts.mode) }),
      el('span', { class: 'asst-tag asst-tag--draft', text: '本库原创 · 草稿待人工校对' }),
      el('span', { class: 'asst-progress', text: '' })
    ]);
    var body = el('div', { class: 'asst-card-body' });
    var foot = el('div', { class: 'asst-card-foot' });
    card.append(head, body, foot);

    function redraw() {
      clear(body);
      clear(foot);
      var item = cardState.items[cardState.idx];
      var ans = cardState.answers[cardState.idx];
      head.querySelector('.asst-progress').textContent = '第 ' + (cardState.idx + 1) + ' / ' + cardState.items.length + ' 项';
      body.appendChild(renderItem(item, ans, redraw));
      foot.appendChild(el('span', {
        class: 'asst-foot-note',
        text: '进度 ' + (cardState.idx + 1) + '/' + cardState.items.length
          + ' · 提示逐级展开，不计时不记分'
      }));
      foot.appendChild(el('button', {
        type: 'button', class: 'asst-btn', text: '上一题',
        disabled: cardState.idx === 0,
        on: function () { cardState.idx -= 1; redraw(); }
      }));
      foot.appendChild(el('button', {
        type: 'button', class: 'asst-btn', text: cardState.idx === cardState.items.length - 1 ? '回到第 1 题' : '下一题',
        on: function () {
          cardState.idx = cardState.idx === cardState.items.length - 1 ? 0 : cardState.idx + 1;
          redraw();
        }
      }));
      foot.appendChild(el('button', {
        type: 'button', class: 'asst-btn asst-btn--primary', text: '换一组',
        on: function () {
          var next = Object.assign({}, opts, { count: cardState.items.length });
          generateSet(next, '换一组：仍按「' + modeLabel(opts.mode) + '」，范围 ' + summarizeTargets(opts) + '，重新抽取。');
        }
      }));
      if (Object.keys(state.weak).length) {
        foot.appendChild(el('button', {
          type: 'button', class: 'asst-btn', text: '只练弱点',
          on: function () { generateSet({ mode: 'weak', count: opts.count || 5 }); }
        }));
      }
      scrollFeed();
    }

    function recordWeak(item, cause) {
      var entry = state.weak[item.topicId] || { count: 0, causes: Object.create(null) };
      entry.count += 1;
      entry.name = item.topicName;
      entry.subject = item.subject;
      if (item.langCode) { entry.langCode = item.langCode; entry.lessonId = item.lessonId || 'L01'; }
      if (cause) entry.causes[cause] = (entry.causes[cause] || 0) + 1;
      state.weak[item.topicId] = entry;
      renderWeak();
    }

    function renderItem(item, ans, redraw) {
      var wrap = el('div', {});
      var meta = el('div', { class: 'asst-q-meta' }, [
        el('span', { text: subjectName(item.subject) + (item.stage ? ' · ' + item.stage : '') }),
        el('span', { text: item.chapter || '' }),
        el('strong', { text: item.topicName }),
        el('span', { class: 'asst-tag ' + kindClass(item), text: kindLabel(item) }),
        topicLink(item.topicId, item)
      ]);
      wrap.appendChild(meta);

      var steps = el('div', { class: 'asst-steps' });
      var feedback = el('div', {});

      function stepBox(label, paragraphs, cls) {
        steps.appendChild(el('div', { class: 'asst-step ' + (cls || '') }, [
          el('b', { text: label }),
          ...(Array.isArray(paragraphs) ? paragraphs : [paragraphs]).map(function (p) {
            return el('p', { text: String(p) });
          })
        ]));
      }
      function stepButton(label, level, fn) {
        steps.appendChild(el('button', {
          type: 'button', class: 'asst-step-btn', text: label,
          on: function () {
            ans.reveal = level;
            if (fn) fn();
            redraw();
          }
        }));
      }
      function causeRow(cause, onPick) {
        var row = el('div', { class: 'asst-cause' }, [el('span', { text: cause })]);
        var btns = el('div', { class: 'asst-cause-btns' });
        CAUSES.forEach(function (c) {
          btns.appendChild(el('button', {
            type: 'button',
            class: 'asst-cause-btn' + (ans.cause === c ? ' is-on' : ''),
            text: c,
            on: function () {
              ans.cause = c;
              if (onPick) onPick(c);
              redraw();
            }
          }));
        });
        row.appendChild(btns);
        return row;
      }

      if (item.type === 'choice') {
        wrap.appendChild(el('p', { class: 'asst-stem', text: item.stem }));
        var optBox = el('div', { class: 'asst-options' });
        item.options.forEach(function (opt, i) {
          var cls = 'asst-opt';
          if (ans.interacted) {
            if (i === item.answer) cls += ' is-right';
            else if (ans.picked === i && !ans.correct) cls += ' is-wrong';
          }
          optBox.appendChild(el('button', {
            type: 'button', class: cls, disabled: ans.interacted,
            on: function () {
              ans.interacted = true;
              ans.picked = i;
              ans.correct = i === item.answer;
              ans.reveal = 1;
              if (!ans.correct) recordWeak(item, '');
              redraw();
            }
          }, [
            el('span', { class: 'asst-opt-letter', text: LETTERS[i] }),
            el('span', { text: opt })
          ]));
        });
        wrap.appendChild(optBox);
        if (ans.interacted) {
          feedback.appendChild(el('div', {
            class: 'asst-verdict ' + (ans.correct ? 'asst-verdict--ok' : 'asst-verdict--no'),
            text: ans.correct
              ? '回答正确。可以再展开提示核对思路，或进入下一项。'
              : '没答对，正确答案：' + LETTERS[item.answer] + '。已加入右侧「本次弱点清单」，先看看第 1 级思路提示。'
          }));
          if (!ans.correct) {
            feedback.appendChild(causeRow('这次的卡点是？（可选，帮助定位弱点）', function (c) {
              var e = state.weak[item.topicId];
              if (!e) return;
              var old = ans.previousCause;
              if (old && e.causes[old]) {
                e.causes[old] -= 1;
                if (e.causes[old] <= 0) delete e.causes[old];
              }
              e.causes[c] = (e.causes[c] || 0) + 1;
              ans.previousCause = c;
              renderWeak();
            }));
          }
        }
        if (ans.reveal >= 1) stepBox('第 1 级 · 思路提示', item.hint);
        if (ans.reveal === 1) {
          stepButton('展开第 2 级 · 完整解析与答案', 2);
        } else if (ans.reveal >= 2) {
          stepBox('第 2 级 · 完整解析', item.analysis, 'asst-step--final');
          stepBox('正确答案', LETTERS[item.answer] + '. ' + item.options[item.answer], 'asst-step--final');
        }
      } else if (item.type === 'breakthrough') {
        wrap.appendChild(el('p', { class: 'asst-stem', text: item.prompt }));
        wrap.appendChild(el('p', { class: 'asst-self-prompt', text: '先在草稿纸上写出思路，再逐级展开提示；本题为开放作答，需要自己对照参考答案判断。' }));
        if (!ans.reveal) {
          stepButton('我已作答 → 看第 1 级提示（思路）', 1);
        } else {
          stepBox('第 1 级 · 思路提示', item.hint);
          if (ans.reveal === 1) stepButton('展开第 2 级 · 关键点与易错提醒', 2);
          else {
            stepBox('第 2 级 · 突破关键点', item.breakthrough, 'asst-step--warn');
            if (item.mistake) stepBox('易错提醒', item.mistake, 'asst-step--warn');
            if (ans.reveal === 2) stepButton('展开第 3 级 · 完整解析与参考答案', 3);
            else {
              stepBox('第 3 级 · 完整解析', item.analysis, 'asst-step--final');
              stepBox('参考答案', item.answer, 'asst-step--final');
              if (!ans.selfRated) {
                feedback.appendChild(el('div', { class: 'asst-verdict asst-verdict--self', text: '对照参考答案后，自评一下掌握情况：' }));
                var selfRow = el('div', { class: 'asst-cause-btns' });
                selfRow.appendChild(el('button', {
                  type: 'button', class: 'asst-btn asst-btn--ok', text: '我掌握了',
                  on: function () { ans.selfRated = 'ok'; redraw(); }
                }));
                selfRow.appendChild(el('button', {
                  type: 'button', class: 'asst-btn asst-btn--no', text: '还需巩固',
                  on: function () {
                    ans.selfRated = 'weak';
                    recordWeak(item, '突破题自评未掌握');
                    redraw();
                  }
                }));
                feedback.appendChild(selfRow);
              } else {
                feedback.appendChild(el('div', {
                  class: 'asst-verdict ' + (ans.selfRated === 'ok' ? 'asst-verdict--ok' : 'asst-verdict--no'),
                  text: ans.selfRated === 'ok' ? '已标记掌握，可继续下一项。' : '已加入右侧「本次弱点清单」，稍后可一键专攻。'
                }));
              }
            }
          }
        }
      } else {
        // pitfall：易错辨析卡
        wrap.appendChild(el('div', { class: 'asst-wrong-box' }, [
          el('b', { text: '易错说法 · ' + item.title }),
          el('span', { text: item.wrong })
        ]));
        wrap.appendChild(el('p', { class: 'asst-self-prompt', text: '这句错在哪里？先自己试着改正，再看辨析。' }));
        if (!ans.reveal) {
          stepButton('我已作答 → 看辨析（第 1 级）', 1);
        } else {
          stepBox('第 1 级 · 为什么错', item.whyWrong, 'asst-step--warn');
          if (ans.reveal === 1) stepButton('展开第 2 级 · 正确说法与对比例子', 2);
          else {
            stepBox('第 2 级 · 正确理解', item.positive, 'asst-step--final');
            if (item.negative) stepBox('常见错误举法', item.negative, 'asst-step--warn');
            if (!ans.selfRated) {
              feedback.appendChild(el('div', { class: 'asst-verdict asst-verdict--self', text: '对照辨析后，自评一下：' }));
              var row2 = el('div', { class: 'asst-cause-btns' });
              row2.appendChild(el('button', {
                type: 'button', class: 'asst-btn asst-btn--ok', text: '我分清了',
                on: function () { ans.selfRated = 'ok'; redraw(); }
              }));
              row2.appendChild(el('button', {
                type: 'button', class: 'asst-btn asst-btn--no', text: '还需巩固',
                on: function () {
                  ans.selfRated = 'weak';
                  recordWeak(item, '易错辨析未分清');
                  redraw();
                }
              }));
              feedback.appendChild(row2);
            } else {
              feedback.appendChild(el('div', {
                class: 'asst-verdict ' + (ans.selfRated === 'ok' ? 'asst-verdict--ok' : 'asst-verdict--no'),
                text: ans.selfRated === 'ok' ? '已分清这一易错点。' : '已加入右侧「本次弱点清单」。'
              }));
            }
          }
        }
      }
      wrap.appendChild(steps);
      wrap.appendChild(feedback);
      return wrap;
    }

    redraw();
    return card;
  }

  /* ---------------- 弱点清单（内存态） ---------------- */
  function renderWeak() {
    var ids = Object.keys(state.weak).sort(function (a, b) {
      return state.weak[b].count - state.weak[a].count || byText(a, b);
    });
    dom.weakCount.textContent = String(ids.length);
    dom.weakActions.hidden = ids.length === 0;
    clear(dom.weakList);
    if (!ids.length) {
      dom.weakList.appendChild(el('p', {
        class: 'asst-weak-empty',
        text: '还没有记录。做错选择题，或在阶梯突破 / 易错辨析中自评「还需巩固」，就会自动加入这里。'
      }));
      return;
    }
    ids.forEach(function (id) {
      var w = state.weak[id];
      var causes = Object.keys(w.causes || {}).join('、');
      var isLang = id.indexOf('lng:') === 0;
      var href = isLang
        ? 'languages.html?lang=' + encodeURIComponent(w.langCode || 'ja') + '&lesson=' + encodeURIComponent(w.lessonId || 'L01') + '&tab=words'
        : 'explore/?subject=' + encodeURIComponent(w.subject || 'math') + '#' + encodeURIComponent(id);
      dom.weakList.appendChild(el('div', { class: 'asst-weak-item' }, [
        el('div', {}, [
          el('a', { href: href, 'data-no-subject': isLang ? 'true' : null, text: w.name }),
          el('small', { text: (isLang ? '小语种 · ' + (w.langCode || '') : subjectName(w.subject))
            + ' · 待巩固 ' + w.count + ' 次' + (causes ? ' · ' + causes : '') })
        ]),
        el('button', {
          type: 'button', class: 'asst-cause-btn', text: '移出',
          title: '从本次弱点清单移除',
          on: function () { delete state.weak[id]; renderWeak(); }
        })
      ]));
    });
  }

  /* ---------------- 对话入口 ---------------- */
  function handleIntent(mode, opts) {
    var f = currentFilter();
    var merged = Object.assign({
      mode: mode || f.kind,
      subject: f.subject,
      stage: f.stage,
      keyword: f.keyword,
      topicIds: [],
      count: f.count
    }, opts || {});
    if (mode === 'lang') {
      merged.mode = 'difficulty';
      merged.langMode = true;
      state.langMode = true;
      if (dom.langMode) dom.langMode.value = 'lang';
      updatePoolHint();
      pushMsg('user', '练小语种专项：' + summarizeTargets(merged));
      generateSet(merged, '已从本库原创小语种词库中为你组好 '
        + (merged.count || 5) + ' 道词义专项题，范围：' + summarizeTargets(merged)
        + '。每题附读音提示与用法解析，做错自动记入右侧「本次弱点清单」并直链小语种词表。');
      return;
    }
    if (merged.mode === 'weak') {
      merged.subject = ''; merged.stage = ''; merged.keyword = ''; merged.topicIds = [];
      pushMsg('user', '专攻我这次做错的弱点');
    } else {
      pushMsg('user', '按「' + modeLabel(merged.mode) + '」出题，范围：' + summarizeTargets(merged));
    }
    generateSet(merged);
  }

  function handleAsk(query) {
    var text = String(query || '').trim();
    if (!text) return;
    var parsed = parseIntent(text);
    pushMsg('user', text);
    var mode = parsed.mode || 'difficulty';
    if (parsed.langCode) {
      state.langMode = true;
      if (dom.langMode) dom.langMode.value = 'lang';
      if (dom.lang && parsed.langCode !== '*') dom.lang.value = parsed.langCode;
      fillLangLessons();
      updatePoolHint();
      var langOpts = {
        mode: mode === 'weak' ? 'weak' : 'difficulty',
        langMode: true, langCode: parsed.langCode,
        lessonId: dom.langLesson ? dom.langLesson.value : '',
        keyword: '', topicIds: [], count: Number(dom.count.value) || 5
      };
      generateSet(langOpts, '识别到小语种练习，已按「' + modeLabel(mode === 'weak' ? 'weak' : 'lang')
        + '」从本库原创词库中组好 ' + langOpts.count + ' 题。范围：' + summarizeTargets(langOpts)
        + '。全部为 ai_draft 拓展内容，不属于人教版 K12 教材正典。');
      return;
    }
    if (state.langMode) {
      state.langMode = false;
      if (dom.langMode) dom.langMode.value = 'k12';
      updatePoolHint();
    }
    if (mode === 'weak' && !Object.keys(state.weak).length && /弱点|薄弱|做错|错了|总错|再练/.test(text)) {
      pushMsg('assistant', [
        '这次还没有记录到弱点。可以先按你提到的内容练一组，做错或自评「还需巩固」后，我再为你专攻。'
      ], [
        { label: '按难点综合出题', onClick: function () { handleIntent('difficulty', { keyword: parsed.topicIds.length ? '' : text, topicIds: parsed.topicIds }); } }
      ]);
      return;
    }
    var chosenSubject = dom.subject.value || parsed.subject || '';
    var keyword = parsed.topicIds.length ? '' : text;
    generateSet({
      mode: mode,
      subject: chosenSubject,
      stage: dom.stage.value || '',
      keyword: keyword,
      topicIds: parsed.topicIds,
      count: Number(dom.count.value) || 5
    }, '明白，我按「' + modeLabel(mode) + '」从本库原创内容中组了 '
      + (Number(dom.count.value) || 5) + ' 项练习。范围：' + summarizeTargets({
        subject: chosenSubject, stage: dom.stage.value, keyword: keyword, topicIds: parsed.topicIds
      }) + '。每题可逐级展开提示，先自己想再看解析。');
  }

  function fillLangLessons() {
    if (!dom.langLesson || !dom.lang) return;
    clear(dom.langLesson);
    dom.langLesson.appendChild(el('option', { value: '', text: '全部主题' }));
    state.langLessons.forEach(function (l) {
      dom.langLesson.appendChild(el('option', { value: l.id, text: l.id + ' ' + l.title }));
    });
  }

  /* ---------------- 语音输入（浏览器/系统识别能力，本站不录音、不上传、不保存） ---------------- */
  function createVoiceController(input, statusNode, button, onFinal) {
    var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    var recognition = null;
    var active = false;
    var interrupted = false;

    function setStatus(text, cls) {
      if (!statusNode) return;
      statusNode.textContent = text || '';
      statusNode.hidden = !text;
      statusNode.className = 'asst-voice-status' + (cls ? ' ' + cls : '');
    }
    function setActive(flag) {
      active = Boolean(flag);
      if (button) {
        button.classList.toggle('is-listening', active);
        button.setAttribute('aria-pressed', active ? 'true' : 'false');
        var label = button.querySelector ? button.querySelector('span') : null;
        if (label) label.textContent = active ? '停止聆听' : '语音输入';
      }
    }
    function applyTranscript(text, isFinal) {
      var clean = String(text || '').trim();
      if (!clean) return;
      if (isFinal) {
        if (input) input.value = '';
        setStatus('已识别：' + clean, 'is-active');
        if (typeof onFinal === 'function') onFinal(clean);
      } else if (input) {
        input.value = clean;
        setStatus('正在聆听，实时转写中…说完稍停即可自动提问。', 'is-active');
      }
    }
    function start() {
      if (!SR) {
        setStatus('当前浏览器不支持语音输入，可直接打字提问。', 'is-error');
        return false;
      }
      if (active) return true;
      try {
        recognition = new SR();
      } catch (e) {
        setStatus('语音识别无法启动，请直接打字提问。', 'is-error');
        return false;
      }
      recognition.lang = 'zh-CN';
      recognition.interimResults = true;
      recognition.continuous = false;
      recognition.maxAlternatives = 1;
      interrupted = false;
      recognition.onstart = function () {
        setActive(true);
        setStatus('正在聆听，请说想练的知识点或难点（音频由本机浏览器/系统识别，本站不录音、不上传、不保存）。', 'is-active');
      };
      recognition.onresult = function (event) {
        var finals = '', interim = '';
        for (var i = 0; i < event.results.length; i++) {
          var r = event.results[i];
          var t = r[0] && r[0].transcript ? r[0].transcript : '';
          if (r.isFinal) finals += t;
          else interim += t;
        }
        if (finals) applyTranscript(finals, true);
        else if (interim) applyTranscript(interim, false);
      };
      recognition.onerror = function (event) {
        var code = event && event.error ? event.error : '';
        var msg = {
          'not-allowed': '麦克风权限被拒绝，请在浏览器地址栏允许后重试，或直接打字提问。',
          'service-not-allowed': '语音识别服务未启用，请直接打字提问。',
          'no-speech': '没有听清声音，请靠近麦克风再说一次，或直接打字提问。',
          'audio-capture': '没有检测到可用麦克风，请检查设备后重试。',
          'network': '浏览器语音服务暂时不可用，请稍后重试或直接打字提问。',
          'aborted': '已停止本次语音输入。'
        }[code] || '语音识别未完成，请重试或直接打字提问。';
        setStatus(msg, 'is-error');
      };
      recognition.onend = function () {
        setActive(false);
        recognition = null;
        if (!interrupted && statusNode && statusNode.textContent.indexOf('正在聆听') === 0) {
          setStatus('语音输入已结束，可直接打字或再点一次麦克风。');
        }
      };
      try {
        recognition.start();
      } catch (e) {
        setActive(false);
        setStatus('语音识别无法启动，请直接打字提问。', 'is-error');
        return false;
      }
      return true;
    }
    function stop() {
      interrupted = true;
      if (recognition) {
        try { recognition.stop(); } catch (e) { /* 忽略停止异常 */ }
      }
      setActive(false);
      setStatus('已停止本次语音输入。');
    }
    function toggle() {
      if (active) stop();
      else start();
    }
    if (!SR) {
      if (button) button.disabled = true;
      setStatus('当前浏览器不支持语音输入，可直接打字提问。语音由浏览器/系统能力提供，本站不录音、不上传、不保存。');
    } else {
      setStatus('支持语音提问：点麦克风说「帮我练二次函数易错点」即可。音频由本机浏览器/系统识别，本站不录音、不上传、不保存；如浏览器需联网识别，遵循浏览器自身隐私设置。');
    }
    return {
      supported: Boolean(SR),
      start: start, stop: stop, toggle: toggle,
      applyTranscript: applyTranscript,
      isActive: function () { return active; }
    };
  }

  /* ---------------- 初始化 ---------------- */
  function init() {
    dom.feed = document.getElementById('asst-feed');
    dom.form = document.getElementById('asst-form');
    dom.input = document.getElementById('asst-input');
    dom.voice = document.getElementById('asst-voice');
    dom.voiceStatus = document.getElementById('asst-voice-status');
    dom.subject = document.getElementById('asst-subject');
    dom.stage = document.getElementById('asst-stage');
    dom.keyword = document.getElementById('asst-keyword');
    dom.kind = document.getElementById('asst-kind');
    dom.count = document.getElementById('asst-count');
    dom.generate = document.getElementById('asst-generate');
    dom.poolHint = document.getElementById('asst-pool-hint');
    dom.weakList = document.getElementById('asst-weak-list');
    dom.weakCount = document.getElementById('asst-weak-count');
    dom.weakActions = document.getElementById('asst-weak-actions');
    dom.weakPractice = document.getElementById('asst-weak-practice');
    dom.weakClear = document.getElementById('asst-weak-clear');
    dom.stats = document.getElementById('asst-stats');
    dom.langMode = document.getElementById('asst-lang-mode');
    dom.lang = document.getElementById('asst-lang');
    dom.langLesson = document.getElementById('asst-lang-lesson');
    dom.langGenerate = document.getElementById('asst-lang-generate');
    dom.langPanel = document.getElementById('asst-lang-panel');
    dom.k12Panel = document.getElementById('asst-k12-panel');

    ['subject', 'stage', 'keyword', 'kind', 'count'].forEach(function (key) {
      dom[key].addEventListener('change', updatePoolHint);
      if (key === 'keyword') dom[key].addEventListener('input', updatePoolHint);
    });
    if (dom.langMode) {
      dom.langMode.addEventListener('change', function () {
        state.langMode = dom.langMode.value === 'lang';
        if (dom.k12Panel) dom.k12Panel.hidden = state.langMode;
        if (dom.langPanel) dom.langPanel.hidden = !state.langMode;
        updatePoolHint();
      });
    }
    if (dom.lang) dom.lang.addEventListener('change', function () {
      fillLangLessons();
      updatePoolHint();
    });
    if (dom.langLesson) dom.langLesson.addEventListener('change', updatePoolHint);
    if (dom.langGenerate) dom.langGenerate.addEventListener('click', function () { handleIntent('lang'); });
    dom.generate.addEventListener('click', function () {
      if (state.langMode) handleIntent('lang');
      else handleIntent(currentFilter().kind);
    });
    dom.form.addEventListener('submit', function (event) {
      event.preventDefault();
      var val = dom.input.value.trim();
      if (!val) return;
      dom.input.value = '';
      handleAsk(val);
    });
    if (dom.voice) {
      state.voice = createVoiceController(dom.input, dom.voiceStatus, dom.voice, function (text) {
        if (text) handleAsk(text);
      });
      if (window.CnmAssistantDebug) window.CnmAssistantDebug.voice = state.voice;
      dom.voice.addEventListener('click', function () { state.voice.toggle(); });
    }
    document.querySelectorAll('[data-ask]').forEach(function (btn) {
      btn.addEventListener('click', function () { handleAsk(btn.getAttribute('data-ask')); });
    });
    document.querySelectorAll('.asst-intent[data-intent]').forEach(function (btn) {
      btn.addEventListener('click', function () { handleIntent(btn.getAttribute('data-intent')); });
    });
    dom.weakPractice.addEventListener('click', function () { handleIntent('weak'); });
    dom.weakClear.addEventListener('click', function () {
      state.weak = Object.create(null);
      renderWeak();
      pushMsg('assistant', '已清空本次弱点清单。');
    });

    fetch(DATA_URL).then(function (res) {
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return res.json();
    }).then(function (data) {
      buildIndex(data);
      fillSelects();
      renderWeak();
      var params = new URLSearchParams(location.search);
      if (subjects.known(params.get('subject'))) dom.subject.value = params.get('subject');
      var introMode = params.get('mode');
      var introTopic = params.get('topic');
      fillLangLessons();
      var fromLang = introMode === 'lang' || params.get('lang');
      if (fromLang) {
        state.langMode = true;
        if (dom.langMode) dom.langMode.value = 'lang';
        if (dom.k12Panel) dom.k12Panel.hidden = true;
        if (dom.langPanel) dom.langPanel.hidden = false;
        if (dom.lang && state.langIndex.some(function (l) {
          return l.code === params.get('lang');
        })) dom.lang.value = params.get('lang');
        if (dom.langLesson && state.langLessons.some(function (l) {
          return l.id === params.get('lesson');
        })) dom.langLesson.value = params.get('lesson');
      }
      updatePoolHint();
      pushMsg('assistant', fromLang ? [
        '你好，已进入小语种专项模式。我从本库原创小语种词库中为你提供双向词义练习，覆盖 12 个语种、10 个生活主题，全部为 ai_draft 拓展内容，独立于人教版 K12 教材正典。',
        '可以切换语种与主题，或直接说「练日语问候」「韩语易混辨析」「法语数字」；每题附读音提示与用法解析，答错自动进入右侧弱点清单并直链小语种词表。'
      ] : [
        '你好，我是本库的离线难点攻坚助手。我不联网、不调用大模型，而是直接按本库原创讲解与题库帮你「按难点出题、阶梯突破、专攻弱点、专项练习」。',
        '你可以直接说想练什么（如「二次函数易错点」「细胞膜流动性」「练日语问候」），也可以用左侧专项设置精确筛选。每题最多三级提示，做错自动记入本次弱点清单；刷新页面即清空，不收集任何作答数据。'
      ], fromLang ? [
        { label: '小语种专项出题', onClick: function () { handleIntent('lang'); } },
        { label: '打开小语种学习', onClick: function () { location.href = 'languages.html'; } },
        { label: '回到 K12 学科', onClick: function () {
          state.langMode = false;
          if (dom.langMode) dom.langMode.value = 'k12';
          if (dom.k12Panel) dom.k12Panel.hidden = false;
          if (dom.langPanel) dom.langPanel.hidden = true;
          updatePoolHint();
          handleIntent('difficulty');
        } }
      ] : [
        { label: '按难点出题', onClick: function () { handleIntent('difficulty'); } },
        { label: '专攻弱点', onClick: function () { handleIntent('weak'); } },
        { label: '小语种专项', onClick: function () { handleIntent('lang'); } }
      ]);
      if (fromLang) {
        generateSet({
          mode: 'difficulty', langMode: true, topicIds: [],
          langCode: dom.lang ? dom.lang.value : '',
          lessonId: dom.langLesson ? dom.langLesson.value : '',
          keyword: '', count: 5
        });
      } else if (introTopic && state.topics[introTopic]) {
        generateSet({
          mode: introMode || 'difficulty', topicIds: [introTopic],
          subject: '', stage: '', keyword: '', count: 5
        });
      } else if (introMode && ['difficulty', 'pitfall', 'breakthrough', 'variant', 'prereq'].indexOf(introMode) >= 0) {
        generateSet({ mode: introMode, subject: dom.subject.value, stage: '', keyword: '', topicIds: [], count: 5 });
      }
    }).catch(function (err) {
      state.loadError = String(err && err.message || err);
      dom.poolHint.textContent = '数据加载失败，请刷新重试';
      pushMsg('assistant', '助手数据加载失败（' + state.loadError + '）。请刷新页面重试。');
    });
  }

  window.CnmAssistantDebug = {
    state: state,
    parseIntent: parseIntent,
    detectLang: detectLang,
    poolFor: poolFor,
    composeSet: composeSet,
    handleAsk: handleAsk,
    handleIntent: handleIntent,
    generateSet: generateSet,
    renderWeak: renderWeak,
    createVoiceController: createVoiceController
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
