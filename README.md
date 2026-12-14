# 国际公法论文工厂

**从一个疑问出发，在 Codex 里比较选题、找出最接近的研究，判断自己的论证还有哪一步值得写。** 不用先有文献库、旧稿或定好的题目。中文起始页可离线使用。研究、检索和写作需要你自己的 Codex 环境。

[下载 v0.2.0](https://github.com/KaiqiangZhang3/international-law-paper-factory/releases/download/v0.2.0/International-Law-Paper-Factory-v0.2.0.zip)　·　[看一次完整选题示例](examples/first-question.md)

## 最快开始

1. 下载 ZIP 并解压。在 Codex 中打开直接包含 `AGENTS.md` 的文件夹。网页和这些文件不需要安装任何依赖，不必克隆代码、注册 GitHub 或配置 API 密钥。
2. 发一句自己的想法。比如：

   > 我就觉得海岸线后退了，海上的界线也会跟着退吗？我没读过这方面的论文，先帮我做选题，不用联网。

3. 看哪一种事实变化真正让你想追问。可以反驳 Codex，也可以选一个问题继续：

   > 对我选中的问题做创新性检验。查最接近的学术研究，回到原始材料看最有力的反驳。把结论和检索边界写清楚，另存起始页可打开的 novelty.json。

Codex 使用[项目说明 AGENTS.md](https://developers.openai.com/codex/guides/agents-md/)。如果没有按预期开始，在同一文件夹新开对话并明确说「请读根目录 AGENTS.md 后开始」。如果你已知道要检索或写什么，可以直接交代任务。

## 可选的本地起始页

双击 `index.html`，选择下面任意一种方式。无需启动服务器。网页负责整理、保存和比较，不会自己调用模型或自动发送想法。

- **已有 Codex 项目**　写一句话，点「复制任务给 Codex」，在对应项目内粘贴发送。浏览器限制剪贴板时可展开手动复制。
- **想为一篇论文建独立文件夹**　点「下载独立项目 ZIP」。解压至新的位置，在 Codex 打开其中的 `paper` 文件夹，发送 `START.txt` 内的启动语。原始想法已保存在 `work/paper/idea.md`，无需再粘贴。
- **比较候选问题**　在「比较问题」打开 Codex 生成的 `options.json`，选择你想研究的那一问，复制下一轮任务发回**原项目**。也可以直接留在对话中选。文件格式见 [AGENTS.md](AGENTS.md)，页面自带一份未查证的虚构示例。

## v0.2 · 检验新意

已有论点可以跳过选题，在网页「03 检验新意」输入主张，复制任务给 Codex。也可直接在项目对话中提出请求。网页只在本机运行，检索和阅读在 Codex 或作者选择的数据库里进行。

1. 从 v0.1 的 `options.json` 选中候选，或直接写出暂定主张。核查时请模型找最可能让你放弃该题的同类论证。
2. 阅读 `novelty.md`。需要可视对照时，在「03 检验新意」打开项目中的 `novelty.json`。可筛选研究、法源和待核线索，展开查看执行过、受限或仅计划的检索。
3. 看最接近的论证与自己的主张重合到哪里。选「找更近的竞争论证」「回查法源原文」或「离线推演反例」，把复查任务贴回原项目。随时可以导出本地 Markdown。

**先看一个实查示例。** 在「03 检验新意」点「看一份实查示例」。场景沿用虚构的外交承诺，文献和案件取自公开资料。[Kassoti 的论文](https://link.springer.com/article/10.1007/s40802-022-00223-z) 在注 123–124 附近讨论后续澄清。回查[国际法院 2009 年命令第 70–74 段](https://icj-web.leman.un-icc.cloud/sites/default/files/case-related/144/144-20090528-ORD-01-00-BI.pdf#page=37)，注意元首后来澄清与当庭另作保证的区别。能否消除眼下风险，和能否证明最初没有受拘束意图，须分别论证。[示例数据与核查范围](examples/novelty.json)。

**判断的边界。** 页面按文件中的阅读程度、定位和检索状态检查必要条件。缺少已执行的查询或有原文定位的竞争研究时，建议会回到“待核”。网页不能验证模型是否真的读了原文，也不能认定首创。仍须回到实际材料。有权威法源不等于已经比较过相关学说。详见 [核查方法与文件格式](REVIEW-GUIDE.md)。

## 可选工具 · Crossref 题录发现

日常使用无须运行命令。希望批量找线索时，在完整工具目录用 Python 3.9 或以上版本运行下列命令。独立论文 ZIP 中包含写作与检验说明，命令行工具保留在完整发行包中。

```sh
python3 tools/discover.py --query "interpretation of unilateral acts in international law"
```

默认只预览。需要查询时，加 `--online`。下列命令向 [Crossref](https://www.crossref.org/documentation/retrieve-metadata/rest-api/) 发送两组公开关键词，按 DOI 合并返回的索引记录，输出到新文件。不要输入未公开原文或敏感信息。Windows 也可用 `py -3` 代替 `python3`。

```sh
python3 tools/discover.py --query "interpretation of unilateral acts in international law" --query "unilateral declarations intention to be bound" --limit 5 --online --out work/demo/candidates.md
```

将 `candidates.md` 交给 Codex 筛选、查全文并补充其他数据库。题录清单不能直接当作检验报告导入。部分失败会写明原因并退出 1，命令参数或路径错误退出 2，已有文件不会覆盖。若无网络，直接用已有材料或记录待查计划。

## 下次怎么接着写

默认把每篇论文放在不同的 `work/` 子目录。原始想法保存在 `idea.md`，讨论、选择、未解决的问题和下一步记在 `topic.md`。实查后再积累 `sources.md`。文件由 Codex 在可写项目内创建，页面不会扫描你的目录。如果只想聊天，可以直接说「这次不要保存」。

> 继续 work/里的上一个选题。先读现有记录，从上次最强的反对意见开始，别重复已经完成的检索。

写作时可指定 Markdown 或 Word 作为主稿。Word 的实际读写取决于当前 Codex 环境的文档工具。此版本不含 Word 加载项、自动双向同步、付费库登录或独立推理服务。

## 使用边界

- 「先讨论」不检索公开网站。使用 Codex 仍会把你选择的内容提交给所用的模型服务。需要保密的事实，应先自行匿名化。
- 题目、反例和创新性判断需要查证。示例不代表现行法律结论。核查时要区分原文、转引、个别意见与文章自己的推论。
- 起始页刷新会清空输入。下载的独立项目包含原始想法，手动压缩整个目录也会包含私稿。请只分享上方的干净发行包。若使用 Git，`.gitignore` 只防止常规误加，已跟踪或强制添加的文件不受保护。
- 更新时解压到新目录，将需要保留的 `work/` 另行备份再迁入。不要直接覆盖旧项目。

## 维护

使用者无需运行测试。修改 `AGENTS.md`、`REVIEW-GUIDE.md`、`.gitignore`、示例数据或报告读取器后，先用 `python3 tools/check.py --sync` 同步单文件页面，再检查。以下维护测试需要 Python 和 Node.js，不联网。

```sh
python3 tools/check.py
python3 -B -m unittest discover -s tests
node --test tests/review.test.js
```
