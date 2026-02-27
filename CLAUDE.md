# AI Chat - 多平台 AI 聊天应用

## 项目概述

基于 Next.js 16 的多平台 AI 聊天机器人（支持企业微信 + 钉钉），集成 DeepSeek/Gemini 多模型，支持文字对话、文生图、图片理解、语音转文字、联网搜索。纯 API 驱动，无前端页面。

## 技术栈

- **框架**: Next.js 16 (App Router, Serverless)
- **语言**: TypeScript 5
- **数据库**: PostgreSQL (postgres-js + Drizzle ORM)
- **部署**: Vercel
- **集成**: 企业微信 API, 钉钉 API, DeepSeek, Gemini, Tavily

## 项目结构

```
src/
├── app/api/
│   ├── wechat/route.ts        # 企微 API 端点（GET 验证 + POST 消息）
│   └── dingtalk/route.ts      # 钉钉 API 端点（POST 回调）
├── config.ts                  # 角色、模型、指令前缀、功能开关
└── lib/
    ├── ai/
    │   ├── chat.ts            # DeepSeek 聊天（OpenAI 兼容格式）
    │   ├── gemini.ts          # 文生图（Gemini via 中转站）
    │   ├── vision.ts          # 图片理解（Gemini Vision）
    │   ├── voice.ts           # 语音转文字（Gemini 多模态）
    │   └── search.ts          # 联网搜索（Tavily API）
    ├── db/
    │   ├── index.ts           # 数据库连接（postgres-js）
    │   ├── schema.ts          # Drizzle 表定义
    │   └── queries.ts         # 原生 SQL 查询（非 Drizzle 查询构建器）
    ├── handler/
    │   └── core.ts            # 通用业务逻辑（意图路由 + 消息处理）
    ├── wechat/
    │   ├── api.ts             # 代理基址 + 请求头
    │   ├── auth.ts            # Access Token 缓存
    │   ├── crypto.ts          # AES-256-CBC 加解密 + XML 解析
    │   ├── handler.ts         # 薄包装层（绑定企微平台函数）
    │   ├── reply.ts           # 回复格式化（Markdown→企微文本）
    │   ├── media.ts           # 媒体上传/下载/图片回复
    │   └── menu.ts            # 底部菜单创建
    └── dingtalk/
        ├── auth.ts            # Access Token 缓存
        ├── crypto.ts          # HMAC-SHA256 签名验证
        ├── handler.ts         # 薄包装层（绑定钉钉平台函数）
        ├── reply.ts           # 回复（支持原生 Markdown）
        └── media.ts           # 媒体上传/下载/图片回复
```

## 关键架构决策

### 多平台架构

通用业务逻辑（意图匹配、AI 调用、数据库操作）提取到 `handler/core.ts`，通过 `PlatformActions` 接口注入平台特定的回复/媒体函数。每个平台的 handler.ts 只是绑定平台函数的薄包装层。

### 异步消息处理

企微/钉钉都要求快速响应，使用 Next.js `after()` API 注册后台任务：

```typescript
after(async () => {
  await handleTextMessage(fromUser, content);
});
return new NextResponse('success'); // 立即返回
```

### 数据库查询

Drizzle 仅用于 schema 定义和迁移，实际查询使用 `sql_client` 原生 SQL 模板：

```typescript
const rows = await sql_client`
  SELECT * FROM conversations WHERE user_id = ${userId} AND active = true
`;
```

### AI 模型调用

所有模型（DeepSeek、Gemini）统一走 `LLM_BASE_URL` 中转站，OpenAI 兼容格式，只切换 `model` 参数。

### 消息去重

内存中 `Set<string>` 存储 MsgId，5 分钟后自动清理，防止企微重试导致重复处理。

## 数据库表

- **conversations**: 会话（user_id, role_id, model, active）— 每用户一个活跃会话
- **messages**: 消息（conversation_id, role, content, message_type, media_url）
- **user_settings**: 用户设置（default_model, default_role, context_length）

## 消息处理流程

