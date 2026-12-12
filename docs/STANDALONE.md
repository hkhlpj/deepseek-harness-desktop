# 独立启动（Standalone）

这个程序不需要安装、不需要 Node.js、不需要管理员权限、不写注册表、不建服务。
`DeepSeek Harness.exe` 双击就会自己把内置的宿主进程拉起来。

## 一、三种启动方式

### 1. 双击（推荐）

资源管理器里双击 `DeepSeek Harness.exe`：

1. Electron 外壳加载 `loading.html`（本地启动屏）；
2. 后台静默启动 `resources\runtime\node\node.exe ... @deepseek-ai\dsh\lib\bin.js web --no-open --port 0`，
   **没有命令行窗口**（`windowsHide` + 管道 stdio）；
3. 从宿主输出里抓到带一次性令牌的地址 `http://127.0.0.1:<随机端口>/?token=…`；
4. 在主窗口里加载该地址，启动屏消失。

### 2. 桌面快捷方式 / 任务栏固定

右键 exe → 发送到 → 桌面快捷方式即可。快捷方式不写死路径也能用：exe 靠
`process.execPath` 定位自己，便携配置也跟着 exe 走。

### 3. 命令行 / 脚本

```powershell
# 指定端口
& '.\DeepSeek Harness.exe' --port 3210

# 指定数据目录（覆盖便携配置）
& '.\DeepSeek Harness.exe' --home D:\dsh-data

# 指定日志文件
& '.\DeepSeek Harness.exe' --log D:\logs\shell.log
```

| 参数 | 作用 |
| --- | --- |
| `--port <n>` | 固定端口，默认 `0`（系统挑空闲端口） |
| `--home <dir>` | 覆盖 `DSH_HOME`，优先级最高 |
| `--log <file>` | 外壳日志位置，默认 `<userData>\shell.log` |
| `--background <img>` | 临时指定背景图 |
| `--prompt <text>` | 临时指定系统提示词（等价于设置里选“自定义”） |
| `--smoke` | 自检：加载界面后截图并退出（配合 `--screenshot`） |
| `--screenshot <file>` | 自检截图输出路径 |

> 注意：`--smoke` 只在构件验证时使用，正常使用不要加。

## 二、界面里能做的事

菜单栏：

- **文件 → 设置…**（`Ctrl+,`）：提示词预设、背景图片、不透明度/模糊/混合模式
- **文件 → 在浏览器中打开**（`Ctrl+Shift+O`）：把当前带令牌地址交给系统浏览器
- **文件 → 打开数据目录**：直接跳到 `settings.json` / `shell.log` 所在位置
- **视图**：重新加载、缩放、全屏、开发者工具
- **帮助 → 关于**：Electron / Chromium / Node / 运行时路径 / 端口

设置里改提示词会触发一次宿主重启（几秒），改背景图是即时生效。

## 三、进程与退出

- 单实例：第二次启动会激活已有窗口，不会起第二个宿主。
- 退出窗口 = 退出宿主：外壳 `before-quit` / `will-quit` 会 `taskkill /T /F` 结束整棵子进程树。
- 如果宿主意外退出，会弹一个错误框并把启动日志尾部贴出来，然后退出程序。

## 四、日志在哪

| 位置 | 内容 |
| --- | --- |
| `<userData>\shell.log` | 外壳 + 宿主全部输出（便携模式 = `data\electron\shell.log`） |
| `<DSH_HOME>\` | 会话、profiles、storages、凭据（便携模式 = `data\dsh\`） |

启动失败时先看 `shell.log` 末尾 30 行，通常会直接给出原因（缺文件、端口、EPERM 等）。

## 五、常见问题

| 现象 | 原因 / 处理 |
| --- | --- |
| SmartScreen「未知发布者」 | 没做商业签名，点「更多信息 → 仍要运行」 |
| 双击没反应 | 看 `shell.log`；常见是 `resources\runtime` 被杀软隔离 |
| 界面一直停在启动屏 | 宿主没起来，看日志里的 `boot tail`；多半是 `DSH_HOME` 目录不可写 |
| 提示 `bad option: --smoke` | 启动环境里带了 `ELECTRON_RUN_AS_NODE=1`（常见于从 DSH/VS Code 终端拉起），删掉该环境变量再启动 |
| 浏览器打开后 401 | 令牌是一次性的：用菜单「在浏览器中打开」拿到的地址才有效，别手抄 |
| 已有 DSH 数据想沿用 | 把 `--home` 指到原来的 `~\.dsh`，或把旧目录内容拷进 `data\dsh` |

## 六、无人值守启动（可选）

任务计划程序 / 开机自启时建议直接指向 exe，并带上固定端口，便于别的工具访问：

```powershell
schtasks /Create /TN "DeepSeek Harness" /SC ONLOGON /TR "\"C:\Portable\DeepSeek Harness\DeepSeek Harness.exe\" --port 3210"
```

外壳不会抢焦点弹窗（除错误框外），适合放在副屏常驻。
