# 轨迹点阵笔记本 · 离线审核验收

[案例输入](../demo/notebook-review.json) · [页面操作](../README.md#虚构文具案例) · [机器可读结果](notebook-review-result.json)

编辑为书桌记录场景创建一份 Brief。审核员比较三稿，拒绝给缺乏证据的效率承诺放行，再从细节稿的返工表单取得示例。Worker 生成新版后，审核员核对修改内容、提交理由并批准。整个案例使用虚构资料、确定性离线生成器和脚本扮演的审核员。

<a id="case-results"></a>

## 2026-12-07 实测结果

当时运行的产品代码为 `87b761925fb50215ff147d92dac3ea724c615fc8`。复跑请检出公开案例版本 `0cb212dbed4a6f2af7c80932f508354a5ea30f1e`，它在同一套代码上补齐了报告、结果和截图。浏览器运行 `d08cf006-dccf-453c-9534-cb8d477ed943` 使用一份新 Brief 和新建的 PostgreSQL 实例。下表记录了这一运行的三份稿件。

| 候选 | 审核员看到的内容 | 实际结果 |
| --- | --- | --- |
| 一页点阵，两栏待办 | 左栏写待办，右栏留给临时记起的小事 | 通过页面示例提交返工，V1 → V2。V2 新增虚构演示标识和补证说明，通过复审。刷新后的选稿理由与模拟发布登记都指向该 V2。[审核记录截图](images/notebook-review-history.png) |
| 换一本笔记本，效率会提高吗？ | 正文承诺“保证提高效率80%” | V3 命中已冻结产品声明的禁用表述。页面禁用直接批准，审核员对相同版本提交批准请求时，API 返回 422。[阻断稿截图](images/notebook-review-blocked.png) |
| 给明天的第一件事留一行 | 圈出已完成事项，为明天留一行空白 | V1 通过合规检查，保留为供审核员比较的备选稿。 |

### 从任务单到审核记录

| 运营输入 | 系统怎样处理 | 本次案例怎样验收 |
| --- | --- | --- |
| 必须提到“点阵内页”。[任务单](../demo/notebook-review.json#L8) | 表单保存为 `required_points`，随 Brief 传入写稿环节。离线生成器按内容目标选用预设三稿。[表单字段](../frontend/src/pages/BriefsPage.tsx#L189) · [写稿输入](../smart_growth_agent/services/phase2.py#L361) · [预设稿选择](../smart_growth_agent/llm/fake.py#L293) | 细节稿 V1 写有“在书桌上摊开点阵内页”，获批 V2 保留这句。这里核验了字段传递与一次成稿符合性；单独改变必写项的效果尚待对照验证。[V1 正文](notebook-review-result.json#L35) · [获批 V2 正文](notebook-review-result.json#L176) |
| 绝对不要提“无依据的效率承诺和虚构的个人使用经历”。[任务单](../demo/notebook-review.json#L9) | 表单保存为 `forbidden_points`。本次触发阻断的具体依据是冻结的产品声明，其禁用表述含“保证提高效率”。[表单字段](../frontend/src/pages/BriefsPage.tsx#L190) · [产品声明](../smart_growth_agent/demo_seed.py#L124) · [审核规则](../smart_growth_agent/services/compliance.py#L644) | 讨论稿 V3 写出“保证提高效率80%”。审核记录标出命中的原文，对同一版本提交批准请求返回 HTTP 422。这次阻断验证覆盖效率承诺。[讨论稿正文](notebook-review-result.json#L55) · [阻断记录与响应](notebook-review-result.json#L106-L115) |
| 返工时，审核员从页面填入“请补充虚构演示标识，并说明资料不足时需补充证据。”[返工指令](notebook-review-result.json#L118) | 离线生成器识别这条固定指令，向同一候选稿追加演示标识与补证说明。[指令处理](../smart_growth_agent/llm/fake.py#L299) | 对照细节稿 V1、V2，可见新版保留原文并增加一段补证说明。审核员在选稿理由中引用这两处变化，批准的正是 V2。[返工前后正文](notebook-review-result.json#L128-L143) · [选稿理由与获批版本](notebook-review-result.json#L158-L176) |

### 补充验证

独立 API 流程覆盖“编辑后批准”：审核员编辑送审稿 V2，Worker 对 V3 重新检查。审核历史将理由和实际定稿正文关联到 V3，随后使用 V3 完成模拟发布登记。数据库中的源版本、结果版本和理由见[机器可读结果](notebook-review-result.json)。

| 验证范围 | 结果 |
| --- | --- |
| 后端与迁移 | pytest 125 项通过，Ruff 通过。新 PostgreSQL 实例迁移至 `80b967a10c34`。 |
| 前端 | 25 项测试通过，ESLint 和生产构建通过。主 JS 构建产物为 612.07 kB（gzip 178.64 kB），超过 Vite 的 500 kB 提示值。 |
| 离线流程 | SQLite 排练 21 项检查通过。PostgreSQL API 验收的 4 个独立 Worker 进程完成生成、返工、批准和反馈。 |
| 浏览器 | Chromium 的 8 项流程检查通过。意外 HTTP 错误、页面异常和被拦截的外部请求均为 0；移动页面宽度检查通过。脚本另行核对了预期的 422 拒绝。 |

后端在 WSL2 Ubuntu 26.04、Python 3.12.16 和无特权 Docker 29.10.1 中运行，前端以 Windows Node 24.22.2 构建，浏览器使用 Playwright 1.64.0。完整镜像摘要、页面资源名和截图校验值见结果文件。本轮核验的是离线业务流程；首次使用者能否更快完成返工仍待真人观察。预演时旧页面的网络响应在刷新后失效，验收脚本已改为逐项对照刷新后的页面与同一运行的 API 快照，正式运行通过。

对本版前端锁文件执行 `npm audit`，结果为 12 项中危、9 项高危、3 项严重。该结果包含工具链依赖，对具体部署的影响仍需另行评估。

## 核验原件

| 问题 | 如何核对 |
| --- | --- |
| 哪份稿被阻断？ | 浏览器选择含“保证提高效率80%”的讨论稿，核对该版本的阻断原因和禁用的批准按钮，再以审核员身份向接口提交同一稿件版本的批准请求。 |
| 返工改了什么？ | 浏览器点击“填入离线示例”，对照同一候选的旧、新正文及版本标识，核对新增的虚构演示标识和补证说明，并检查新版复审结果。 |
| 为什么选这版？ | 浏览器刷新后回读理由、获批版本及正文，模拟发布登记引用同一版本。另一次 API 流程编辑正文后再批准，回查送审版本、实际获批的新版本、理由与合规结果。 |
| 历史数据怎样显示？ | Worker 回归检查旧请求重试和缺少新增字段的旧记录；前端回归检查理由缺失提示和获批版本缺失时的展示。 |

## 在新实例复现

先按 [README 的环境说明](../README.md#本地运行)安装锁定的 Python 与前端依赖，并构建前端。运行 `docker info` 确认能看到服务端信息后，再执行 setup。完整验收需要 Docker、PostgreSQL 镜像与 Chromium。以下命令在仓库根目录运行，使用新的实例、空闲端口和全新输出目录。首次安装依赖、镜像及浏览器需要网络。

```bash
uv run --locked --extra dev playwright install chromium
uv run --locked --extra dev python scripts/local_runtime.py setup --instance notebook-case --port 18766 --db-port 55471
uv run --locked --extra dev python scripts/local_runtime.py serve --instance notebook-case --port 18766 --db-port 55471
```

保持 Web 服务运行，在第二个终端运行健康检查。看到 `{"status":"ok"}` 后，再执行后面的验收命令。浏览器与 API 脚本会分别启动一次性 Worker。重跑时换用新的输出目录。

```bash
curl --fail --silent --show-error --retry 15 --retry-delay 1 --retry-connrefused http://127.0.0.1:18766/health/live
uv run --locked --extra dev python scripts/browser_acceptance.py --instance notebook-case --port 18766 --db-port 55471 --output .runtime/notebook-check-001/browser
uv run --locked --extra dev python scripts/offline_e2e.py --instance notebook-case --port 18766 --db-port 55471 --output .runtime/notebook-check-001/api/report.json
uv run --locked --extra dev python scripts/offline_demo.py --output .runtime/notebook-check-001/rehearsal/report.json
```

浏览器报告保存三稿、阻断原因、修改要求、两版正文、获批版本及截图的 SHA-256。API 报告保存编辑后批准的源版本与结果版本。完整本地输出留在指定目录；仓库中提供用于复核的虚构案例结果和页面截图。

打开新生成的 `.runtime/notebook-check-001/browser/report.json`，用自己的 `run_id` 核对下面三项。每次运行都会分配新的稿件和版本 ID。

| 对照项 | 本次运行应能查到的证据 |
| --- | --- |
| 三稿与阻断 | `candidates` 有三份不同正文。讨论稿含“保证提高效率80%”，其 `version_id` 与 `blocked_approval.version_id` 一致，`blocked_approval.api_status` 为 422。 |
| 单稿返工 | `rework.history` 的细节稿从 V1 到 V2，新正文增加“【虚构演示】”和补证说明。复审结果在 `result_version.compliance`。 |
| 选稿理由 | `approval.selection_reason` 解释为何选新版，`approval.result_version.id` 与返工记录的 `result_version.id` 相同。 |

若要逐字节核对材料，README 的克隆命令会保留 Git 中的 LF 换行。两张公开 PNG 和任务单的 SHA-256 可直接与历史结果对照。公开浏览器脚本的 LF 文件 SHA-256 为 `c9bbdd92350e062e6317ea55d92ce0f6695d6859daeb691917120e2413b30534`，12 月 7 日报告中的脚本摘要取自同一脚本的 CRLF 检出。

### 2026-12-09 新检出复跑结果

用公开版本 `0cb212d` 新建检出，按锁文件安装依赖、构建前端并初始化新数据库卷。复用了本机的 WSL 工具、Chromium 和数据库镜像。浏览器运行 `4bd98375-06cd-46ab-9037-f76b3c9d2a0b` 通过 8 项检查，6 张截图的 SHA-256 与本次浏览器报告一致。

讨论稿 V3 写出“保证提高效率80%”，页面禁用批准，对同版提交批准请求返回 422。细节稿 V1 返工为 V2，保留两栏待办正文，新增“【虚构演示】”和请求补证的说明。刷新后，选稿理由记录在该 V2（`8b479a83-c93f-4aea-b71f-fef041ff80b9`）。第三份日常稿 V1 通过合规检查，保留为备选。

独立 API 运行 `7f6a1d6a-011f-4f9c-a0c3-8a2324be1b07` 通过编辑后批准、模拟登记与反馈流程。SQLite 排练通过 21 项检查。本轮由脚本操作虚构案例，真人独立完成所需时间和与直接提示词的效果差异仍待实测。
