import { getAccessToken } from './auth';

export async function replyText(userId: string, content: string): Promise<void> {
  const token = await getAccessToken();
  const agentId = process.env.DINGTALK_AGENT_ID!;

  const resp = await fetch(
    `https://oapi.dingtalk.com/topapi/message/corpconversation/asyncsend_v2?access_token=${token}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        agent_id: agentId,
        userid_list: userId,
        msg: {
          msgtype: 'text',
          text: { content },
        },
      }),
    }
  );

  const data = (await resp.json()) as { errcode: number; errmsg: string };
  if (data.errcode !== 0) {
    console.error(`[dingtalk-reply] Failed: ${data.errcode} ${data.errmsg}`);
  }
}

// 智能分段
function splitLongText(content: string, maxLen: number): string[] {
  if (content.length <= maxLen) return [content];

  const chunks: string[] = [];
  const paragraphs = content.split('\n\n');
  let chunk = '';

  for (const p of paragraphs) {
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

// 发送 AI 回复（钉钉原生支持 markdown，无需格式转换）
export async function replyAIResponse(userId: string, content: string): Promise<void> {
  const chunks = splitLongText(content, 6000);

  for (let i = 0; i < chunks.length; i++) {
    const suffix = chunks.length > 1 ? `\n\n(${i + 1}/${chunks.length})` : '';
    const text = chunks[i] + suffix;
    const title = text.slice(0, 20).replace(/\n/g, ' ');

    const token = await getAccessToken();
    const agentId = process.env.DINGTALK_AGENT_ID!;

    const resp = await fetch(
      `https://oapi.dingtalk.com/topapi/message/corpconversation/asyncsend_v2?access_token=${token}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          agent_id: agentId,
          userid_list: userId,
          msg: {
            msgtype: 'markdown',
            markdown: { title, text },
          },
        }),
      }
    );

    const data = (await resp.json()) as { errcode: number; errmsg: string };
    if (data.errcode !== 0) {
      console.error(`[dingtalk-reply] Markdown failed: ${data.errcode} ${data.errmsg}`);
    }
  }
}
