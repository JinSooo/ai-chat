# AI Chat

基于企业微信的 AI 聊天助手，支持多轮对话、文生图、图片理解、语音转文字和联网搜索。

## 功能

- **智能对话** — 多轮上下文聊天，支持 DeepSeek V3 / R1 等模型
- **文生图** — 发送"画 xxx"自动生成图片（Gemini）
- **图片理解** — 发送图片，AI 识别并描述内容
- **语音转文字** — 发送语音消息，自动转录并回复
- **联网搜索** — 发送"搜索 xxx"获取实时信息摘要
- **角色切换** — 内置通用助手、编程助手、翻译官、写作助手
- **模型切换** — 支持在不同 LLM 之间自由切换

## 技术栈

- [Next.js](https://nextjs.org/) 16 — App Router + Serverless Functions
- [PostgreSQL](https://www.postgresql.org/) — 会话与消息持久化
- [Drizzle ORM](https://orm.drizzle.team/) — Schema 定义与迁移
- [DeepSeek](https://www.deepseek.com/) — 聊天模型
- [Gemini](https://deepmind.google/technologies/gemini/) — 文生图 / 图片理解 / 语音转文字
- [Tavily](https://tavily.com/) — 联网搜索（可选）

## 快速开始

### 1. 安装依赖

```bash
npm install
```

### 2. 配置环境变量

```bash
cp .env.example .env.local
```

编辑 `.env.local`，填入以下配置：

```env
# 企业微信
WECHAT_CORP_ID=你的企业ID
WECHAT_SECRET=应用密钥
WECHAT_TOKEN=回调Token
WECHAT_ENCODING_AES_KEY=消息加密密钥
WECHAT_AGENT_ID=应用AgentID

# 数据库
DATABASE_URL=postgres://user:pass@host:5432/ai_chat

# LLM（支持任何 OpenAI 兼容的中转站）
LLM_BASE_URL=https://api.deepseek.com/v1
LLM_API_KEY=你的API密钥
LLM_MODEL=deepseek-chat

# 多模态模型（可选，走同一中转站）
IMAGE_MODEL=gemini-3-pro-image
VISION_MODEL=gemini-2.0-flash

# 联网搜索（可选）
TAVILY_API_KEY=你的Tavily密钥

# 企微 API 代理（可选，用于固定 IP 白名单）
WECHAT_API_PROXY=http://your-proxy:3080
WECHAT_PROXY_SECRET=代理密钥
```

### 3. 初始化数据库

在 PostgreSQL 中执行：

```sql
CREATE TABLE conversations (
  id SERIAL PRIMARY KEY,
  user_id TEXT NOT NULL,
  role_id TEXT NOT NULL DEFAULT 'default',
  model TEXT NOT NULL DEFAULT 'deepseek-chat',
  title TEXT,
  active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE messages (
  id SERIAL PRIMARY KEY,
  conversation_id INTEGER NOT NULL,
  role TEXT NOT NULL,
  content TEXT NOT NULL,
  tokens_used INTEGER,
  message_type TEXT NOT NULL DEFAULT 'text',
  media_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE user_settings (
  user_id TEXT PRIMARY KEY,
  default_model TEXT NOT NULL DEFAULT 'deepseek-chat',
  default_role TEXT NOT NULL DEFAULT 'default',
  context_length INTEGER NOT NULL DEFAULT 20,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_conv_user_active ON conversations(user_id, active);
CREATE INDEX idx_msg_conv ON messages(conversation_id, created_at);
```

### 4. 启动开发服务器

```bash
npm run dev
```

### 5. 配置企业微信回调

在企业微信管理后台，将应用的回调 URL 设置为：

```
https://your-domain.com/api/wechat
```

### 6. 创建底部菜单（首次部署后执行一次）

```bash
curl "https://your-domain.com/api/wechat/menu?secret=YOUR_SECRET"
```

或在代码中调用 `setupDefaultMenu()`。

## 使用说明

| 操作 | 说明 |
|------|------|
| 直接输入文字 | 与 AI 对话 |
| 画 xxx | AI 生成图片 |
| 发送图片 | AI 识别图片内容 |
| 发送语音 | 自动转文字并回复 |
| 搜索 xxx | 联网搜索并总结 |
| 新对话 | 清除上下文，开启新对话 |
| 切换角色 | 选择 AI 角色 |
| 设置 | 查看/切换模型 |
| 当前 | 查看当前角色和模型 |
| 帮助 | 显示完整指令列表 |

## 项目结构

```
src/
├── app/api/wechat/route.ts    # 企微回调端点
├── config.ts                  # 角色、模型、指令前缀、功能开关
└── lib/
    ├── ai/                    # AI 集成
    │   ├── chat.ts            # 聊天（DeepSeek）
    │   ├── gemini.ts          # 文生图
    │   ├── vision.ts          # 图片理解
    │   ├── voice.ts           # 语音转文字
    │   └── search.ts          # 联网搜索
    ├── db/                    # 数据库
    │   ├── index.ts           # 连接配置
    │   ├── schema.ts          # 表定义
    │   └── queries.ts         # CRUD 操作
    └── wechat/                # 企微集成
        ├── auth.ts            # Token 管理
        ├── crypto.ts          # 消息加解密
        ├── handler.ts         # 消息处理与路由
        ├── reply.ts           # 回复格式化
        ├── media.ts           # 媒体上传/下载
        └── menu.ts            # 底部菜单
```

## 部署

### Vercel（推荐）

1. 将代码推送到 GitHub
2. 在 [Vercel](https://vercel.com) 导入项目
3. 配置环境变量
4. 部署完成后配置企微回调 URL

> 注意：企微 API 要求固定 IP 白名单，Vercel 的 IP 是动态的。需要配置 VPS 代理（`WECHAT_API_PROXY`），通过固定 IP 的服务器转发企微 API 请求。

## License

[MIT](./LICENSE) License &copy; 2026-PRESENT [JinSo](https://github.com/JinSooo)
