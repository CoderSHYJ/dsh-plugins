# @shyj/xbox-sandbox

Xbox 远程沙箱的 DSH 面板插件：在侧栏创建、查看、归档/恢复、销毁沙箱，并提供 VNC、文件、Shell 与代码执行能力。

v2 凭据模型是 **模板 + 每个沙箱自己的配置快照**：

- 模板只在新建沙箱时被复制一次，可选择模板或服务端已保存的默认模板。
- 创建成功后，配置保存在该沙箱的本地记录里。修改、删除模板，或修改其他沙箱，都不会改变它。
- 运行时（创建/状态/文件/命令/VNC 等）只读当前沙箱自己的快照；不会回退到默认模板、其他模板或旧共享配置。

## 数据与文件权限

默认存储位置是 `~/.dsh/xbox/v2`，由 `store-v2.js` 管理：

| 文件 | 内容 |
| --- | --- |
| `templates.json` | schema v2、revision、默认模板 ID、模板列表（含凭据） |
| `state.json` | schema v2、revision、沙箱公共字段和内嵌配置快照 |
| `locks/` | 跨进程写入锁（模板/状态各一个目录，owner pid/host/nonce/time；离线迁移同时持有两者） |

目录权限 `0700`、数据文件与锁 owner 文件 `0600`。写入用同目录临时文件 + `fsync` + rename；模板与配置保存使用修订号比较交换。缺失存储会 fail-closed（不自动创建、不自动迁移），损坏/错误 schema 不会被自动修复。`createV2Store` 的锁等待默认 5 秒；`acquireV2WriteLease` 使用同样的跨进程锁目录，离线迁移以 0 等待快速失败。同机 owner 的 pid 已确认不存在时可立即接管；owner 文件不可读/缺失且锁目录超过 30 秒才可接管；无法证明已死的锁（活 pid 或其他主机）不会被抢。锁忙返回 `503 STORE_BUSY`。

**Token/PIN 在本地是明文凭据，不是加密存储。** 保护依赖本机账户和上述文件权限；不要把存储目录、备份或报告发给不可信的人。

## HTTP 接口（均为 `POST /api/xbox-sandbox/...`，JSON）

旧 `POST /config`、`POST /rebind` 固定返回 `410 API_REPLACED`，不会再作为回退。旧 `ShYJ-xbox-rebind` AI 工具也不再注册。

### 模板：`/templates`

- `{}`：返回模板列表与默认 ID，Token 只回公开掩码，绝不返回原文。掩码按原始值去掉首尾空白后的 grapheme 数量计算，不拆代理对/组合字符/emoji ZWJ：空 Token 回空串；纯空白或 1..4 个 grapheme 为全掩码 `****`（若原文恰为 `****`，改用等价的 `••••` 全掩码，确保掩码永不等于原文）；5..8 个显示末尾 `min(4, floor((len-1)/2))` 个 grapheme（5/6 显示 2 个，7/8 显示 3 个）；9 个及以上显示末 4 个。以 `****`/`••••` 开头时若掩码会意外等于原文，会继续缩短可见后缀。公开 `list`、保存回显和错误响应只含该掩码。已有模板提交空 Token 或 `****`/`••••` 开头的掩码仍保留旧原文。
- `{op:'read-token', templateId}`（`read` 为兼容别名）：明确读取 **这一条** 模板的原始字段，供编辑使用；这是模板接口唯一返回明文 Token 的路径。不会读取其他模板，也不会读取沙箱配置。
- `{op:'save', template:{name,env,token,id,pin}}`：新建模板。必须提交非空原始 Token，不能带 `profileId`；保存后成为默认模板（如果原来没有默认）。
- `{op:'save', templateId, expectedTemplateRevision, template:{...}}`：编辑模板。缺少 `expectedTemplateRevision` 返回 `428 PRECONDITION_REQUIRED`；旧修订返回 `409 TEMPLATE_CONFLICT` 和 `currentRevision`；`profileId` 一律 `400 PROFILE_ID_REMOVED`。已有模板提交空 Token 或 `****`/`••••` 开头的掩码会保留旧原始 Token。字段完全不变时不增加 revision。
- `{op:'default', templateId}`、`{op:'delete', templateId, expectedTemplateRevision}`：只改模板集合/默认指针，不触碰任何沙箱状态。`delete` 删除的是模板，不是沙箱；修订过期同样返回 `409 TEMPLATE_CONFLICT`。

