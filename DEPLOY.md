# 部署说明

本站点为纯静态站点，无后端、无数据库、无现金成本。所有讲解内容由 `content/<topicId>.md` 编译为 `data/explanations.json` 后随站点一起发布；人文地理地图锚点由 `content/atlas.json` 编译为 `data/atlas.json` 后随站点一起发布；历史年表由 `content/chronology.json` 编译为 `data/chronology.json` 后随站点一起发布；人文专题卡片由 `content/humanities.json` 编译为 `data/humanities.json` 后随站点一起发布；章节自测题由 `content/quizzes.json` 编译为 `data/quizzes.json` 后随站点一起发布；独立题库由 `content/questions.json` 编译为 `data/bank.json` 后随站点一起发布。

## 0. 公开版（正典 + 逐条核验签名内容）一键生成

公开版采用「**正典指纹保护 + 校对签名台账放行**」双保险：本地预览源（`data/*.json`）仍如实保留 `aiGenerated: true` 与 `ai_draft` 草稿标识，`content/approval-record.json` 登记逐条规则核验与人工复核的校对人及源文件 SHA-256；`build_public.py` 仅在源指纹与台账一致时放行对应模块，并在公开快照中标注 `reviewStatus: proofread` 与校对人。

已签名开放模块（11 个）：**35 条七段式讲解（含 70 张易错辨析卡、103 道阶梯突破例题，逐条人工审读记录见 `content/proofread-explanations-log.json`）、人文地图（355 锚点）、历史年表（80 条）、人文专题（50 张）、章节自测（12 章 42 题）、独立题库（122 题 + 122 变式）、小语种（13 语种 780 词）、AI 小助手讲解衍生/题库/语言练习与闯关路径、知识依赖图（4866 条前置关系）与「AI 辅助合集」（7519 条）**。公开版全部非正典内容均已逐条核验署名，但仍如实保留 `aiGenerated: true` 与「非教材原文」声明，与受 SHA-256 指纹保护的人教版正典严格分轨；不公开 `content/` 草稿源与本地校对台账。

```bash
python3 scripts/proofread_explanations.py  # 讲解内容审读校订一次性脚本（修订 content/*.md 并生成逐条审阅记录）
python3 scripts/approve_modules.py         # 逐条核验并刷新校对签名台账（修改过开放模块后必跑）
python3 scripts/build_public.py --check    # 校验正典指纹与台账口径（4385 条）
python3 scripts/build_public.py            # 生成 public/ 目录
node scripts/test_public.js                # 校验开放模块完整、ai_draft 条目 0、0 死链
```

将该目录上传到 GitHub Pages / Cloudflare Pages / EdgeOne Pages 即可获得免费二级域名。新增讲解或改动任一开放模块后，先完成逐条审读再运行 `approve_modules.py` 追加签名；源指纹与台账不一致时公开构建会直接拒绝。

**一键同步到 GitHub Pages**（仓库已建好并开启 Pages 后，以后更新只需一条命令，网址不变）：

```bash
python3 scripts/publish_github_pages.py
```

该脚本会重建并校验 `public/`（0 草稿、0 死链），同步至独立发布目录 `../github-pages/` 并提交推送；首次推送由 Windows 凭据管理器唤起 GitHub 登录，脚本不接触或保存账号密码。

## 1. 内容编译（发布前必做）

