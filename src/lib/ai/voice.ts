// 语音转文字：优先使用企微 Recognition，fallback 到 Gemini 多模态

export async function transcribeVoice(audioBuffer: Buffer): Promise<string> {
  const baseUrl = process.env.LLM_BASE_URL!;
  const apiKey = process.env.LLM_API_KEY!;
  const model = process.env.VISION_MODEL || 'gemini-2.0-flash';

  const base64Audio = audioBuffer.toString('base64');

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
            {
              type: 'text',
              text: '请将这段语音转录为文字，只输出转录结果，不要添加任何解释。',
            },
            {
              type: 'input_audio',
              input_audio: {
                data: base64Audio,
                format: 'amr',
              },
            },
          ],
        },
      ],
    }),
    signal: AbortSignal.timeout(20000),
  });

  if (!resp.ok) {
    const text = await resp.text();
    throw new Error(`Voice transcription error: ${resp.status} ${text}`);
  }

  const data = await resp.json();
  return data.choices?.[0]?.message?.content || '';
}
