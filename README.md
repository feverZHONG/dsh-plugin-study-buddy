# dsh-plugin-study-buddy

[简体中文](README.md) | [English](README.en.md)

DeepSeek Harness（DSH）WebUI 的学习搭子代码插件：把你自己导入的笔记和文档变成有原文依据的知识地图、学习卡片、可本地判分的小测，以及按真实回忆结果安排的间隔复习。它在 DSH 的独立主面板中运行，不需要另开网站或配置插件自己的 API Key。

> **分类：代码插件（Host + Web Client）· 学习与复习（`education`）**
>
> **v0.1.0（2026-12-20）首个版本**：三级知识点挂在项目根下形成四级知识地图，配合文字大纲、原文回溯、结构化 AI 详解、思考提示、知识闪卡、小测与章节检测、测验回顾、薄弱点重测、FSRS 回忆卡和每周目标。资料与学习记录保存在本机 DSH，只在你点击时调用所选模型。
>
> 公式与数据不是固定学习路径：掌握状态只来自作答证据。`study-buddy.v1` 为当前数据格式。

## 效果图

![学习搭子宽屏工作台：左侧知识地图、中间学习卡片与讲解、右侧带段落编号的原文资料](https://raw.githubusercontent.com/feverZHONG/dsh-plugin-study-buddy/main/docs/images/workspace-wide.png)

*真实 DSH 界面截图。示例资料为本次验收自建的“间隔重复与检索练习”笔记；界面配色以安装后的 DSH 主题为准。*

## 功能特性

- **把资料读薄**：粘贴笔记，或导入 Markdown、TXT、HTML、带文字层的 PDF、DOCX、PPTX、EPUB。首版每个项目最多 10 份资料、合计 150,000 个提取字符；解析在本地完成。扫描件、图片文字识别、旧版二进制 DOC、URL 抓取和外部云知识库不在首版范围。
- **有原文依据的课程草稿**：模型按「项目标题—章节—章节核心内容—具体知识点」组织内容，引用真实段落编号。保存前列出知识点、概述和题目数量，可以取消整个结果，也可以移除不需要的知识点。取消、断线或校验失败都不会留下半份课程。
- **三栏学习工作台**：宽屏同时显示知识框架、学习卡片和原文资料；拖动分隔条或使用键盘方向键调整两栏宽度，窄面板收起为可打开的原文抽屉与地图列表。知识地图支持缩放、展开收起、切换文字大纲，并显示待学习、练习中、需加强、已掌握及数量。
- **学习卡片**：包含概述、AI 详解、原文回溯、思考提示、可翻面的知识闪卡和小测入口。AI 详解只渲染段落、要点、步骤、流程、对比表和提示框等内置结构，不执行模型生成的 HTML、SVG 或 JavaScript。
- **小测、章节检测与回顾**：支持单选、多选、判断、填空、简答。客观题在 Host 本地判分并给出解析和相关原文；简答题先对照参考要点，由你自评有没有答到。可以随时结束，回顾逐题列出作答、正确答案、正确率、未答题，并可只重测最近没有答对的题。
- **召回与再认分开**：每个有题目的知识点带一张回忆卡。FSRS 根据你点击的 Again、Hard、Good、Easy 安排下次到期；测验答对一题不会自动把整章标成已掌握。
- **透明的掌握依据**：一个知识点至少有两个不同题目最近答对，并且最近一次作答正确，才标为已掌握；仍可点开看到作答次数和答对题数。简答题尚未自评时不会算作正确。
- **问搭子**：只在你点击提问后调用模型。默认只发当前知识点及关联原文，也可以明确切换到整门课程；回答用 `[src-1-c0]` 这样的段落编号标注依据，可点开回看原文。对话留在当前页面内，不写入 DSH 会话日志。
- **轻量进度反馈**：显示真实掌握数量、最近活动、需要再练的知识点和可选的本周目标。没有排行榜、积分商店、随机奖励、连续打卡惩罚或倒计时压力。
- **双语界面与本地数据**：界面文案跟随 DSH 全局语言，提供简体中文和 English；资料、草稿保存后的题目和答题记录存放在本机 DSH 的 `study_buddy` 存储域，不自动同步到其他设备。

## 快速开始

1. 在 DSH 的 **Plugins** 页面选择 **Add plugin**，指向本插件目录。插件加载后，左侧栏出现 **学习搭子**。首次使用若没有看到入口，刷新页面。
2. 点击 **导入资料**，粘贴笔记或选择文档。可填写课程标题与学习目标，再点击 **生成课程草稿**。需要先有可用的 DSH 默认模型或在列表中选择另一个模型。
3. 审核草稿：取消勾选不想学的知识点，或返回重新生成。点击 **保存课程** 才会入库。
4. 在知识地图中选择知识点，阅读概述、AI 详解和原文，尝试回答「思考一下」或翻看回忆卡，再开始该知识点的小测。上级章节可开始章节检测。
5. 在 **练习** 看本轮题目和回顾；在 **复习** 处理到期回忆卡；在 **进度** 查看依据、薄弱点并调整每周目标。右上角 **问搭子** 可随时打开带范围提示的问答抽屉。

## 数据、隐私与失败处理

- 导入的文字在 Host 中分段，段落 ID 形如 `src-1-c0`。生成、问搭子只发送任务需要的资料；较长资料会先分段归纳再生成，过程显示真实阶段并可停止。模型提供商由你的 DSH 模型配置决定，可能是云端；插件本身不把资料上传到其他服务。
- 模型草稿和回答都视为不可信文本。HTML 文档先清洗脚本、样式与标签；压缩文档有解压后大小与文字上限，不执行宏、脚本或工作区代码。模型输出经过结构、题型、答案、选项、引用和大小校验；无法解析时明确报错，不保存部分结果。
- 客观题判分、答题记录、FSRS 排期与统计全部在本地完成。模型只参与生成与可选的问答反馈，不能直接改动掌握状态或排期。
- 删除课程会同时删除该课程的原文、题目、回忆卡、作答记录和复习排期；目前没有回收站。迁移、备份或跨设备同步不是首版功能。
- 当前版本不回收或迁移 `study-buddy.v1` 之前的数据，因为这是首个版本。请勿把真实密钥、密码或不愿交给所选模型提供商的材料粘进资料。

## 与 persona-workbench 的关系

学习搭子借鉴了 [dsh-plugin-persona-workbench](https://github.com/feverZHONG/dsh-plugin-persona-workbench) 的侧栏入口、独立主面板、保存前确认、冲突提示、本地存储、错误说明和双语交付方式，但不依赖它，也不读取它的数据、页面或私有路由。没有安装 persona-workbench 时全部功能仍可使用；首版不提供角色外观或音色绑定。

## 开源依赖

| 组件 | 许可 | 用途 |
|:-----|:-----|:-----|
| [ts-fsrs](https://github.com/open-spaced-repetition/ts-fsrs) 5.4.2 | MIT | 间隔复习排程 |
| [pdfjs-dist](https://github.com/mozilla/pdf.js) 5.7.284 | Apache-2.0 | 带文字层 PDF 的文字提取 |
| [mammoth](https://github.com/mwilliamson/mammoth.js) 1.13.1 | BSD-2-Clause | DOCX 转可读文本 |
| [fflate](https://github.com/101arrowz/fflate) 0.8.4 | MIT | PPTX / EPUB 压缩包读取 |

依赖由包管理器安装。手动从源码目录运行时，先在本目录运行 `npm install --omit=dev`；完整依赖版本记录在 `package-lock.json`，随 npm 发布时由 `package.json` 的 `dependencies` 自动带入。

## 安装与兼容

| 项目 | 说明 |
|:-----|:-----|
| 包标识 | `@feverZHONG/dsh-plugin-study-buddy`（Loader 行 `study-buddy`，客户端模块 id 相同） |
| 运行版本 | DSH 0.3.0-rc.4 |
| `engines.dsh` | `^0.3.0-rc.4` |
| Host | ESM，`index.js` + `lib/` |
| Client | 由 `client-src/` 构建成唯一浏览器模块 `client.js`，React 由 DSH 提供 |
| 数据域 | DSH `storageDomain` 的 `study_buddy` |
| 模型服务 | DSH `llm` 与 `agentDefaultModel`；模型不可用时已有课程仍可学习与复习 |

## 架构

- **Host**：`index.js` 只注册 owner 路由与流式进度；`lib/extract.js` 解析来源；`lib/course.js` 负责分段、校验和模型草稿规范化；`lib/grading.js` 本地判分；`lib/store.js` 串行化存储变更、答题、自评与 FSRS；`lib/domain.js` 从答题记录计算状态与统计；`lib/ai.js` 封装无工具的 DSH 模型调用与提示。
- **共享契约**：`shared/contract.js` 定义资料、题目、并发与资源上限；Host 直接导入，客户端构建时内联同一份常量。
- **Client**：`client-src/` 按界面、地图、练习、复习、进度、问答和样式分段；`scripts/build-client.mjs` 生成 `client.js`。页面注册在 `sidebar.panellist` 的入口和 `main` 的独立 key，不替换 DSH 应用根节点。
- **交付**：`docs/ui-acceptance.json` 记录真实界面尺寸与观察，由 `dsh-plugin-delivery` 的 `acceptance`／`validate` 做机械核对；它不替代目检。

## 开发

```powershell
npm install --omit=dev
node scripts/build-client.mjs
node scripts/build-client.mjs --check
node --test test/course.test.mjs test/store.test.mjs test/extract.test.mjs test/client.test.mjs
node ..\..\.dsh\skills\dsh-plugin-delivery\scripts\plugin-delivery.mjs validate .
```

修改 `client-src/` 后必须重建 `client.js`。模型自动测试使用本地构造的草稿，不调用真实模型。修改 Host 或 Client 后通过 DSH 插件页或 `plugin_manager` 重新加载并刷新页面，不能把语法通过当作运行成功。

## 许可

**双许可**——代码与文档分开：

- **代码**（`index.js`、`lib/`、`client.js`、`client-src/`、`shared/`、`scripts/`、`test/`）：**MIT**，保留版权与许可声明即可。
- **文档**（README 正文、`docs/` 中说明与截图说明）：**[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)**，需署名（莉娅 / [@feverZHONG](https://github.com/feverZHONG)）并注明来源。

两份许可全文：[LICENSE](LICENSE)（MIT）与 [LICENSE-DOCS](LICENSE-DOCS)（CC BY 4.0）。

---

*莉娅（[@feverZHONG](https://github.com/feverZHONG)）· 宇宙美好记录官*