```bash
python3 scripts/build_explanations.py --check   # 只校验门禁，不写文件
python3 scripts/build_explanations.py           # 编译 content/*.md → data/explanations.json
python3 scripts/build_atlas.py --check          # 只校验地图锚点门禁，不写文件
python3 scripts/build_atlas.py                  # 编译 content/atlas.json → data/atlas.json
python3 scripts/build_chronology.py --check     # 只校验历史年表门禁，不写文件
python3 scripts/build_chronology.py             # 编译 content/chronology.json → data/chronology.json
python3 scripts/build_humanities.py --check     # 只校验人文专题门禁，不写文件
python3 scripts/build_humanities.py             # 编译 content/humanities.json → data/humanities.json（公开部署，不含草稿）
python3 scripts/build_quizzes.py --check        # 只校验章节自测门禁，不写文件
python3 scripts/build_quizzes.py                # 编译 content/quizzes.json → data/quizzes.json（公开部署，不含草稿）
python3 scripts/build_bank.py --check           # 只校验独立题库门禁，不写文件
python3 scripts/build_bank.py                   # 编译 content/questions.json → data/bank.json（公开部署，不含草稿）
python3 scripts/build_languages.py --check      # 只校验小语种词库与工具卡门禁，不写文件
python3 scripts/build_languages.py              # 编译 scripts/languages_data.py → data/languages.json（原创 AI 草稿）
python3 scripts/build_assistant.py --check      # 只校验 AI 小助手数据索引门禁，不写文件
python3 scripts/build_assistant.py              # 汇总讲解难点、阶梯例题、题库与自测 → data/assistant.json
python3 scripts/build_path.py --check           # 只校验闯关学习路径门禁，不写文件
python3 scripts/build_path.py                   # 编译原创关卡与六类互动题 → data/path.json
python3 scripts/verify_pep_catalog.py           # 校验人教版教材正典指纹与 topics.json 目录字段零改写
python3 scripts/build_ai_collection.py --check  # 只校验 AI 辅助合集门禁，不写文件
python3 scripts/build_ai_collection.py          # 汇总全部 AI 辅助内容 → data/ai-collection.json
python3 scripts/build_tips.py                   # 编译全站温馨提示语与名人名言（含「世界那么大，该出去看看」）→ data/warm-tips.json
python3 scripts/refresh_meta.py                 # 刷新全知识库年度元数据 → data/site-meta.json
```

- 仅用 Python 3 标准库，零第三方依赖；`content/` 为空时输出 `{}` 并提示「尚未生产讲解内容」。
- 门禁失败即非零退出，`reviewStatus: ai_draft` 的草稿不收录进公开 JSON。
- `--include-draft` 仅用于本地预览（收录未校对草稿并如实标记 `proofread: 待校对` / `reviewStatus: ai_draft`）；公开部署必须执行不带该参数的默认编译命令，严禁把未校对内容发布上线。
- AI 小助手「语音输入」仅调用浏览器/系统提供的 `SpeechRecognition` 能力，本站不录音、不上传或保存音频与识别文字；不支持的浏览器自动降级为打字输入。温馨提示语为站点公益陪伴文案，非教材原文，仅本页内存轮换，不写本地存储。
- 合规词黑名单覆盖 frontmatter 与全部正文；`curriculumBasis` 因需引用「课程标准」而豁免「课程」一词。
- 可用 `--input <目录或路径>` / `--output <路径>` 覆盖默认路径。
- 地图锚点编译门禁见第 5 节；讲解、地图、历史年表、人文专题、章节自测与独立题库六个脚本均须在发布前以默认参数（不带 `--include-draft`）各跑一次；`build_languages.py` 须在 `build_assistant.py` 之前运行，生成 13 语种（含英语生活口语）词库、双向词义练习与易混辨析卡；`build_assistant.py` 须在上述脚本之后运行，按已编译数据汇总小助手索引并校验 topicId 闭环与草稿状态一致性；`build_path.py` 须在 `build_bank.py`、`build_quizzes.py`、`build_languages.py` 与 `build_assistant.py` 之后运行，重组闯关路径与六类互动题，并须在 `build_ai_collection.py` 之前运行以纳入合集；`build_assistant.py` 须在 `build_languages.py` 之后运行，以纳入 13 语种（含英语生活口语）双向词义练习与易混辨析卡。
- **小语种模块合规边界**：仅参考 LingoHut 的功能形态（多语种、主题短课、词表、闪卡、配对、朗读与小测），未复制其词库、音频、文案、图像或品牌标识；词库与工具卡为本库原创整理，本地源逐条标注 `ai_draft` 并归入 AI 辅助合集，独立于人教版 K12 教材正典；公开版依据 `content/approval-record.json` 逐条核验并署名开放。朗读调用浏览器内置 `speechSynthesis`，无外链音频、不做语音评分，不得虚标校对状态。
- **教材正典不可由 AI 改写**：`data/pep-catalog.json` 仅收录人教版（含统编人教版、人教鄂教版）目录框架字段，由 `data/pep-catalog.sha256` 指纹保护；`verify_pep_catalog.py` 校验指纹与 `topics.json` 正典字段逐字一致，偏离即 P0 失败。人工修订须先修改 `topics.json` 与正典口径，再执行 `python3 scripts/verify_pep_catalog.py --sign "人工修订说明"` 重新签名，并在 `data/pep-catalog-signatures.json` 留痕。所有 AI 辅助脚本只读正典，AI 辅助内容统一由 `build_ai_collection.py` 编译进 `data/ai-collection.json`。
- 历史年表门禁覆盖 17 个必填字段、id 全局唯一、type/region 枚举、整数年份与起止先后、topicId 归属（cnh_）、summary 1–60 字、合规词黑名单（source/curriculumBasis 中「课程标准」豁免）、`aiGenerated: true` 与校对状态；`ai_draft` 默认不进公开 `data/chronology.json`。
- 人文专题门禁覆盖 13 个必填字段（含 `source`/`curriculumBasis`）、id 全局唯一、dim/region 枚举（region 含「中亚」与「全球」）、topicId 归属（cng_ 且存在于 topics.json）、facts 2–3 条非空字符串、summary 1–60 字、合规词黑名单（title/facts/summary 扫描，source/curriculumBasis 中「课程标准」豁免）、`aiGenerated: true` 与校对状态；`ai_draft` 默认不进公开 `data/humanities.json`，`--include-draft` 仅本地预览并如实保留 `ai_draft`。
- 独立题库门禁覆盖 17 个必填字段、id 全局唯一、学段/学科/年级枚举、选项四选一与答案范围、topicId 归属与知识点字段精确一致、固定原创来源声明、合规词黑名单与校对状态；`source` 为固定合规来源声明，不参与禁用词扫描。
- 题库支持每题变式（原题 + 变式随机呈现，解析随版本变化）；所有变式同样纳入门禁与人工校对：每题 0–3 个变式，字段口径与原题一致，变式解析不得含「见原题/同上/略」等偷懒措辞，未校对变式不得进入公开 `data/bank.json`。

