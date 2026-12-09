# dsh-quota-guard · 额度哨兵

DeepSeek Harness 插件：在 **设置页** 里看各引擎额度，低于阈值标红，一键现场检查。

> 给多引擎工作流用：Grok / Gemini(agy) / Codex / Cursor / DSH 各自额度不同，
> 任务派到一半才发现额度用尽是常态。这个插件把「额度」变成一眼可见的状态。

## 功能

- 设置页新增「额度哨兵」一节（仪表盘图标）
- 表格：引擎 / 分组 / 窗口 / 剩余 / 状态
- 剩余 ≤ 阈值（默认 15%）整行标红；`quota-dead` 红底
- 「立即检查」按钮现场跑 `scripts/quota-check.ps1`
- 30 秒自动刷新
- 同时提供 HTTP 路由，可被看板/脚本复用

## 截图

（待补：设置页截图 / 独立页面截图）

## 依赖

- DeepSeek Harness（web / desktop profile）
- Windows + PowerShell（脚本用 `agy usage`、`grok usage` 等命令取额度）
- 工作区里有 `scripts/quota-check.ps1`（本仓库自带，复制过去即可）

## 安装

1. 把仓库放到工作区：

```text
<workspace>/plugins/dsh-quota-guard/
```

2. 把 `scripts/quota-check.ps1` 复制到：

```text
<workspace>/scripts/quota-check.ps1
```

3. 在 profile 的 `package.json` 里登记依赖与 bundle：

```json
{"dependencies":{"dsh-quota-guard":"file:./plugins/dsh-quota-guard"}}
```

```json
{"dsh":{"profile":{"bundles":["...","dsh-quota-guard"]}}}
```

4. 改 `cordis.patch.yml` 里的 `workspace` 为你的工作区绝对路径（正斜杠）：

```yaml
workspace: 'C:/path/to/your/workspace'
threshold: 15
```

5. 把包放进 profile 的 `node_modules`（或 `pnpm install` 链接），完全退出并重启 DSH。

6. 设置 → 额度哨兵。

## HTTP 路由

| 路由 | 说明 |
|---|---|
| `GET /quota-guard` | 独立页面（不依赖设置页） |
| `GET /quota-guard/status` | JSON 状态 |
| `POST /quota-guard/check` | 现场运行检查脚本 |

## 数据来源

| 引擎 | 方式 |
|---|---|
| agy | `agy usage`（周/5 小时额度百分比） |
| grok | `grok usage`（当前仅交互式 `/usage`，标记 `interactive-only`） |
| cursor | 扫描最近运行日志中的 `not included in your weekly usage`（标记 `quota-dead`） |
| codex | 检查 `~/.codex/auth.json` 是否存在（`logged-in`） |
| dsh | 占位，读本地成本账本可扩展 |

## 设计说明

- 插件分两半：`lib/index.js` 服务端（路由 + 读 `state/quota.json`），`lib/client.js` 客户端（设置页插槽）。
- 客户端只依赖 `react`，通过 `window.__ModuleLoader__` 加载，无构建步骤。
- 额度状态落盘在 `<workspace>/state/quota.json`，其他工具可直接读。

## 已知限制

- Grok 的额度只能进交互界面 `/usage` 看，插件只能标记「需手动查看」。
- Cursor 没有 usage 命令，只能靠错误日志反推，属于事后判断。
- `scripts/quota-check.ps1` 是 Windows/PowerShell 实现；macOS/Linux 需要改脚本。
- 客户端插槽 API 随 DSH 版本变化，升级后若设置页不显示，先对 `settings.section` 插槽。

## License

MIT
