declare module 'ollama' {
  export interface OllamaWebSearchResultItem {
    title: string;
    url: string;
    content: string;
  }

  export interface OllamaWebSearchResponse {
    results: OllamaWebSearchResultItem[];
  }

  export interface OllamaWebFetchResponse {
    title: string;
    content: string;
    links: string[];
  }

  export interface OllamaToolFunction {
    name: string;
    description?: string;
    parameters?: Record<string, any>;
  }

  export interface OllamaTool {
    type: 'function';
    function: OllamaToolFunction;
  }

  export interface OllamaToolCall {
    function: {
      name: string;
      arguments: Record<string, any>;
    };
  }

  export interface OllamaChatMessage {
    role: 'system' | 'user' | 'assistant' | 'tool';
    content: string;
    thinking?: string;
    tool_name?: string;
    tool_calls?: OllamaToolCall[];
  }

  export interface OllamaChatRequest {
    model: string;
    messages: OllamaChatMessage[];
    tools?: OllamaTool[];
    think?: boolean;
    stream?: false;
  }

  export interface OllamaChatResponse {
    model: string;
    message: OllamaChatMessage;
    done: boolean;
  }

  export interface OllamaConfig {
    host?: string;
    headers?: Record<string, string>;
    fetch?: typeof fetch;
  }

  export class Ollama {
    constructor(config?: OllamaConfig);
    webSearch(
      request: string | { query: string; maxResults?: number; max_results?: number },
    ): Promise<OllamaWebSearchResponse>;
    webFetch(request: string | { url: string }): Promise<OllamaWebFetchResponse>;
    chat(request: OllamaChatRequest): Promise<OllamaChatResponse>;
  }

  const defaultOllama: Ollama;
  export default defaultOllama;
}