### 沙箱自己的配置：`/sandbox-config`

- `{op:'edit', sandboxId}`（`read`/`read-token` 为兼容别名）：只返回目标沙箱自己的原始配置、`configId`、`configRevision` 等编辑所需信息。
- `{op:'save', sandboxId, configId, expectedConfigRevision, config:{name,env,token,id,pin}}`：只更新该沙箱的快照。`configId` 或修订过期返回 `409 CONFIG_CONFLICT`（附 `currentConfigId`/`currentConfigRevision`）；原值完全相同时返回 `ok:true, changed:false`。空 Token 或掩码保留旧 Token。记录不存在（包括已清除）返回 `410 SANDBOX_GONE`；记录存在但还没有独立配置返回 `409 CONFIG_MISSING`（`edit`/`read` 对后者也返回 `409 CONFIG_MISSING` 并附 `configId`/`configRevision`，供显式采用时使用）。
- `{op:'adopt-template', sandboxId, configId, expectedConfigRevision, templateId}`：仅当该沙箱 `config === null` 且修订为 0 时，显式把一个 **当前存在** 的模板完整复制成自己的快照；成功后 `configRevision:1`，来源记录为 `adopt-template`。旧代号/旧修订会冲突，不会覆盖已有快照。模板已删除返回 `404`。这是缺失配置的唯一补齐方式。

创建 `/create` 接受可选 `templateId`；省略时服务端解析已保存默认模板。服务端在网关 I/O **之前**捕获模板快照；创建成功后，本地记录里的 `config` 是副本，来源只保留 `templateId`/`templateRevision` 之类的审计元数据，不是运行时引用。若远端已创建但本地保存失败，返回 `503 REMOTE_NOT_PERSISTED`、`remoteCreated:true` 和 `remoteSandboxId`，不会自动重试第二次创建或改用别的配置。调用方需按该 ID 处理远端残留。

### 生命周期与其他路由

`sandboxes`、`create`、`status`、`destroy`、`archive`、`restore`、`clear`、`vnc-password`、`fs-list/read/write/mkdir/delete/download/upload`、`cmd-run`、`code-run` 继续使用原路径。

- `status`/`destroy`/`archive`/`restore` 的响应只有在本地仍是同一 `configId` + revision 时才更新该记录。若记录已被修改/清除，返回 `stale:true` 或不含配置代号的临时响应；客户端只刷新列表，**绝不把临时响应 upsert 回本地**。
- `clear` 必须带 `sandboxId` + `configId` + `expectedConfigRevision`，只清除本地记录（CAS 成功即整条删除）；不会调用网关销毁远端沙箱。已清除记录的 `status` 等操作返回 `410 SANDBOX_GONE`，不会从网关重建本地归属。
- VNC 代理由同步读取的该沙箱快照取 `env/id/token/pin`；没有可归属快照就拒绝连接。

## 面板操作

- 上方“模板（新建沙箱时复制）”：默认列表只显示掩码；点“编辑”才单独读取该模板明文。Token 输入框是 `type=text` 的可编辑、可选择、可复制明文；可通过“重新读取”明确放弃本地输入并取服务器最新值。编辑表单里的“取消编辑”（`Cancel editing`）只丢弃本地输入并关闭表单，不发任何请求；只有行尾的 `×`/“删除模板”才调用带 `expectedTemplateRevision` 的真实删除。模板保存/删除需遵守上表修订与 CAS 语义。
- 新建区可选择“初始模板副本”；未选时由服务端使用默认模板。没有模板或默认模板不可用时不能新建。
- 每行“配置”打开该沙箱独立配置编辑器；只读取该沙箱，保存只发送该快照的 CAS。409 时保留本地输入并显示错误，需点击“重新读取最新配置（放弃当前输入）”；不会自动用服务器值覆盖输入。关闭编辑器会丢弃已读取的明文。
- 可见的配置状态：正常、缺 Token、缺少配置、原归属已删除/有歧义/未绑定/失效。缺失状态提供显式“采用模板副本”选择；“清除”只清本地记录，不销毁远端；销毁/归档仍是独立的生命周期操作。
- 状态轮询遇到 `stale` 或 409/410 会停掉该行的旧定时器并刷新列表，不把无配置代号的临时沙箱写回。

