# DSH 插件合集

给 [DeepSeek Harness](https://github.com/deepseek-ai) 的插件，每个目录是一个独立可安装的插件包。

## 插件列表

| 插件 | 版本 | 说明 |
|---|---|---|
| [shyj-mermaid](./shyj-mermaid) | 1.0.0 | 把会话中的 ` ```mermaid ` 代码块自动渲染成图表，支持源码切换、缩放和大图查看 |
| [shyj-renew](./shyj-renew) | 0.1.0 | `/shyj-renew` 指令把当前会话的历史从模型上下文里抹掉，相当于重新开始；日志本身不删 |

## 安装

在 DSH 里用 `plugin_manager` 安装，`target` 填对应的 spec。推荐装到具体 tag，版本确定、可复现。

**shyj-mermaid**

```
git+https://github.com/CoderSHYJ/dsh-plugins#shyj-mermaid@v1.0.0&path:/shyj-mermaid
```

**shyj-renew**

```
git+https://github.com/CoderSHYJ/dsh-plugins#shyj-renew@v0.1.0&path:/shyj-renew
```

不写 tag 就跟随 `main`，得到的是最新提交：

```
git+https://github.com/CoderSHYJ/dsh-plugins#path:/shyj-mermaid
```

> `#path:/目录名` 是指定子目录的关键，写错会装不上。`#` 后面 `tag` 与 `path` 之间用 `&` 连接。

装完**重启 DSH** 生效。

### 关于 tag 与 zip

GitHub 的 tag 标记的是**整个仓库的一次提交**，不是单个插件。所以 `shyj-renew@v0.1.0` 的 zip 里同时含有 mermaid 的代码。

这**不影响安装** —— `#path:/目录名` 让 pnpm 只把对应子目录装进去，其余内容被丢弃。装出来的 `node_modules/@shyj/renew/` 里只有 renew 自己的文件。

代价仅是下载量略大（整个仓库几十 KB），可以忽略。

### 关于更新提示

从 Git 安装的插件，插件详情页的「版本」区不会显示「可更新到」—— DSH 的版本检查只对 registry（npm）来源生效，`listVersions` 对 Git 来源直接返回 `not-updatable`。

想查有没有新版本：

```bash
git ls-remote --tags https://github.com/CoderSHYJ/dsh-plugins.git
```

## 仓库结构

```
dsh-plugins/
├── shyj-mermaid/          # 一个插件一个目录
│   ├── package.json       # 独立包，可单独安装
│   ├── index.js           # Host 端（可留空）
│   ├── client.js          # Client 端（Web UI）
│   ├── cordis.patch.yml   # 插件注册补丁
│   ├── locale/            # 中英文案
│   ├── icon.svg
│   └── docs/DETAIL.md     # 插件详情页
├── shyj-renew/            # 纯 Host 插件，没有 client.js
│   ├── package.json
│   ├── index.js
│   ├── cordis.patch.yml
│   ├── locale/
│   └── icon.svg
└── README.md
```

一个仓库放多个插件是为了维护方便。安装时用 `#path:` 只要其中一个，不会连累其它的。

## 发版

每个插件**独立版本、独立发布**，互不影响。tag 统一用 `<目录名>@v<版本号>` 的形式，避免多个插件的 tag 撞名。

以只更新 shyj-mermaid 为例：

```bash
# 1. 只改 shyj-mermaid/package.json 的 version，比如 1.0.0 → 1.1.0
# 2. 提交
git add -A
git commit -m "mermaid: 1.1.0"

# 3. 打该插件专属的 tag（不写 commit 即打在 HEAD 上）
git tag shyj-mermaid@v1.1.0

# 4. 推送
git push origin main --tags
```

`shyj-renew` 不受任何影响，仍停在它自己的版本上。

安装方按新 tag 重装即可升级：

```
git+https://github.com/CoderSHYJ/dsh-plugins#shyj-mermaid@v1.1.0&path:/shyj-mermaid
```

现有 tag：

```bash
git tag -l
# shyj-mermaid@v1.0.0
# shyj-renew@v0.1.0
```

> 打 tag 前先确认当前提交包含了该插件的最新改动。给 A 插件的 tag 打在只改了 B 的提交上，会得到「版本号是新的、代码是旧的」的结果，不易察觉。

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
