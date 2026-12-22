/* 知识点讲解浏览：搜索、筛选、折叠目录与五段式阅读。 */
(function () {
  'use strict';

  var S = window.CnmSubjects;
  var TYPE_ZH = {
    conceptual: '概念理解', procedural: '程序性技能', reasoning: '推理证明',
    application: '应用', modeling: '建模'
  };
  var DOMAIN_ORDER = ['数与代数', '图形与几何', '统计与概率', '综合与实践'];
  var SECTIONS = [
    { id: 'kp-definition', label: '定义' },
    { id: 'kp-explain', label: '讲解' },
    { id: 'kp-examples', label: '例题' },
    { id: 'kp-pitfalls', label: '易错点' },
    { id: 'kp-summary', label: '小结' }
  ];
  var LEVEL_ORDER = ['基础', '变式', '突破'];
  var anchorSet = new Set([
    'kp-definition', 'kp-explain', 'kp-examples', 'kp-mindmap',
    'kp-pitfalls', 'kp-difficulties', 'kp-summary'
  ]);

  var topics = [];
  var deps = [];
  var aliases = {};
  var explanations = {};
  var byId = new Map();
  var indexOf = new Map();
  var pre = new Map();
  var post = new Map();
  var stdById = new Map();
  var blobCache = new Map();
  var selected = null;
  var currentAlias = null;
  var stage = '';
  var grade = '';
  var domain = '';
  var query = '';
  var aliasHitIds = new Set();
  var subject = 'math';

  function $(id) { return document.getElementById(id); }

  function str(value) { return value == null ? '' : String(value); }

  function joinText(value) {
    if (Array.isArray(value)) return value.map(str).join('\n');
    return str(value);
  }

  function el(tag, attrs) {
    var node = document.createElement(tag);
    var a = attrs || {};
    Object.keys(a).forEach(function (key) {
      var value = a[key];
      if (value == null || value === false) return;
      if (key === 'class') node.className = value;
      else if (key === 'text') node.textContent = value;
      else node.setAttribute(key, value === true ? '' : String(value));
    });
    for (var i = 2; i < arguments.length; i++) append(node, arguments[i]);
    return node;
  }

  function append(node, child) {
    if (child == null || child === false) return;
    if (Array.isArray(child)) { child.forEach(function (item) { append(node, item); }); return; }
    node.append(child.nodeType ? child : document.createTextNode(String(child)));
  }

  function stageKind(gradeNumber) {
    if (gradeNumber <= 6) return 'primary';
    if (gradeNumber <= 9) return 'junior';
    return 'senior';
  }

  function stageLabel(gradeNumber) {
    if (gradeNumber <= 6) return '小学';
    if (gradeNumber <= 9) return '初中';
    return '高中';
  }

  function gradeLabel(topic) {
    var book = S.book(subject, topic.grade);
    return book ? book.join(' · ') : S.volumeLabel(S.gradeWords[topic.grade] + topic.semester);
  }

  function chapterOf(topic) {
    var text = topic.chapter || '未分章';
    var unit = /^[一二三四五六七八九]年级(?:[上下]册|全(?:一)?册)\s+(.+)$/.exec(text);
    if (unit) return unit[1];
    var seniorUnit = /^(?:选择性)?必修第[一二三四]册\s+(.+)$/.exec(text);
    if (seniorUnit) return seniorUnit[1];
    var model = /^(高[一二]|选必[一二三]) (数学建模|数学探究) (\S+)$/.exec(text);
    if (model) return model[2] + ' ' + model[3];
    var junior = /^\S+\s+(第\S+章)\s+(.+)$/.exec(text);
    if (junior) return junior[1] + ' ' + junior[2].replace(/\s+\d+(?:\.\d+)*$/, '');
    return text;
  }

  function readHash() {
    var hash = location.hash.replace(/^#/, '');
    if (!hash) return '';
    try { hash = decodeURIComponent(hash); } catch (error) { /* 原样使用 */ }
    return hash;
  }

  function resolveId(raw) {
    if (!raw) return null;
    if (byId.has(raw)) return { id: raw, alias: null };
    var spec = aliases[raw];
    if (spec && Array.isArray(spec.targets) && spec.targets.length && byId.has(spec.targets[0])) {
      return {
        id: spec.targets[0],
        alias: { id: raw, name: spec.name || raw, targets: spec.targets.slice() }
      };
    }
    return null;
  }

  function writeHash(id) {
    if (readHash() === id) return;
    history.replaceState(null, '', location.pathname + location.search + '#' + id);
  }

  function syncControls() {
    document.querySelectorAll('#stage-tabs [data-stage]').forEach(function (button) {
      var on = button.getAttribute('data-stage') === stage;
      button.classList.toggle('on', on);
      button.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    $('fGrade').value = grade;
    var domainSelect = $('fDomain');
    if (Array.prototype.some.call(domainSelect.options, function (option) { return option.value === domain; })) {
      domainSelect.value = domain;
    }
  }

  function closeDrawerIfMobile() {
    if (!window.matchMedia('(max-width: 900px)').matches) return;
    $('side').classList.remove('open');
    var toggle = $('list-toggle');
    toggle.setAttribute('aria-expanded', 'false');
    toggle.textContent = '知识点目录';
  }

  function recomputeAliasHits() {
    aliasHitIds = new Set();
    if (query.length < 2) return;
    Object.keys(aliases).forEach(function (id) {
      var spec = aliases[id];
      var name = str(spec && spec.name).toLowerCase();
      if (id.toLowerCase().indexOf(query) >= 0 || name.indexOf(query) >= 0) {
        ((spec && spec.targets) || []).forEach(function (target) { aliasHitIds.add(target); });
      }
    });
  }

  function collectTreeLabels(value, out) {
    if (value == null) return out;
    if (Array.isArray(value)) {
      value.forEach(function (item) { collectTreeLabels(item, out); });
      return out;
    }
    if (typeof value === 'string') { out.push(value); return out; }
    if (typeof value !== 'object') return out;
    var label = value.label || value.name || value.text || value.title || value.value;
    if (label) out.push(str(label));
    if (Array.isArray(value.tags)) value.tags.forEach(function (tag) { out.push(str(tag)); });
    collectTreeLabels(value.children || value.nodes || value.items, out);
    return out;
  }

  function explanationBlob(topic) {
    if (blobCache.has(topic.id)) return blobCache.get(topic.id);
    var entry = explanations[topic.id];
    var e = entry && typeof entry === 'object' ? entry : {};
    var mm = e.mindmap && typeof e.mindmap === 'object' ? e.mindmap : {};
    var labels = [];
    collectTreeLabels(mm.tree, labels);
    var pitfalls = (Array.isArray(e.pitfalls) ? e.pitfalls : []).map(function (item) {
      return [item && item.title, item && item.wrong, item && item.whyWrong,
        item && item.negative, item && item.positive].filter(Boolean).join(' ');
    });
    var examples = (Array.isArray(e.examples) ? e.examples : []).map(function (item) {
      return str(item && (item.prompt || item.question || item.stem));
    });
    var parts = [
      topic.name, topic.description, topic.chapter, topic.id, topic.domain,
      e.definition, e.explanation, mm.summary, labels.join(' '), pitfalls.join(' '), examples.join(' '),
      e.searchText
    ];
    var blob = parts.filter(Boolean).join('\n').toLowerCase();
    blobCache.set(topic.id, blob);
    return blob;
  }

  function passFilter(topic) {
    if (stage === 'p' && topic.grade > 6) return false;
    if (stage === 'j' && (topic.grade < 7 || topic.grade > 9)) return false;
    if (stage === 'h' && topic.grade < 10) return false;
    if (grade && String(topic.grade) !== grade) return false;
    if (domain && topic.domain !== domain) return false;
    if (query) {
      var blob = explanationBlob(topic);
      if (blob.indexOf(query) < 0 && !aliasHitIds.has(topic.id)) return false;
    }
    return true;
  }

  function markQuery(text) {
    var frag = document.createDocumentFragment();
    var source = str(text);
    var terms = query.split(/\s+/).filter(Boolean);
    if (!terms.length) { frag.append(source); return frag; }
    var lower = source.toLowerCase();
    var cursor = 0;
    while (cursor < source.length) {
      var best = -1;
      var bestTerm = '';
      terms.forEach(function (term) {
        var at = lower.indexOf(term, cursor);
        if (at >= 0 && (best < 0 || at < best)) { best = at; bestTerm = term; }
      });
      if (best < 0) break;
      if (best > cursor) frag.append(source.slice(cursor, best));
      frag.append(el('mark', { class: 'hit', text: source.slice(best, best + bestTerm.length) }));
      cursor = best + bestTerm.length;
    }
    if (cursor < source.length) frag.append(source.slice(cursor));
    return frag;
  }

  function textBlock(tag, klass, value) {
    var node = el(tag, klass ? { class: klass } : {});
    append(node, markQuery(value));
    return node;
  }

  function pathLabel(topic) {
    return [stageLabel(topic.grade), S.gradeLabel(subject, topic.grade),
      S.catalog[subject].name, chapterOf(topic), topic.name].join(' › ');
  }

  function renderList() {
    recomputeAliasHits();
    var volumes = [];
    var volumeMap = new Map();
    topics.forEach(function (topic) {
      if (!passFilter(topic)) return;
      var key = topic.grade + topic.semester;
      var volume = volumeMap.get(key);
      if (!volume) {
        volume = { label: gradeLabel(topic), grade: topic.grade, semester: topic.semester, chapters: [], chapterMap: new Map() };
        volumeMap.set(key, volume);
        volumes.push(volume);
      }
      var chapterKey = chapterOf(topic);
      var chapter = volume.chapterMap.get(chapterKey);
      if (!chapter) {
        chapter = { label: chapterKey, topics: [] };
        volume.chapterMap.set(chapterKey, chapter);
        volume.chapters.push(chapter);
      }
      chapter.topics.push(topic);
    });
    volumes.sort(function (a, b) {
      return a.grade - b.grade || (a.semester === b.semester ? 0 : a.semester === '上' ? -1 : 1);
    });

    var shown = 0;
    var box = $('list');
    box.replaceChildren();
    var filtering = !!(query || grade || stage || domain);
    volumes.forEach(function (volume) {
      var count = volume.chapters.reduce(function (sum, chapter) { return sum + chapter.topics.length; }, 0);
      shown += count;
      var volumeHas = volume.chapters.some(function (chapter) {
        return chapter.topics.some(function (topic) { return topic.id === selected; });
      });
      var details = el('details', { class: 'vol' });
      details.open = filtering || volumeHas;
      details.append(el('summary', null, volume.label, el('span', { class: 'count-pill', text: ' ' + count })));
      volume.chapters.forEach(function (chapter) {
        var chapterHas = chapter.topics.some(function (topic) { return topic.id === selected; });
        var chapterDetails = el('details', { class: 'chap' });
        chapterDetails.open = !!query || chapterHas;
        chapterDetails.append(el('summary', { text: chapter.label }));
        chapter.topics.forEach(function (topic) {
          chapterDetails.append(el('button', {
            type: 'button',
            class: 'topic-item' + (topic.id === selected ? ' sel' : ''),
            'data-jump': topic.id
          },
            el('span', { class: 'nm' }, markQuery(topic.name)),
            el('span', { class: 'path' }, markQuery(pathLabel(topic))),
            el('span', { class: 'meta', text: topic.domain })
          ));
        });
        details.append(chapterDetails);
      });
      box.append(details);
    });
    if (!shown) box.append(el('p', { class: 'muted', text: '没有匹配的知识点。', style: 'padding:12px' }));

    var rawQuery = $('q').value.trim();
    $('result-summary').textContent = rawQuery
      ? '搜索「' + rawQuery + '」命中 ' + shown + ' 个知识点'
      : '当前筛选命中 ' + shown + ' 个知识点';
    $('count').textContent = '显示 ' + shown + ' / ' + topics.length;
  }

  function highlight(scroll) {
    document.querySelectorAll('#list .topic-item').forEach(function (button) {
      var on = button.getAttribute('data-jump') === selected;
      button.classList.toggle('sel', on);
      if (on) button.setAttribute('aria-current', 'true');
      else button.removeAttribute('aria-current');
    });
    var current = document.querySelector('#list .topic-item.sel');
    if (!current) return;
    var parent = current.parentElement;
    while (parent && parent.id !== 'list') {
      if (parent.tagName === 'DETAILS') parent.open = true;
      parent = parent.parentElement;
    }
    if (scroll && current.scrollIntoView) current.scrollIntoView({ block: 'nearest' });
  }

  function metaItem(label, value, wide) {
    return el('div', { class: wide ? 'span-2' : '' }, el('dt', { text: label }), el('dd', { text: value || '—' }));
  }

  function sectionNode(id, title, children) {
    return el('section', { id: id, class: 'kp-section' }, el('h2', { text: title }), children);
  }

  function proofreadOf(entry) {
    var badges = entry && entry.badges ? entry.badges : {};
    var value = str(entry && (badges.proofread || entry.proofread || entry.proofreadStatus || entry.status));
    return /已校对|已核对|approved|verified|proofread|teacher_reviewed/i.test(value);
  }

  function hasContent(entry) {
    if (!entry || typeof entry !== 'object') return false;
    if (entry.definition || entry.explanation) return true;
    if (entry.mindmap && (entry.mindmap.summary || entry.mindmap.svg || entry.mindmap.tree)) return true;
    if (Array.isArray(entry.pitfalls) && entry.pitfalls.length) return true;
    if (Array.isArray(entry.examples) && entry.examples.length) return true;
    return false;
  }

  function firstLiveId(excludeId) {
    for (var i = 0; i < topics.length; i++) {
      var topic = topics[i];
      if (topic.id !== excludeId && explanations[topic.id] && hasContent(explanations[topic.id])) return topic.id;
    }
    return '';
  }

  function allowedAnchor(value) {
    var candidate = str(value).replace(/^#/, '');
    return anchorSet.has(candidate) ? candidate : '';
  }

  function filterSvgAnchors(root) {
    var nodes = [root].concat(Array.prototype.slice.call(root.querySelectorAll('*')));
    nodes.forEach(function (node) {
      if (node.nodeType !== 1) return;
      var tag = node.tagName.toLowerCase();
      var href = tag === 'a' ? str(node.getAttribute('href')) : '';
      var candidate = allowedAnchor(node.getAttribute('data-anchor') || node.getAttribute('data-target') || href || node.getAttribute('id'));
      var isLink = tag === 'a' || node.hasAttribute('data-anchor') || node.hasAttribute('data-target') || node.getAttribute('role') === 'link';
      if (!isLink) return;
      if (candidate) {
        node.setAttribute('data-anchor', candidate);
        if (tag === 'a') {
          node.setAttribute('href', '#' + candidate);
          node.setAttributeNS('http://www.w3.org/1999/xlink', 'xlink:href', '#' + candidate);
        }
        node.setAttribute('role', 'link');
        node.setAttribute('tabindex', '0');
        node.style.cursor = 'pointer';
      } else {
        if (tag === 'a') {
          node.removeAttribute('href');
          node.removeAttributeNS('http://www.w3.org/1999/xlink', 'xlink:href');
        }
        node.removeAttribute('data-anchor');
        node.removeAttribute('data-target');
        node.removeAttribute('role');
        node.removeAttribute('tabindex');
        node.style.cursor = 'default';
      }
    });
  }

  function sanitizeSvg(source) {
    var clean = str(source)
      .replace(/<script[\s\S]*?<\/script>/gi, '')
      .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
      .replace(/javascript:/gi, '');
    try {
      var doc = new DOMParser().parseFromString(clean, 'image/svg+xml');
      if (doc.querySelector('parsererror')) return null;
      var svg = doc.documentElement;
      if (!svg || svg.nodeName.toLowerCase() !== 'svg') return null;
      var imported = document.importNode(svg, true);
      filterSvgAnchors(imported);
      return imported;
    } catch (error) {
      return null;
    }
  }

  function treeSection(value, depth) {
    var level = depth || 0;
    if (value == null) return null;
    if (Array.isArray(value)) {
      var list = el('ul', { class: 'tree-list' });
      value.forEach(function (item) { list.append(el('li', null, treeSection(item, level))); });
      return list;
    }
    if (typeof value === 'string') return el('span', { class: 'tree-label', text: value });
    if (typeof value !== 'object') return el('span', { class: 'tree-label', text: str(value) });
    var label = str(value.label || value.name || value.text || value.title || value.value || '节点');
    var anchor = allowedAnchor(value.anchor || value.href || value.id);
    var labelNode = anchor
      ? el('a', { class: 'tree-label is-link', href: '#' + anchor, text: label })
      : el('span', { class: 'tree-label', text: label });
    var children = value.children || value.nodes || value.items;
    if (Array.isArray(children) && children.length) {
      var details = el('details', { class: 'tree-node' });
      details.open = level === 0;
      details.append(el('summary', null, labelNode), treeSection(children, level + 1));
      return details;
    }
    return labelNode;
  }

  function buildMindmap(mm) {
    var wrap = el('div', { class: 'mindmap-wrap' });
    var wide = el('div', {
      class: 'mindmap__wide math-scroll',
      tabindex: '0',
      role: 'region',
      'aria-label': '知识结构图，可横向滚动'
    });
    var svg = mm && mm.svg ? sanitizeSvg(mm.svg) : null;
    if (svg) wide.append(svg);
    else wide.append(el('p', { class: 'muted', text: '结构图整理中。' }));

    var tree = el('div', { class: 'mindmap__tree' });
    if (mm && mm.tree) tree.append(treeSection(mm.tree, 0));
    else tree.append(el('p', { class: 'muted', text: '折叠树整理中。' }));

    wrap.append(wide, tree);
    return wrap;
  }

  function levelOf(value) {
    var text = str(value);
    if (/变式|variant|变化/i.test(text)) return '变式';
    if (/突破|挑战|advanced|challenge/i.test(text)) return '突破';
    return '基础';
  }

  function renderExamples(entry) {
    var wrap = el('div', { class: 'examples' });
    var groups = { 基础: [], 变式: [], 突破: [] };
    (Array.isArray(entry.examples) ? entry.examples : []).forEach(function (item) {
      if (!item || typeof item !== 'object') return;
      groups[levelOf(item.level)].push(item);
    });
    var any = false;
    LEVEL_ORDER.forEach(function (level) {
      if (!groups[level].length) return;
      any = true;
      var block = el('div', { class: 'example-group' });
      block.append(el('h3', { class: 'example-level', text: level }));
      groups[level].forEach(function (item, index) {
        var prompt = str(item.prompt || item.question || item.stem || '');
        var details = el('details', { class: 'exercise' });
        var analysis = joinText(item.analysis || item.explanation);
        var tips = [
          item.hint ? '思路点拨：' + joinText(item.hint) : '',
          item.breakthrough ? '关键突破口：' + joinText(item.breakthrough) : '',
          item.mistake ? '易错提醒：' + joinText(item.mistake) : ''
        ].filter(Boolean).join('\n');
        details.append(
          el('summary', { text: '查看答案与解析' }),
          item.answer ? el('p', { class: 'exercise-answer' }, '答案：', joinText(item.answer)) : null,
          analysis ? el('p', { class: 'exercise-analysis' }, '解析：', analysis) : null,
          tips ? el('p', { class: 'exercise-tips' }, tips) : null
        );
        block.append(el('div', { class: 'exercise-card' },
          el('p', { class: 'exercise-prompt' }, (index + 1) + '. ' + prompt),
          details
        ));
      });
      wrap.append(block);
    });
    if (!any) wrap.append(el('p', { class: 'muted', text: '该知识点暂未收录阶梯例题。' }));
    return wrap;
  }

  function renderPitfalls(items) {
    var wrap = el('div', { class: 'pitfall-list' });
    var any = false;
    (Array.isArray(items) ? items : []).forEach(function (item) {
      if (!item || typeof item !== 'object') return;
      any = true;
      var card = el('div', { class: 'pitfall-card' });
      card.append(el('h3', { class: 'pitfall-title' }, markQuery(str(item.title || '易错点'))));
      var grid = el('div', { class: 'contrast-grid' });
      grid.append(
        el('div', { class: 'contrast-cell is-wrong' }, el('h4', { text: '反例（易错）' }), textBlock('p', '', item.negative || item.wrong || item.wrongExample || '—')),
        el('div', { class: 'contrast-cell is-right' }, el('h4', { text: '正例（建议）' }), textBlock('p', '', item.positive || item.right || item.correct || item.correctExample || '—'))
      );
      card.append(grid);
      if (item.whyWrong) card.append(el('p', { class: 'pitfall-why' }, el('strong', { text: '为什么错：' }), markQuery(str(item.whyWrong))));
      wrap.append(card);
    });
    if (!any) wrap.append(el('p', { class: 'muted', text: '该知识点暂未收录易错点。' }));
    return wrap;
  }

  function renderDetail() {
    var box = $('detail');
    if (!selected || !byId.has(selected)) {
      box.replaceChildren(el('div', { class: 'detail-empty' },
        el('h1', { text: '选择一个知识点' }),
        el('p', { text: '在左侧搜索名称、章节或讲解正文，也可以按学段、年级、领域展开目录。' }),
        el('p', { class: 'muted', text: '选中后在这里阅读定义、讲解、例题、易错点和小结。' })
      ));
      document.title = subject === 'math'
        ? '知识点讲解 · 中小学知识讲解库'
        : '知识点讲解 · ' + S.catalog[subject].name;
      return;
    }

    var topic = byId.get(selected);
    var kind = stageKind(topic.grade);
    var rawEntry = explanations[selected];
    var entry = rawEntry && typeof rawEntry === 'object' && !Array.isArray(rawEntry) ? rawEntry : null;
    var parts = [];

    if (currentAlias) {
      parts.push(el('div', { class: 'alias-note' },
        '旧编号 ', el('code', { text: currentAlias.id }),
        '（' + (currentAlias.name || '未命名') + '）已对应到这个知识点。'
      ));
    }

    parts.push(el('h1', { class: 'detail-title', text: topic.name }));
    parts.push(el('div', { class: 'pills' },
      el('span', { class: 'pill pill-' + (kind === 'primary' ? 'p' : kind === 'junior' ? 'j' : 'h'), text: stageLabel(topic.grade) }),
      el('span', { class: 'status-badge is-approved', text: '人教版教材目录（正典）' }),
      el('span', {
        class: 'status-badge ' + (entry && proofreadOf(entry) ? 'is-approved' : 'is-pending'),
        text: entry && proofreadOf(entry) ? '讲解已校对' : 'AI 辅助讲解待校对'
      }),
      el('code', { class: 'id-code', text: topic.id })
    ));
    parts.push(el('p', { class: 'dual-track-note',
      text: '目录字段（名称、年级册次、单元章节、版本）严格按国家教育部课程标准与人教版教材收录，受指纹保护，AI 不得改写；讲解与解读为 AI 辅助内容，见「AI 辅助合集」。' }));
    parts.push(el('dl', { class: 'meta-grid' },
      metaItem('年级册次', gradeLabel(topic)),
      metaItem('领域', topic.domain),
      metaItem('类型', TYPE_ZH[topic.type] || topic.type),
      metaItem('版本', topic.edition || '人教版'),
      metaItem('章节', topic.chapter, true)
    ));
    if (topic.description) {
      parts.push(el('div', { class: 'dual-track-assist' }, [
        el('p', { class: 'dual-track-assist-label', text: 'AI 辅助解读 · ai_draft · 非教材原文' }),
        textBlock('p', 'desc', topic.description)
      ]));
    }

    if (!entry) {
      var firstId = firstLiveId(selected);
      var actions = el('div', { class: 'placeholder-actions' });
      if (firstId) actions.append(el('a', { class: 'btn', href: '#' + encodeURIComponent(firstId) }, '查看已上线讲解'));
      actions.append(el('button', { type: 'button', class: 'btn', 'data-focus-search': '1' }, '搜索其他知识点'));
      parts.push(el('div', { class: 'placeholder-card' },
        el('h2', { text: '讲解整理中' }),
        el('p', { text: '该知识点讲解整理中，可先看已上线章节。' }),
        actions
      ));
      box.replaceChildren(el('article', { class: 'kp-detail' }, parts));
      document.title = topic.name + ' · 知识点讲解';
      return;
    }

    var toc = el('nav', { class: 'kp-toc', 'aria-label': '讲解章节' });
    SECTIONS.forEach(function (item) {
      toc.append(el('a', { href: '#' + item.id, text: item.label }));
    });
    parts.push(toc);

    var definitionChildren = [
      textBlock('p', 'kp-lead', entry.definition || topic.description || '暂无定义。')
    ];
    if (topic.mastery_criteria && topic.mastery_criteria.length) {
      definitionChildren.push(el('ul', { class: 'plain' }, topic.mastery_criteria.map(function (text) {
        return el('li', { text: text });
      })));
    }
    parts.push(sectionNode('kp-definition', '定义', definitionChildren));

    var explainChildren = [];
    var explanationLines = str(entry.explanation).split(/\n+/).map(function (text) { return text.trim(); }).filter(Boolean);
    if (explanationLines.length) {
      explanationLines.forEach(function (text) { explainChildren.push(textBlock('p', '', text)); });
    } else {
      explainChildren.push(el('p', { class: 'muted', text: '讲解内容整理中。' }));
    }
    var mm = entry.mindmap && typeof entry.mindmap === 'object' ? entry.mindmap : {};
    explainChildren.push(el('div', { id: 'kp-mindmap', class: 'kp-subsection' },
      el('h3', { text: '思维导图' }),
      mm.summary ? textBlock('p', 'muted', mm.summary) : null,
      buildMindmap(mm)
    ));
    parts.push(sectionNode('kp-explain', '讲解', explainChildren));

    parts.push(sectionNode('kp-examples', '例题', renderExamples(entry)));

    parts.push(sectionNode('kp-pitfalls', '易错点',
      el('div', { id: 'kp-difficulties', class: 'kp-subsection' },
        el('h3', { text: '难点举例' }),
        renderPitfalls(entry.pitfalls)
      )
    ));

    var summaryChildren = [
      textBlock('p', '', entry.summary || mm.summary || topic.root_reason || '本知识点暂无小结。')
    ];
    var pres = pre.get(selected) || [];
    var posts = post.get(selected) || [];
    if (pres.length || posts.length) {
      var names = function (edges) {
        return edges.slice(0, 6).map(function (edge) {
          var other = byId.get(edge.id);
          return other ? other.name : edge.id;
        }).join('、') + (edges.length > 6 ? ' 等' : '');
      };
      summaryChildren.push(el('p', { class: 'related-inline' },
        el('strong', { text: '关联知识点：' }),
        pres.length ? '先修 ' + names(pres) : '无更早先修',
        '；',
        posts.length ? '后续 ' + names(posts) : '暂无后续'
      ));
    }
    parts.push(sectionNode('kp-summary', '小结', summaryChildren));

    box.replaceChildren(el('article', { class: 'kp-detail' }, parts));
    document.title = topic.name + ' · 知识点讲解';
  }

  function select(raw, source) {
    var hit = resolveId(raw);
    if (!hit) {
      if (source === 'hash') {
        $('detail').replaceChildren(el('div', { class: 'detail-empty' },
          el('h1', { text: '没有这个知识点' }),
          el('p', { text: '编号「' + raw + '」不在知识框架里，也不是已登记的旧编号。' })
        ));
      }
      return;
    }
    selected = hit.id;
    currentAlias = source === 'user' ? null : hit.alias;
    if (source === 'user') {
      writeHash(selected);
      closeDrawerIfMobile();
    }
    highlight(true);
    renderDetail();
  }

  function showLoadError(message) {
    $('count').textContent = '';
    $('result-summary').textContent = '';
    $('list').replaceChildren(el('p', { class: 'muted', text: message, style: 'padding:12px' }));
    $('detail').replaceChildren(el('div', { class: 'detail-empty' },
      el('h1', { text: '数据没有加载成功' }),
      el('p', { text: message })
    ));
  }

  function fillDomain() {
    var seen = {};
    topics.forEach(function (topic) { if (topic.domain) seen[topic.domain] = true; });
    var names = DOMAIN_ORDER.filter(function (name) { return seen[name]; });
    Object.keys(seen).forEach(function (name) { if (names.indexOf(name) < 0) names.push(name); });
    var selectBox = $('fDomain');
    names.forEach(function (name) { selectBox.append(el('option', { value: name, text: name })); });
    if (domain && !seen[domain]) domain = '';
  }

  function readSubject() {
    var params = new URLSearchParams(location.search);
    var explicit = params.get('subject');
    if (S.known(explicit)) return explicit;
    var detected = S.fromId(readHash());
    if (detected !== 'math') {
      params.set('subject', detected);
      history.replaceState(null, '', location.pathname + '?' + params.toString() + location.hash);
    }
    return detected;
  }

  function syncGradeOptions() {
    var available = S.grades(topics, stage).map(String);
    var selectBox = $('fGrade');
    selectBox.replaceChildren(el('option', { value: '', text: '全部年级' }));
    available.forEach(function (g) {
      selectBox.append(el('option', { value: g, text: S.gradeLabel(subject, Number(g)) }));
    });
    if (!available.includes(grade)) grade = '';
    selectBox.value = grade;
  }

  function configureSubject() {
    var stages = new Set(S.grades(topics).map(S.stage));
    document.querySelectorAll('#stage-tabs [data-stage]').forEach(function (button) {
      var value = button.getAttribute('data-stage');
      button.hidden = !!value && !stages.has(value);
    });
  }

  function applyQuery() {
    var params = new URLSearchParams(location.search);
    grade = params.get('grade') || '';
    var stageValue = params.get('stage');
    if (Object.hasOwn(S.stages, stageValue) && S.grades(topics, stageValue).length) stage = stageValue;
    syncGradeOptions();
    domain = params.get('domain') || '';
    var q = params.get('q') || '';
    if (q) {
      query = q.trim().toLowerCase();
      $('q').value = q;
    }
  }

  function bootSelection() {
    var hash = readHash();
    if (hash && resolveId(hash)) { select(hash, 'hash'); return; }
    if (grade) {
      var first = topics.filter(passFilter)[0];
      if (first) { select(first.id, 'user'); return; }
    }
    renderDetail();
  }

  function scrollToAnchor(id) {
    var target = document.getElementById(id);
    if (target && target.scrollIntoView) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function bind() {
    $('q').addEventListener('input', function () {
      query = $('q').value.trim().toLowerCase();
      renderList();
      highlight(false);
    });
    $('stage-tabs').addEventListener('click', function (event) {
      var button = event.target.closest('[data-stage]');
      if (!button || button.hidden) return;
      stage = button.getAttribute('data-stage');
      syncGradeOptions();
      syncControls();
      renderList();
      highlight(false);
    });
    $('fGrade').addEventListener('change', function () {
      grade = $('fGrade').value;
      var gradeNumber = parseInt(grade, 10);
      if (gradeNumber >= 1 && gradeNumber <= 6 && (stage === 'j' || stage === 'h')) stage = 'p';
      if (gradeNumber >= 7 && gradeNumber <= 9 && (stage === 'p' || stage === 'h')) stage = 'j';
      if (gradeNumber >= 10 && (stage === 'p' || stage === 'j')) stage = 'h';
      syncControls();
      renderList();
      highlight(false);
    });
    $('fDomain').addEventListener('change', function () {
      domain = $('fDomain').value;
      renderList();
      highlight(false);
    });
    $('list-toggle').addEventListener('click', function () {
      var open = $('side').classList.toggle('open');
      $('list-toggle').setAttribute('aria-expanded', open ? 'true' : 'false');
      $('list-toggle').textContent = open ? '收起目录' : '知识点目录';
    });
    document.body.addEventListener('click', function (event) {
      var jump = event.target.closest('[data-jump]');
      if (jump) {
        select(jump.getAttribute('data-jump'), 'user');
        return;
      }
      if (event.target.closest('[data-focus-search]')) {
        $('q').focus();
        return;
      }
      var anchorNode = event.target.closest('.mindmap__wide [data-anchor]');
      if (anchorNode) {
        var id = allowedAnchor(anchorNode.getAttribute('data-anchor'));
        if (id) {
          event.preventDefault();
          scrollToAnchor(id);
        }
      }
    });
    document.body.addEventListener('keydown', function (event) {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      var anchorNode = event.target.closest && event.target.closest('.mindmap__wide [data-anchor]');
      if (!anchorNode) return;
      var id = allowedAnchor(anchorNode.getAttribute('data-anchor'));
      if (id) {
        event.preventDefault();
        scrollToAnchor(id);
      }
    });
    window.addEventListener('hashchange', function () {
      var hash = readHash();
      if (hash && resolveId(hash)) select(hash, 'hash');
    });
  }

  async function load() {
    var files = ['topics.json', 'dependencies.json', 'id-aliases.json', 'cn-curriculum-standards.json', 'explanations.json'];
    var results = await Promise.all(files.map(async function (file) {
      var response = await fetch('../data/' + file);
      if (!response.ok) {
        if (file === 'explanations.json') return {};
        throw new Error(file + ' HTTP ' + response.status);
      }
      try {
        return await response.json();
      } catch (error) {
        if (file === 'explanations.json') return {};
        throw error;
      }
    }));

    var subjectTopics = results[0].filter(function (topic) { return S.fromTopic(topic) === subject; });
    topics = subjectTopics.filter(function (topic) { return !topic.archived; });
    var allow = {};
    subjectTopics.forEach(function (topic) { allow[topic.id] = true; });
    deps = results[1].filter(function (edge) { return allow[edge.topicId] && allow[edge.prerequisiteId]; });
    aliases = (results[2] && results[2].aliases) || {};
    (results[3].items || []).forEach(function (item) { stdById.set(item.id, item); });

    var rawExplanations = results[4];
    if (Array.isArray(rawExplanations)) {
      var byEntryId = {};
      rawExplanations.forEach(function (entry) {
        if (entry && entry.id) byEntryId[entry.id] = entry;
      });
      explanations = byEntryId;
    } else {
      explanations = rawExplanations && typeof rawExplanations === 'object' ? rawExplanations : {};
    }

    subjectTopics.forEach(function (topic, topicIndex) {
      byId.set(topic.id, topic);
      indexOf.set(topic.id, topicIndex);
      pre.set(topic.id, []);
      post.set(topic.id, []);
    });
    deps.forEach(function (edge) {
      if (!pre.has(edge.topicId) || !post.has(edge.prerequisiteId)) return;
      pre.get(edge.topicId).push({ id: edge.prerequisiteId, strength: edge.strength, reason: edge.reason || '' });
      post.get(edge.prerequisiteId).push({ id: edge.topicId, strength: edge.strength, reason: edge.reason || '' });
    });
    pre.forEach(function (list) {
      list.sort(function (a, b) {
        return ((a.strength === 'hard' ? 0 : 1) - (b.strength === 'hard' ? 0 : 1)) || ((indexOf.get(a.id) || 0) - (indexOf.get(b.id) || 0));
      });
    });
    post.forEach(function (list) {
      list.sort(function (a, b) { return (indexOf.get(a.id) || 0) - (indexOf.get(b.id) || 0); });
    });
  }

  subject = readSubject();
  window.CnmNav.setSubject(subject);
  bind();
  load().then(function () {
    configureSubject();
    applyQuery();
    fillDomain();
    syncControls();
    renderList();
    bootSelection();
  }).catch(function (error) {
    showLoadError('无法读取数据（' + (error && error.message ? error.message : error) + '）。请用本地静态服务器打开站点，不要直接用 file:// 打开。');
  });
})();
