# DSH 插件合集

给 [DeepSeek Harness](https://github.com/deepseek-ai) 的插件，每个目录是一个独立可安装的插件包。

## 插件列表

| 插件 | 说明 |
|---|---|
| [shyj-mermaid](./shyj-mermaid) | 把会话中的 ` ```mermaid ` 代码块自动渲染成图表，支持源码切换、缩放和大图查看 |

## 安装

在 DSH 里用 `plugin_manager` 安装，`target` 填下面这个 spec：

```
git+https://github.com/CoderSHYJ/dsh-plugins#path:/shyj-mermaid
```

装指定版本就加 tag：

```
git+https://github.com/CoderSHYJ/dsh-plugins#v1.0.0&path:/shyj-mermaid
```

> `#path:/目录名` 是指定子目录的关键。只有一个插件时也不能省。

装完**重启 DSH** 生效。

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
└── README.md
```

一个仓库放多个插件是为了维护方便。安装时用 `#path:` 只要其中一个，不会连累其它的。

## 开发

每个插件都是纯 JavaScript，**不需要构建**。改完源码重启 DSH 即可看到效果。

检查语法：

```bash
node --check shyj-mermaid/client.js
node --check shyj-mermaid/index.js
```

`package.json` 里 `name`、`cordis.patch.yml` 里 `name`、`client.js` 里 `id` 三处要一致。

## License

MIT
