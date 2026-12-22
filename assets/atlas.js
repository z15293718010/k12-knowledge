/* 世界人文地图：合规底图按需加载、点地溯源与完整降级索引。
   底图与国界/领土表现只来自持证合规服务（腾讯地图 GL JS）；
   MAP_KEY 为占位符时，不创建任何外部 script、不发起任何地图请求。 */
(function () {
  'use strict';

  // 唯一地图 Key 常量：请自行申请合规 Web 端 Key 后替换占位符。
  const MAP_KEY = "Please apply for your own key at the 腾讯位置服务开放平台 and replace this placeholder";

  const SDK_URL = 'https://map.qq.com/api/gljs?v=1.exp&key=';
  const ERA_ORDER = ['ancient', 'early_modern', 'modern', 'contemporary'];
  const ERA_ALIASES = {
    ancient: ['ancient', 'ancientcivilization', '古代文明', '古代', '世界古代史', '中国古代史'],
    early_modern: ['earlymodern', 'earlymodern exchange', '近代交流', '近代',
      '世界近代史', '中国近代史', '新航路开辟'],
    modern: ['modern', 'modernpattern', '现代格局', '现代', '世界现代史', '中国现代史'],
    contemporary: ['contemporary', 'current', '当代人文', '当代',
      '世界当代史', '中国当代史', '当代人文地理']
  };

  // 朝代搜索：宽口径别名（如「汉」覆盖西汉/东汉，「宋」覆盖北宋/南宋）
  const DYNASTY_ALIASES = {
    '夏': ['夏'], '商': ['商'], '周': ['西周', '东周', '春秋', '战国'],
    '夏商周': ['夏', '商', '西周', '东周'],
    '春秋': ['春秋'], '战国': ['战国'], '春秋战国': ['春秋', '战国'],
    '秦': ['秦'], '汉': ['西汉', '东汉', '两汉'], '西汉': ['西汉'], '东汉': ['东汉'],
    '秦汉': ['秦', '西汉', '东汉'],
    '三国': ['三国'], '晋': ['西晋', '东晋', '两晋'],
    '三国两晋南北朝': ['三国', '西晋', '东晋', '南北朝'],
    '南北朝': ['南北朝', '南朝', '北朝'], '隋': ['隋'], '唐': ['唐'],
    '隋唐': ['隋', '唐'], '唐宋': ['唐', '北宋', '南宋'],
    '宋': ['北宋', '南宋', '辽', '西夏', '金'],
    '北宋': ['北宋'], '南宋': ['南宋'], '辽': ['辽'], '西夏': ['西夏'], '金': ['金'],
    '元': ['元'], '明': ['明'], '清': ['清', '晚清'], '明清': ['明', '清', '晚清'],
    '中华民国': ['中华民国', '民国'], '中华人民共和国': ['中华人民共和国', '新中国'],
    '近现代': ['晚清', '中华民国', '中华人民共和国']
  };
  // 由知识点名称推断所属朝代或时期（精确优先，避免「明清时期」章节把全部史前/先秦条目误标为明、清）
  const DYNASTY_RULES = [
    ['夏', /^夏|二里头|夏商/], ['商', /商(?!周)|殷|夏商/], ['西周', /西周/], ['东周', /东周/],
    ['春秋', /春秋/], ['战国', /战国/], ['秦', /^秦(?!汉)|秦统一|秦朝/],
    ['西汉', /西汉|文景|大一统王朝|丝绸之路/], ['东汉', /东汉/],
    ['三国', /三国/], ['西晋', /西晋/], ['东晋', /东晋/],
    ['南北朝', /南北朝|北朝|南朝/], ['隋', /隋/],
    ['唐', /唐|贞观|开元|安史/], ['北宋', /北宋/], ['南宋', /南宋/],
    ['辽', /辽、|辽朝|与北宋/], ['西夏', /西夏/], ['金', /金与南宋/],
    ['元', /^元(?!素)|元朝/], ['明', /^明(?!清)|明朝/],
    ['清', /^清(?!明)|清朝|鸦片战争|太平天国|洋务运动|甲午|戊戌|义和团|八国联军|辛亥革命/],
    ['中华民国', /辛亥革命|中华民国|临时约法|帝制复辟|军阀割据|五四运动|中国共产党诞生|国共合作|北伐战争|井冈山|南昌起义|长征|遵义会议|九一八事变|西安事变|七七事变|全民族抗战|抗日战争|正面战场|敌后战场|国民党挑起内战|人民解放战争/],
    ['中华人民共和国', /中华人民共和国成立|巩固人民民主政权|社会主义制度|独立自主的和平外交|艰辛探索|社会主义建设|先锋模范|国防现代化|伟大的历史转折|改革开放|社会主义初级阶段|中国特色社会主义|全面建设小康社会|决胜全面建成小康社会|中国梦|国家安全|祖国统一|人类命运共同体|第一个百年奋斗目标|新征程|新时代社会生活/]
  ];
  const DYNASTY_ORDER = ['夏', '商', '西周', '东周', '春秋', '战国', '秦', '西汉', '东汉',
    '三国', '西晋', '东晋', '南北朝', '隋', '唐', '北宋', '南宋', '辽', '西夏', '金',
    '元', '明', '清', '中华民国', '中华人民共和国'];

  // 人文地理专题六维：顺序与分段控件一致；色标类前缀用于卡片左侧色条。
  const HUM_DIMS = ['人口与人种', '聚落与城镇', '语言宗教与文化', '经济发展与合作', '生活习惯', '特色建筑'];
  const HUM_DIM_CLASS = {
    '人口与人种': 'hum-dim-pop',
    '聚落与城镇': 'hum-dim-settle',
    '语言宗教与文化': 'hum-dim-culture',
    '经济发展与合作': 'hum-dim-econ',
    '生活习惯': 'hum-dim-custom',
    '特色建筑': 'hum-dim-arch'
  };
  // 地区下拉至少包含「全球」「中亚」，其余由数据自动生成，不硬编码清单。
  const HUM_REGION_BASE = ['全球', '中亚'];
  const HUM_REVIEW_LABEL = {
    approved: { text: '已校对', ok: true }, reviewed: { text: '已校对', ok: true },
    verified: { text: '已校对', ok: true }, checked: { text: '已校对', ok: true },
    '已校对': { text: '已校对', ok: true },
    ai_draft: { text: 'AI 草稿 · 待校对', ok: false, ai: true },
    aigenerated: { text: 'AI 草稿 · 待校对', ok: false, ai: true },
    pending: { text: '待校对', ok: false }, '待校对': { text: '待校对', ok: false }
  };

  var state = {
    anchors: [],
    layer: 'both',
    theme: '',
    eraKey: '',
    region: '',
    query: '',
    dynasty: '',
    historyTopics: [],
    selectedPlaceKey: null,
    focusedAnchorId: null,
    mode: 'fallback',
    fallbackReason: '',
    sessionKey: '',
    dataError: '',
    chronology: [],
    chronoError: '',
    chronType: '',
    chronRegion: '',
    chronYear: null,
    chronQuery: '',
    selectedPolity: null,
    humanities: [],
    humError: '',
    humDim: '',
    humRegion: '',
    humQuery: '',
    linkedHumDim: null,
    map: null,
    markerLayer: null,
    markerBound: false
  };

  var dom = {};

  /* ---------------- 工具 ---------------- */
  function norm(value) {
    return String(value == null ? '' : value).trim().toLowerCase().replace(/[\s_\-/·—]+/g, '');
  }

  function clear(node) {
    while (node && node.firstChild) node.removeChild(node.firstChild);
  }

  // 所有动态文本均经 textContent / createTextNode 写入，不拼接不可信 HTML。
  function el(tag, attrs, children) {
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
    var list = Array.isArray(children) ? children : (children == null ? [] : [children]);
    list.forEach(function (child) {
      if (child == null || child === false) return;
      node.appendChild(typeof child === 'string' || typeof child === 'number'
        ? document.createTextNode(String(child)) : child);
    });
    return node;
  }

  function currentMapKey() {
    var session = typeof state.sessionKey === 'string' ? state.sessionKey.trim() : '';
    if (session) return session;
    var configured = typeof MAP_KEY === 'string' ? MAP_KEY.trim() : '';
    return /^Please apply for your own key\b/i.test(configured) ? '' : configured;
  }

  function hasMapKey() {
    return currentMapKey().length > 0;
  }

  function hasValidCoords(anchor) {
    if (anchor.lat == null || anchor.lat === '' || anchor.lng == null || anchor.lng === '') return false;
    var lat = Number(anchor.lat), lng = Number(anchor.lng);
    return Number.isFinite(lat) && Number.isFinite(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180;
  }

  function isGeoAnchor(anchor) {
    var subject = norm(anchor.subject), layer = norm(anchor.layer);
    return subject === 'geography' || subject === 'geo' || subject === '地理' || layer === 'geo';
  }

  // 地貌与季风：独立图层，仍属地理学科，但不与普通地理锚点混在同一图层。
  function isLandformAnchor(anchor) {
    return norm(anchor.layer) === 'landform';
  }

  // 待补充：坐标缺失或图层待定；校对状态另以徽章如实呈现。
  function isPendingAnchor(anchor) {
    var layer = norm(anchor.layer);
    return !hasValidCoords(anchor) || layer === 'pending' || layer === 'tbd' || layer === '待补充' || !anchor.subject;
  }

  function anchorKind(anchor) {
    if (isPendingAnchor(anchor)) return 'pending';
    if (isLandformAnchor(anchor)) return 'landform';
    var layer = norm(anchor.layer);
    if (layer === 'both' || layer === '双科' || layer === 'historygeo') return 'both';
    return isGeoAnchor(anchor) ? 'geo' : 'history';
  }

  function isApproved(anchor) {
    var status = norm(anchor.reviewStatus);
    return status === 'approved' || status === 'reviewed' || status === 'verified' ||
      status === 'checked' || status === '已校对';
  }

  function showAiBadge(anchor) {
    var status = norm(anchor.reviewStatus);
    return Boolean(anchor.aiGenerated) || status === 'ai_draft' || status === 'aigenerated';
  }

  function subjectLabel(anchor) {
    var subject = String(anchor.subject || '').trim();
    if (subject === 'history' || subject === '历史') return '历史';
    if (subject === 'geography' || subject === 'geo' || subject === '地理') return '地理';
    return subject || '学科待补充';
  }

  function eraKeyOf(anchor) {
    var raw = norm(anchor.eraKey || anchor.era);
    if (!raw) return '';
    for (var i = 0; i < ERA_ORDER.length; i++) {
      var key = ERA_ORDER[i];
      var aliases = ERA_ALIASES[key].map(norm);
      if (aliases.indexOf(raw) >= 0) return key;
    }
    return '';
  }

  function eraMatches(anchor, selectedKey) {
    if (!selectedKey) return true;
    if (eraKeyOf(anchor) === selectedKey) return true;
    var eraText = norm(anchor.era || '');
    return ERA_ALIASES[selectedKey].some(function (alias) {
      var a = norm(alias);
      return a.length >= 2 && eraText.indexOf(a) >= 0;
    });
  }

  function dynastyTokens(query) {
    var key = String(query || '').trim();
    if (!key) return [];
    if (DYNASTY_ALIASES[key]) return DYNASTY_ALIASES[key].slice();
    var matched = Object.keys(DYNASTY_ALIASES).filter(function (alias) { return key.indexOf(alias) >= 0; });
    if (!matched.length) return [key];
    var tokens = [];
    matched.forEach(function (alias) {
      DYNASTY_ALIASES[alias].forEach(function (token) {
        if (tokens.indexOf(token) < 0) tokens.push(token);
      });
    });
    return tokens;
  }

  function dynastyMatches(anchor, query) {
    var tokens = dynastyTokens(query);
    if (!tokens.length) return true;
    var field = String(anchor.dynasty || '').trim();
    if (!field) return false;
    var parts = field.split(/[|、,，\s]+/).filter(Boolean);
    return tokens.some(function (token) { return parts.indexOf(token) >= 0; });
  }

  function placeKeyOf(anchor) {
    var key = anchor.placeKey == null ? '' : String(anchor.placeKey).trim();
    return key || String(anchor.placeName || anchor.name || anchor.id || '').trim();
  }

  function yearOf(anchor) {
    // 新契约优先使用结构化整数字段（公元前为负数），旧数据再从 era 文本推断。
    if (anchor.year !== undefined && anchor.year !== null && anchor.year !== '') {
      var explicit = Number(anchor.year);
      if (Number.isFinite(explicit)) return explicit;
    }
    var text = String(anchor.era || '');
    var bce = /公元前\s*(\d{1,4})/.exec(text);
    if (bce) return -Number(bce[1]);
    var year = /(\d{1,4})\s*年/.exec(text);
    if (year) return Number(year[1]);
    var century = /(\d{1,2})\s*世纪/.exec(text);
    if (century) return (Number(century[1]) - 1) * 100;
    return null;
  }

  function formatYear(year) {
    if (year === null || year === undefined || year === '') return '年代待补充';
    var n = Number(year);
    if (!Number.isFinite(n)) return '年代待补充';
    return n < 0 ? '前' + Math.abs(n) + '年' : n + '年';
  }

  function yearRangeText(start, end) {
    var a = Number(start), b = Number(end);
    if (!Number.isFinite(a) || !Number.isFinite(b)) return '年代待补充';
    return formatYear(a) + '—' + formatYear(b);
  }

  function sortChronologically(list) {
    return list.slice().sort(function (a, b) {
      var ea = ERA_ORDER.indexOf(eraKeyOf(a)), eb = ERA_ORDER.indexOf(eraKeyOf(b));
      if (ea !== eb) return (ea < 0 ? 99 : ea) - (eb < 0 ? 99 : eb);
      var ya = yearOf(a), yb = yearOf(b);
      if (ya !== null && yb !== null && ya !== yb) return ya - yb;
      if ((ya === null) !== (yb === null)) return ya === null ? 1 : -1;
      var ga = isGeoAnchor(a) ? 1 : 0, gb = isGeoAnchor(b) ? 1 : 0;
      if (ga !== gb) return ga - gb;
      return String(a.id || '').localeCompare(String(b.id || ''));
    });
  }

  function groupByPlace(anchors) {
    var map = new Map();
    anchors.forEach(function (anchor) {
      var key = placeKeyOf(anchor);
      if (!key) return;
      if (!map.has(key)) {
        map.set(key, {
          key: key,
          placeName: String(anchor.placeName || anchor.name || key),
          region: String(anchor.region || ''),
          anchors: []
        });
      }
      var group = map.get(key);
      group.anchors.push(anchor);
      if (anchor.placeName && (group.placeName === key || !group.placeName)) group.placeName = String(anchor.placeName);
      if (!group.region && anchor.region) group.region = String(anchor.region);
    });
    map.forEach(function (group) { group.anchors = sortChronologically(group.anchors); });
    // 多点位（跨科/跨时期）地点优先，便于默认展示完整知识点串。
    return Array.from(map.values()).sort(function (a, b) {
      if (b.anchors.length !== a.anchors.length) return b.anchors.length - a.anchors.length;
      return a.placeName.localeCompare(b.placeName, 'zh-CN');
    });
  }

  function groupByRegion(anchors) {
    var map = new Map();
    anchors.forEach(function (anchor) {
      var region = String(anchor.region || '').trim() || '未标注地区';
      if (!map.has(region)) map.set(region, []);
      map.get(region).push(anchor);
    });
    return Array.from(map.entries()).sort(function (a, b) {
      if (a[0] === '未标注地区') return 1;
      if (b[0] === '未标注地区') return -1;
      return a[0].localeCompare(b[0], 'zh-CN');
    }).map(function (entry) {
      return { region: entry[0], anchors: sortChronologically(entry[1]) };
    });
  }

  function filteredAnchors() {
    return state.anchors.filter(function (anchor) {
      var layer = norm(anchor.layer);
      if (state.layer === 'history') {
        if (!(layer === 'history' || layer === '历史' || layer === 'both' || layer === '双科' || !isGeoAnchor(anchor))) return false;
      } else if (state.layer === 'geo') {
        if (!((isGeoAnchor(anchor) && !isLandformAnchor(anchor)) || layer === 'both' || layer === '双科')) return false;
      } else if (state.layer === 'landform') {
        if (!isLandformAnchor(anchor)) return false;
      }
      // 时期/朝代/政权筛选只作用于历史类锚点；地貌与季风图层按地貌本身浏览。
      if (state.layer !== 'landform') {
        if (state.eraKey && !isGeoAnchor(anchor) && !eraMatches(anchor, state.eraKey)) return false;
        if (state.dynasty && !dynastyMatches(anchor, state.dynasty)) return false;
        if (state.selectedPolity && String(anchor.polity || '').trim() !== state.selectedPolity) return false;
      }
      if (state.region && String(anchor.region || '') !== state.region) return false;
      // 专题主题筛选：生活习惯/特色建筑按 dim，地貌/季风按 geoFeature.type。
      if (state.theme) {
        if (state.theme === '生活习惯' || state.theme === '特色建筑') {
          if (String(anchor.dim || '') !== state.theme) return false;
        } else {
          var gf = anchor.geoFeature;
          if (!gf || String(gf.type || '') !== state.theme) return false;
        }
      }
      // 人文专题卡片点击联动：按维度筛地图锚点（anchor.dim 与专题 dim 同口径）。
      if (state.linkedHumDim && String(anchor.dim || '') !== state.linkedHumDim) return false;
      var query = state.query.trim().toLowerCase();
      if (query) {
        var haystack = [anchor.name, anchor.summary, anchor.placeName, anchor.dynasty, anchor.era]
          .map(function (v) { return String(v == null ? '' : v).toLowerCase(); }).join('\n');
        if (haystack.indexOf(query) < 0) return false;
      }
      return true;
    });
  }

  /* ---------------- 内联 SVG 标记图标（仅 data:image/svg+xml） ---------------- */
  function markerIconSvg(kind, selected) {
    var halo = selected ? '<circle cx="18" cy="18" r="16" fill="rgba(37,99,235,0.22)"/>' : '';
    var shape;
    if (kind === 'pending') {
      shape = '<circle cx="18" cy="18" r="9" fill="#FFFFFF" stroke="#6B7280" stroke-width="2" stroke-dasharray="3 2"/>';
    } else if (kind === 'both') {
      // 外环赭石 + 内圆青绿，同心双环，不靠混色。
      shape = '<circle cx="18" cy="18" r="11" fill="#B45309"/><circle cx="18" cy="18" r="6" fill="#0F766E"/>';
    } else if (kind === 'landform') {
      shape = '<rect x="10" y="10" width="16" height="16" rx="2" fill="#0F766E" stroke="#FFFFFF" stroke-width="2" transform="rotate(45 18 18)"/>';
    } else if (kind === 'geo') {
      shape = '<circle cx="18" cy="18" r="9" fill="#0F766E" stroke="#FFFFFF" stroke-width="2"/>';
    } else {
      shape = '<circle cx="18" cy="18" r="9" fill="#B45309" stroke="#FFFFFF" stroke-width="2"/>';
    }
    var svg = '<svg xmlns="http://www.w3.org/2000/svg" width="36" height="36" viewBox="0 0 36 36">' + halo + shape + '</svg>';
    return 'data:image/svg+xml,' + encodeURIComponent(svg);
  }

  /* ---------------- 卡片与索引渲染 ---------------- */
  function topicLink(anchor) {
    var topicId = typeof anchor.topicId === 'string' ? anchor.topicId.trim() : '';
    if (!topicId) return el('span', { class: 'atlas-no-link', text: '讲解待补充' });
    var subject = typeof anchor.subject === 'string' && anchor.subject.trim() ? anchor.subject.trim() : 'history';
    return el('a', {
      class: 'atlas-topic-link',
      href: 'explore/index.html?subject=' + encodeURIComponent(subject) + '#' + encodeURIComponent(topicId),
      text: '查看讲解 →'
    });
  }

  // 照片只接受本地白名单路径：零外链图床，避免任何外部图片请求。
  function safePhotoFile(file) {
    var path = typeof file === 'string' ? file.trim() : '';
    if (!/^assets\/photos\/[A-Za-z0-9_-]+\.(jpg|jpeg|png|webp)$/i.test(path)) return '';
    if (path.indexOf('..') >= 0 || /[\\:]/.test(path)) return '';
    return path;
  }

  function photoCreditText(photo) {
    return '图：' + String(photo.credit || '署名待补充') + ' · ' +
      String(photo.license || '许可待补充') + ' · ' + String(photo.source || '来源待补充');
  }

  function buildFigureRow(figures) {
    if (!Array.isArray(figures) || !figures.length) return null;
    var row = el('div', { class: 'atlas-figure-row' }, [
      el('span', { class: 'atlas-figure-label', text: '相关人物' })
    ]);
    figures.forEach(function (name) {
      row.append(el('span', { class: 'atlas-figure-tag', text: String(name) }));
    });
    return row;
  }

  function buildGeoFeature(feature) {
    if (!feature || typeof feature !== 'object') return null;
    return el('div', { class: 'atlas-geo-feature' }, [
      el('span', { class: 'atlas-geo-type', text: String(feature.type || '地貌') }),
      el('strong', { class: 'atlas-geo-name', text: String(feature.name || '地貌与季风') }),
      feature.desc ? el('p', { class: 'atlas-geo-desc', text: String(feature.desc) }) : null
    ]);
  }

  function buildPhoto(photo) {
    if (!photo || typeof photo !== 'object') return null;
    var file = safePhotoFile(photo.file);
    if (!file) return null;
    var caption = String(photo.caption || '实景照片');
    var frame = el('button', {
      type: 'button',
      class: 'atlas-photo-frame',
      'aria-label': '查看大图：' + caption,
      on: function () { openLightbox(photo); }
    }, [
      el('img', {
        src: file,
        alt: caption,
        loading: 'lazy',
        decoding: 'async'
      })
    ]);
    return el('figure', { class: 'atlas-photo' }, [
      frame,
      el('figcaption', { class: 'atlas-photo-caption' }, [
        el('span', { class: 'atlas-photo-title', text: caption }),
        el('span', { class: 'atlas-photo-credit', text: photoCreditText(photo) })
      ])
    ]);
  }

  function buildTimelineItem(anchor, compact) {
    var kind = anchorKind(anchor);
    var focused = state.focusedAnchorId && String(state.focusedAnchorId) === String(anchor.id);
    var item = el('li', {
      class: 'atlas-timeline-item is-' + kind + (isLandformAnchor(anchor) ? ' is-landform' : '') +
        (focused ? ' is-focused' : '')
    });
    var kickerParts = [anchor.placeName || placeKeyOf(anchor)];
    var year = yearOf(anchor);
    if (year !== null && year !== undefined) kickerParts.push(formatYear(year));
    if (anchor.polity) kickerParts.push(String(anchor.polity));
    kickerParts.push(anchor.era || anchor.eraKey || '时期待补充', subjectLabel(anchor));
    item.append(el('div', { class: 'atlas-timeline-head' }, [
      el('i', { class: 'atlas-dot atlas-dot--' + kind, 'aria-hidden': 'true' }),
      el('div', null, [
        el('p', { class: 'atlas-timeline-kicker', text: kickerParts.filter(Boolean).join(' · ') }),
        el('h4', { class: 'atlas-timeline-name', text: String(anchor.name || '未命名知识点') })
      ])
    ]));
    if (anchor.summary) {
      var summary = String(anchor.summary);
      item.append(el('p', {
        class: 'atlas-timeline-summary',
        text: compact && summary.length > 54 ? summary.slice(0, 54) + '…' : summary
      }));
    }
    var figures = buildFigureRow(anchor.figures);
    if (figures) item.append(figures);
    var feature = buildGeoFeature(anchor.geoFeature);
    if (feature) item.append(feature);
    var photo = buildPhoto(anchor.photo);
    if (photo) item.append(photo);
    var badges = el('div', { class: 'atlas-badge-row' });
    if (showAiBadge(anchor)) badges.append(el('span', { class: 'atlas-badge atlas-badge--ai', text: 'AI 辅助生成' }));
    badges.append(el('span', {
      class: 'atlas-badge ' + (isApproved(anchor) ? 'atlas-badge--approved' : 'atlas-badge--pending'),
      text: isApproved(anchor) ? '已校对' : '待校对'
    }));
    if (anchor.dim) badges.append(el('span', { class: 'atlas-badge atlas-badge--dim', text: String(anchor.dim) }));
    item.append(badges, topicLink(anchor));
    return item;
  }

  function buildPlaceCard(groups, compact) {
    if (!groups.length) {
      return el('p', {
        class: 'atlas-empty',
        text: state.dataError ? 'data/atlas.json 尚未生成，当前显示空索引。' : '当前筛选条件下暂无锚点，请调整筛选条件。'
      });
    }
    var group = groups.filter(function (g) { return g.key === state.selectedPlaceKey; })[0] || groups[0];
    state.selectedPlaceKey = group.key;
    var card = el('div', { class: 'atlas-place-card' }, [
      el('div', { class: 'atlas-place-head' }, [
        el('h3', { class: 'atlas-place-title', text: group.placeName }),
        el('p', {
          class: 'atlas-place-meta',
          text: [group.region || '地区待补充', group.anchors.length + ' 个知识点', '跨时期、跨两科知识点串'].join(' · ')
        })
      ]),
      el('ol', { class: 'atlas-timeline' }, group.anchors.map(function (anchor) {
        return buildTimelineItem(anchor, compact);
      }))
    ]);
    if (group.anchors.length === 1) {
      card.append(el('p', { class: 'atlas-place-note', text: '该地点当前仅收录单一学科锚点，另一学科待补充。' }));
    }
    return card;
  }

  function renderIndex(container, anchors, className) {
    if (!anchors.length) {
      container.append(el('p', {
        class: 'atlas-empty',
        text: state.dataError ? 'data/atlas.json 尚未生成，当前显示空索引。' : '当前筛选条件下暂无锚点。'
      }));
      return;
    }
    var index = el('div', { class: className });
    groupByRegion(anchors).forEach(function (group) {
      var section = el('section', { class: 'atlas-index-group' }, [
        el('h3', null, [document.createTextNode(group.region), el('span', { text: group.anchors.length + ' 条' })])
      ]);
      var items = el('div', { class: 'atlas-index-items' });
      group.anchors.forEach(function (anchor) {
        var kind = anchorKind(anchor);
        var key = placeKeyOf(anchor);
        var meta = [anchor.placeName || key, anchor.era || anchor.eraKey || '时期待补充', isApproved(anchor) ? '已校对' : '待校对']
          .filter(Boolean).join(' · ');
        var button = el('button', {
          type: 'button',
          class: 'atlas-index-item is-' + kind + (state.selectedPlaceKey === key ? ' is-selected' : ''),
          on: function () { selectPlace(key, anchor.id); }
        }, [
          el('span', { class: 'atlas-index-item-top' }, [
            el('i', { class: 'atlas-dot atlas-dot--' + kind, 'aria-hidden': 'true' }),
            document.createTextNode(meta)
          ]),
          el('strong', { text: String(anchor.name || '未命名知识点') })
        ]);
        if (anchor.summary) button.append(el('small', { text: String(anchor.summary) }));
        items.append(button);
      });
      section.append(items);
      index.append(section);
    });
    container.append(index);
  }

  function buildFallbackNotice() {
    var notice = el('div', { class: 'atlas-fallback-notice' }, [
      el('h2', { text: '世界地图底图未启用 · 当前为知识点浏览模式' }),
      el('p', {
        text: state.dataError ||
          '世界地图含海外区域，按国界领土合规要求须由持证地图服务提供底图。可按地区浏览全部锚点，点击任一条即在右侧查看该地点的跨科知识点串。'
      })
    ]);
    if (state.fallbackReason) notice.append(el('p', { text: state.fallbackReason }));

    var input = el('input', {
      id: 'atlas-map-key-input', type: 'password', autocomplete: 'off', spellcheck: 'false',
      placeholder: '粘贴腾讯位置服务 JavaScript API GL Web 端 Key', 'aria-label': '自备合规地图 Key'
    });
    var form = el('form', { class: 'atlas-map-key-form' }, [
      el('label', { class: 'atlas-map-key-label', text: '自助启用世界地图（自备合规 Key）' }, [
        el('div', { class: 'atlas-map-key-row' }, [
          input,
          el('button', { type: 'submit', class: 'atlas-map-key-btn', text: '启用世界地图' })
        ])
      ]),
      el('p', {
        class: 'atlas-map-key-note',
        text: 'Key 仅保存在当前页面内存，不写 localStorage / Cookie、不上传、不写入仓库；刷新即清空。个人使用请在腾讯位置服务控制台配置 Referer 白名单。'
      })
    ]);
    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      enableMap(input.value);
    });
    notice.append(form);

    var help = el('details', { class: 'atlas-config-help' }, [
      el('summary', { text: '如何申请 Key 并长期配置' }),
      el('ol', null, [
        el('li', null, [
          document.createTextNode('打开 '),
          el('a', { href: 'https://lbs.qq.com/', target: '_blank', rel: 'noopener noreferrer', text: '腾讯位置服务开放平台' }),
          document.createTextNode(' → 控制台 → 应用管理 → 创建应用 → 添加 Key，类型选「JavaScript API GL」，并设置 Referer 白名单。')
        ]),
        el('li', { text: '临时启用：直接在上框粘贴 Key 并点击「启用世界地图」，仅本次会话有效。' }),
        el('li', { text: '长期启用：替换 assets/atlas.js 中的 MAP_KEY 占位符后刷新页面；切勿将真实 Key 提交到公开仓库。' }),
        el('li', null, [
          document.createTextNode('海外覆盖不足时可改用国家地理信息公共服务平台「天地图」，详见 '),
          el('a', { href: 'about.html', 'data-no-subject': '', text: '配置说明' }),
          document.createTextNode('。')
        ])
      ])
    ]);
    notice.append(help);
    return notice;
  }

  function showPopover(anchor) {
    var pop = dom.popover;
    clear(pop);
    pop.append(
      el('div', { class: 'atlas-popover-head' }, [
        el('h3', { text: String(anchor.placeName || anchor.name || '地点') }),
        el('button', {
          type: 'button', class: 'atlas-popover-close', 'aria-label': '关闭弹卡', text: '×',
          on: hidePopover
        })
      ]),
      el('p', {
        class: 'atlas-popover-meta',
        text: [anchor.era || anchor.eraKey || '时期待补充', subjectLabel(anchor), anchor.region || ''].filter(Boolean).join(' · ')
      }),
      el('p', { class: 'atlas-popover-text', text: String(anchor.summary || anchor.name || '') }),
      buildFigureRow(anchor.figures) || document.createDocumentFragment(),
      buildPhoto(anchor.photo) || document.createDocumentFragment(),
      el('div', { class: 'atlas-popover-actions' }, [
        el('button', {
          type: 'button', text: '查看溯源',
          on: function () { selectPlace(placeKeyOf(anchor), anchor.id); }
        }),
        topicLink(anchor)
      ])
    );
    pop.hidden = false;
  }

  function hidePopover() {
    dom.popover.hidden = true;
  }

  function buildHistoryTopicIndex(topics) {
    return topics.filter(function (topic) {
      return topic && topic.subject === 'history' && typeof topic.id === 'string' &&
        /^cnh_/.test(topic.id) && Number(topic.grade) <= 9;
    }).map(function (topic) {
      var text = String(topic.name || '');
      var dynasties = DYNASTY_RULES.filter(function (rule) { return rule[1].test(text); })
        .map(function (rule) { return rule[0]; });
      // 兜底：未匹配到朝代规则的近代史专题归入「清」，保持检索连贯
      if (!dynasties.length && /鸦片战争|洋务运动|甲午|戊戌|义和团|八国联军/.test(text)) dynasties = ['清'];
      return { id: topic.id, name: String(topic.name || ''), chapter: String(topic.chapter || ''), dynasties: dynasties };
    });
  }

  function matchingHistoryTopics() {
    var tokens = dynastyTokens(state.dynasty);
    if (!tokens.length) return [];
    return state.historyTopics.filter(function (topic) {
      return topic.dynasties.some(function (d) { return tokens.indexOf(d) >= 0; });
    }).sort(function (a, b) {
      var ia = DYNASTY_ORDER.indexOf(a.dynasties[0]), ib = DYNASTY_ORDER.indexOf(b.dynasties[0]);
      if (ia !== ib) return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
      return a.id.localeCompare(b.id);
    });
  }

  function renderDynastyResults() {
    var box = dom.dynastyResults;
    if (!box) return;
    clear(box);
    if (!state.dynasty.trim()) {
      box.hidden = true;
      return;
    }
    var list = matchingHistoryTopics();
    box.hidden = false;
    box.append(el('h3', { class: 'atlas-dynasty-results-title', text: '「' + state.dynasty.trim() + '」朝代与时期知识点速查' }));
    if (!list.length) {
      box.append(el('p', { class: 'atlas-empty', text: '本库暂未收录该时期知识点，可尝试「汉」「唐」「宋」「明」「清」「近现代」等。' }));
      return;
    }
    box.append(el('p', { class: 'atlas-dynasty-results-meta', text: '共 ' + list.length + ' 条中国史知识点，点击直达讲解' }));
    var ul = el('ul', { class: 'atlas-dynasty-list' });
    list.slice(0, 12).forEach(function (topic) {
      ul.append(el('li', null, [
        el('span', { class: 'atlas-dynasty-tag', text: topic.dynasties.join('·') }),
        el('a', {
          class: 'atlas-dynasty-link',
          href: 'explore/index.html?subject=history#' + encodeURIComponent(topic.id),
          text: topic.name
        })
      ]));
    });
    box.append(ul);
    if (list.length > 12) {
      box.append(el('p', { class: 'atlas-dynasty-more', text: '仅显示前 12 条，可在「知识点 → 历史」中按章节浏览全部。' }));
    }
  }

  /* ---------------- 人文地理专题 ---------------- */
  function humReviewMeta(card) {
    var raw = String(card && card.reviewStatus || '').trim();
    var label = HUM_REVIEW_LABEL[raw];
    if (label) return { ok: label.ok, text: label.text, ai: Boolean(label.ai) };
    return { ok: ['approved', 'reviewed', 'verified', 'checked', '已校对'].indexOf(norm(raw)) >= 0,
      text: raw || '校对状态待补充', ai: false };
  }

  function humanitiesMatches(card) {
    if (!card || typeof card !== 'object') return false;
    if (state.humDim && String(card.dim || '') !== state.humDim) return false;
    if (state.humRegion && String(card.region || '') !== state.humRegion) return false;
    var query = state.humQuery.trim().toLowerCase();
    if (query) {
      var fields = [card.title, card.summary, card.dim, card.region, card.source, card.curriculumBasis]
        .concat(Array.isArray(card.facts) ? card.facts : []);
      var haystack = fields.map(function (v) { return String(v == null ? '' : v).toLowerCase(); }).join('\n');
      if (haystack.indexOf(query) < 0) return false;
    }
    return true;
  }

  function filteredHumanities() {
    return state.humanities.filter(humanitiesMatches);
  }

  function humTopicLink(card) {
    var topicId = typeof card.topicId === 'string' ? card.topicId.trim() : '';
    if (!topicId) return el('span', { class: 'atlas-no-link', text: '讲解待补充' });
    return el('a', {
      class: 'atlas-hum-link',
      href: 'explore/index.html?subject=geography#' + encodeURIComponent(topicId),
      text: '查看讲解 →'
    });
  }

  function humCard(card) {
    var dim = String(card.dim || '未分维度');
    var dimClass = HUM_DIM_CLASS[dim] || 'hum-dim-other';
    var linked = Boolean(dim) && state.linkedHumDim === dim;
    var node = el('article', {
      class: 'atlas-hum-card ' + dimClass + (linked ? ' is-linked' : ''),
      'data-hum-dim': dim,
      tabindex: '0',
      role: 'button',
      'aria-pressed': linked ? 'true' : 'false',
      'aria-label': (linked ? '取消按维度联动：' : '按维度联动筛选地图：') + dim + '，' + String(card.title || '未命名专题')
    });
    node.append(el('div', { class: 'atlas-hum-card-top' }, [
      el('span', { class: 'atlas-hum-dim-tag', text: dim }),
      el('span', { class: 'atlas-hum-region-tag', text: String(card.region || '地区待补充') })
    ]));
    node.append(el('h3', { class: 'atlas-hum-title', text: String(card.title || '未命名专题') }));
    if (card.summary) node.append(el('p', { class: 'atlas-hum-lede-card', text: String(card.summary) }));
    if (Array.isArray(card.facts) && card.facts.length) {
      var facts = el('ul', { class: 'atlas-hum-facts' });
      card.facts.forEach(function (fact) {
        facts.append(el('li', { text: String(fact) }));
      });
      node.append(facts);
    }
    var meta = [];
    if (card.source) meta.push(String(card.source));
    if (card.curriculumBasis) meta.push(String(card.curriculumBasis));
    if (meta.length) node.append(el('p', { class: 'atlas-hum-meta', text: meta.join(' · ') }));

    var review = humReviewMeta(card);
    var badges = el('div', { class: 'atlas-badge-row' });
    if (card.aiGenerated || review.ai) badges.append(el('span', { class: 'atlas-badge atlas-badge--ai', text: 'AI 辅助生成' }));
    badges.append(el('span', {
      class: 'atlas-badge ' + (review.ok ? 'atlas-badge--approved' : 'atlas-badge--pending'),
      text: review.text
    }));
    if (card.reviewer) badges.append(el('span', { class: 'atlas-badge', text: '校对：' + String(card.reviewer) }));
    node.append(badges);

    var actions = el('div', { class: 'atlas-hum-actions' }, [
      el('button', {
        type: 'button',
        class: 'atlas-hum-link-btn',
        'aria-pressed': linked ? 'true' : 'false',
        text: linked ? '取消地图联动' : '联动筛选地图',
        on: function (event) {
          if (event && typeof event.stopPropagation === 'function') event.stopPropagation();
          toggleHumDim(dim);
        }
      }),
      humTopicLink(card)
    ]);
    node.append(actions);
    node.addEventListener('click', function (event) {
      var target = event && event.target;
      if (target && typeof target.closest === 'function' && target.closest('a, button')) return;
      if (target && (target.tagName === 'A' || target.tagName === 'BUTTON')) return;
      toggleHumDim(dim);
    });
    node.addEventListener('keydown', function (event) {
      if (!event || (event.key !== 'Enter' && event.key !== ' ')) return;
      var target = event.target;
      if (target && typeof target.closest === 'function' && target.closest('a, button')) return;
      event.preventDefault();
      toggleHumDim(dim);
    });
    return node;
  }

  function renderHumLinkActive() {
    var box = dom.humLinkActive;
    if (!box) return;
    clear(box);
    if (!state.linkedHumDim) {
      box.hidden = true;
      return;
    }
    box.hidden = false;
    box.append(
      el('span', {
        text: '地图联动：人文维度「' + state.linkedHumDim + '」（' + filteredAnchors().length + ' 个锚点）'
      }),
      el('button', {
        type: 'button',
        text: '取消联动',
        on: function () { toggleHumDim(state.linkedHumDim); }
      })
    );
  }

  function toggleHumDim(dim) {
    var value = String(dim || '').trim();
    if (!value) return;
    state.linkedHumDim = state.linkedHumDim === value ? null : value;
    // 联动时若停在地貌图层，切回双科叠加，确保关联维度锚点可见。
    if (state.linkedHumDim && state.layer === 'landform') {
      state.layer = 'both';
      dom.layerButtons.forEach(function (button) {
        var on = (button.dataset.layer || '') === 'both';
        button.setAttribute('aria-pressed', on ? 'true' : 'false');
        button.classList.toggle('on', on);
      });
      updateEraAvailability();
    }
    renderAll();
    renderHumanities();
  }

  function renderHumanities() {
    if (!dom.humGrid) return;
    clear(dom.humGrid);
    var list = filteredHumanities();
    var countParts = [];
    if (state.humError) countParts.push('专题数据未加载');
    else countParts.push('共 ' + list.length + ' 张专题');
    if (state.humDim) countParts.push(state.humDim);
    if (state.humRegion) countParts.push(state.humRegion);
    dom.humCount.textContent = countParts.join(' · ');
    renderHumLinkActive();
    if (state.humError) {
      dom.humGrid.append(el('p', {
        class: 'atlas-empty',
        text: 'data/humanities.json 未加载（' + state.humError + '），专题暂不可用。'
      }));
      return;
    }
    if (!list.length) {
      dom.humGrid.append(el('p', {
        class: 'atlas-empty',
        text: '当前筛选条件下暂无专题，请调整维度、地区或关键词。'
      }));
      return;
    }
    list.forEach(function (card) { dom.humGrid.append(humCard(card)); });
  }

  /* ---------------- 历史年表 ---------------- */
  function chronMatches(entry) {
    if (state.chronType && String(entry.type || '') !== state.chronType) return false;
    if (state.chronRegion && String(entry.region || '') !== state.chronRegion) return false;
    if (state.chronYear !== null) {
      var start = Number(entry.startYear), end = Number(entry.endYear);
      if (!Number.isFinite(start) || !Number.isFinite(end)) return false;
      if (!(start <= state.chronYear && state.chronYear <= end)) return false;
    }
    var query = norm(state.chronQuery);
    if (query) {
      var fields = [entry.name, entry.region, entry.capital, entry.summary, entry.type]
        .concat(Array.isArray(entry.figures) ? entry.figures : [])
        .concat(Array.isArray(entry.events) ? entry.events : []);
      var haystack = fields.map(norm).join('\n');
      if (haystack.indexOf(query) < 0) return false;
    }
    return true;
  }

  function filteredChronology() {
    return state.chronology.filter(function (entry) {
      return entry && typeof entry === 'object' && chronMatches(entry);
    }).sort(function (a, b) {
      var sa = Number(a.startYear), sb = Number(b.startYear);
      if (Number.isFinite(sa) && Number.isFinite(sb) && sa !== sb) return sa - sb;
      return String(a.id || '').localeCompare(String(b.id || ''));
    });
  }

  function isChronApproved(entry) {
    return ['approved', 'reviewed', 'verified', 'checked', '已校对'].indexOf(norm(entry.reviewStatus)) >= 0;
  }

  function chronBadges(entry) {
    var badges = el('div', { class: 'atlas-badge-row' });
    if (entry.aiGenerated || norm(entry.reviewStatus) === 'ai_draft') {
      badges.append(el('span', { class: 'atlas-badge atlas-badge--ai', text: 'AI 辅助生成' }));
    }
    badges.append(el('span', {
      class: 'atlas-badge ' + (isChronApproved(entry) ? 'atlas-badge--approved' : 'atlas-badge--pending'),
      text: isChronApproved(entry) ? '已校对' : '待校对'
    }));
    if (entry.reviewer) badges.append(el('span', { class: 'atlas-badge', text: '校对：' + String(entry.reviewer) }));
    return badges;
  }

  function togglePolityFilter(polity) {
    var name = String(polity || '').trim();
    if (!name) return;
    state.selectedPolity = state.selectedPolity === name ? null : name;
    // 联动时若停在地貌图层，切回双科叠加，确保关联锚点可见。
    if (state.selectedPolity && state.layer === 'landform') {
      state.layer = 'both';
      dom.layerButtons.forEach(function (button) {
        var on = (button.dataset.layer || '') === 'both';
        button.setAttribute('aria-pressed', on ? 'true' : 'false');
        button.classList.toggle('on', on);
      });
      updateEraAvailability();
    }
    renderAll();
  }

  function chronCard(entry) {
    var name = String(entry.name || '').trim();
    var linked = Boolean(name) && state.selectedPolity === name;
    var card = el('li', { class: 'atlas-chron-item' + (linked ? ' is-linked' : '') });
    card.append(el('div', { class: 'atlas-chron-head-row' }, [
      el('span', { class: 'atlas-chron-type-tag', text: String(entry.type || '政权') }),
      el('h3', { class: 'atlas-chron-name', text: name || '未命名政权' }),
      el('span', { class: 'atlas-chron-years', text: yearRangeText(entry.startYear, entry.endYear) })
    ]));
    var meta = [];
    if (entry.region) meta.push('地区：' + String(entry.region));
    if (entry.capital) meta.push('都城：' + String(entry.capital));
    if (meta.length) card.append(el('p', { class: 'atlas-chron-meta', text: meta.join(' · ') }));

    var figures = buildFigureRow(entry.figures);
    if (figures) card.append(figures);
    if (Array.isArray(entry.events) && entry.events.length) {
      var events = el('div', { class: 'atlas-event-row' }, [
        el('span', { class: 'atlas-event-label', text: '重要事件' })
      ]);
      entry.events.forEach(function (event) {
        events.append(el('span', { class: 'atlas-event-tag', text: String(event) }));
      });
      card.append(events);
    }
    if (entry.summary) card.append(el('p', { class: 'atlas-chron-summary', text: String(entry.summary) }));
    card.append(chronBadges(entry));

    var actions = el('div', { class: 'atlas-chron-actions' });
    actions.append(el('button', {
      type: 'button',
      class: 'atlas-chron-filter',
      'aria-pressed': linked ? 'true' : 'false',
      text: linked ? '取消地图联动' : '联动筛选地图',
      on: function (event) {
        if (event && typeof event.stopPropagation === 'function') event.stopPropagation();
        togglePolityFilter(name);
      }
    }));
    var topicId = typeof entry.topicId === 'string' ? entry.topicId.trim() : '';
    if (topicId) {
      actions.append(el('a', {
        class: 'atlas-chron-link',
        href: 'explore/index.html?subject=history#' + encodeURIComponent(topicId),
        text: '查看讲解 →'
      }));
    } else {
      actions.append(el('span', { class: 'atlas-no-link', text: '讲解待补充' }));
    }
    card.append(actions);
    card.addEventListener('click', function (event) {
      var target = event && event.target;
      if (target && typeof target.closest === 'function' && target.closest('a, button')) return;
      if (target && (target.tagName === 'A' || target.tagName === 'BUTTON')) return;
      togglePolityFilter(name);
    });
    return card;
  }

  function renderChronology() {
    if (!dom.chronList) return;
    clear(dom.chronList);
    var list = filteredChronology();
    var countParts = [];
    if (state.chronoError) countParts.push('年表数据未加载');
    else countParts.push('共 ' + list.length + ' 条年表');
    if (state.chronType) countParts.push(state.chronType);
    if (state.chronRegion) countParts.push(state.chronRegion);
    if (state.chronYear !== null) countParts.push(formatYear(state.chronYear));
    dom.chronCount.textContent = countParts.join(' · ');
    if (state.chronoError) {
      dom.chronList.append(el('li', {
        class: 'atlas-empty',
        text: 'data/chronology.json 未加载（' + state.chronoError + '），年表暂不可用。'
      }));
      return;
    }
    if (!list.length) {
      dom.chronList.append(el('li', {
        class: 'atlas-empty',
        text: '当前筛选条件下暂无年表条目，请调整类型、地区、年份或搜索词。'
      }));
      return;
    }
    list.forEach(function (entry) { dom.chronList.append(chronCard(entry)); });
  }

  function setChronYear(value) {
    var raw = String(value == null ? '' : value).trim();
    if (!raw) {
      state.chronYear = null;
      dom.chronYear.value = '';
      dom.chronYearRange.value = String(Number(dom.chronYearRange.min) || 0);
      return;
    }
    var parsed = Number(raw);
    if (!Number.isFinite(parsed)) return;
    var year = Math.trunc(parsed);
    state.chronYear = year;
    dom.chronYear.value = String(year);
    var min = Number(dom.chronYearRange.min), max = Number(dom.chronYearRange.max);
    if (Number.isFinite(min) && Number.isFinite(max)) {
      dom.chronYearRange.value = String(Math.min(max, Math.max(min, year)));
    }
  }

  function initChronYearRange() {
    if (!dom.chronYear || !dom.chronYearRange) return;
    var years = [];
    state.chronology.forEach(function (entry) {
      var start = Number(entry.startYear), end = Number(entry.endYear);
      if (Number.isFinite(start)) years.push(start);
      if (Number.isFinite(end)) years.push(end);
    });
    var min = years.length ? Math.min.apply(null, years) : -2100;
    var max = years.length ? Math.max.apply(null, years) : 2020;
    dom.chronYearRange.min = String(min);
    dom.chronYearRange.max = String(max);
    dom.chronYearRange.value = String(min);
    dom.chronYear.setAttribute('min', String(min));
    dom.chronYear.setAttribute('max', String(max));
    dom.chronYearNote.textContent = '年份留空显示全部；可选 ' + formatYear(min) + ' 至 ' + formatYear(max) +
      '；命中规则：起始年 ≤ 输入年份 ≤ 结束年。';
  }

  function renderStats() {
    if (!dom.stats) return;
    clear(dom.stats);
    var landforms = state.anchors.filter(isLandformAnchor).length;
    var photoFiles = {};
    state.anchors.forEach(function (anchor) {
      var file = anchor && anchor.photo ? safePhotoFile(anchor.photo.file) : '';
      if (file) photoFiles[file] = true;
    });
    var placeMap = new Map();
    state.anchors.forEach(function (anchor) {
      var key = placeKeyOf(anchor);
      if (!placeMap.has(key)) placeMap.set(key, []);
      placeMap.get(key).push(anchor);
    });
    var shared = 0;
    placeMap.forEach(function (list) {
      var hasHistory = list.some(function (a) { return String(a.subject || '') === 'history'; });
      var hasGeography = list.some(function (a) { return String(a.subject || '') === 'geography'; });
      if (hasHistory && hasGeography) shared++;
    });
    var parts = [
      state.anchors.length + ' 个锚点',
      state.chronology.length + ' 条年表',
      state.humanities.length + ' 张人文专题',
      landforms + ' 处地貌季风',
      Object.keys(photoFiles).length + ' 张 CC 署名实景',
      shared + ' 处双科同址'
    ];
    parts.forEach(function (part, index) {
      if (index) dom.stats.append(document.createTextNode(' · '));
      dom.stats.append(el('span', { class: 'atlas-stat', text: part }));
    });
  }

  function renderPolityActive() {
    if (!dom.polityActive) return;
    clear(dom.polityActive);
    if (!state.selectedPolity) {
      dom.polityActive.hidden = true;
      return;
    }
    dom.polityActive.hidden = false;
    dom.polityActive.append(
      el('span', {
        text: '年表联动：' + state.selectedPolity + '（' + filteredAnchors().length + ' 个锚点）'
      }),
      el('button', {
        type: 'button',
        text: '取消联动',
        on: function () { togglePolityFilter(state.selectedPolity); }
      })
    );
  }

  /* ---------------- 照片大图弹层 ---------------- */
  function openLightbox(photo) {
    if (!dom.lightbox) return;
    var file = safePhotoFile(photo && photo.file);
    if (!file) return;
    var caption = String(photo.caption || '实景照片');
    dom.lightboxImg.setAttribute('src', file);
    dom.lightboxImg.setAttribute('alt', caption);
    dom.lightboxTitle.textContent = caption;
    dom.lightboxCaption.textContent = caption;
    dom.lightboxCredit.textContent = photoCreditText(photo);
    dom.lightbox.hidden = false;
    dom.lightboxClose.focus();
  }

  function closeLightbox() {
    if (!dom.lightbox || dom.lightbox.hidden) return;
    dom.lightbox.hidden = true;
    dom.lightboxImg.removeAttribute('src');
  }

  function renderAll() {
    var list = filteredAnchors();
    var groups = groupByPlace(list);
    if (!groups.some(function (g) { return g.key === state.selectedPlaceKey; })) {
      state.selectedPlaceKey = groups.length ? groups[0].key : null;
      state.focusedAnchorId = null;
    }
    dom.summary.textContent = '当前显示 ' + list.length + ' 个锚点 · ' + groups.length + ' 处地点' +
      (state.theme ? ' · 主题「' + state.theme + '」' : '') +
      (state.dynasty.trim() ? ' · 朝代「' + state.dynasty.trim() + '」' : '') +
      (state.selectedPolity ? ' · 政权联动「' + state.selectedPolity + '」' : '') +
      (state.linkedHumDim ? ' · 人文维度联动「' + state.linkedHumDim + '」' : '') +
      (state.dataError ? '（' + state.dataError + '）' : '');
    renderStats();
    renderPolityActive();
    renderHumLinkActive();
    renderMapStatus();
    renderChronology();

    if (state.mode === 'fallback') {
      var scrollTop = dom.stage.scrollTop;
      clear(dom.stage);
      dom.stage.append(buildFallbackNotice());
      renderIndex(dom.stage, list, 'atlas-fallback-index');
      dom.stage.scrollTop = scrollTop;
    } else {
      updateMarkers(list);
    }

    clear(dom.sidebarBody);
    dom.sidebarBody.append(buildPlaceCard(groups, false));
    clear(dom.mobileCard);
    dom.mobileCard.append(buildPlaceCard(groups, true));
    clear(dom.drawerList);
    renderIndex(dom.drawerList, list, 'atlas-fallback-index');
    renderDynastyResults();
  }

  function selectPlace(key, anchorId) {
    state.selectedPlaceKey = key;
    state.focusedAnchorId = anchorId || null;
    renderAll();
  }

  /* ---------------- 合规地图按需加载 ---------------- */
  function loadTMapSdk() {
    return new Promise(function (resolve, reject) {
      if (window.TMap && window.TMap.Map) {
        resolve(window.TMap);
        return;
      }
      var script = document.createElement('script');
      script.src = SDK_URL + encodeURIComponent(currentMapKey());
      script.async = true;
      var timer = window.setTimeout(function () {
        script.remove();
        reject(new Error('SDK 加载超时'));
      }, 12000);
      script.onload = function () {
        window.clearTimeout(timer);
        if (window.TMap && window.TMap.Map) resolve(window.TMap);
        else { script.remove(); reject(new Error('SDK 未返回地图对象')); }
      };
      script.onerror = function () {
        window.clearTimeout(timer);
        script.remove();
        reject(new Error('SDK 加载失败或密钥校验未通过'));
      };
      document.head.appendChild(script);
    });
  }

  function switchToFallback(reason) {
    state.mode = 'fallback';
    state.fallbackReason = reason || '';
    if (state.map) {
      try { state.map.destroy(); } catch (e) { /* 忽略 SDK 清理异常 */ }
      state.map = null;
    }
    state.markerLayer = null;
    state.markerBound = false;
    dom.map.classList.add('is-fallback');
    hidePopover();
    renderAll();
  }

  function updateMarkers(list) {
    var TMap = window.TMap;
    if (!TMap || !state.map) return;
    var located = list.filter(hasValidCoords);
    var styles = {};
    ['history', 'geo', 'both', 'pending', 'landform'].forEach(function (kind) {
      styles[kind] = new TMap.MarkerStyle({ width: 36, height: 36, anchor: { x: 18, y: 18 }, src: markerIconSvg(kind, false) });
      styles[kind + '-on'] = new TMap.MarkerStyle({ width: 36, height: 36, anchor: { x: 18, y: 18 }, src: markerIconSvg(kind, true) });
    });
    var geometries = located.map(function (anchor) {
      var kind = anchorKind(anchor);
      var styleId = state.selectedPlaceKey === placeKeyOf(anchor) ? kind + '-on' : kind;
      return {
        id: String(anchor.id || placeKeyOf(anchor)),
        styleId: styleId,
        position: new TMap.LatLng(anchor.lat, anchor.lng),
        properties: { placeKey: placeKeyOf(anchor), anchorId: String(anchor.id || '') }
      };
    });
    try {
      if (state.markerLayer && typeof state.markerLayer.setStyles === 'function' &&
          typeof state.markerLayer.setGeometries === 'function') {
        state.markerLayer.setStyles(styles);
        state.markerLayer.setGeometries(geometries);
      } else {
        if (state.markerLayer && typeof state.markerLayer.setMap === 'function') state.markerLayer.setMap(null);
        state.markerLayer = new TMap.MultiMarker({ map: state.map, styles: styles, geometries: geometries });
      }
      if (state.markerLayer && !state.markerBound && typeof state.markerLayer.on === 'function') {
        state.markerBound = true;
        state.markerLayer.on('click', function (evt) {
          var geom = evt && (evt.geometry || (evt.geometries && evt.geometries[0]));
          var props = geom && geom.properties;
          if (!props) return;
          var anchor = state.anchors.filter(function (a) { return String(a.id || '') === String(props.anchorId); })[0];
          selectPlace(props.placeKey, anchor ? anchor.id : null);
          if (anchor) showPopover(anchor);
        });
      }
    } catch (err) {
      switchToFallback('地图标记渲染失败，已自动切换为知识点浏览模式。');
    }
  }

  function initMap(TMap) {
    if (!TMap || !TMap.Map || !TMap.MultiMarker || !TMap.MarkerStyle) {
      throw new Error('地图 SDK 接口不完整');
    }
    var located = filteredAnchors().filter(hasValidCoords);
    var centerLat = 24, centerLng = 15, zoom = 2;
    if (located.length) {
      var sumLat = 0, sumLng = 0;
      located.forEach(function (anchor) { sumLat += Number(anchor.lat); sumLng += Number(anchor.lng); });
      centerLat = sumLat / located.length;
      centerLng = sumLng / located.length;
      zoom = 3;
    }
    clear(dom.stage);
    var map = new TMap.Map(dom.stage, {
      center: new TMap.LatLng(centerLat, centerLng),
      zoom: zoom
    });
    state.map = map;
    state.mode = 'map';
    state.fallbackReason = '';
    dom.map.classList.remove('is-fallback');
    if (typeof map.on === 'function') {
      map.on('error', function () {
        if (state.mode !== 'map') return;
        switchToFallback('地图服务返回错误（请检查 Key 与 Referer 白名单），已自动切换为知识点浏览模式。');
      });
    }
    renderAll();
  }

  function startMap() {
    if (!hasMapKey()) {
      switchToFallback('');
      return;
    }
    loadTMapSdk().then(initMap).catch(function (err) {
      switchToFallback('合规地图服务加载失败（' + (err && err.message ? err.message : '请检查 Key 与 Referer 白名单') +
        '），已自动切换为知识点浏览模式。');
    });
  }

  function renderMapStatus() {
    if (!dom.mapStatus) return;
    clear(dom.mapStatus);
    if (state.mode !== 'map') {
      dom.mapStatus.hidden = true;
      return;
    }
    dom.mapStatus.hidden = false;
    dom.mapStatus.append(
      el('span', { text: '世界底图已启用 · 腾讯位置服务（持证合规服务，Key 仅本次会话内存有效）' }),
      el('button', {
        type: 'button', class: 'atlas-map-status-btn', text: '返回索引模式',
        on: function () { disableMap(); }
      })
    );
  }

  // 页面内自助启用：Key 仅驻留内存，不写存储、不发往本站任何接口。
  function enableMap(rawKey) {
    var key = String(rawKey || '').trim();
    if (!key || /^Please apply for your own key\b/i.test(key)) {
      state.fallbackReason = '请填写有效的腾讯位置服务 JavaScript API GL Web 端 Key 后再启用。';
      renderAll();
      return Promise.resolve(false);
    }
    state.sessionKey = key;
    state.fallbackReason = '';
    return loadTMapSdk().then(initMap).then(function () {
      return true;
    }).catch(function (err) {
      state.sessionKey = '';
      switchToFallback('合规地图服务加载失败（' + (err && err.message ? err.message : '请检查 Key 与 Referer 白名单') +
        '），已自动切换为知识点浏览模式。');
      return false;
    });
  }

  function disableMap() {
    state.sessionKey = '';
    switchToFallback('已返回知识点浏览模式，本次会话 Key 已清除。');
  }

  /* ---------------- 交互与初始化 ---------------- */
  function populateRegions() {
    var selected = state.region;
    var regions = Array.from(new Set(state.anchors.map(function (a) { return String(a.region || '').trim(); }).filter(Boolean)))
      .sort(function (a, b) { return a.localeCompare(b, 'zh-CN'); });
    clear(dom.region);
    dom.region.append(el('option', { value: '', text: '全部地区' }));
    regions.forEach(function (region) {
      dom.region.append(el('option', { value: region, text: region }));
    });
    dom.region.value = regions.indexOf(selected) >= 0 ? selected : '';
    state.region = dom.region.value;
  }

  function populateChronRegions() {
    var selected = state.chronRegion;
    var regions = Array.from(new Set(state.chronology.map(function (e) { return String(e.region || '').trim(); }).filter(Boolean)))
      .sort(function (a, b) { return a.localeCompare(b, 'zh-CN'); });
    clear(dom.chronRegion);
    dom.chronRegion.append(el('option', { value: '', text: '全部地区' }));
    regions.forEach(function (region) { dom.chronRegion.append(el('option', { value: region, text: region })); });
    dom.chronRegion.value = regions.indexOf(selected) >= 0 ? selected : '';
    state.chronRegion = dom.chronRegion.value;
  }

  function populateHumRegions() {
    var selected = state.humRegion;
    var regions = HUM_REGION_BASE.slice();
    state.humanities.forEach(function (card) {
      var region = String(card && card.region || '').trim();
      if (region && regions.indexOf(region) < 0) regions.push(region);
    });
    regions.sort(function (a, b) {
      var ai = HUM_REGION_BASE.indexOf(a), bi = HUM_REGION_BASE.indexOf(b);
      if (ai >= 0 && bi >= 0) return ai - bi;
      if (ai >= 0) return -1;
      if (bi >= 0) return 1;
      return a.localeCompare(b, 'zh-CN');
    });
    clear(dom.humRegion);
    dom.humRegion.append(el('option', { value: '', text: '全部地区' }));
    regions.forEach(function (region) { dom.humRegion.append(el('option', { value: region, text: region })); });
    dom.humRegion.value = regions.indexOf(selected) >= 0 ? selected : '';
    state.humRegion = dom.humRegion.value;
  }

  function updateEraAvailability() {
    var isGeoOnly = state.layer === 'geo' || state.layer === 'landform';
    dom.eraButtons.forEach(function (button) {
      button.disabled = isGeoOnly;
      button.setAttribute('aria-disabled', isGeoOnly ? 'true' : 'false');
    });
    dom.eraHint.textContent = isGeoOnly
      ? (state.layer === 'landform' ? '地貌与季风图层不按时间、朝代或政权筛选' : '地理图层不按时间筛选')
      : '时期筛选仅作用于历史锚点，地理锚点恒显示全部';
  }

  function openDrawer() {
    dom.drawer.hidden = false;
    dom.drawerToggle.setAttribute('aria-expanded', 'true');
    dom.drawerClose.focus();
  }

  function closeDrawer() {
    dom.drawer.hidden = true;
    dom.drawerToggle.setAttribute('aria-expanded', 'false');
    dom.drawerToggle.focus();
  }

  function bindChronologyEvents() {
    if (!dom.chronList) return;
    dom.chronTypeButtons.forEach(function (button) {
      button.addEventListener('click', function () {
        state.chronType = button.dataset.chronType || '';
        dom.chronTypeButtons.forEach(function (b) {
          var on = b === button;
          b.setAttribute('aria-pressed', on ? 'true' : 'false');
          b.classList.toggle('on', on);
        });
        renderChronology();
      });
    });
    dom.chronYear.addEventListener('input', function () {
      setChronYear(dom.chronYear.value);
      renderChronology();
    });
    dom.chronYearRange.addEventListener('input', function () {
      setChronYear(dom.chronYearRange.value);
      renderChronology();
    });
    dom.chronSearch.addEventListener('input', function () {
      state.chronQuery = dom.chronSearch.value;
      renderChronology();
    });
    dom.chronRegion.addEventListener('change', function () {
      state.chronRegion = dom.chronRegion.value;
      renderChronology();
    });
  }

  function bindHumanitiesEvents() {
    if (!dom.humGrid) return;
    dom.humDimButtons.forEach(function (button) {
      button.addEventListener('click', function () {
        state.humDim = button.dataset.humDim || '';
        dom.humDimButtons.forEach(function (b) {
          var on = b === button;
          b.setAttribute('aria-pressed', on ? 'true' : 'false');
          b.classList.toggle('on', on);
        });
        renderHumanities();
      });
    });
    dom.humRegion.addEventListener('change', function () {
      state.humRegion = dom.humRegion.value;
      renderHumanities();
    });
    dom.humSearch.addEventListener('input', function () {
      state.humQuery = dom.humSearch.value;
      renderHumanities();
    });
  }

  function bindEvents() {
    dom.layerButtons.forEach(function (button) {
      button.addEventListener('click', function () {
        state.layer = button.dataset.layer || 'both';
        dom.layerButtons.forEach(function (b) {
          var on = b === button;
          b.setAttribute('aria-pressed', on ? 'true' : 'false');
          b.classList.toggle('on', on);
        });
        updateEraAvailability();
        renderAll();
      });
    });
    dom.eraButtons.forEach(function (button) {
      button.addEventListener('click', function () {
        if (button.disabled) return;
        state.eraKey = button.dataset.eraKey || '';
        dom.eraButtons.forEach(function (b) {
          var on = b === button;
          b.setAttribute('aria-pressed', on ? 'true' : 'false');
          b.classList.toggle('on', on);
        });
        renderAll();
      });
    });
    dom.themeButtons.forEach(function (button) {
      button.addEventListener('click', function () {
        var theme = button.dataset.theme || '';
        state.theme = theme;
        dom.themeButtons.forEach(function (b) {
          var on = b === button;
          b.setAttribute('aria-pressed', on ? 'true' : 'false');
          b.classList.toggle('on', on);
        });
        // 地貌与季风气候属 landform 图层；生活习惯与特色建筑属地理图层，自动切到可见图层。
        var wantLayer = (theme === '地貌' || theme === '季风') ? 'landform'
          : (theme === '生活习惯' || theme === '特色建筑') ? 'both' : state.layer;
        if (wantLayer !== state.layer) {
          state.layer = wantLayer;
          dom.layerButtons.forEach(function (b) {
            var on = (b.dataset.layer || '') === wantLayer;
            b.setAttribute('aria-pressed', on ? 'true' : 'false');
            b.classList.toggle('on', on);
          });
          updateEraAvailability();
        }
        renderAll();
      });
    });
    dom.region.addEventListener('change', function () {
      state.region = dom.region.value;
      renderAll();
    });
    dom.search.addEventListener('input', function () {
      state.query = dom.search.value;
      renderAll();
    });

    function setDynasty(value) {
      state.dynasty = String(value || '').trim();
      dom.dynasty.value = state.dynasty;
      var active = state.dynasty;
      dom.dynastyChips.forEach(function (chip) {
        var on = (chip.dataset.dynasty || '') === active;
        chip.setAttribute('aria-pressed', on ? 'true' : 'false');
        chip.classList.toggle('on', on);
      });
      dom.dynastyClear.hidden = !state.dynasty;
      renderAll();
    }

    dom.dynasty.addEventListener('input', function () { setDynasty(dom.dynasty.value); });
    dom.dynastyChips.forEach(function (chip) {
      chip.addEventListener('click', function () { setDynasty(chip.dataset.dynasty || ''); });
    });
    dom.dynastyClear.addEventListener('click', function () { setDynasty(''); });
    dom.drawerToggle.addEventListener('click', openDrawer);
    Array.from(dom.drawer.querySelectorAll('[data-close-drawer]')).forEach(function (node) {
      node.addEventListener('click', closeDrawer);
    });
    bindChronologyEvents();
    bindHumanitiesEvents();
    if (dom.lightbox) {
      Array.from(dom.lightbox.querySelectorAll('[data-close-lightbox]')).forEach(function (node) {
        node.addEventListener('click', closeLightbox);
      });
    }
    document.addEventListener('keydown', function (event) {
      if (event.key !== 'Escape') return;
      if (dom.lightbox && !dom.lightbox.hidden) closeLightbox();
      else if (!dom.drawer.hidden) closeDrawer();
    });
    if (window.matchMedia) {
      var mq = window.matchMedia('(min-width: 768px)');
      var onChange = function (e) { if (e.matches && !dom.drawer.hidden) closeDrawer(); };
      if (mq.addEventListener) mq.addEventListener('change', onChange);
      else if (mq.addListener) mq.addListener(onChange);
    }
  }

  function loadAnchors() {
    if (typeof fetch !== 'function') {
      state.dataError = 'data/atlas.json 尚未生成，当前显示空索引。';
      return Promise.resolve([]);
    }
    return fetch('data/atlas.json', { cache: 'no-store' })
      .then(function (response) {
        if (!response.ok) throw new Error('HTTP ' + response.status);
        return response.json();
      })
      .then(function (data) {
        var list = Array.isArray(data) ? data :
          (data && (data.anchors || data.items || data.points || data.list));
        return Array.isArray(list) ? list.filter(function (a) { return a && typeof a === 'object'; }) : [];
      })
      .catch(function () {
        state.dataError = 'data/atlas.json 尚未生成，当前显示空索引。';
        return [];
      });
  }

  function loadHistoryTopics() {
    if (typeof fetch !== 'function') return Promise.resolve([]);
    return fetch('data/topics.json', { cache: 'no-store' })
      .then(function (response) { return response.ok ? response.json() : []; })
      .then(function (data) { return Array.isArray(data) ? buildHistoryTopicIndex(data) : []; })
      .catch(function () { return []; });
  }

  // 年表数据缺失（含 404）时静默降级为空年表，不影响地图与索引。
  function loadChronology() {
    if (typeof fetch !== 'function') return Promise.resolve([]);
    return fetch('data/chronology.json', { cache: 'no-store' })
      .then(function (response) {
        if (!response.ok) throw new Error('HTTP ' + response.status);
        return response.json();
      })
      .then(function (data) {
        var list = data && Array.isArray(data.entries) ? data.entries : [];
        return list.filter(function (entry) { return entry && typeof entry === 'object'; });
      })
      .catch(function (err) {
        state.chronoError = err && err.message ? err.message : '数据缺失';
        return [];
      });
  }

  // 人文专题数据缺失（含 404）时静默降级为空专题，不影响地图、年表与索引。
  function loadHumanities() {
    if (typeof fetch !== 'function') return Promise.resolve([]);
    return fetch('data/humanities.json', { cache: 'no-store' })
      .then(function (response) {
        if (!response.ok) throw new Error('HTTP ' + response.status);
        return response.json();
      })
      .then(function (data) {
        var list = data && Array.isArray(data.cards) ? data.cards : [];
        return list.filter(function (card) { return card && typeof card === 'object'; });
      })
      .catch(function (err) {
        state.humError = err && err.message ? err.message : '数据缺失';
        return [];
      });
  }

  function init() {
    dom = {
      map: document.getElementById('atlas-map'),
      stage: document.getElementById('atlas-map-stage'),
      mapStatus: document.getElementById('atlas-map-status'),
      popover: document.getElementById('atlas-popover'),
      sidebarBody: document.getElementById('atlas-sidebar-body'),
      dynastyResults: document.getElementById('atlas-dynasty-results'),
      mobileCard: document.getElementById('atlas-mobile-card'),
      summary: document.getElementById('atlas-summary'),
      region: document.getElementById('atlas-region'),
      search: document.getElementById('atlas-search'),
      dynasty: document.getElementById('atlas-dynasty'),
      dynastyChips: Array.from(document.querySelectorAll('#atlas-dynasty-chips .atlas-dynasty-chip')),
      dynastyClear: document.getElementById('atlas-dynasty-clear'),
      eraHint: document.getElementById('atlas-era-hint'),
      drawer: document.getElementById('atlas-drawer'),
      drawerList: document.getElementById('atlas-drawer-list'),
      drawerToggle: document.getElementById('atlas-drawer-toggle'),
      drawerClose: document.querySelector('#atlas-drawer .atlas-drawer-close'),
      layerButtons: Array.from(document.querySelectorAll('#atlas-layer .atlas-seg')),
      eraButtons: Array.from(document.querySelectorAll('#atlas-eras .atlas-era')),
      themeButtons: Array.from(document.querySelectorAll('#atlas-theme .atlas-theme')),
      stats: document.getElementById('atlas-stats'),
      polityActive: document.getElementById('atlas-polity-active'),
      chronList: document.getElementById('chron-list'),
      chronCount: document.getElementById('chron-count'),
      chronYearNote: document.getElementById('chron-year-note'),
      chronTypeButtons: Array.from(document.querySelectorAll('#chron-types .atlas-chron-type')),
      chronRegion: document.getElementById('chron-region'),
      chronYear: document.getElementById('chron-year'),
      chronYearRange: document.getElementById('chron-year-range'),
      chronSearch: document.getElementById('chron-search'),
      humGrid: document.getElementById('hum-grid'),
      humCount: document.getElementById('hum-count'),
      humDimButtons: Array.from(document.querySelectorAll('#hum-dims .atlas-hum-dim')),
      humRegion: document.getElementById('hum-region'),
      humSearch: document.getElementById('hum-search'),
      humLinkActive: document.getElementById('hum-link-active'),
      lightbox: document.getElementById('atlas-lightbox'),
      lightboxImg: document.getElementById('atlas-lightbox-img'),
      lightboxTitle: document.getElementById('atlas-lightbox-title'),
      lightboxCaption: document.getElementById('atlas-lightbox-caption'),
      lightboxCredit: document.getElementById('atlas-lightbox-credit'),
      lightboxClose: document.querySelector('#atlas-lightbox .atlas-lightbox-close')
    };
    if (!dom.map || !dom.stage) return;
    bindEvents();
    updateEraAvailability();
    Promise.all([loadAnchors(), loadHistoryTopics(), loadChronology(), loadHumanities()]).then(function (results) {
      state.anchors = results[0];
      state.historyTopics = results[1];
      state.chronology = results[2];
      state.humanities = results[3];
      populateRegions();
      populateChronRegions();
      populateHumRegions();
      initChronYearRange();
      renderAll();
      renderHumanities();
      startMap();
    });
  }

  window.CnmAtlasDebug = {
    state: state,
    enableMap: enableMap,
    disableMap: disableMap,
    currentMapKey: currentMapKey,
    hasMapKey: hasMapKey
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
