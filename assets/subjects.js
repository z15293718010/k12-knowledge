/* 学科编号、学段和册次由首页、浏览页与说明页共用。 */
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) module.exports = factory();
  else root.CnmSubjects = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // 全站知识点统一按人教版口径：语文、道德与法治、历史为国家统编教材（人民教育出版社出版），
  // 小学科学为人教鄂教版（人民教育出版社、湖北教育出版社出版），其余学科为人教版。
  const catalog = {
    math: { name: '数学', prefix: 'cnm', standard: 'cms', sample: 'cnm_221', range: '一年级到高中', edition: '人教版' },
    english: { name: '英语', prefix: 'cne', standard: 'ces', sample: 'cne_p148', range: '三年级到高中', edition: '人教版', demoVolume: '四上' },
    physics: { name: '物理', prefix: 'cnp', standard: 'cps', sample: 'cnp_071', range: '八年级到高中', edition: '人教版', demoVolume: '八上' },
    chinese: { name: '语文', prefix: 'cnc', standard: 'ccs', sample: 'cnc_p001', range: '一年级到高中', edition: '统编人教版', demoVolume: '一上' },
    science: { name: '科学', prefix: 'cns', standard: 'css', sample: 'cns_p001', range: '一年级到六年级', edition: '人教鄂教版（人教版）' },
    morality: { name: '道德与法治', prefix: 'cnd', standard: 'cds', sample: 'cnd_p001', range: '一年级到高中', edition: '统编人教版' },
    history: { name: '历史', prefix: 'cnh', standard: 'chs', sample: 'cnh_j001', range: '七年级到高中', edition: '统编人教版' },
    geography: { name: '地理', prefix: 'cng', standard: 'cgs', sample: 'cng_j001', range: '七年级到高中', edition: '人教版' },
    biology: { name: '生物', prefix: 'cnb', standard: 'cbs', sample: 'cnb_j001', range: '七年级到高中', edition: '人教版' },
    chemistry: { name: '化学', prefix: 'cnk', standard: 'cks', sample: 'cnk_j002', range: '九年级到高中', edition: '人教版' },
    art: { name: '艺术·美术', prefix: 'cna', standard: 'cas', sample: 'cna_p001', range: '一年级到六年级', edition: '人教版' },
    pe: { name: '体育与健康', prefix: 'cnt', standard: 'cts', sample: 'cnt_p001', range: '一年级到六年级', edition: '人教版' },
    it: { name: '信息科技', prefix: 'cni', standard: 'cis', sample: 'cni_p001', range: '三年级到六年级', edition: '人教版' }
  };
  const keys = Object.keys(catalog);
  const byPrefix = new Map(keys.map(key => [catalog[key].prefix, key]));
  const byStandard = new Map(keys.map(key => [catalog[key].standard, key]));
  const gradeWords = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九'];
  const stages = { p: '小学', j: '初中', h: '高中' };
  const electives = [
    ['选必一', '选择性必修第一册'], ['选必二', '选择性必修第二册'],
    ['选必三', '选择性必修第三册'], ['选必四', '选择性必修第四册']
  ];
  const mathBooks = [['高一', '必修第一册'], ['高二', '必修第二册'], ...electives.slice(0, 3)];
  const seniorBooks = [['必修一', '必修第一册'], ['必修二', '必修第二册'], ['必修三', '必修第三册'], ...electives];
  const historyBooks = [
    ['高一上', '中外历史纲要（上）'], ['高一下', '中外历史纲要（下）'],
    ['高二', '选择性必修1 国家制度与社会治理'], ['高二', '选择性必修2 经济与社会生活'],
    ['高二', '选择性必修3 文化交流与传播']
  ];
  const geographyBooks = [
    ['高一上', '必修第一册'], ['高一下', '必修第二册'],
    ['高二', '选择性必修1 自然地理基础'], ['高二', '选择性必修2 区域发展'],
    ['高二', '选择性必修3 资源、环境与国家安全']
  ];
  const englishBooks = [
    ['必修一', '必修第一册'], ['必修二', '必修第二册'], ['必修三', '必修第三册'],
    ['选必一', '选择性必修第一册'], ['选必二', '选择性必修第二册'],
    ['选必三', '选择性必修第三册'], ['选必四', '选择性必修第四册']
  ];
  const physicsBooks = [
    ['必修一', '必修第一册'], ['必修二', '必修第二册'], ['必修三', '必修第三册'],
    ['选必一', '选择性必修第一册'], ['选必二', '选择性必修第二册'], ['选必三', '选择性必修第三册']
  ];
  const chineseBooks = [
    ['高一上', '必修上册'], ['高一下', '必修下册'], ['高二', '选择性必修上中下']
  ];
  const moralityBooks = [
    ['高一上', '必修1 中国特色社会主义'], ['高一下', '必修2 经济与社会'],
    ['高二', '必修3–4与选择性必修1–3']
  ];
  const biologyBooks = [
    ['高一上', '必修1 分子与细胞'], ['高一下', '必修2 遗传与进化'],
    ['高二', '选择性必修1–3']
  ];
  const chemistryBooks = [
    ['高一上', '必修第一册'], ['高一下', '必修第二册'], ['高二', '选择性必修1–3']
  ];
  const booksBySubject = {
    history: historyBooks, geography: geographyBooks, english: englishBooks,
    physics: physicsBooks, chinese: chineseBooks, morality: moralityBooks,
    biology: biologyBooks, chemistry: chemistryBooks
  };

  function known(key) { return Object.hasOwn(catalog, key); }
  function fromId(id) { return byPrefix.get(String(id || '').split('_')[0]) || 'math'; }
  function fromTopic(topic) {
    return topic && known(topic.subject) ? topic.subject : fromId(topic && topic.id);
  }
  function fromStandard(id) { return byStandard.get(String(id || '').split('-')[0]) || 'math'; }

  function withSubject(href, subject) {
    if (!href || subject === 'math' || /^(?:[a-z]+:|\/\/|#)/i.test(href)) return href;
    const hashAt = href.indexOf('#');
    const path = hashAt < 0 ? href : href.slice(0, hashAt);
    if (/[?&]subject=/.test(path)) return href;
    return path + (path.includes('?') ? '&' : '?') + 'subject=' + subject + (hashAt < 0 ? '' : href.slice(hashAt));
  }

  function stage(grade) { return grade <= 6 ? 'p' : grade <= 9 ? 'j' : 'h'; }
  function grades(topics, filter) {
    return [...new Set(topics.filter(t => !t.archived && (!filter || stage(t.grade) === filter)).map(t => t.grade))]
      .sort((a, b) => a - b);
  }
  function book(subject, grade) {
    var list = booksBySubject[subject] || (subject === 'math' ? mathBooks : seniorBooks);
    return list[grade - 10];
  }
  function gradeLabel(subject, grade) {
    const b = book(subject, grade);
    return b ? b[0] : (gradeWords[grade] || grade) + '年级';
  }
  function volumeLabel(volume) {
    const grade = volume[0] + '年级';
    return volume[1] === '全' ? grade + '全一册' : grade + volume[1] + '册';
  }

  return { catalog, keys, gradeWords, stages, known, fromId, fromTopic, fromStandard,
    withSubject, stage, grades, book, gradeLabel, volumeLabel };
});
