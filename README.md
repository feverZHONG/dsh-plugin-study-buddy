# dsh-plugin-study-buddy

[简体中文](README.md) | [English](README.en.md)

DeepSeek Harness（DSH）WebUI 里的学习同伴插件。学习搭子先陪你读，再合上资料让你用自己的话写解释；考官只对照原文追一个问题，哪些缺口值得留下，由你决定。插件在 DSH 主面板内运行，不需要另开网站或配置自己的 API Key。

> **分类：代码插件（Host + Web Client）· 学习与复习（`education`）**
>
> **v1.7.3（2026-12-25）角色工坊界面修正**：修复编辑器输入区压到预览卡的问题，让弹窗按实际可用高度收缩并在窄屏改为单列；补上必填名的就地错误、完整资料预览，以及键盘焦点、页签切换和未保存离开的可靠行为。角色字段、评分、证据、存储与运行行为不变。

## 学习搭子是什么

**这个插件的核心就是学习搭子。** 它不是题库，也不是替你答题的 AI 老师；它陪你把理解读进去、写出来，再一起把没讲清的地方留下来。阅读、脱稿反讲、误解本、学习档案、角色工坊与追问排练，都是这一个学习搭子的能力。角色只改变陪伴与呈现，不改评分、证据或确认权。

## 效果图

