/**
 * Ollama Web Search & Web Fetch Tools Integration
 *
 * Implements:
 * - `webSearch(query, maxResults)` via `import { Ollama } from 'ollama'` (with REST fallback to `https://ollama.com/api/web_search`)
 * - `webFetch(url)` via `import { Ollama } from 'ollama'` (with REST fallback to `https://ollama.com/api/web_fetch`)
 * - Automatic tool registration (`OLLAMA_WEB_TOOLS` & `AVAILABLE_OLLAMA_TOOLS`) for Ollama tool-calling agents
 */

import {
  Ollama,
  type OllamaChatMessage,
  type OllamaTool,
  type OllamaWebFetchResponse,
  type OllamaWebSearchResponse,
} from 'ollama';

export const OLLAMA_API_KEY: string =
  (typeof process !== 'undefined' && process.env?.OLLAMA_API_KEY) ||
  (import.meta as any).env?.VITE_OLLAMA_API_KEY ||
  '6138fe4e78c04b27ad3dfd0dd317754f.irz9p6h-CI84FSYZ8S027vkU';

let ollamaClientInstance: Ollama | null = null;

export function getOllamaClient(): Ollama {
  if (!ollamaClientInstance) {
    ollamaClientInstance = new Ollama({
      headers: {
        Authorization: `Bearer ${OLLAMA_API_KEY}`,
      },
    });
  }
  return ollamaClientInstance;
}

/**
 * Performs a web search using Ollama's Web Search API (`client.webSearch`).
 *
 * @param query The search query string.
 * @param maxResults Maximum results to return (default 5, max 10).
 */
export async function webSearch(
  query: string,
  maxResults = 5,
): Promise<OllamaWebSearchResponse> {
  const cleanQuery = String(query || '').trim();
  if (!cleanQuery) {
    return { results: [] };
  }

  const clampedMax = Math.min(10, Math.max(1, Number(maxResults) || 5));

  try {
    const client = getOllamaClient();
    if (typeof client.webSearch === 'function') {
      const response = await client.webSearch(cleanQuery);
      if (response && Array.isArray(response.results)) {
        return {
          results: response.results.slice(0, clampedMax),
        };
      }
    }
  } catch {
    // Fall through to direct Ollama Web Search REST endpoint
  }

  const res = await fetch('https://ollama.com/api/web_search', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${OLLAMA_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      query: cleanQuery,
      max_results: clampedMax,
    }),
  });

  if (!res.ok) {
    throw new Error(`Ollama webSearch failed with status ${res.status}`);
  }

  const data = (await res.json()) as OllamaWebSearchResponse;
  return {
    results: Array.isArray(data?.results) ? data.results : [],
  };
}

/**
 * Fetches a single web page by URL and returns its title, main content, and links
 * using Ollama's Web Fetch API (`client.webFetch`).
 *
 * @param url The URL to fetch.
 */
export async function webFetch(url: string): Promise<OllamaWebFetchResponse> {
  const cleanUrl = String(url || '').trim();
  if (!cleanUrl) {
    throw new Error('A valid URL is required for webFetch');
  }

  try {
    const client = getOllamaClient();
    if (typeof client.webFetch === 'function') {
      const fetchResult = await client.webFetch(cleanUrl);
      if (fetchResult && typeof fetchResult.content === 'string') {
        return fetchResult;
      }
    }
  } catch {
    // Fall through to direct Ollama Web Fetch REST endpoint
  }

  const res = await fetch('https://ollama.com/api/web_fetch', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${OLLAMA_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      url: cleanUrl,
    }),
  });

  if (!res.ok) {
    throw new Error(`Ollama webFetch failed with status ${res.status}`);
  }

  const data = (await res.json()) as OllamaWebFetchResponse;
  return {
    title: String(data?.title || ''),
    content: String(data?.content || ''),
    links: Array.isArray(data?.links) ? data.links : [],
  };
}

/**
 * Tool definitions registered for automatic invocation by Ollama models.
 */
export const webSearchTool: OllamaTool = {
  type: 'function',
  function: {
    name: 'webSearch',
    description:
      'Search the web for up-to-date information and return relevant page titles, URLs, and snippets.',
    parameters: {
      type: 'object',
      required: ['query'],
      properties: {
        query: {
          type: 'string',
          description: 'The search query string to look up on the web.',
        },
        max_results: {
          type: 'integer',
          description: 'Maximum number of results to return (default 5, max 10).',
        },
      },
    },
  },
};

export const webFetchTool: OllamaTool = {
  type: 'function',
  function: {
    name: 'webFetch',
    description:
      'Fetch the full text content, title, and links of a specific webpage URL so it can be read or summarized.',
    parameters: {
      type: 'object',
      required: ['url'],
      properties: {
        url: {
          type: 'string',
          description: 'The URL of the webpage to fetch and read.',
        },
      },
    },
  },
};

export const OLLAMA_WEB_TOOLS: OllamaTool[] = [webSearchTool, webFetchTool];

export const AVAILABLE_OLLAMA_TOOLS: Record<
  string,
  (args: Record<string, any>) => Promise<unknown>
> = {
  webSearch: async (args) =>
    webSearch(String(args.query || ''), Number(args.max_results ?? args.maxResults ?? 5)),
  web_search: async (args) =>
    webSearch(String(args.query || ''), Number(args.max_results ?? args.maxResults ?? 5)),
  webFetch: async (args) => webFetch(String(args.url || '')),
  web_fetch: async (args) => webFetch(String(args.url || '')),
};

/**
 * Runs an Ollama tool-calling agent loop that automatically invokes `webSearch`
 * and `webFetch` when a user asks to search the web or summarize a URL.
 */
export async function runOllamaWebResearchAgent(
  userPrompt: string,
  model = 'qwen3:4b',
): Promise<{
  content: string;
  thinking: string[];
  messages: OllamaChatMessage[];
}> {
  const client = getOllamaClient();
  const messages: OllamaChatMessage[] = [{ role: 'user', content: userPrompt }];
  const thinkingSteps: string[] = [];

  for (let turn = 0; turn < 6; turn += 1) {
    const response = await client.chat({
      model,
      messages,
      tools: OLLAMA_WEB_TOOLS,
      think: true,
    });

    if (response.message?.thinking) {
      thinkingSteps.push(response.message.thinking);
    }

    messages.push(response.message);

    const toolCalls = response.message?.tool_calls;
    if (!toolCalls || toolCalls.length === 0) {
      return {
        content: response.message?.content || '',
        thinking: thinkingSteps,
        messages,
      };
    }

    for (const toolCall of toolCalls) {
      const fnName = toolCall.function?.name;
      const fn = AVAILABLE_OLLAMA_TOOLS[fnName];
      if (fn) {
        const result = await fn(toolCall.function.arguments || {});
        const serialized = JSON.stringify(result).slice(0, 8000);
        messages.push({
          role: 'tool',
          content: serialized,
          tool_name: fnName,
        });
      } else {
        messages.push({
          role: 'tool',
          content: `Tool ${fnName} not found`,
          tool_name: fnName,
        });
      }
    }
  }

  const lastAssistant = [...messages].reverse().find((m) => m.role === 'assistant');
  return {
    content: lastAssistant?.content || '',
    thinking: thinkingSteps,
    messages,
  };
}
