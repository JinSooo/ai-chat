// 联网搜索：通过 Tavily API

interface TavilyResult {
  title: string;
  url: string;
  content: string;
}

export async function webSearch(query: string): Promise<TavilyResult[]> {
  const apiKey = process.env.TAVILY_API_KEY;
  if (!apiKey) {
    throw new Error('TAVILY_API_KEY not configured');
  }

  const resp = await fetch('https://api.tavily.com/search', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      api_key: apiKey,
      query,
      max_results: 5,
      include_answer: false,
    }),
    signal: AbortSignal.timeout(15000),
  });

  if (!resp.ok) {
    throw new Error(`Tavily search error: ${resp.status}`);
  }

  const data = await resp.json();
  return (data.results || []).map((r: any) => ({
    title: r.title,
    url: r.url,
    content: r.content,
  }));
}

export function formatSearchResults(results: TavilyResult[]): string {
  if (results.length === 0) return '未找到相关结果。';
  return results
    .map((r, i) => `${i + 1}. ${r.title}\n${r.content}\n${r.url}`)
    .join('\n\n');
}
