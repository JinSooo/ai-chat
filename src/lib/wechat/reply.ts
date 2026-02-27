import { getAccessToken } from './auth';
import { getWechatApiBase, getProxyHeaders } from './api';

export async function replyText(userId: string, content: string): Promise<void> {
  const token = await getAccessToken();
  const agentId = process.env.WECHAT_AGENT_ID!;

  const resp = await fetch(
    `${getWechatApiBase()}/cgi-bin/message/send?access_token=${token}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...getProxyHeaders() },
      body: JSON.stringify({
        touser: userId,
        msgtype: 'text',
        agentid: Number(agentId),
        text: { content },
      }),
    }
  );

  const data = (await resp.json()) as { errcode: number; errmsg: string };
  if (data.errcode !== 0) {
    console.error(`[reply] Failed: ${data.errcode} ${data.errmsg}`);
  }
}

// Markdown → 企微纯文本友好格式
function formatMarkdown(text: string): string {
  return text
    // 代码块：保留内容，加缩进标记
    .replace(/```[\w]*\n([\s\S]*?)```/g, (_, code) => {
      return '——代码——\n' + code.trim() + '\n——结束——';
    })
    // 行内代码
    .replace(/`([^`]+)`/g, '「$1」')
    // 粗体
    .replace(/\*\*(.+?)\*\*/g, '【$1】')
    // 斜体
    .replace(/\*(.+?)\*/g, '$1')
    // 标题 → 加【】标记
    .replace(/^#{1,6}\s+(.+)$/gm, '【$1】')
    // 无序列表
    .replace(/^[-*]\s+/gm, '· ')
    // 有序列表保持原样
    // 链接
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1($2)')
    // 分割线
    .replace(/^---+$/gm, '————————')
    // 清理多余空行
    .replace(/\n{3,}/g, '\n\n');
}

// 智能分段：不拆代码块，按段落切分
function splitLongText(content: string, maxLen: number): string[] {
  if (content.length <= maxLen) return [content];

  const chunks: string[] = [];
  // 按双换行分段
  const paragraphs = content.split('\n\n');
  let chunk = '';

  for (const p of paragraphs) {
    // 单个段落就超长（比如长代码块），强制按行切分
    if (p.length > maxLen) {
      if (chunk) {
        chunks.push(chunk);
        chunk = '';
      }
      const lines = p.split('\n');
      let lineChunk = '';
      for (const line of lines) {
        if (lineChunk && (lineChunk + '\n' + line).length > maxLen) {
          chunks.push(lineChunk);
          lineChunk = line;
        } else {
          lineChunk = lineChunk ? lineChunk + '\n' + line : line;
        }
      }
      if (lineChunk) chunk = lineChunk;
      continue;
    }

    if (chunk && (chunk + '\n\n' + p).length > maxLen) {
      chunks.push(chunk);
      chunk = p;
    } else {
      chunk = chunk ? chunk + '\n\n' + p : p;
    }
  }
  if (chunk) chunks.push(chunk);

  return chunks;
}

// 发送 AI 回复（格式化 + 智能分段）
export async function replyAIResponse(userId: string, content: string): Promise<void> {
  const formatted = formatMarkdown(content);
  const chunks = splitLongText(formatted, 600);

  for (let i = 0; i < chunks.length; i++) {
    const suffix = chunks.length > 1 ? `\n\n(${i + 1}/${chunks.length})` : '';
    await replyText(userId, chunks[i] + suffix);
  }
}

// 保持旧接口兼容
export async function replyLongText(userId: string, content: string): Promise<void> {
  const chunks = splitLongText(content, 600);
  for (const chunk of chunks) {
    await replyText(userId, chunk);
  }
}
