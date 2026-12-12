# 便携模式（U 盘 / 绿色版）

本目录的 `dist\win-unpacked\` 现在是一个**完全自包含**的目录：整个文件夹拷到 U 盘，插到任意
Windows x64 电脑上双击 `DeepSeek Harness.exe` 即可使用，会话、设置、凭据缓存、日志、临时文件
全部写在这个文件夹里，不会在那台电脑的用户目录留下任何东西。

## 一、目录布局

```
win-unpacked\
├─ DeepSeek Harness.exe       Electron 外壳（44.4.1）
├─ portable.json              便携配置（本文件，见下表）
├─ workspace\                 默认工作区：新会话未指定目录时以此为 cwd
│  └─ README.txt
├─ data\                      首次启动时自动创建
│  ├─ dsh\                    DSH_HOME：会话、profiles、storages、.credentials.yaml
│  ├─ electron\               Electron userData：外壳 settings.json、shell.log、Chromium 缓存
│  ├─ temp\                   TMP/TEMP：spill、sandbox、office 转换等临时目录
│  └─ agents\                 DSH_AGENTS_HOME：Agent 指令 / skill home
└─ resources\
   ├─ app.asar                外壳代码（main.js / settings.html / loading.html …）
   └─ runtime\
      ├─ node\                自带 Node.js v24.22.3
      └─ node_modules\        自带 @deepseek-ai/dsh 0.2.2-rc.5 及全部生产依赖
```

## 二、portable.json

```json
{
  "enabled": true,
  "apiKey": "",
  "port": 0,
  "workspace": "workspace",
  "home": "data/dsh",
  "userData": "data/electron",
  "temp": "data/temp",
  "agentsHome": "data/agents"
}
```

| 字段 | 作用 | 说明 |
| --- | --- | --- |
| `enabled` | 开关 | `false` 或删除本文件 → 回到旧行为（`~/.dsh` + `%APPDATA%\DeepSeek Harness`） |
| `apiKey` | DeepSeek API Key | 非空时作为 `DEEPSEEK_API_KEY` 注入宿主进程；留空则沿用界面里保存的凭据（`data\dsh\.credentials.yaml`） |
| `port` | 服务端口 | `0` = 自动挑空闲端口 |
| `workspace` | 默认工作区 | 相对路径基于 exe 所在目录，也可写绝对路径 |
| `home` | DSH_HOME | 会话、profiles、storages、凭据都在这里 |
| `userData` | Electron userData | 外壳设置、日志、Chromium 缓存 |
| `temp` | TMP/TEMP | 宿主进程的临时目录 |
| `agentsHome` | DSH_AGENTS_HOME | Agent 指令目录，默认 `~\.agents` |

几点约定：

- 路径既可以写相对（相对 exe 目录）也可以写绝对；相对路径会被拼到 exe 所在目录下。
- 文件带 UTF-8 BOM 也能读（记事本保存不会被拒绝）。
- **优先级**：命令行 `--home` > `portable.json` > 环境变量 `DSH_HOME` > 默认 `~\.dsh`。
  便携模式刻意压过继承来的 `DSH_HOME`，避免被那台电脑的环境变量把数据拽回用户目录。
- `portable.json` 是明文，里面若填 API Key 就等于把密钥放在 U 盘上；丢了 U 盘等于丢了密钥。
  更稳妥的做法是留空，第一次运行后在界面里保存凭据（落在 `data\dsh\.credentials.yaml`）。

## 三、运行时版本

| 组件 | 版本 | 位置 |
| --- | --- | --- |
| Electron（外壳） | 44.4.1 | `DeepSeek Harness.exe` |
| Node.js（宿主运行时） | v24.22.3 | `resources\runtime\node\node.exe` |
| DeepSeek Harness | 0.2.2-rc.5 | `resources\runtime\node_modules\@deepseek-ai\dsh` |
| 外壳代码 | 0.2.2-rc.5 | `resources\app.asar` |

## 四、怎么升级内层（不改外壳）

内层指 `resources\runtime`：Node 运行时 + dsh 依赖树。外壳（Electron、窗口、菜单、背景、设置）
不需要跟着变，前提是 `dsh web --no-open --port <n>` 的启动约定和 `--patch` 提示词补丁仍然可用
（0.2.2 已核对：`dsh web`、`--patch`、`system-prompt.personaPrefix` 都还在）。

在仓库根目录（`deepseek-harness-desktop\`）执行：

```powershell
# 1. 准备依赖树（版本按需替换）
New-Item -ItemType Directory -Force _build\runtime-0.2.2 | Out-Null
@'
{ "name": "dsh-runtime-bundle", "private": true,
  "dependencies": { "@deepseek-ai/dsh": "0.2.2-rc.5" } }