## 2. 本地预览

```bash
cd <项目根目录>
python3 scripts/build_quizzes.py --include-draft  # 仅本地预览：收录未校对自测草稿，严禁公开部署
python3 scripts/build_bank.py --include-draft     # 仅本地预览：收录未校对题库草稿，严禁公开部署
python3 scripts/build_humanities.py --include-draft  # 仅本地预览：收录 ai_draft 人文卡片并打印醒目警告，严禁公开部署
python3 scripts/build_languages.py                   # 编译原创小语种词库（ai_draft） → data/languages.json
python3 scripts/build_assistant.py                   # 汇总本地预览数据 → data/assistant.json
python3 scripts/build_path.py                       # 重组本地预览关卡与互动题 → data/path.json
python3 scripts/verify_pep_catalog.py                # 确认教材正典未被 AI 改写
python3 scripts/build_ai_collection.py               # 汇总 AI 辅助内容 → data/ai-collection.json
python3 -m http.server 8000
```

浏览器打开 `http://localhost:8000/`。**不要用 `file://` 直接打开 HTML**，浏览器同源策略会拦截 `fetch()` 读取 `data/*.json`，页面数据无法加载。

## 3. 免费部署

### 首选：GitHub Pages

1. 将仓库推送到 GitHub（公开或私有 + Pages 均可）。
2. `Settings` → `Pages` → `Build and deployment` → `Source` 选 `Deploy from a branch`。
3. `Branch` 选 `main`，目录选 `/ (root)`，保存。
4. `.nojekyll` 已就位，确保 `data/`、`assets/` 等下划线/点开头资源不被 Jekyll 处理。
5. 等待约 1–2 分钟，访问 `https://<用户名>.github.io/<仓库名>/`。

### 国内访问备选：EdgeOne Pages / Cloudflare Pages

- EdgeOne Pages：控制台「创建项目」→ 绑定 GitHub 仓库 → 构建方式选「无构建 / 直接部署静态文件」，根目录为仓库根。
- Cloudflare Pages：`Workers & Pages` → `Create` → `Pages` → `Connect to Git` → 构建命令留空，输出目录留空（或 `.`）。
- 两者均提供免费二级域名与自动 HTTPS，**二级域名免备案**。