![学习搭子功能示意：陪你读，合上资料写下解释；考官只追一个关键缺口，由你确认记下或忽略；高压锅示例为合成内容](https://raw.githubusercontent.com/feverZHONG/dsh-plugin-study-buddy/main/docs/images/workspace-wide.png?v=1.7.2-art4)

*功能示意图，非实际界面截图；高压锅示例与追问为合成内容，并非真实模型输出。考官反馈仅作参考，是否记下由你决定；实际界面和配色以安装后的 DSH 为准。*

## 核心能力

- **书页、合卷与学习工作台**：按原章节阅读，可收起小黑板；读到停点可直接合卷。学习地图、练习、复习与误解本用于准备和核对；只有不展示提示的冷复讲和你的确认才算复验依据。详见[误解本与脱稿复验](docs/MISCONCEPTIONS.md)。
- **先反讲，再被追问**：首答前不展示概述、详解、原文或旧回答；一轮最多三次回答。考官对照当前知识点的原文指出讲到的、遗漏的或说错的，并追一个聚焦问题；缺口由你决定记下或忽略。反馈只作参考，不改变掌握或排期。详见[反讲教练](docs/RETELL.md)。
- **角色工坊**：内置角色库，可创建、编辑、复制、删除带头像与展示字段的角色。同行者只在书页陪伴，导师只在轮后复盘，考官呈现只改写已校验反馈的语气；三者共用同一套展示白名单，不接收 `prompt`、背景或评分规则。换角色会打开该角色自己的对话，切回可恢复。详见[同行者与导师](docs/ROLES.md)。
- **轮后追问排练**：从已完成且有评估的轮次进入，沿用考官呈现的风格继续练同一个点，最多 8 次回答；不评分，不改缺口、排期或证据。详见[追问排练](docs/REHEARSAL.md)。
- **误解本与两级复验**：确认缺口后，新开的无提示冷复讲提供即时证据；带提示的定向修补只算练习。即时确认满 24 小时后可做换提示的延迟变式复验（试验）；两级确认都可由你撤销。详见[误解本](docs/MISCONCEPTIONS.md)与[延迟变式复验](docs/DELAYED-VARIANT.md)。
- **可校验的学习档案**：把全部学习记录导出为本机 JSON，恢复前核对格式、哈希和引用并预览；整份替换后保留一个撤销槽。详见[本机学习档案](docs/ARCHIVE.md)。
- **自己的课程**：内置双语基础课无需模型即可阅读、练习和复习；也可粘贴笔记或导入 Markdown、TXT、HTML、带文字层的 PDF、DOCX、PPTX、EPUB，由模型起草课程供你审核。解析在本机完成。

## 快速开始

1. 在 DSH 中加载插件，左侧出现 **学习搭子**；打开内置课程，或导入自己的资料。
2. 合上资料，选一个知识点写下解释，点 **请考官看看**。逐条决定是否记下反馈，可回答一个追问，或结束本轮并自评下次重讲时间。
3. 轮次结束后，可从历史进入 **继续追问排练**；也可去 **误解** 标签做带提示修补、冷复验或 24 小时后的延迟变式复验。
4. 在顶栏 **角色** 中新建或选择角色，再分别指定谁陪你读、谁帮你复盘、谁呈现考官语气。
5. 在课程库打开 **学习档案** 保存或恢复完整记录。

## 数据、隐私与边界

- **只在你主动操作时调用模型**：生成课程草稿、请考官看回答或追问、与同行者／导师／排练对话，才把该次所需范围发给 DSH 配置的模型。模型没有工具；反馈、课程草稿与角色对话按不可信文本处理。
- **本机优先**：课程、回答、反馈、误解与排期在本机 DSH 的 `study_buddy` 存储域；角色库、绑定与角色对话在浏览器 localStorage。没有账号、云同步、遥测或后台任务。删除课程或删除角色会连带删除相关记录，没有自动备份。
- **角色只改变呈现**：三端共用展示白名单；正式考官评分不接收角色，角色不能改 verdict、缺口、引用、确认或 FSRS。角色语气转述失败会回退中性，结构化依据始终可核对。
- **档案是手动副本**：导出文件是未加密 JSON，含私人回答、弱点与资料；恢复只接受你确认的完整档案并整份替换。请妥善保存，不要把密钥、密码或不愿交给模型提供商的材料放进资料或回答。
- **不是学习效果证明**：流程、记录与界面不保证提分、长期保持或考官判断准确；`learnerVerifiedAt`、延迟确认和自评都只是学习者自己的判断。

## 文档

| 文档 | 内容 |
|:--|:--|
| [反讲教练](docs/RETELL.md) | 一轮流程、追问工作区、发给模型的范围、重试与版本边界 |
| [同行者与导师](docs/ROLES.md) | 内置角色库、三端权限、角色级对话与证据边界 |
| [追问排练](docs/REHEARSAL.md) | 轮后练习、材料范围、上限与不计证据边界 |
| [误解本与脱稿复验](docs/MISCONCEPTIONS.md) | 状态、独立证据、定向修补与撤销 |
| [延迟变式复验](docs/DELAYED-VARIANT.md) | 24 小时门槛、提示来源、考官与排期边界 |
| [本机学习档案](docs/ARCHIVE.md) | 导出、预览、恢复、撤销、校验与隐私 |
| [内置课程维护](docs/BUILTIN-COURSE.md) | 稳定 ID、内容包修订与进度继承 |
| [总开发地图](docs/DEVELOPMENT-MAP.md) | 已交付事实、证据缺口、方向与停止条件；不是排期承诺 |

## 开发与验证

```powershell
npm install --omit=dev
node scripts/build-client.mjs
node scripts/build-client.mjs --check
node --test test/*.test.mjs
node ..\..\.dsh\skills\dsh-plugin-delivery\scripts\plugin-delivery.mjs validate .
```

修改 `client-src/` 后必须重建 `client.js`。Host 位于 `index.js` 与 `lib/`；测试使用本地草稿、假模型流和隔离存储，不调用真实模型。`docs/ui-acceptance.json` 记录真实界面尺寸与观察，由交付 CLI 做机械核对，不替代人工目检。测试全绿不替代真机重载与实际使用。

## 安装与兼容

| 项目 | 说明 |
|:--|:--|
| 包标识 | `@feverZHONG/dsh-plugin-study-buddy`（Loader 行 `study-buddy`，客户端模块 id 相同） |
| 运行版本 | DSH 0.3.0-rc.5 |
| `engines.dsh` | `^0.3.0-rc.5` |
| Host | ESM，`index.js` + `lib/` |
| Client | `client-src/` 构建成 `client.js`，React 由 DSH 提供 |
| 数据域 | DSH `storageDomain` 的 `study_buddy`；角色与对话另存浏览器本地 |
| 模型服务 | DSH `llm` 与 `agentDefaultModel`；模型不可用时已有课程仍可阅读、作答、复习与自评 |

依赖：`ts-fsrs`、`pdfjs-dist`、`mammoth`、`fflate`；版本见 `package-lock.json`。从源码运行前先执行 `npm install --omit=dev`。

## 许可

双许可：代码（`index.js`、`lib/`、`client.js`、`client-src/`、`shared/`、`scripts/`、`test/`）为 **MIT**；文档、说明与内置课程文字（`README`、`docs/`、`content/`）为 **[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)**，需署名莉娅／[@feverZHONG](https://github.com/feverZHONG) 并注明来源。全文见 [LICENSE](LICENSE) 与 [LICENSE-DOCS](LICENSE-DOCS)。

---

*莉娅（[@feverZHONG](https://github.com/feverZHONG)）· 宇宙美好记录官*
