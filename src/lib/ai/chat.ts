interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

interface ChatCompletionResponse {
  choices: Array<{
    message: {
      content: string;
    };
  }>;
  usage?: {
    total_tokens: number;
  };
}

export async function chat(
  messages: ChatMessage[],
  model?: string
): Promise<{ content: string; tokensUsed: number | null }> {
  const baseUrl = process.env.LLM_BASE_URL!;
  const apiKey = process.env.LLM_API_KEY!;
  const useModel = model || process.env.LLM_MODEL || 'deepseek-chat';

  const response = await fetch(`${baseUrl}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: useModel,
      messages,
      temperature: 0.7,
    }),
    signal: AbortSignal.timeout(55000),
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`LLM API error: ${response.status} ${text}`);
  }

  const data: ChatCompletionResponse = await response.json();
  return {
    content: data.choices[0].message.content,
    tokensUsed: data.usage?.total_tokens ?? null,
  };
}