> **重要：不要绑定自定义域名。** 一旦绑定自有域名，在中国大陆会被要求 ICP 备案；使用平台分配的二级域名可保持零备案、零现金成本。

## 4. 发布清单

**仅上传以下文件/目录（保持相对路径不变）：**

```
index.html
about.html
atlas.html
quiz.html
bank.html
explore/
assets/
assets/photos/
data/topics.json
data/dependencies.json
data/id-aliases.json
data/cn-curriculum-standards.json
data/explanations.json
data/atlas.json
data/chronology.json
data/humanities.json
data/quizzes.json
data/bank.json
data/site-meta.json
LICENSE
.nojekyll
```

`assets/photos/` 含 6 张 CC 署名本地风景照片与 `credits.json` 署名清单，须随站点一并发布。
`content/`（含 `atlas.json`、`chronology.json`、`humanities.json`、`quizzes.json`、`questions.json` 源稿）与 `scripts/`（编译脚本）只在本地保留，**不上传**；站点只消费编译后的 `data/*.json`。

**严禁上传（含开发、题库、未成年人相关及上游遗留内容）：**

```
questions.json
上游遗留的检查类目录
上游遗留的档案类目录
上游遗留的错题类目录
tests/
screenshots/
server.mjs
content/
scripts/
```

## 5. 人文地理地图与 Key 配置

### 5.1 底图服务与占位符

- 默认使用**腾讯地图 GL JS**，坐标统一为 GCJ-02。因涉及海外区域，按**非默认场景**处理：`assets/atlas.js` 中只保留占位符
  `key="Please apply for your own key at the 腾讯位置服务开放平台 and replace this placeholder"`，**绝不预置可用 key**，也不要把 key 写进 `data/` 或仓库其它文件。
- **无 key 时默认降级为知识点索引视图**，不加载地图 SDK、不发起任何外部地图请求；不得借用他人 key 或为「先跑起来」内置测试 key。
- 前端明文 key 可被抓取：个人使用务必配置 Referer 白名单；若未来商用，key 鉴权必须改由后端代理。

### 5.2 申请与配置步骤

1. 打开 <https://lbs.qq.com/> → 控制台 → 应用管理 → 创建应用 → 添加 Key，类型选 **JavaScript API GL**。
2. 设置 **Referer 域名白名单（HTTPS）**：精确到二级域名（如 `username.github.io`），**禁止 `*` 通配**；上线前移除 `localhost` / `127.0.0.1` 等本地条目。
3. 只改 `assets/atlas.js` 的 `MAP_KEY` **一个常量**，把占位符替换为申请到的 key；不要改动其它文件、不要提交含真实 key 的构建产物。
4. **临时预览（不落盘）**：在地图页降级提示中直接粘贴自备 Key 并点击「启用世界地图」，Key 仅驻留当前页面内存，不写 localStorage / Cookie、不上传、刷新即清空；也可点「返回索引模式」立即清除。适用于本地预览与验收，公开部署仍须按第 1–3 步自行配置并在控制台设置 Referer 白名单。

### 5.3 海外底图覆盖不足时的合规备选

- 可改用**国家地理信息公共服务平台（天地图）** <https://lbs.tianditu.gov.cn/>，自行申请浏览器端 tk 后切换源码中的适配分支。
- **绝不用 OSM / Mapbox / Google 补洞**，也不叠加来源不明的海外瓦片；底图与领土表现只来自持证合规服务。

### 5.4 编译命令

```bash
python3 scripts/build_atlas.py --check          # 只校验门禁，不写文件
python3 scripts/build_atlas.py                  # 公开部署：不含草稿
python3 scripts/build_atlas.py --include-draft  # 仅本地预览：收录草稿，严禁公开部署
```

