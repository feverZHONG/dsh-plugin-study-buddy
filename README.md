# dsh-plugin-study-buddy

[简体中文](README.md) | [English](README.en.md)

DeepSeek Harness（DSH）WebUI 里的学习同伴插件。学习搭子陪你读、合上资料写下自己的解释，再由固定考官对照原文给参考反馈；哪些缺口值得留下，由你逐条确认。插件在 DSH 主面板内运行，不需要另开网站或配置 API Key。

> **分类：代码插件（Host + Web Client）· 学习与复习（`education`）**
>
> **v1.7.11（2026-12-30）DSH 0.4.0-rc.2 兼容性维护**：以 DSH 0.4.0-rc.2 为支持基线，更新 `engines.dsh`，并重新核对插件使用的 Host、Client、模型与面板入口。没有运行时功能变更，课程、角色、评分、证据、存储与界面行为不变；内置课程内容仍为 r6（适配 v1.7.9）。

## 学习搭子是什么

**这个插件的核心就是学习搭子。** 它不是题库，也不是替你答题的 AI 老师；它陪你把理解读进去、写出来，再一起把没讲清的地方留下来。阅读、合卷反讲、误解本、学习档案、角色工坊与追问排练都是它的能力；角色只改呈现与陪伴，不改评分、证据或确认权。

## 效果图

![学习搭子功能示意：陪你读，合上资料写下解释；考官只追一个关键缺口，由你确认记下或忽略；高压锅示例为合成内容](https://raw.githubusercontent.com/feverZHONG/dsh-plugin-study-buddy/main/docs/images/workspace-wide.png?v=1.7.2-art4)

*功能示意图，非实际界面截图；高压锅示例与追问为合成内容，并非真实模型输出。考官反馈仅作参考，实际界面和配色以安装后的 DSH 为准。*

## 核心能力

- **阅读与合卷反讲**：按章节读、随时合卷写下解释。首答前不展示概述、原文或旧回答；考官对照当前原文指出讲到、遗漏或说错之处，并只追一个聚焦问题。最多三次回答，缺口确认、自评与再次到期都由你参与。
- **角色工坊**：在本机创建、编辑、复制和删除带头像与展示字段的角色，分别用于同行者、导师和考官呈现。三端共用一套展示白名单，不接收任意提示词、背景或评分规则。
- **可选角色工作台联动**：入口在「角色工坊 → 我的角色 → 打开角色工作台」。角色工作台是独立可选插件 [dsh-plugin-persona-workbench](https://github.com/feverZHONG/dsh-plugin-persona-workbench)，可集中创建、编辑和保存人设；学习搭子也可只读导入它已保存的角色。导入后是独立编辑的本地副本，不复制系统提示或背景，不自动同步，也不写回工作台；未安装该插件时，本地角色仍完整可用。
- **轮后追问排练**：完成一轮后，可沿用考官呈现的角色风格继续练同一个点。最多 8 次问答，不评分、不改缺口、排期或证据。
- **误解本与两级复验**：你确认的缺口进入误解本。新开的无提示冷复讲提供即时证据；即时确认满 24 小时后，可再做换提示的延迟变式复验。两级结果都要你亲自确认，也可撤销。
- **学习档案与课程**：完整学习记录可导出为本机 JSON，恢复前会校验并预览，整份替换保留一次撤销。内置双语基础课可直接使用；也可导入 Markdown、TXT、HTML、PDF、DOCX、PPTX、EPUB，由模型起草课程供你审核，解析在本机完成。

## 快速开始

1. 在 DSH 中打开 **学习搭子**，选内置课程或导入自己的资料。
2. 阅读后合上资料，写一段解释并点 **请考官看看**；逐条决定是否记下反馈，可回答一个追问或结束本轮自评。
3. 之后可进入追问排练；在 **误解** 中做修补或复验；在 **学习档案** 保存、恢复全部记录。
4. 在顶栏 **角色** 新建或选择角色，再指定谁陪你读、谁帮你复盘、谁呈现考官语气。

## 数据、隐私与边界

- **按需调用模型**：只有生成课程草稿、请考官看回答、角色对话或追问排练时，才把本次所需范围交给 DSH 配置的模型。模型不接工具，输出按不可信文本处理。
- **保存在本机**：学习记录进入 DSH 的 `study_buddy` 存储域；角色、角色绑定与角色对话在浏览器 localStorage。没有账号、云同步、遥测或后台任务。
- **角色不碰证据**：正式考官评分不接收角色；角色不能改判定、缺口、引用、确认或 FSRS。角色语气转述失败会回退中性依据。
- **不是备份或学习效果保证**：导出的档案是未加密 JSON，请自行妥善保存；流程、记录与界面不保证提分、长期保持或考官判断准确。

## 文档

| 文档 | 内容 |
|:--|:--|
| [反讲教练](docs/RETELL.md) | 轮次流程、材料范围、重试与证据边界 |
| [同行者与导师](docs/ROLES.md) | 角色库、三端权限、角色对话与编辑体验 |
| [角色工作台（可选插件）](https://github.com/feverZHONG/dsh-plugin-persona-workbench) | 创建、编辑人设；学习搭子只读导入入口与边界 |
| [追问排练](docs/REHEARSAL.md) | 练习范围、回答上限与不计证据边界 |
| [误解本与脱稿复验](docs/MISCONCEPTIONS.md) | 状态、证据资格、修补与撤销 |
| [延迟变式复验](docs/DELAYED-VARIANT.md) | 24 小时门槛、提示来源与排期边界 |
| [本机学习档案](docs/ARCHIVE.md) | 导出、预览、恢复、撤销与校验 |
| [内置课程维护](docs/BUILTIN-COURSE.md) | 稳定 ID、内容修订与进度继承 |
| [总开发地图](docs/DEVELOPMENT-MAP.md) | 已交付事实、证据缺口与方向；不是排期 |

## 安装与兼容

| 项目 | 说明 |
|:--|:--|
| 包标识 | `@feverZHONG/dsh-plugin-study-buddy`（Loader 行 `study-buddy`，客户端模块 id 相同） |
| 运行版本 | DSH 0.4.0-rc.2 |
| `engines.dsh` | `^0.4.0-rc.2` |
| Host | ESM，`index.js` + `lib/` |
| Client | `client-src/` 构建成 `client.js`，React 由 DSH 提供 |
| 数据域 | DSH `storageDomain` 的 `study_buddy`；角色与对话另存浏览器本地 |
| 模型服务 | DSH `llm` 与 `agentDefaultModel`；没有模型时已有课程仍可阅读、作答、复习与自评 |
| 插件目录 | [dshmarket 收录页](https://awesome-dsh-plugin.com/p/feverZHONG/dsh-plugin-study-buddy/) |

依赖 `ts-fsrs`、`pdfjs-dist`、`mammoth`、`fflate`，版本见 `package-lock.json`。

## 许可

双许可：代码、脚本与测试为 **MIT**；文档、说明与内置课程文字为 **[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)**，需署名莉娅／[@feverZHONG](https://github.com/feverZHONG) 并注明来源。全文见 [LICENSE](LICENSE) 与 [LICENSE-DOCS](LICENSE-DOCS)。

---

*莉娅（[@feverZHONG](https://github.com/feverZHONG)）· 宇宙美好记录官*
