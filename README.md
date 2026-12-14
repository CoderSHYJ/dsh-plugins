# DSH 插件合集

给 [DeepSeek Harness](https://github.com/deepseek-ai) 的插件，每个目录是一个独立可安装的插件包。

## 插件列表

| 插件 | 版本 | 说明 |
|---|---|---|
| [shyj-mermaid](./shyj-mermaid) | 1.0.0 | 把会话中的 ` ```mermaid ` 代码块自动渲染成图表，支持源码切换、缩放和大图查看 |
| [shyj-renew](./shyj-renew) | 0.1.0 | `/shyj-renew` 指令把当前会话的历史从模型上下文里抹掉，相当于重新开始；日志本身不删 |
| [xbox-sandbox](./xbox-sandbox) | 0.1.0 | 在侧栏管理 Xbox 远程沙箱的生命周期（创建/查状态/销毁），带 VNC 桌面 |
| [shyj-habit](./shyj-habit) | 0.1.0 | 长期记住你的使用习惯，并在回答时参考；支持查看/纠正/删除已记住的条目 |

> ⚠️ **xbox-sandbox 仅限内网使用。** 它连接的是京东内网的 Xbox 网关（`xbox-gateway.jd.com` 等），外网环境装了也无法使用。

## 安装

在 DSH 里用 `plugin_manager` 安装，`target` 填对应的 spec。

每个插件有**独立的发布分支** `release/<目录名>`，分支上只含该插件的代码，安装时不会带上其它插件。

**shyj-mermaid**

```
git+https://github.com/CoderSHYJ/dsh-plugins#release/shyj-mermaid&path:/shyj-mermaid
```

**shyj-renew**

```
git+https://github.com/CoderSHYJ/dsh-plugins#release/shyj-renew&path:/shyj-renew
```

**xbox-sandbox**（仅限内网）

```
git+https://github.com/CoderSHYJ/dsh-plugins#release/xbox-sandbox&path:/xbox-sandbox
```

**shyj-habit**

```
git+https://github.com/CoderSHYJ/dsh-plugins#release/shyj-habit&path:/shyj-habit
```

装固定版本就把分支换成 tag：

```
git+https://github.com/CoderSHYJ/dsh-plugins#shyj-mermaid@v1.0.0&path:/shyj-mermaid
```

> `#path:/目录名` 是指定子目录的关键，写错会装不上；`#` 后面分支（或 tag）与 `path` 之间用 `&` 连接。

多个插件可以自由组合不同版本，互不影响：

```
shyj-mermaid 用 v1.0.0，shyj-renew 用 v0.1.0
```

装完**重启 DSH** 生效。

### 为什么用 release 分支

`main` 分支上是所有插件，但 GitHub 的 tag/分支快照都是**整个仓库**，直接从 `main` 装会把其它插件的代码一起下载下来。

`release/*` 分支由脚本从 `main` 生成，只保留单个插件的目录，所以：

- 下载包里只有该插件的代码
- 装某个插件不会顺带看到其它插件的源码

`release/*` 分支**由脚本维护，不要手动改**，否则会和 `main` 不同步。

### 关于更新提示

从 Git 安装的插件，插件详情页的「版本」区不会显示「可更新到」—— DSH 的版本检查只对 registry（npm）来源生效，`listVersions` 对 Git 来源直接返回 `not-updatable`。

想查有没有新版本：

```bash
git ls-remote --tags https://github.com/CoderSHYJ/dsh-plugins.git
```

## 仓库结构

```
dsh-plugins/                  # main 分支：开发用，所有插件都在这
├── shyj-mermaid/             # 一个插件一个目录
│   ├── package.json          # 独立包，可单独安装
│   ├── index.js              # Host 端（可留空）
│   ├── client.js             # Client 端（Web UI）
│   ├── cordis.patch.yml      # 插件注册补丁
│   ├── locale/               # 中英文案
│   ├── icon.svg
│   └── docs/DETAIL.md        # 插件详情页
├── shyj-renew/               # 纯 Host 插件，没有 client.js
│   ├── package.json
│   ├── index.js
│   ├── cordis.patch.yml
│   ├── locale/
│   └── icon.svg
├── scripts/
│   └── release.sh            # 从 main 生成发布分支
└── README.md
```

分支：

```
main                 开发主线，所有插件
release/shyj-mermaid 只有 shyj-mermaid/   ← 脚本生成
release/shyj-renew   只有 shyj-renew/     ← 脚本生成
```

**只在 `main` 上开发。** `release/*` 分支由脚本从 `main` 生成，不要手动修改。

## 发版

每个插件**独立版本、独立发布**，互不影响。

发版只需两步：

```bash
# 1. 改 <插件>/package.json 的 version（比如 1.0.0 → 1.1.0），提交
git add -A
git commit -m "mermaid: 1.1.0"
git push origin main

# 2. 跑脚本，自动生成发布分支 + 打 tag + 推送
./scripts/release.sh shyj-mermaid
```

脚本会做这些检查：工作区必须干净、必须在 `main` 上、`package.json` 版本号不能用过。它打印出的 tag 形如 `shyj-mermaid@v1.1.0`。

`shyj-renew` 不受任何影响，仍停在它自己的版本上。

安装方升级：

```
git+https://github.com/CoderSHYJ/dsh-plugins#shyj-mermaid@v1.1.0&path:/shyj-mermaid
```

现有分支与 tag：

```bash
git branch -a          # main, release/shyj-mermaid, release/shyj-renew
git tag -l             # shyj-mermaid@v1.0.0, shyj-renew@v0.1.0
```

> 忘记跑脚本直接打 tag 的话，tag 会落在 `main` 的提交上，安装时又会把全部插件下载下来。**发版一律走脚本。**

## 开发

每个插件都是纯 JavaScript，**不需要构建**。改完源码重启 DSH 即可看到效果。

检查语法：

```bash
node --check shyj-mermaid/client.js
node --check shyj-mermaid/index.js
node --check shyj-renew/index.js
```

包名要一致：`package.json` 的 `name`、`cordis.patch.yml` 的 `name` 必须相同；有 Client 端的插件，`client.js` 里的 `id` 也要一致。

## License

MIT