客户端测试还覆盖：异步读取中被取消/切换时迟到响应不得把明文写入当前表单（编辑器按 `sandboxId` key 独立挂载）。

## 离线迁移（不是启动时自动执行）

旧共享配置（`~/.dsh/xbox/{profiles.json,sandboxes.json,config.json}`）不会在插件启动时自动转换。先停止所有使用旧配置的 DSH 实例、旧 AI 工具和 CUA 操作，备份好原目录，再显式执行 CLI：

```bash
# 只读规划，不创建目录、不写报告（除非给 --report）
node scripts/migrate-v2.mjs dry-run --root ~/.dsh/xbox

# 真正应用：先停旧实例；缺少确认参数会拒绝执行
node scripts/migrate-v2.mjs apply --root ~/.dsh/xbox --confirm-stopped
```

可选参数：`--root` 默认 `~/.dsh/xbox`；`--v2-root` 默认 `<root>/v2`；`--backup-root` 默认 `<root>/backups`；`--report <file>` 另存一份安全报告。也可用位置参数 `apply` 或 `--apply`（仍需 `--confirm-stopped`）。

`dry-run` 全程只读，不创建锁目录。`apply` 先在只读预检中拒绝无效/缺失源（此时零文件系统副作用），随后在创建任何备份、v2 文件、占位或报告之前，申请与 `createV2Store` **完全相同** 的 `locks/templates.lock`、`locks/state.lock` 跨进程独占锁（0 等待，冲突即抛 `503 STORE_BUSY` 并退出 1）。两把锁一直持有到激活成功、返回阻塞结果或回滚及报告都结束，最后在 `finally` 中释放；所以并发的第二个迁移、或同一时间的模板/状态保存，都不会与迁移过程交错。释放后只会留下空的 `v2/locks/` 共享命名空间目录（不含 owner 或数据）；回滚不删除该共享目录。迁移结束后再重试可由锁释放后的正常流程完成；如果此时另一迁移已提交，则按已有 v2 或空占位源拒绝，不会重复激活。

规划与映射：

- 每个旧 profile 生成一个模板，保留名称、环境、原始 Token（含空白）、ID、PIN；`defaultId` 存在时成为默认模板，不存在时留空并警告。
- 旧沙箱按 `profileId` 精确匹配继承；否则尝试唯一的旧 `id`（app ID）匹配（`via:'legacyAppId'`）；多个候选为 ambiguous。显式 `profileLostReason: deleted|ambiguous` 映射为缺失配置，不会回退借用其他模板。
- 有归属的沙箱复制完整快照、`configRevision:1`、来源 `legacy-profile`；空归属/删除/歧义/无效保留 `config:null`、`configRevision:0` 和原因，运行时不可用，只能在 UI 中显式采用模板修复。Token 全空白的已归属快照仍迁移并警告 `SNAPSHOT_TOKEN_MISSING`。
- `config.json` 仅用于迁移期间核对/备份旧字节，不再作为运行时认证来源；报告/manifest 只含计数、哈希、布尔和路径，不含名称、Token、PIN、app ID 或原配置值。

应用步骤与安全边界：

