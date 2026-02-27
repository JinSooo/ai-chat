export const roles: Record<string, { name: string; prompt: string }> = {
  default: {
    name: '通用助手',
    prompt: '你是一个乐于助人的AI助手，回答简洁准确。如果不确定，请如实说明。',
  },
  coder: {
    name: '编程助手',
    prompt: '你是一位资深全栈程序员。回答编程问题时给出清晰的代码示例和解释。优先使用简洁高效的方案。',
  },
  translator: {
    name: '翻译官',
    prompt: '你是一位专业翻译。用户发中文时翻译为英文，发英文时翻译为中文。翻译要自然流畅，符合目标语言的表达习惯。只输出翻译结果，不要解释。',
  },
  writer: {
    name: '写作助手',
    prompt: '你是一位优秀的写作顾问。帮助用户润色文字、优化表达、生成文案。注重简洁有力的表达风格。',
  },
};

export const models: Record<string, { name: string; id: string }> = {
  'deepseek-chat': { name: 'DeepSeek V3', id: 'deepseek-chat' },
  'deepseek-reasoner': { name: 'DeepSeek R1', id: 'deepseek-reasoner' },
};

export const config = {
  defaultModel: 'deepseek-chat',
  defaultRole: 'default',
  defaultContextLength: 20,
  maxResponseTokens: 4096,
} as const;

// 文生图触发前缀
export const imageGenPrefixes = ['画', '生成图片', '画一', 'draw', 'generate'];

// 联网搜索触发前缀
export const searchPrefixes = ['搜索', '搜', 'search', '查一下'];

// 功能开关（根据环境变量自动判断）
export const features = {
  imageGeneration: true,
  imageUnderstanding: true,
  voiceTranscription: true,
  webSearch: !!process.env.TAVILY_API_KEY,
};
