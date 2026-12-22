/* AI 辅助合集：纯静态检索与逐条查阅，不写本地存储，不外联接口。 */
(function () {
  'use strict';

  var PAGE_SIZE = 20;
  var state = { data: null, group: '', subject: '', stage: '', q: '', page: 1, open: {} };
  var dom = {
    stats: document.getElementById('aicol-stats'),
    groups: document.getElementById('aicol-groups'),
    subject: document.getElementById('aicol-subject'),
    stage: document.getElementById('aicol-stage'),
    q: document.getElementById('aicol-q'),
    result: document.getElementById('aicol-result'),
    list: document.getElementById('aicol-list'),
    pager: document.getElementById('aicol-pager')
  };
  if (!dom.list) return;

  var SUBJECT_NAMES = window.CnmSubjects ? window.CnmSubjects.catalog : {};
  function subjectName(key) { return SUBJECT_NAMES[key] ? SUBJECT_NAMES[key].name : key; }
  function groupName(key) {
    var meta = state.data && state.data.groupMeta.filter(function (g) { return g.key === key; })[0];
    return meta ? meta.label : key;
  }
  function text(value) { return value == null ? '' : String(value); }
  function el(tag, attrs, children) {
    var node = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      if (k === 'class') node.className = attrs[k];
      else if (k === 'text') node.textContent = attrs[k];
      else if (k === 'href') node.setAttribute('href', attrs[k]);
      else if (k === 'type') node.type = attrs[k];
      else if (k === 'aria-pressed') node.setAttribute('aria-pressed', attrs[k]);
      else if (k === 'aria-current') node.setAttribute('aria-current', attrs[k]);
      else if (k === 'placeholder') node.setAttribute('placeholder', attrs[k]);
      else if (k === 'autocomplete') node.setAttribute('autocomplete', attrs[k]);
      else if (k === 'id') node.id = attrs[k];
    });
    (children || []).forEach(function (c) { if (c) node.append(c); });
    return node;
  }

  function allItems() {
    if (!state.data) return [];
    var out = [];
    Object.keys(state.data.groups).forEach(function (key) {
      state.data.groups[key].forEach(function (it) { out.push(it); });
    });
    return out;
  }

  function filtered() {
    var q = state.q.trim().toLowerCase();
    return allItems().filter(function (it) {
      if (state.group && it.group !== state.group) return false;
      if (state.subject && it.subject !== state.subject) return false;
      if (state.stage && it.stage !== state.stage) return false;
      if (q) {
        var hay = [it.title, it.chapter, it.summary, it.topicId,
          text(it.content && it.content.stem), text(it.content && it.content.description),
          text(it.content && it.content.summary)].join(' ').toLowerCase();
        if (hay.indexOf(q) < 0) return false;
      }
      return true;
    });
  }

  function renderStats() {
    dom.stats.replaceChildren();
    var meta = state.data.groupMeta || [];
    meta.forEach(function (g) {
      dom.stats.append(el('div', { class: 'aicol-stat' }, [
        el('strong', { text: String(g.count) }),
        el('span', { text: g.label })
      ]));
    });
  }

  function renderGroups() {
    dom.groups.replaceChildren();
    var meta = state.data.groupMeta || [];
    var buttons = [{ key: '', label: '全部内容', count: state.data.total }].concat(meta);
    buttons.forEach(function (g) {
      var btn = el('button', {
        type: 'button', class: 'aicol-group-btn',
        'aria-pressed': state.group === g.key ? 'true' : 'false',
        text: g.label + '（' + g.count + '）'
      });
      btn.addEventListener('click', function () {
        state.group = g.key; state.page = 1; state.open = {}; render();
      });
      dom.groups.append(btn);
    });
  }

  function renderSubjects() {
    var seen = {};
    allItems().forEach(function (it) { if (it.subject) seen[it.subject] = 1; });
    Object.keys(seen).sort().forEach(function (key) {
      dom.subject.append(el('option', { value: key, text: subjectName(key) }));
    });
  }

  function kvBlock(title, value) {
    var box = el('div', { class: 'aicol-kv-item' }, [el('h3', { text: title })]);
    if (Array.isArray(value)) {
      if (!value.length) return null;
      if (value.every(function (v) { return typeof v === 'string' || typeof v === 'number'; })) {
        box.append(el('ul', {}, value.map(function (v) { return el('li', { text: text(v) }); })));
      } else {
        value.forEach(function (v, i) {
          box.append(el('pre', { class: 'aicol-pre', text: '[' + (i + 1) + '] ' + JSON.stringify(v, null, 2) }));
        });
      }
    } else if (value && typeof value === 'object') {
      box.append(el('pre', { class: 'aicol-pre', text: JSON.stringify(value, null, 2) }));
    } else {
      box.append(el('p', { text: text(value) }));
    }
    return box;
  }

  function renderContent(item) {
    var c = item.content || {};
    var box = el('div', { class: 'aicol-detail' });
    box.append(el('p', { class: 'aicol-detail-note',
      text: 'AI 辅助内容（' + item.reviewStatus + '）· 非教材原文，仅供学习参考，' + (item.reviewStatus === 'ai_draft' ? '未经人工校对。' : '已逐条核验并签署校对人：' + (item.reviewer || '')) }));
    var grid = el('div', { class: 'aicol-kv' });
    var LABELS = {
      description: '辅助描述', masteryCriteria: '掌握标准（AI 辅助）', diagnosticQuestion: '诊断小问',
      rootReason: '前置原因', standardsNotes: '课标备注', stem: '题干', options: '选项',
      answer: '答案', analysis: '解析', variants: '变式', definition: '定义',
      mindmap: '思维导图', explanation: '讲解', examples: '难点举例', examplesAnalysis: '例题解析',
      pitfalls: '易错辨析卡', misconceptions: '易错点', summary: '小结', curriculumBasis: '课标依据',
      eraKey: '时期编码', era: '时期', dynasty: '朝代', region: '区域', layer: '图层',
      dim: '人文维度', placeName: '地点', summaryText: '导读', geoFeature: '地貌与季风',
      startYear: '起始年', endYear: '结束年', capital: '都城', figures: '相关人物',
      facts: '专题事实', edgeCount: '前置依赖边数', source: '数据文件',
      chapter: '章节', sectionTitle: '自测章节', lat: '纬度', lng: '经度', year: '年份',
      type: '类型', variantCount: '变式数'
    };
    Object.keys(c).forEach(function (key) {
      if (c[key] === '' || c[key] == null || (Array.isArray(c[key]) && !c[key].length)) return;
      var block = kvBlock(LABELS[key] || key, c[key]);
      if (block) grid.append(block);
    });
    box.append(grid);
    return box;
  }

  function renderCard(item) {
    var card = el('article', { class: 'aicol-card' });
    var top = el('div', { class: 'aicol-card-top' }, [
      el('span', { class: 'aicol-tag', text: groupName(item.group) }),
      el('span', { class: 'aicol-badge', text: 'AI 辅助 · ' + item.reviewStatus }),
      el('span', { class: 'aicol-badge aicol-badge-canon', text: '人教版正典目录' })
    ]);
    card.append(top);
    card.append(el('h2', { text: item.title }));
    var meta = [subjectName(item.subject), item.stage, item.chapter, item.topicId].filter(Boolean).join(' · ');
    card.append(el('p', { class: 'aicol-meta', text: meta }));
    card.append(el('p', { class: 'aicol-summary', text: item.summary }));

    var actions = el('div', { class: 'aicol-actions' });
    var toggle = el('button', { type: 'button', class: 'aicol-btn',
      text: state.open[item.id] ? '收起 AI 辅助内容' : '展开 AI 辅助内容' });
    toggle.addEventListener('click', function () {
      state.open[item.id] = !state.open[item.id];
      render();
    });
    actions.append(toggle);
    if (item.topicId) {
      actions.append(el('a', { class: 'aicol-btn',
        href: 'explore/#' + encodeURIComponent(item.topicId),
        text: '查看教材目录与讲解 →' }));
    }
    actions.append(el('a', { class: 'aicol-btn', href: 'data/pep-catalog.json', text: '教材正典数据' }));
    card.append(actions);
    if (state.open[item.id]) card.append(renderContent(item));
    return card;
  }

  function renderPager(total) {
    dom.pager.replaceChildren();
    var pages = Math.ceil(total / PAGE_SIZE);
    if (pages <= 1) return;
    function btn(label, num, current) {
      var b = el('button', { type: 'button', text: label });
      if (current) b.setAttribute('aria-current', 'page');
      b.addEventListener('click', function () { state.page = num; state.open = {}; render(); window.scrollTo(0, 220); });
      return b;
    }
    dom.pager.append(btn('上一页', Math.max(1, state.page - 1), false));
    var start = Math.max(1, state.page - 2);
    var end = Math.min(pages, start + 4);
    for (var i = start; i <= end; i++) dom.pager.append(btn(String(i), i, i === state.page));
    dom.pager.append(btn('下一页', Math.min(pages, state.page + 1), false));
  }

  function render() {
    var list = filtered();
    var pages = Math.max(1, Math.ceil(list.length / PAGE_SIZE));
    if (state.page > pages) state.page = pages;
    var begin = (state.page - 1) * PAGE_SIZE;
    var slice = list.slice(begin, begin + PAGE_SIZE);
    dom.result.textContent = '共匹配 ' + list.length + ' 条 AI 辅助内容（当前显示第 ' +
      (begin + 1) + '–' + (begin + slice.length) + ' 条）；教材正典目录 ' +
      state.data.counts.topicAssists + ' 条不在此列表中改写。';
    dom.list.replaceChildren();
    if (!slice.length) {
      dom.list.append(el('div', { class: 'aicol-empty', text: '没有匹配的 AI 辅助内容，请调整筛选条件。' }));
    } else {
      slice.forEach(function (it) { dom.list.append(renderCard(it)); });
    }
    renderPager(list.length);
  }

  function init() {
    dom.stage.addEventListener('change', function () { state.stage = dom.stage.value; state.page = 1; render(); });
    dom.subject.addEventListener('change', function () { state.subject = dom.subject.value; state.page = 1; render(); });
    dom.q.addEventListener('input', function () { state.q = dom.q.value; state.page = 1; render(); });
    fetch('data/ai-collection.json').then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    }).then(function (data) {
      state.data = data;
      renderStats();
      renderGroups();
      renderSubjects();
      render();
      window.CnmAiCollectionDebug = { state: state, filtered: filtered };
    }).catch(function (err) {
      dom.result.textContent = '合集加载失败：' + err.message;
    });
  }

  init();
})();