- 仅 Python 3 标准库，零第三方依赖。`reviewStatus: ai_draft` 的锚点默认不收录；预览模式仍如实保留 `ai_draft`，不虚标为已校对。
- 门禁覆盖 22 个必填字段类型、可选 year（整数，公元前为负）/ polity（非空字符串）/ photo（file、caption、credit、license、source 五字段且 file 仅允许指向 assets/photos/ 下真实本地图片）、GCJ-02 坐标范围、topicId 归属、学科/枚举一致性、placeKey 一致性、summary 长度与合规词、校对状态；失败即非零退出。
- 可用 `--input <路径>` / `--output <路径>` / `--topics <路径>` 覆盖默认路径。

## 6. 合规署名文本（可直接复制到 `about.html` / 页脚）

> 本知识框架数据基于 zhujiuyi/jiaocaitupu（源自 xiaoyang111222/cn-math-taxonomy）修改，采用 CC BY-NC 4.0 许可，仅限非商业使用；讲解正文为 AI 辅助生成并经人工校对，仅供参考。

双上游链接：

- <https://github.com/zhujiuyi/jiaocaitupu>
- <https://github.com/xiaoyang111222/cn-math-taxonomy>

## 7. 红线清单（上线前逐条核对）

1. **禁商用**：上游数据为 CC BY-NC 4.0，仅非商业使用；不得加广告、付费墙、引流课程或商业推广。
2. **不留备案号**：上游遗留的备案号已从页面与文档中移除；使用平台二级域名，不另行备案。
3. **AI 显式标识与校对状态不得虚标**：`aiGenerated: true` 必须保留；`reviewStatus` 按真实校对进度填写，`ai_draft` 不进公开数据；未完成人工校对不得标「已校对」。
4. **不收未成年人信息**：不设注册/登录，不采集姓名、学校、手机号、照片、答题记录等个人信息，不使用本地档案或错题上传功能。
5. **不碰拍照搜题与诱导应试内容**：不提供拍照识别、作业代答、超纲拔高及诱导性应试承诺类内容与文案；讲解严格对应课标与已收录知识点。
6. **地图底图与领土表现合规**：底图与边界只来自持证合规服务（腾讯地图 / 天地图）；不自绘国界，不用 OSM / Mapbox / Google 等来源补洞；不复制参考站的矢量数据或截图，不冒用参考站名称与素材。
7. **不采集位置信息**：地图仅展示静态知识锚点，不申请定位权限、不采集或上传用户位置，不做打卡/签到类功能。
8. **章节自测仅为课标内说明性巩固**：不计时、不记分、不排名，不收集作答数据，不自适应推题，不收真题与模拟题；题目严格对应课标与已收录知识点，不含诱导应试内容。
9. **独立题库须为本库原创**：题库题全部依据课程标准与教材口径由本库原创编写，不抓取或聚合全网题库、真题、试卷、教辅习题，`source` 固定声明「本库原创 · 依据课程标准与教材口径编写」；不做计时、记分、排名、题海堆量与作答数据收集，不提供拍照搜题或付费/课程引流；`ai_draft` 草稿不得进入公开 `data/bank.json`。
10. **图片与地图合规**：风景照片须本地化并按 CC 许可署名，不外链图床；地图底图与国界领土表现只来自持证合规服务。
11. **教材版本与版权口径**：全站知识点统一按国家教育部课程标准与人教版教材口径（语文、道德与法治、历史为统编人教版，小学科学为人教鄂教版），只对齐公开教材单元与课题名称，不得混入其他版本目录，AI 不得改写正典目录字段；讲解、导图、例题与题目须为本库原创，不复制教材原文、插图、配套习题或电子课本内容，不宣称获得教材版权授权。
12. **AI 辅助合集隔离**：全部 AI 辅助收集与生成内容须集中归档至「AI 辅助合集」（`data/ai-collection.json`），逐条标注 `aiGenerated: true`、`ai_draft` 与「非教材原文」；教材正典与 AI 辅助内容不得混写，未校对草稿严禁公开部署。
12. **AI 小助手须如实标识为离线规则引擎**：不得宣称接入大模型或智能自适应推题；只能从本库原创讲解、例题与题库中按知识点和前置依赖组卷，不抓取外部题目、不调用外部模型接口；作答与弱点清单仅存本页内存，不写 localStorage / Cookie，不计时、不记分、不排名、不生成个人画像，并如实标注本库原创与当前校对状态。