### 企微
```
企微 POST → 解密 → XML 解析 → MsgId 去重 → 返回 success
  ↓ (after 后台任务)
handler/core.ts:
  1. parseCommand() → 指令（帮助/新对话/设置等）
  2. matchImageGenIntent() → "画 xxx" → generateImage → uploadTempImage → replyImage
  3. matchSearchIntent() → "搜索 xxx" → webSearch → LLM 总结 → replyAIResponse
  4. 默认 → 加载历史 → 调用 DeepSeek → 保存消息 → replyAIResponse
```

### 钉钉
```
钉钉 POST → HMAC-SHA256 验签 → JSON 解析 → msgId 去重 → 返回 { msgtype: "empty" }
  ↓ (after 后台任务)
handler/core.ts: 同上流程，通过 PlatformActions 调用钉钉 API
```

## 编码规范

- **文件命名**: kebab-case (`handler.ts`)
- **函数命名**: camelCase (`handleTextMessage`)
- **导入**: 使用 `@/` 别名，直接导入（无 barrel exports）
- **错误处理**: try-catch + `console.error('[context]', err)` + 用户友好提示
- **日志前缀**: `[wechat]`, `[dingtalk]`, `[handler]`, `[reply]`, `[media]`, `[db]`
- **类型**: 严格模式，接口定义 JSON 响应，避免 `any`

## 环境变量

| 变量 | 必需 | 说明 |
|------|------|------|
| `DATABASE_URL` | 是 | PostgreSQL 连接串 |
| `WECHAT_CORP_ID` | 是 | 企业 ID |
| `WECHAT_SECRET` | 是 | 应用密钥 |
| `WECHAT_TOKEN` | 是 | 回调 Token |
| `WECHAT_ENCODING_AES_KEY` | 是 | 消息加密密钥 |
| `WECHAT_AGENT_ID` | 是 | 应用 AgentID |
| `LLM_API_KEY` | 是 | 中转站 API Key |
| `LLM_BASE_URL` | 否 | 中转站地址（默认 DeepSeek） |
| `LLM_MODEL` | 否 | 默认聊天模型 |
| `IMAGE_MODEL` | 否 | 文生图模型（默认 gemini-3-pro-image） |
| `VISION_MODEL` | 否 | 视觉/语音模型（默认 gemini-2.0-flash） |
| `TAVILY_API_KEY` | 否 | 联网搜索（不配则功能隐藏） |
| `WECHAT_API_PROXY` | 否 | 企微 API 代理地址 |
| `WECHAT_PROXY_SECRET` | 否 | 代理认证密钥 |
| `DINGTALK_APP_KEY` | 否 | 钉钉应用 AppKey（使用钉钉时必需） |
| `DINGTALK_APP_SECRET` | 否 | 钉钉应用 AppSecret（使用钉钉时必需） |
| `DINGTALK_AGENT_ID` | 否 | 钉钉应用 AgentId（使用钉钉时必需） |

## 常见扩展

### 添加新角色

编辑 `src/config.ts` 的 `roles` 对象，添加 `name` + `prompt`。

### 添加新模型

编辑 `src/config.ts` 的 `models` 对象，确保中转站支持该模型。

### 添加新意图（如"翻译 xxx"）

1. `config.ts` 添加前缀数组
2. `handler/core.ts` 添加 `matchXxxIntent()` + `handleXxx()` 函数
3. 在 `handleTextMessage` 中加入意图检查分支

### 添加新平台

1. 创建 `src/lib/<platform>/` 目录，实现 `auth.ts`, `crypto.ts`, `reply.ts`, `media.ts`
2. 创建 `handler.ts` 薄包装层，绑定平台函数到 `core.PlatformActions`
3. 创建 `src/app/api/<platform>/route.ts` 处理回调

## 注意事项

- Vercel Serverless 最大执行时间 60 秒（`maxDuration = 60`）
- 企微 API 调用需走代理（固定 IP 白名单）
- 钉钉 API 直连，无需代理
- `after()` 中的任务如果被 Vercel 提前终止，用户不会收到回复
- 语音消息优先使用企微自带 `Recognition` 字段，Gemini 作为 fallback
- 回复文本上限：企微 600 字符，钉钉 markdown 6000 字符，超长自动分段并加页码
