# Paper Orbit development boundaries

This is an independent portfolio adaptation. Preserve inherited application complexity; never modify source repositories or historical records. Do not publish, push or invoke model providers without explicit authorization. This release launcher is offline-only and must not read provider credentials. MIT applies as declared in LICENSE; attribution and capability boundaries are in NOTICE.md.

Use uv sync --locked --extra dev, uv run --locked --extra dev pytest -q, uv run --locked --extra dev ruff check smart_growth_agent tests scripts/local_runtime.py scripts/export_release.py scripts/audit_release.py scripts/offline_demo.py scripts/offline_e2e.py scripts/browser_acceptance.py, npm ci --prefix frontend --ignore-scripts, npm test --prefix frontend, npm run lint --prefix frontend, npm run build --prefix frontend. Each instance uses its own database volume, durable private configuration and project runtime directory; do not treat these as cache or delete them.

Export only with scripts/export_release.py into a fresh directory and audit using scripts/audit_release.py. All validation output paths must be new. Default tests use fake/MockTransport and reject external HTTP. Synthetic results and scripted review are not model-quality or human-approval evidence.

In the managed parent workspace acquire its task lock first; a standalone checkout instead records owner/session/scope locally in ignored .agent/HANDOFF.md. Never import an absent private provenance manifest or the author's runtime to validate a public checkout.

## 项目入口

| 用途 | 入口 |
| --- | --- |
| 工作台安装、离线流程和角色操作 | [README.md](README.md) |
| 后端、前端和数据迁移 | [smart_growth_agent](smart_growth_agent/)、[frontend](frontend/)、[alembic](alembic/) |
| 虚构资料和演示场景 | [demo](demo/)、[离线排练](scripts/offline_demo.py) |
| 产品验证范围、历史结果和持续集成 | [验证说明](docs/RELEASE_VALIDATION.md)、[验证摘要](release/validation-20261018.json)、[离线工作流](.github/workflows/offline.yml) |
| 继承与改造范围、许可、导出范围 | [NOTICE.md](NOTICE.md)、[LICENSE](LICENSE)、[白名单](release/manifest.json) |

## 角色与验收

- `lead` 维护开发仓库根目录的 `GRAPH.md`，登记用户确认的目标、依赖、交付版本和验收决定，协调暂存与本地提交。
- `maintainer` 由 `lead` 协调，维护项目规则、本地交接记录，以及任务范围内的环境、验证和导出工具。工具或运行边界变更时，`maintainer` 向 `lead` 交付对应的本地提交、验证结果和适用范围。
- 同一执行方可兼任两个角色。子节点由 `lead` 核验并决定，一级节点由用户决定。提交用户审阅后，`lead` 将节点保留为“进行中”，收到决定后登记通过范围或补正事项。
- 交付时引用对应版本的验证记录。应用行为变更按上面的命令和受影响的离线场景核验；治理文档变更核对入口、角色、图表一致性和 Git 差异。