'@ | Set-Content _build\runtime-0.2.2\package.json -Encoding utf8
Push-Location _build\runtime-0.2.2
npm install --omit=dev --no-audit --no-fund --registry https://registry.npmmirror.com
Pop-Location

# 2. 换进 runtime（旧的先挪走，方便回滚）
Move-Item runtime\node_modules _build\backup\node_modules-old
Move-Item _build\runtime-0.2.2\node_modules runtime\node_modules

# 3. 瘦身（删 sourcemap / 类型声明 / 其它平台预编译 / wasm 办公引擎）
node tools/prune-runtime.mjs

# 4. Node 运行时（版本按需替换）
node tools\fetch-file.js https://registry.npmmirror.com/-/binary/node/v24.22.3/node-v24.22.3-win-x64.zip _build\node.zip
tar -xf _build\node.zip -C _build
Move-Item runtime\node _build\backup\node-old
Move-Item _build\node-v24.22.3-win-x64 runtime\node

# 5. 重建 win-unpacked
cd app
$env:ELECTRON_MIRROR='https://npmmirror.com/mirrors/electron/'
$env:ELECTRON_BUILDER_BINARIES_MIRROR='https://npmmirror.com/mirrors/electron-builder-binaries/'
npm install            # 只在首次或依赖变化时需要
npm run dist:dir

# 6. 冒烟验证（可选，但要跑请先清掉 Electron 的沙箱变量）
Remove-Item Env:ELECTRON_RUN_AS_NODE -ErrorAction SilentlyContinue
node ..\tools\boot-check.js ..\runtime\node\node.exe `
  ..\runtime\node_modules\@deepseek-ai\dsh\lib\bin.js `
  ..\_verify\home ..\_verify\workspace
```

`tools/boot-check.js` 会直接起宿主、等横幅 URL、回探 HTTP，并打印 `DSH_HOME` 里生成的条目，
确认新运行时在打包前就是可用的。

注意：

- `npm install` 时必须让 install script 跑起来（`npm install-scripts approve --all`）。
  `node-pty`、`koffi` 依赖这一步；不过两个包都自带 win32-x64 预编译，缺了 script 也能直接
  `require` 成功（已实测）。
- dsh 0.2.2 要求 Node ≥ 24.9.0；升级 Node 时不要低于这条线。
- `electron-builder` 会清空 `../dist`，所以**便携数据（data\）不会在重建后保留**：重建前先备份
  `dist\win-unpacked\data`，或直接把 `data` 放在外层目录（改 `portable.json` 里的相对路径即可）。

## 五、发布成 U 盘用的压缩包

**推荐直接拷文件夹**：把整个 `dist\win-unpacked\` 目录复制到 U 盘根目录即可（改名为
`DeepSeek Harness Portable` 之类都行），`portable.json` 里的相对路径会跟着 exe 走。

需要单个压缩文件时（本次已生成）：

```powershell
tar -czf dist\DeepSeek-Harness-Portable-0.2.2-rc.5-win-unpacked.tar.gz -C dist\win-unpacked .
```

- 压缩后 **391 MiB**，解压后 1.28 GiB（运行时 ~820 MB、Electron ~380 MB）。
- Windows 10 1803+ / Windows 11 资源管理器可直接右键「全部解压缩」展开 `.tar.gz`；
  也可以用自带的 `tar -xf <file> -C <dir>`。
- 不要用 `Compress-Archive` 打这个目录：6.9 万个条目 + 个别超过 2 GB 的中间文件容易踩 ZIP 上限，
  `tar.gz` 没有这个限制。

## 六、已知限制

- **单实例**：同一份 portable 目录同时被两个进程启动时，第二个会拿不到单实例锁并退出；
  两台电脑各插一份没有这个问题，但不要共享同一个 U 盘目录同时运行。
- **两台机器共用一份 data**：会话/设置会互相覆盖，属于预期行为。
- **SmartScreen**：exe 无商业代码签名，首次运行会提示「未知发布者」，选「更多信息 → 仍要运行」。
- **杀软误报**：自带 node.exe / OpenConsole.exe / rg.exe / dsoffice.exe 都是签过名的官方产物，
  但整体目录仍可能被启发式扫描关注。
- **U 盘速度**：运行时解包后有 6.9 万个小文件，USB 2.0 上首次启动会明显偏慢，建议 USB 3.x。
- **办公引擎**：为省 145 MB，`@deepseek-ai/libreoffice-kit-wasm` 已被 `tools/prune-runtime.mjs`
  删除；win32-x64 走的是原生 `libreoffice-kit-win32-x64`（`discoverRuntime()` 返回
  `backend: "native"`），功能不受影响。若以后要跑到非 Windows 平台，需要另建运行时。
