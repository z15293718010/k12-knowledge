/* 独立题库：多维筛选、顺序 / 随机浏览、内存态即时核对、原题/变式抽版、内存态薄弱点定位。
   作答状态（state.answers）、抽版状态（state.versionTicks / state.batch / state.seed）、
   薄弱点（state.weak）全部只保存在本页内存，不写 localStorage / sessionStorage / Cookie，
   不计时、不记分、不排名、不积分，不上传作答数据，也不抓取全网题目或推送外部内容。 */
(function () {
  'use strict';

  var DATA_URL = 'data/bank.json';
  var PAGE_SIZE = 10;
  var LETTERS = ['A', 'B', 'C', 'D'];
  var BASE_SEED = 20261222;
  var subjects = window.CnmSubjects || { catalog: {}, keys: [], known: function () { return false; } };

  var state = {
    items: [],
    filtered: [],
    stage: '',
    subject: '',
    grade: '',
    chapter: '',
    query: '',
    mode: 'order',
    seed: BASE_SEED,
    batch: 0,
    versionTicks: Object.create(null),
    weak: Object.create(null),
    onlyWeak: false,
    preferVariant: false,
    visible: PAGE_SIZE,
    answers: Object.create(null),
    loadError: '',
    notice: ''
  };

  var dom = {};

  /* ---------------- 工具：所有动态文本用 textContent 写入 ---------------- */
  function norm(value) {
    return String(value == null ? '' : value).trim().toLowerCase().replace(/[\s_\-/·—]+/g, '');
  }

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

  function byText(a, b) { return String(a).localeCompare(String(b), 'zh-CN'); }

  function subjectName(key) {
    var id = String(key || '').trim();
    return subjects.catalog[id] ? subjects.catalog[id].name : (id || '学科未标注');
  }

  function gradeLabel(grade) {
    var n = Number(grade);
    if (!Number.isInteger(n)) return String(grade || '');
    if (typeof subjects.gradeLabel === 'function') {
      try { return subjects.gradeLabel(state.subject, n); } catch (e) { /* 回退 */ }
    }
    return n + ' 年级';
  }

  // 如实取 reviewStatus，不虚标「已校对」。
  function statusInfo(raw) {
    var s = norm(raw);
    if (s === 'proofread' || s === 'teacherreviewed' || s === 'approved' ||
        s === 'reviewed' || s === '已校对') {
      return { text: '已校对', cls: 'bank-badge--approved' };
    }
    if (s === 'aidraft' || s === 'draft' || s === '待校对') {
      return { text: '待校对', cls: 'bank-badge--pending' };
    }
    return { text: '校对状态未标注', cls: 'bank-badge--pending' };
  }

  function makeBadge(text, cls) {
    return el('span', { class: 'bank-badge ' + (cls || ''), text: text });
  }

  function safeSubject(value) {
    var s = String(value || '').trim();
    return subjects.known(s) ? s : '';
  }

  function safeTopic(value) {
    var s = String(value || '').trim();
    return /^[A-Za-z0-9_-]+$/.test(s) ? s : '';
  }

  function exploreHref(subject, topicId) {
    var sub = safeSubject(subject);
    return 'explore/index.html' + (sub ? '?subject=' + encodeURIComponent(sub) : '') +
      '#' + encodeURIComponent(topicId);
  }

  function validItem(item) {
    return item && typeof item === 'object' && typeof item.id === 'string' && item.id &&
      typeof item.stem === 'string' && Array.isArray(item.options) && item.options.length === 4 &&
      Number.isInteger(item.answer) && item.answer >= 0 && item.answer <= 3;
  }

  /* 确定性 Fisher–Yates 打乱（仅内存态，不写存储） */
  function seededRandom(seed) {
    var s = seed >>> 0;
    return function () {
      s = (s + 0x6D2B79F5) >>> 0;
      var t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function shuffle(list, seed) {
    var arr = list.slice();
    var rand = seededRandom(seed);
    for (var i = arr.length - 1; i > 0; i--) {
      var j = Math.floor(rand() * (i + 1));
      var tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
    return arr;
  }

  /* ---------------- 变式抽版：仅内存种子，刷新即重置 ---------------- */
  function hashText(text) {
    var h = 2166136261 >>> 0;
    var str = String(text || '');
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h >>> 0;
  }

  function validVariant(v) {
    return v && typeof v === 'object' &&
      typeof v.stem === 'string' &&
      Array.isArray(v.options) && v.options.length === 4 &&
      Number.isInteger(v.answer) && v.answer >= 0 && v.answer <= 3;
  }

  function variantsOf(item) {
    return Array.isArray(item.variants) ? item.variants.filter(validVariant) : [];
  }

  // 每题按「内存种子 + 批次 + 题目 id」稳定抽版；逐题「换一版」用递增 tick 位移。
  // count=1 时只能是原题；「只练这些点」时从变式中抽（优先变式）。
  function selectedVersion(item) {
    var variants = variantsOf(item);
    var count = variants.length + 1;
    var index = 0;
    if (count > 1) {
      var seed = (state.seed + state.batch * 7919 + hashText(item.id)) >>> 0;
      var rand = seededRandom(seed);
      index = state.preferVariant
        ? 1 + Math.floor(rand() * (count - 1))
        : Math.floor(rand() * count);
      index = (index + (state.versionTicks[item.id] || 0)) % count;
    }
    var v = index === 0 ? item : variants[index - 1];
    return {
      index: index,
      count: count,
      isVariant: index > 0,
      stem: v.stem || '',
      options: v.options,
      answer: v.answer,
      hint: v.hint || '',
      analysis: Array.isArray(v.analysis) ? v.analysis : []
    };
  }

  function weakKeyList() {
    return Object.keys(state.weak).filter(function (key) { return Boolean(safeTopic(key)); });
  }

  /* ---------------- 数据加载 ---------------- */
  function load() {
    fetch(DATA_URL, { cache: 'no-store' })
      .then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.json();
      })
      .then(function (data) {
        if (!data || !Array.isArray(data.items)) throw new Error('数据结构不符合约定');
        state.items = data.items.filter(validItem);
      })
      .catch(function () {
        state.items = [];
        state.loadError = '题库数据暂不可用（data/bank.json 缺失或格式有误）。';
      })
      .then(function () {
        readUrlParams();
        syncDependentFilters();
        syncControls();
        applyFilters();
      });
  }

  function readUrlParams() {
    var params;
    try { params = new URLSearchParams(location.search); } catch (e) { return; }
    var sub = params.get('subject') || '';
    if (subjects.known(sub)) state.subject = sub;
    var seedText = params.get('seed') || '';
    if (/^\d+$/.test(seedText)) state.seed = Number(seedText) >>> 0;

    var section = params.get('section') || '';
    if (!section) return;
    var matches = state.items.filter(function (item) { return item.chapter === section; });
    if (matches.length) {
      state.chapter = section;
      if (state.stage && !matches.some(function (item) { return item.stage === state.stage; })) state.stage = '';
      if (state.subject && !matches.some(function (item) { return item.subject === state.subject; })) state.subject = '';
    } else {
      state.notice = '未找到链接指定的章节「' + section + '」，已显示可选题目。';
    }
  }

  /* ---------------- 级联下拉 ---------------- */
  function subset(base) {
    return state.items.filter(function (item) {
      if (base.stage !== false && state.stage && item.stage !== state.stage) return false;
      if (base.subject !== false && state.subject && item.subject !== state.subject) return false;
      if (base.grade !== false && state.grade && String(item.grade) !== state.grade) return false;
      if (base.chapter !== false && state.chapter && item.chapter !== state.chapter) return false;
      return true;
    });
  }

  function populate(select, values, allLabel, current) {
    clear(select);
    select.append(el('option', { value: '', text: allLabel }));
    var found = false;
    values.forEach(function (pair) {
      if (pair.value === current) found = true;
      select.append(el('option', { value: pair.value, text: pair.label }));
    });
    select.value = found ? current : '';
    return found ? current : '';
  }

  function syncDependentFilters() {
    var subjectKeys = Array.from(new Set(subset({ subject: false, grade: false, chapter: false })
      .map(function (item) { return item.subject; }))).filter(subjects.known).sort(byText);
    state.subject = populate(dom.subject, subjectKeys.map(function (key) {
      return { value: key, label: subjectName(key) };
    }), '全部学科', state.subject);

    var grades = Array.from(new Set(subset({ grade: false, chapter: false })
      .map(function (item) { return String(item.grade); })))
      .sort(function (a, b) { return Number(a) - Number(b); });
    state.grade = populate(dom.grade, grades.map(function (g) {
      return { value: g, label: gradeLabel(g) };
    }), '全部年级', state.grade);

    var chapters = Array.from(new Set(subset({ chapter: false })
      .map(function (item) { return item.chapter; }))).sort(byText);
    state.chapter = populate(dom.chapter, chapters.map(function (ch) {
      return { value: ch, label: ch };
    }), '全部章节', state.chapter);
  }

  function syncControls() {
    dom.stage.querySelectorAll('.bank-seg').forEach(function (btn) {
      var on = btn.dataset.stage === state.stage;
      btn.classList.toggle('on', on);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    dom.mode.querySelectorAll('.bank-seg').forEach(function (btn) {
      var on = btn.dataset.mode === state.mode;
      btn.classList.toggle('on', on);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    dom.subject.value = state.subject;
    dom.grade.value = state.grade;
    dom.chapter.value = state.chapter;
    dom.search.value = state.query;
  }

  /* ---------------- 筛选 ---------------- */
  function applyFilters() {
    var q = norm(state.query);
    var weakIds = state.onlyWeak ? weakKeyList() : null;
    var list = state.items.filter(function (item) {
      if (weakIds && weakIds.indexOf(safeTopic(item.topicId)) < 0) return false;
      if (state.stage && item.stage !== state.stage) return false;
      if (state.subject && item.subject !== state.subject) return false;
      if (state.grade && String(item.grade) !== state.grade) return false;
      if (state.chapter && item.chapter !== state.chapter) return false;
      if (q) {
        var hay = norm([item.stem, item.topicName, item.chapter].join(' '));
        if (hay.indexOf(q) < 0) return false;
      }
      return true;
    });
    state.filtered = state.mode === 'random'
      ? shuffle(list, (state.seed + state.batch * 7919) >>> 0)
      : list;
    state.visible = PAGE_SIZE;
    render();
  }

  function render() {
    clear(dom.list);
    var count = Math.min(state.visible, state.filtered.length);
    for (var i = 0; i < count; i++) {
      dom.list.append(renderCard(state.filtered[i], i));
    }
    var empty = Boolean(state.loadError) || state.filtered.length === 0;
    dom.empty.hidden = !empty;
    dom.list.hidden = empty;
    if (empty) renderEmpty();
    renderSummary();
    renderMore();
    renderWeak();
  }

  function renderSummary() {
    clear(dom.summary);
    if (state.loadError) {
      dom.summary.textContent = '题库数据暂不可用。';
      return;
    }
    var chapterCount = new Set(state.filtered.map(function (item) { return item.chapter; })).size;
    var shown = Math.min(state.visible, state.filtered.length);
    dom.summary.append(
      el('span', { text: '当前筛选下 ' }),
      el('span', { class: 'bank-summary-num', text: String(state.filtered.length) }),
      el('span', { text: ' 道题 · ' }),
      el('span', { class: 'bank-summary-num', text: String(chapterCount) }),
      el('span', { text: ' 个章节 · 显示 ' }),
      el('span', { class: 'bank-summary-num', text: shown + ' / 共 ' + state.filtered.length }),
      el('span', { text: ' 题' })
    );
    if (state.notice) {
      dom.summary.append(el('span', { class: 'bank-summary-note', text: state.notice }));
    }
    if (state.onlyWeak) {
      dom.summary.append(
        el('span', { class: 'bank-summary-note', text: '当前仅显示待巩固知识点题目（优先变式版本）。' }),
        el('button', { type: 'button', class: 'bank-summary-exit', text: '显示全部题目', on: exitWeakOnly })
      );
    }
  }

  function renderEmpty() {
    clear(dom.empty);
    var title, message;
    if (state.loadError) {
      title = '题库暂未开放';
      message = state.loadError + ' 也可先按章节做课堂巩固，或逐条浏览知识点讲解。';
    } else if (!state.items.length) {
      title = '题库正在整理中';
      message = '当前公开题库暂无已校对题目。可先按章节巩固课堂知识，或浏览知识点讲解。';
    } else if (state.onlyWeak) {
      title = '待巩固知识点下暂无可练题目';
      message = '可先清除本次记录，再继续按章节浏览题库。';
    } else {
      title = '没有符合筛选条件的题目';
      message = '请调整学段、学科、年级、章节或搜索关键词后再试。';
    }
    dom.empty.append(
      el('h2', { text: title }),
      el('p', { text: message }),
      el('div', { class: 'bank-empty-links' }, [
        el('a', { href: 'quiz.html', text: '前往章节自测 →' }),
        el('a', { href: 'explore/index.html', text: '浏览知识点讲解 →' })
      ])
    );
  }

  function renderMore() {
    var hasMore = !state.loadError && state.filtered.length > state.visible;
    dom.moreWrap.hidden = !hasMore;
  }

  /* ---------------- 题目卡片 ---------------- */
  function renderCard(item, index) {
    var card = el('article', { class: 'bank-card' });
    var status = statusInfo(item.reviewStatus);
    var version = selectedVersion(item);
    var badges = [];
    badges.push(makeBadge(version.isVariant ? '变式' : '原题',
      version.isVariant ? 'bank-badge--variant' : 'bank-badge--original'));
    if (item.aiGenerated !== false) badges.push(makeBadge('AI 辅助生成', 'bank-badge--ai'));
    badges.push(makeBadge(status.text, status.cls));

    card.append(el('div', { class: 'bank-card-head' }, [
      el('span', { class: 'bank-card-num', text: '第 ' + (index + 1) + ' 题' }),
      el('div', { class: 'bank-badges' }, badges)
    ]));

    // 题卡头部的学段 / 学科 / 章节 / 知识点名 / 路径标签始终取题本身，不随版本变化。
    var path = el('div', { class: 'bank-path', 'aria-label': '题目归属路径' });
    [item.stage || '学段未标注', subjectName(item.subject), item.chapter || '章节未标注',
      item.topicName || '知识点未标注'].forEach(function (part, i) {
      if (i) path.append(el('span', { class: 'bank-path-sep', 'aria-hidden': 'true', text: '›' }));
      path.append(el('span', { class: 'bank-path-part', text: part }));
    });
    if (item.grade) path.append(el('span', { class: 'bank-grade', text: gradeLabel(item.grade) }));
    card.append(path);
    card.append(el('h3', { class: 'bank-stem', text: version.stem }));

    var chosen = state.answers[item.id];
    var answered = Number.isInteger(chosen) && chosen >= 0 && chosen <= 3;
    var options = el('div', { class: 'bank-options', role: 'group', 'aria-label': '选项' });

    version.options.forEach(function (text, i) {
      var cls = 'bank-option';
      var tag = null;
      if (answered) {
        if (i === version.answer) {
          cls += ' is-correct';
          tag = el('span', { class: 'bank-option-tag', text: '正确答案' });
        } else if (i === chosen) {
          cls += ' is-wrong';
          tag = el('span', { class: 'bank-option-tag', text: '你选择了' });
        }
      }
      var attrs = {
        type: 'button',
        class: cls,
        disabled: answered,
        on: function () {
          state.answers[item.id] = i;
          if (i !== version.answer) addWeak(item);
          var fresh = renderCard(item, index);
          card.replaceWith(fresh);
          var fb = fresh.querySelector('.bank-feedback');
          if (fb) fb.focus();
        }
      };
      if (answered && i === version.answer) attrs['aria-label'] = LETTERS[i] + '，正确答案：' + text;
      else if (answered && i === chosen) attrs['aria-label'] = LETTERS[i] + '，你选择了：' + text;
      options.append(el('button', attrs, [
        el('span', { class: 'bank-option-key', text: LETTERS[i] }),
        el('span', { class: 'bank-option-text', text: String(text) }),
        tag
      ]));
    });
    card.append(options);

    if (answered) {
      var correct = chosen === version.answer;
      card.append(el('div', {
        class: 'bank-feedback ' + (correct ? 'is-correct' : 'is-retry'),
        tabindex: '-1',
        'role': 'status',
        'aria-live': 'polite'
      }, [
        correct ? '回答正确' : '再想想',
        el('span', {
          class: 'bank-feedback-note',
          text: correct
            ? '你选择了 ' + LETTERS[chosen] + '，与参考答案一致。'
            : '你选择了 ' + LETTERS[chosen] + '，参考答案是 ' + LETTERS[version.answer] + '。'
        })
      ]));

      if (version.hint) {
        card.append(el('div', { class: 'bank-hint' }, [
          el('h4', { class: 'bank-hint-title', text: '思路点拨' }),
          el('p', { text: String(version.hint) })
        ]));
      }

      if (version.analysis.length) {
        var list = el('ol', { class: 'bank-analysis-list' });
        version.analysis.forEach(function (step) { list.append(el('li', { text: String(step) })); });
        card.append(el('div', { class: 'bank-analysis' }, [
          el('h4', { class: 'bank-analysis-title', text: '分步解析' }),
          list
        ]));
      }
    }

    var actions = el('div', { class: 'bank-actions' });
    actions.append(el('button', {
      type: 'button',
      class: 'bank-swap',
      text: version.count > 1 ? '换一版' : '暂无变式',
      disabled: version.count <= 1,
      'aria-label': version.count > 1
        ? '换一版（当前为' + (version.isVariant ? '变式' : '原题') + '）' : '本题暂无变式',
      on: function () {
        state.versionTicks[item.id] = (state.versionTicks[item.id] || 0) + 1;
        delete state.answers[item.id];
        var fresh = renderCard(item, index);
        card.replaceWith(fresh);
        var swap = fresh.querySelector('.bank-swap');
        if (swap && !swap.disabled) swap.focus();
      }
    }));
    if (answered) {
      var topicId = safeTopic(item.topicId);
      if (topicId) {
        actions.append(el('a', {
          class: 'bank-link',
          href: exploreHref(item.subject, topicId),
          text: '查看对应讲解 →'
        }));
      }
      actions.append(el('button', {
        type: 'button',
        class: 'bank-redo',
        text: '重做本题',
        on: function () {
          delete state.answers[item.id];
          var fresh = renderCard(item, index);
          card.replaceWith(fresh);
          var first = fresh.querySelector('.bank-option');
          if (first) first.focus();
        }
      }));
    }
    card.append(actions);
    return card;
  }

  /* ---------------- 待巩固知识点：仅内存态，不写存储、不上传、不画像 ---------------- */
  function addWeak(item) {
    var topicId = safeTopic(item.topicId);
    if (!topicId) return;
    var rec = state.weak[topicId];
    if (!rec) {
      rec = state.weak[topicId] = {
        topicId: topicId,
        topicName: item.topicName || '知识点未标注',
        chapter: item.chapter || '章节未标注',
        subject: safeSubject(item.subject),
        count: 0
      };
    }
    rec.count += 1;
    renderWeak();
  }

  function renderWeak() {
    if (!dom.weakList) return;
    clear(dom.weakList);
    var entries = weakKeyList().map(function (key) { return state.weak[key]; })
      .sort(function (a, b) { return b.count - a.count || byText(a.topicName, b.topicName); });
    dom.weakClear.hidden = entries.length === 0;
    if (!entries.length) {
      dom.weakList.append(el('p', {
        class: 'bank-weak-empty',
        text: '答错后，这里会列出对应的知识点，方便回看讲解'
      }));
      return;
    }
    entries.forEach(function (rec) {
      var row = el('div', { class: 'bank-weak-row' });
      row.append(el('div', { class: 'bank-weak-info' }, [
        el('div', { class: 'bank-weak-name', text: rec.topicName }),
        el('div', { class: 'bank-weak-meta', text: rec.chapter + ' · 错题 ' + rec.count + ' 次' })
      ]));
      var acts = el('div', { class: 'bank-weak-actions' });
      acts.append(el('a', {
        class: 'bank-weak-link',
        href: exploreHref(rec.subject, rec.topicId),
        text: '查看讲解 →'
      }));
      acts.append(el('button', {
        type: 'button',
        class: 'bank-weak-practice',
        text: '只练这些点',
        on: practiceWeak
      }));
      row.append(acts);
      dom.weakList.append(row);
    });
  }

  function practiceWeak() {
    if (!weakKeyList().length) return;
    state.onlyWeak = true;
    state.preferVariant = true;
    state.stage = '';
    state.subject = '';
    state.grade = '';
    state.chapter = '';
    state.query = '';
    state.notice = '';
    state.batch += 1;
    syncDependentFilters();
    syncControls();
    applyFilters();
    if (dom.list && dom.list.scrollIntoView) {
      dom.list.scrollIntoView({ behavior: 'auto', block: 'start' });
    }
  }

  function exitWeakOnly() {
    state.onlyWeak = false;
    state.preferVariant = false;
    state.notice = '';
    syncControls();
    applyFilters();
  }

  function clearWeak() {
    state.weak = Object.create(null);
    state.onlyWeak = false;
    state.preferVariant = false;
    state.notice = '';
    syncControls();
    applyFilters();
  }

  /* ---------------- 事件与启动 ---------------- */
  function changeFilter() {
    state.notice = '';
    syncDependentFilters();
    syncControls();
    applyFilters();
  }

  function reshuffle() {
    state.batch += 1;
    if (state.mode !== 'random') {
      state.mode = 'random';
      syncControls();
    }
    state.notice = '';
    applyFilters();
    var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    dom.list.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
  }

  function init() {
    dom.toggle = document.getElementById('bank-filters-toggle');
    dom.filters = document.getElementById('bank-filters');
    dom.stage = document.getElementById('bank-stage');
    dom.mode = document.getElementById('bank-mode');
    dom.shuffle = document.getElementById('bank-shuffle');
    dom.subject = document.getElementById('bank-subject');
    dom.grade = document.getElementById('bank-grade');
    dom.chapter = document.getElementById('bank-chapter');
    dom.search = document.getElementById('bank-search');
    dom.summary = document.getElementById('bank-summary');
    dom.list = document.getElementById('bank-list');
    dom.empty = document.getElementById('bank-empty');
    dom.moreWrap = document.getElementById('bank-more-wrap');
    dom.more = document.getElementById('bank-more');
    dom.weak = document.getElementById('bank-weak');
    dom.weakToggle = document.getElementById('bank-weak-toggle');
    dom.weakBody = document.getElementById('bank-weak-body');
    dom.weakList = document.getElementById('bank-weak-list');
    dom.weakClear = document.getElementById('bank-weak-clear');
    if (!dom.list || !dom.empty || !dom.summary) return;

    dom.toggle.addEventListener('click', function () {
      var open = !dom.filters.classList.contains('open');
      dom.filters.classList.toggle('open', open);
      dom.toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      dom.toggle.textContent = open ? '收起筛选条件' : '展开筛选条件';
    });

    if (dom.weakToggle && dom.weakBody) {
      dom.weakToggle.addEventListener('click', function () {
        var willOpen = dom.weakBody.classList.contains('collapsed');
        dom.weakBody.classList.toggle('collapsed', !willOpen);
        dom.weakToggle.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
        dom.weakToggle.textContent = willOpen ? '收起' : '展开';
      });
    }
    if (dom.weakClear) dom.weakClear.addEventListener('click', clearWeak);

    dom.stage.addEventListener('click', function (event) {
      var btn = event.target.closest('.bank-seg');
      if (!btn) return;
      state.stage = btn.dataset.stage || '';
      changeFilter();
    });

    dom.mode.addEventListener('click', function (event) {
      var btn = event.target.closest('.bank-seg');
      if (!btn) return;
      state.mode = btn.dataset.mode === 'random' ? 'random' : 'order';
      syncControls();
      applyFilters();
    });

    dom.shuffle.addEventListener('click', reshuffle);
    dom.subject.addEventListener('change', function () { state.subject = dom.subject.value; changeFilter(); });
    dom.grade.addEventListener('change', function () { state.grade = dom.grade.value; changeFilter(); });
    dom.chapter.addEventListener('change', function () { state.chapter = dom.chapter.value; changeFilter(); });

    var searchTimer = null;
    dom.search.addEventListener('input', function () {
      state.query = dom.search.value;
      state.notice = '';
      clearTimeout(searchTimer);
      searchTimer = setTimeout(applyFilters, 120);
    });

    dom.more.addEventListener('click', function () {
      var start = state.visible;
      state.visible = Math.min(state.filtered.length, state.visible + PAGE_SIZE);
      for (var i = start; i < state.visible; i++) {
        dom.list.append(renderCard(state.filtered[i], i));
      }
      renderSummary();
      renderMore();
    });

    renderWeak();
    load();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
