// 文生图：通过中转站调用 Gemini 图片生成模型（OpenAI 兼容格式）

interface ImageGenResult {
  base64: string;
  mimeType: string;
  text?: string;
}

export async function generateImage(prompt: string): Promise<ImageGenResult> {
  const baseUrl = process.env.LLM_BASE_URL!;
  const apiKey = process.env.LLM_API_KEY!;
  const model = process.env.IMAGE_MODEL || 'gemini-3-pro-image';

  const resp = await fetch(`${baseUrl}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      messages: [
        {
          role: 'user',
          content: `请根据以下描述生成一张图片：${prompt}`,
        },
      ],
    }),
    signal: AbortSignal.timeout(50000),
  });

  if (!resp.ok) {
    const text = await resp.text();
    throw new Error(`Image generation API error: ${resp.status} ${text}`);
  }

  const data = await resp.json();
  const choice = data.choices?.[0]?.message;

  if (!choice) {
    throw new Error('Image generation returned empty response');
  }

  // 解析响应：中转站可能返回不同格式
  // 格式 1: content 是数组（OpenAI 多模态格式）
  if (Array.isArray(choice.content)) {
    let base64 = '';
    let mimeType = 'image/png';
    let text = '';

    for (const part of choice.content) {
      if (part.type === 'image_url' && part.image_url?.url) {
        const url: string = part.image_url.url;
        if (url.startsWith('data:')) {
          const match = url.match(/^data:([^;]+);base64,(.+)$/);
          if (match) {
            mimeType = match[1];
            base64 = match[2];
          }
        }
      } else if (part.type === 'text' && part.text) {
        text = part.text;
      }
    }

    if (base64) {
      return { base64, mimeType, text };
    }
  }

  // 格式 2: content 是字符串，包含 base64 data URI
  if (typeof choice.content === 'string') {
    const dataUriMatch = choice.content.match(
      /data:([^;]+);base64,([A-Za-z0-9+/=\s]+)/
    );
    if (dataUriMatch) {
      return {
        base64: dataUriMatch[2].replace(/\s/g, ''),
        mimeType: dataUriMatch[1],
        text: choice.content.replace(/data:[^;]+;base64,[A-Za-z0-9+/=\s]+/, '').trim(),
      };
    }

    // 格式 3: content 纯文本（可能是纯 base64 或者模型拒绝了）
    // 尝试当作纯 base64 解码
    if (/^[A-Za-z0-9+/=\s]{1000,}$/.test(choice.content.trim())) {
      return {
        base64: choice.content.trim().replace(/\s/g, ''),
        mimeType: 'image/png',
      };
    }

    throw new Error(`Image generation failed: ${choice.content.slice(0, 200)}`);
  }

  throw new Error('Unexpected image generation response format');
}
