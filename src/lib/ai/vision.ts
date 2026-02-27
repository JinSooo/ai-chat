// 图片理解：通过中转站调用 Gemini Vision（OpenAI 兼容多模态格式）

export async function analyzeImage(
  base64: string,
  mimeType: string,
  userPrompt?: string
): Promise<string> {
  const baseUrl = process.env.LLM_BASE_URL!;
  const apiKey = process.env.LLM_API_KEY!;
  const model = process.env.VISION_MODEL || 'gemini-2.0-flash';

  const prompt = userPrompt || '请详细描述这张图片的内容。';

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
          content: [
            { type: 'text', text: prompt },
            {
              type: 'image_url',
              image_url: {
                url: `data:${mimeType};base64,${base64}`,
              },
            },
          ],
        },
      ],
    }),
    signal: AbortSignal.timeout(30000),
  });

  if (!resp.ok) {
    const text = await resp.text();
    throw new Error(`Vision API error: ${resp.status} ${text}`);
  }

  const data = await resp.json();
  const content = data.choices?.[0]?.message?.content;
  return content || '无法识别图片内容。';
}
