# DSH 插件合集

给 [DeepSeek Harness](https://github.com/deepseek-ai) 的插件，每个目录是一个独立可安装的插件包。

## 插件列表

| 插件 | 说明 |
|---|---|
| [shyj-mermaid](./shyj-mermaid) | 把会话中的 ` ```mermaid ` 代码块自动渲染成图表，支持源码切换、缩放和大图查看 |
| [shyj-renew](./shyj-renew) | `/shyj-renew` 指令把当前会话的历史从模型上下文里抹掉，相当于重新开始；日志本身不删 |

## 安装

在 DSH 里用 `plugin_manager` 安装，`target` 填对应的 spec。

**shyj-mermaid**

```
git+https://github.com/CoderSHYJ/dsh-plugins#path:/shyj-mermaid
```

**shyj-renew**

```
git+https://github.com/CoderSHYJ/dsh-plugins#path:/shyj-renew
```

装指定版本就加 tag：

```
git+https://github.com/CoderSHYJ/dsh-plugins#v1.0.0&path:/shyj-mermaid
```

> `#path:/目录名` 是指定子目录的关键。只有一个插件时也不能省。

装完**重启 DSH** 生效。

### 说明

从 Git 安装的插件，插件详情页的「版本」区不会显示更新提示 —— DSH 的版本检查只对 registry（npm）来源生效。想知道有没有新版本：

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
