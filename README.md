# Paper Orbit · 内容审核 Agent 工作台

Paper Orbit 帮助编辑和审核员比较候选稿、找出缺少证据的表述，并记录为什么批准某一版。

**虚构案例 · 离线运行**　编辑为轨迹点阵笔记本创建书桌记录任务。审核员从三稿中找出含“保证提高效率80%”的阻断稿，退回另一份细节稿补充演示标识，再对照两版正文，填写选稿理由并批准新版。

[查看任务单](demo/notebook-review.json) · [比较三稿与审核结果](docs/NOTEBOOK_REVIEW_VALIDATION.md#case-results) · [查看阻断稿截图](docs/images/notebook-review-blocked.png) · [本地运行](#本地运行) · [复跑浏览器案例](docs/NOTEBOOK_REVIEW_VALIDATION.md#在新实例复现)

![轨迹点阵笔记本的审核记录，含返工前后正文、选稿理由与获批版本](docs/images/notebook-review-history.png)

工作台保留从资料导入、版本冻结、三稿生成、合规和评分，到模拟发布登记和反馈的流程。演示使用确定性离线生成器和本机角色；来源与改造范围见 [NOTICE](NOTICE.md)，代码使用 [MIT](LICENSE)。

<a id="本地运行"></a>

## 1. 环境与安装

支持 Linux/WSL2，使用 Python 3.12、uv、Node 24/npm、Docker Engine。首次安装依赖和数据库镜像需要网络。要复跑首屏的笔记本案例，在新目录克隆后检出公开版本 `0cb212d`。该版本同时包含运行代码、任务单、历史结果与两张截图，可在复跑后逐项对照。

请先在浏览器中打开并保留[复跑说明](docs/NOTEBOOK_REVIEW_VALIDATION.md#在新实例复现)。下面的命令切换本地代码版本。运行结束后回到该说明，用新生成的 `browser/report.json` 核对三稿、返工和获批版本。

```bash
git clone --config core.autocrlf=false https://github.com/wangkejun0006/content-review-agent.git
cd content-review-agent
git switch --detach 0cb212dbed4a6f2af7c80932f508354a5ea30f1e
```

后续命令均在仓库根目录执行。

```bash
uv sync --locked --extra dev
npm ci --prefix frontend --ignore-scripts
npm run build --prefix frontend
```

仅后端流程排练无需 Docker 和前端，只需先完成 `uv sync --locked --extra dev`：

```bash
uv run --locked --extra dev python scripts/offline_demo.py \
  --output .runtime/rehearsal-001/report.json
```

使用临时 SQLite 和内存检查点，验证冲突、去重、证据门禁、版本冻结、违规拒绝与返工。它不是 PostgreSQL 重启恢复验证。输出目录必须全新，重跑请换 `rehearsal-002`；失败记录不要删除或改成通过。

## 2. 启动完整工作台

下方使用实例 `demo`，Web 端口 **8766**、数据库端口 **55433**。先确认 Docker 正常且端口空闲：

```bash
uv run --locked --extra dev python scripts/local_runtime.py setup --instance demo
uv run --locked --extra dev python scripts/local_runtime.py serve --instance demo
```

另一个终端在同一项目目录启动 Worker：

```bash
uv run --locked --extra dev python scripts/local_runtime.py worker --instance demo
```

看到 Uvicorn 启动后打开 http://localhost:8766/login 。选择“以编辑进入演示”处理内容，选择“以审核员进入演示”审核；管理员可查看管理页面。这是本机角色切换，不是企业认证，也不是实际三人协同。

服务与 Worker 终端需保持打开；Ctrl+C 停止。重新运行相同命令可恢复原实例。不要清空数据库或删除配置来解决启动失败。

### 实例与数据隔离

- 容器、Volume 和私有配置按“当前目录摘要 + 实例名”隔离；不会使用旧 `paper-orbit-db`。
- 运行状态在 `.runtime/instances/demo/`；数据库 Volume 是持久数据。
- 随机数据库口令、JWT 和本机初始化口令只写入仓库外 `~/.local/share/paper-orbit/<命名空间>/`，目录700、文件600。此目录需要与数据库一起保留和备份；丢失时应恢复，不能为原 Volume 自动生成新口令。
- 查看非敏感配置：`uv run --locked --extra dev python scripts/local_runtime.py info --instance demo`。
- 新练习用新实例。并行启动时还需新端口，例如所有 setup/serve/worker 命令统一追加 `--instance practice2 --port 8767 --db-port 55434`。同一实例不能随意更换端口。
- 秘密配置不要写入仓库、`.env`、报告或截图。推荐启动器忽略环境中的供应商设置、不读取供应商凭据文件，并拒绝外部 HTTP；只提供 fake 模式。

## 3. 先跑正常流程，再演示返工

<a id="虚构文具案例"></a>

### 虚构文具案例

[完整输入](demo/notebook-review.json)同时供手工操作与[浏览器验收](scripts/browser_acceptance.py)使用。若要复现首屏案例，请逐字使用文件中的内容目标，它会选用这一组离线稿件。自动验收另起一个新的浏览器任务，复现命令和结果见[验证报告](docs/NOTEBOOK_REVIEW_VALIDATION.md)。

### 编辑：创建任务

1. 用“以编辑进入演示”登录，打开“内容 Brief”。首次 setup 已准备虚构产品、证据、规则、Prompt 和量表，不需要配置模型。
2. 点击“新建 Brief”，选择“轨迹点阵笔记本”，按[案例输入](demo/notebook-review.json)填写任务名称、内容目标和约束。内容目标为“比较点阵笔记本的三份书桌记录稿，核对未经证实的效率承诺。”
3. 支持方案策略选择“本次仅自然流量”；其余保留默认，点击“保存 Brief”→“立即启动任务”。
4. 运行详情从排队进入待人工审核，应出现三个候选、合规报告和评分。若一直排队，确认 Worker 使用同一个实例和端口。
5. 编辑只能查看，不能批准。内部评分不代表实际内容效果。

### 审核员：退回、检查新版、批准

1. 记录当前运行详情链接。在另一个浏览器隐私窗口打开登录页，选择“以审核员进入演示”，再打开该链接。
2. 比较三稿。选择含“保证提高效率80%”的候选，查看阻断原因，并确认“批准选中稿”不可用。
3. 切换到细节稿，点击“要求修改”→“填入离线示例”→“提交修改要求”。Worker 生成新版本，重新执行合规检查和评分。
4. 在“审核记录”找到本次返工，对照旧稿与新稿，核对新增的“【虚构演示】”和补证说明，再查看复审结果。
5. 在“选稿理由”中说明为什么选择这版，点击“批准选中稿”。等到“内容已完成审核”后刷新，在“审核记录”核对理由与获批版本；二者应与刚批准的稿件一致。

离线生成器识别表单提供的固定指令。其他修改可使用“编辑后批准”，手工修改正文、填写理由并重新检查。检查通过后，审核记录指向实际获批的新版本。

### 编辑：模拟登记与反馈

1. 回到编辑窗口，打开“发布与数据”，点击“登记 Publication”，选择刚审核的版本。
2. 笔记 ID 填 `fictional-demo-001`，URL 填 `https://example.com/fictional-publication`，确认登记。**这是虚构本地记录，不要填写真实平台业务数据，也不需要点击外链。**
3. 找到该记录，点击“录入指标”，填写虚构累计值：阅读60、点赞4、收藏3、评论1，保存快照。
4. 打开“增长反馈”→“Feedback 分析”，勾选这条有指标的虚构笔记，点击“开始分析”。Worker 完成后可查看有边界的建议。
5. 策略建议先是草稿；审核激活是另一个决定。模拟指标和分析结果不能表述为真实增长、因果效果或真人审核。

## 4. 复杂资料：单独练习，保留旧版本

[demo/materials](demo/materials/) 包含 V1 规格、冲突供应商便笺、人工确认 V2、有限范围证据、无依据承诺及当前/历史虚构规则。

- 产品知识中导入 V1，再导入冲突便笺；冲突应待处理，不直接覆盖已激活资料。
- 重复导入同一材料应在模型步骤前去重；确认 V2 后创建新 Revision，由审核员激活。
- 在 Claim/证据中验证来源再激活允许的事实；没有证据的防水或效率承诺不能变成已证实效果。
- 旧 Run 使用冻结版本，新 Run 使用新的 active Revision。虚构规则不是实际平台政策。

若只想查看完整预制案例，在**新实例**执行 setup 后，先不启动 Worker，运行：

```bash
uv run --locked --extra dev python scripts/local_runtime.py setup --instance practice2 --port 8767 --db-port 55434
uv run --locked --extra dev python scripts/local_runtime.py demo-scenarios --instance practice2 --port 8767 --db-port 55434
uv run --locked --extra dev python scripts/local_runtime.py serve --instance practice2 --port 8767 --db-port 55434
```

打开 http://localhost:8767/login ，用管理员角色查看资料、运行与审核记录。此预制实例不要另外启动 Worker；从零交互练习使用第3节的独立实例。

这条命令直接调用原服务、图和脚本审核员安装固定案例；不代表你从页面手工完成。它保留一个故意不执行的历史快照比较任务，建议与第3节的交互练习使用不同实例。安装中断后保留现场，不自动覆盖或清空。

## 5. 验证与发布候选

笔记本案例的公开提交 `0cb212d` 已通过 [GitHub Actions 离线验收](https://github.com/wangkejun0006/content-review-agent/actions/runs/47834131130)，耗时 3 分 44 秒。该次运行覆盖后端与前端测试、新 PostgreSQL 实例、API、浏览器返工审核和模拟反馈。早期发布候选的结果见 [`5600712` 的历史运行](https://github.com/wangkejun0006/content-review-agent/actions/runs/39191853646)。

```bash
uv run --locked --extra dev pytest -q
uv run --locked --extra dev ruff check smart_growth_agent tests scripts/local_runtime.py scripts/export_release.py scripts/audit_release.py scripts/offline_demo.py scripts/offline_e2e.py scripts/browser_acceptance.py
npm test --prefix frontend
npm run lint --prefix frontend
npm run build --prefix frontend
```

启动一个完成 setup 的新离线实例和 Web 服务，**不要另外启动常驻 Worker**，脚本会在各阶段启动新的 Worker 进程：

```bash
uv run --locked --extra dev python scripts/offline_e2e.py --instance demo --output .runtime/api-check-001/report.json
uv run --locked --extra dev playwright install chromium
uv run --locked --extra dev python scripts/browser_acceptance.py --instance demo --output .runtime/browser-check-001
```

端口自定义时两个脚本也必须传相同 `--port`、`--db-port`。API 脚本检查编辑越权拒绝、实质返工、新进程恢复、模拟登记与反馈；浏览器脚本通过页面新建 Brief/任务、角色切换、返工批准、登记指标和反馈。资料冲突与证据门禁另由离线排练覆盖。全部输出路径必须新建，历史 Run ID 不用于新验收。

本地候选导出和扫描，不会推送：

```bash
uv run --locked --extra dev python scripts/audit_release.py
uv run --locked --extra dev python scripts/export_release.py --output .runtime/export-001
```

发布范围由 [白名单](release/manifest.json) 确定；导出生成 SHA256 清单。排除数据库、秘密配置、原 Git 历史、账号状态、缓存、截图原日志和旧活动额度。完整历史报告留在原副本，本候选使用新验证记录；[当前验证说明](docs/RELEASE_VALIDATION.md)区分实测和未验证事项。

## 常见问题

| 现象 | 操作 |
|---|---|
| Docker 不可用、端口占用 | 启动 Docker 或为新实例统一选择新端口；不要删除旧 Volume |
| 实例配置不匹配 | 使用首次 setup 时的实例和端口；新练习换实例 |
| 旧数据库存在但缺少私有配置 | 恢复对应配置备份；不重新生成口令覆盖数据库 |
| 页面没有前端或显示旧代码 | 安装前端依赖并重新 build，重启同一实例服务 |
| Run 一直排队或审核后不继续 | 确认 Worker 正在运行且实例参数一致；验收脚本期间不要额外开 Worker |
| 显示 blocker 或任务失败 | 查看报告和原意见；保留失败记录，不直接改状态 |
| 修改后正文没变化 | 任意自然语言不属于离线 fixture 能力；使用固定例子或人工编辑后重检 |
| 关闭终端后服务停止 | 再次启动 serve 和 worker；本项目默认不是常驻服务 |

## 能力边界

本机演示角色、确定性 fake、SQLite 模块测试与单实例 PostgreSQL 验证，不是生产部署、真实政策合规、通用事实核验、广泛注入防护或模型质量基准。通用模型适配与预算代码保留，但本轮不授权真实调用；推荐启动器不提供 real 参数。HTTP 门禁是应用级约束，不是操作系统沙箱。旧来源文档是历史说明，以本 README 和本轮独立验证为准。
