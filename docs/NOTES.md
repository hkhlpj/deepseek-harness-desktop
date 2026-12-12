# 附加信息（Notes）

版本、变更、构建环境、体积、安全与验证记录。构建与升级步骤见
[PORTABLE.md](PORTABLE.md)，启动方式见 [STANDALONE.md](STANDALONE.md)。

## 一、版本矩阵

| 组件 | 版本 | 位置 |
| --- | --- | --- |
| 本项目（外壳代码） | `0.2.2-rc.5` | `app/package.json` |
| DeepSeek Harness（内层） | `0.2.2-rc.5` | `resources\runtime\node_modules\@deepseek-ai\dsh` |
| Node.js 运行时 | `v24.22.3` | `resources\runtime\node\node.exe` |
| Electron | `44.4.1` | `DeepSeek Harness.exe` |
| 目标平台 | Windows x64 | — |

外壳版本号与 dsh 核心版本对齐，一眼能看出这一版打的是哪个内层。

## 二、这一版改了什么（相对 0.1.6 / dsh 0.1.5-rc.2）

- **内层升级** 0.1.5-rc.2 → **0.2.2-rc.5**：官方跨 0.1.6 / 0.1.7 / 0.2.0 / 0.2.1 / 0.2.2 五个版本，
  界面、插件体系、会话格式都变了。
- **Node 升级** v24.21.0 → **v24.22.3**（0.2.2 要求 `>=24.9.0`）。
- **便携模式**：新增 `portable.json`，数据、缓存、日志、工作区全部收进程序目录（见 PORTABLE.md）。
- **修复**：
  - `portable.json` 带 UTF-8 BOM 时解析失败（记事本保存会带 BOM）；
  - `DSH_HOME` 优先级：原来继承的环境变量会压过便携配置，把数据拽回 `~\.dsh`；
  - 删除 `backgroundLayerCss` 的重复定义（死代码）。
- **瘦身**：`tools/prune-runtime.mjs`，1.14 GiB → 825 MiB（sourcemap、类型声明、其它平台预编译、
  win 上永不使用的 wasm 办公引擎）。
- **新增工具**：`tools/prune-runtime.mjs`（可重复瘦身）、`tools/boot-check.js`（升级后先验证内层能否起 web）。

## 三、目录与体积（构建产物）

```
dist\win-unpacked\          1.28 GiB / 68,975 files
├─ DeepSeek Harness.exe     246 MB（Electron 44.4.1）
├─ portable.json            便携配置
├─ workspace\               默认工作区
├─ resources\app.asar       ~410 KB（外壳 6 个文件）
└─ resources\runtime\       ~825 MB
   ├─ node\                 Node v24.22.3（~90 MB）
   └─ node_modules\         dsh 0.2.2-rc.5 生产依赖（~735 MB）

dist\DeepSeek-Harness-Portable-0.2.2-rc.5-win-unpacked.tar.gz   ~391 MiB
```

大头：`libreoffice-kit-win32-x64`（190 MB，原生办公转换引擎）、`node-pty`（26 MB）、
`@img/sharp-win32-x64`（19 MB）、`sherpa-onnx-win-x64`（22 MB，语音）、`dsh-web-frontend`（20 MB）。

## 四、构建环境

- Windows 11 x64，PowerShell 5.1 / Node v24.21+（构建机）、npm 11.19（新增 install-scripts 门禁）。
- 依赖与 Electron 二进制走 `registry.npmmirror.com` / `npmmirror.com/mirrors/electron/`。
- `npm run dist:dir`（electron-builder 26.15.3）产出 `dist\win-unpacked`；
  `extraResources` 映射 `runtime\node`、`runtime\node_modules`（不能是一整个 `node_modules` 目录，
  electron-builder 会把它过滤掉）；`extraFiles` 把 `portable\` 拷到输出根目录。

## 五、安全说明

- 程序只监听 `127.0.0.1`，端口随机，URL 带一次性令牌；外部链接一律交给系统浏览器。
- 渲染进程 `contextIsolation: true` / `nodeIntegration: false` / `sandbox: true`。
- 凭据优先级：进程环境变量 `DEEPSEEK_API_KEY` > `<DSH_HOME>\.credentials.yaml` >
  `<启动目录>\.env` > `<DSH_HOME>\.env`。
- `portable.json` 里的 `apiKey` 是**明文**。放在 U 盘上等于把密钥放在 U 盘上，丢了就泄露；
  更稳的做法是留空，第一次运行后在界面里保存（写入 `data\dsh\.credentials.yaml`）。
- 未做商业代码签名，SmartScreen 会提示「未知发布者」。

## 六、验证记录（本版实测）

打包产物直接启动（日志原文）：

```
--- shell start (packaged=true, smoke=false) ---
booting host: "...\resources\runtime\node\node.exe" "...\@deepseek-ai\dsh\lib\bin.js" web --no-open --port 0
DSH_HOME: ...\dist\win-unpacked\data\dsh
working dir: ...\dist\win-unpacked\workspace
portable root: ...\dist\win-unpacked
host ready: http://127.0.0.1:50160/?token=...
main document loaded
```

- 0.2.2 启动横幅格式与老版一致（外壳的 URL 正则无需改动）。
- `--patch prompt-patch.yml` 仍能覆盖 `system-prompt.personaPrefix`（`--dump-config` 实测输出 `personaPrefix: TEST-PERSONA-MARKER`）。
- 便携落点：`data\dsh` 生成 `profiles/`、`storages/`、`.credentials.yaml`；`data\electron` 生成 Chromium 缓存；
  `data\temp` 生成 `dsh-spill-*`；`%APPDATA%\DeepSeek Harness` 未被写入。
- 办公引擎：`discoverRuntime()` 返回 `backend: "native"`，确认删除 wasm 包不影响 Win 端功能。
- 界面截图见 `docs/screenshots/05-0.2.2-主界面.png`。

## 七、升级内层时的核对清单

1. `dsh web --no-open --port <n>` 仍可用，横幅里仍有 `http://127.0.0.1:<port>/?token=…`；
2. `--patch <yml>` 仍生效，`system-prompt` 的 `personaPrefix` 没改名；
3. `engines.node` 下限 ≤ 内置 Node 版本；
4. 新依赖里是否出现需要额外编译的原生模块（node-pty / koffi / sharp 都有 win32-x64 预编译）；
5. 会话格式是否需要迁移（0.1.x → 0.2.x 有 generation 升级，建议新便携目录不要直接指向旧 `~\.dsh`）；
6. 跑 `node tools\boot-check.js` 确认宿主能起、`DSH_HOME` 能写。