1. 取得两把共享锁后，在锁内重新规划，拒绝已有 v2 数据；创建 `0700` 备份目录，把 `profiles.json`、`sandboxes.json` 和存在时的 `config.json` 原字节副本以 `0600` 保存；核对源和备份哈希。
2. 初始化 v2，验证文件哈希、严格 schema 读取结果与权限后才把报告标为 `v2-verified`；此后才把旧文件替换为只读语义的空占位（`{profiles:[],defaultId:''}`、`[]`、`{}`），最后写 `manifest` 与报告为 `active`。
3. 应用过程中发生异常时：对已替换的旧文件用备份原字节恢复；只删除本次新建的 `v2/templates.json`、`v2/state.json`；更新 manifest 为 `rolled-back`（恢复失败则 `rollback-failed` 并带错误码）。备份始终保留。可用 `rollback.sourceRestored`、`rollback.v2Removed`、`rollback.errors` 查看。整个异常路径仍持有两把锁，报告写完后才释放。已成功 `active` 的提交没有自动回滚命令；需要回退时由运维停止服务后按备份人工恢复。
4. 若检测到源在 plan/备份/v2 初始化期间被并发修改，会报 `SOURCE_CHANGED`，不会继续激活；已写 manifest 标为 `prepared` 的分支需要按备份/现场状态人工检查。

迁移和 `rollback` 的自测只用临时目录中的合成数据，**本次没有对真实 `~/.dsh` 执行任何迁移**。

## 自测

```bash
cd xbox-sandbox
npm test          # 等价：node --test tests/*.test.mjs
```

当前 31 个测试在 Node `v26.0.0` 上运行，使用临时目录和假的确定性网关，不需要 `~/.dsh`、真实网关、Xbox 网络、DSH 运行进程或浏览器。覆盖：

- `tests/t107-store.test.mjs`：私有权限、拒绝损坏/覆盖、并发更新不丢写、锁忙与陈旧锁。
- `tests/t107-runtime.test.mjs`：模板遮罩/原始读取/CAS、每沙箱快照隔离、生命周期 stale、清除不调用远端、远端已成但本地失败的 `REMOTE_NOT_PERSISTED`、缺失配置显式采用。
- `tests/t107-client-templates.test.mjs`、`t107-client-editor.test.mjs`、`t107-client-panel.test.mjs`：合成 React hooks VM 驱动真实 `client.js` 与真实内存 runtime，验证列表不显示原始凭据、单条读取/保存载荷、409 保留输入、显式重载、取消后迟到读取不落表单、缺失配置采用、行清理 CAS、选择模板/默认模板创建与 stale 轮询刷新。
- `tests/t107-migrate.test.mjs`：dry-run 只读、真实临时文件 apply 字节与权限、拒绝已有 v2/无效源、注入占位写失败后的自动恢复与重试、恢复失败时如实报告 `rollback-failed`、CLI 退出码/确认参数/安全报告。
- `tests/t111-token-mask.test.mjs`（4）：1..8、Unicode emoji/组合字、纯空白和 `****`/`••••` 形状 Token 的掩码规则；list/保存/错误只回掩码、store 保留原文、显式 `read-token`（及 `read`）回原文、沙箱私有配置保存/回显与显式编辑。
- `tests/t111-migration-lock.test.mjs`（3）：与 store 共用模板/状态锁、live 占用快速 `STORE_BUSY` 且零 backup/状态写入、释放后重试成功、死 owner 陈旧锁恢复、暂停在 v2-verified 时 store 两种写入与第二个迁移都忙、以及 30 轮双 Node 进程屏障竞争（每轮恰好一个 `active` 赢家和一个 `BUSY` 输家，哈希与唯一 active manifest/备份/源占位一致，无 ENOENT、`V2_VERIFY_FAILED` 或残留临时文件）。
- `tests/t111-client-cancel-label.test.mjs`（1）：合成 React VM 中同时验证 zh/en 的 inline 翻译与 locale JSON；点“取消编辑”丢弃本地输入且不发请求/不删模板；行尾 `×`（“删除模板”）发出真实 CAS `delete` 并更新 store。

**未验证范围**：没有在运行中的 DSH profile 里装载/重载这份包，没有真实浏览器/DSH slot、CSS、事件或 VNC 连接回归；客户端测试是 VM + 合成 hooks 渲染，不等同真实 React/浏览器端到端。没有执行真实网关创建/销毁/迁移。部署前应在测试 profile 做一次真实面板冒烟，并用测试数据验证安装/重载流程。
