#!/usr/bin/env node
/**
 * Metis Universal OpenAI / Ollama / vLLM Remote MCP Tool Bridge
 *
 * Connects any OpenAI-compatible Chat Completions endpoint (`https://api.openai.com/v1`,
 * Ollama `http://127.0.0.1:11434/v1`, vLLM, DeepSeek, Groq) directly to Metis Brain's
 * Streamable HTTP MCP Server (`https://metis.axilog.ai/mcp` or `http://127.0.0.1:8787/mcp`)
 * WITHOUT requiring any external agent framework:
 *   • Supports `--list-tools`, `--agent <id>` / `--scoped` squad filtering, and `--tools <t1,t2>`
 *   • Validates MCP tool schemas & arguments before dispatch
 *   • Bounds tool outputs (`MAX_TOOL_RESULT_CHARS = 12000`) preferring `structuredContent`
 *   • Enforces `--max-tool-calls` budget with a final no-tools synthesis turn
 */

import path from 'node:path';
import { fileURLToPath } from 'node:url';

const OPENAI_FN_NAME_RX = /^[A-Za-z0-9_-]{1,64}$/;
export const MAX_TOOL_RESULT_CHARS = 12_000;

export function limitToolText(text, maxChars = MAX_TOOL_RESULT_CHARS) {
  const s = String(text ?? '');
  if (s.length <= maxChars) return s;
  return `${s.slice(0, maxChars)}\n[truncated ${s.length - maxChars} characters]`;
}

export function mcpToolToOpenAiFunction(tool) {
  const name = String(tool?.name || '');
  if (!OPENAI_FN_NAME_RX.test(name)) {
    throw new Error(`MCP tool "${name}" is not a valid OpenAI function name.`);
  }
  const schema = tool?.inputSchema && typeof tool.inputSchema === 'object' ? { ...tool.inputSchema } : { type: 'object', properties: {} };
  if ((schema.type || 'object') !== 'object') {
    throw new Error(`MCP tool "${name}" must have an object inputSchema.`);
  }
  schema.type = 'object';
  return {
    type: 'function',
    function: {
      name,
      description: String(tool?.description || ''),
      parameters: schema,
    },
  };
}

export function validateMcpToolArguments(name, args, schema) {
  if (!schema || typeof schema !== 'object') return null;
  if (!args || typeof args !== 'object' || Array.isArray(args)) {
    return `tool "${name}" arguments must be a JSON object`;
  }
  const props = schema.properties && typeof schema.properties === 'object' ? schema.properties : {};
  const req = Array.isArray(schema.required) ? schema.required : [];
  const missing = req.filter((k) => !(k in args));
  if (missing.length) return `tool "${name}" is missing required argument(s): ${missing.join(', ')}`;

  if (schema.additionalProperties === false) {
    const unknown = Object.keys(args).filter((k) => !(k in props));
    if (unknown.length) return `tool "${name}" does not accept argument(s): ${unknown.join(', ')}`;
  }

  for (const [k, val] of Object.entries(args)) {
    const ps = props[k];
    if (!ps || typeof ps !== 'object' || !ps.type) continue;
    const types = Array.isArray(ps.type) ? ps.type : [ps.type];
    const ok = types.some((t) => {
      if (t === 'string') return typeof val === 'string';
      if (t === 'number') return typeof val === 'number' && Number.isFinite(val);
      if (t === 'integer') return typeof val === 'number' && Number.isInteger(val);
      if (t === 'boolean') return typeof val === 'boolean';
      if (t === 'array') return Array.isArray(val);
      if (t === 'object') return Boolean(val) && typeof val === 'object' && !Array.isArray(val);
      if (t === 'null') return val === null;
      return true;
    });
    if (!ok) return `tool "${name}" argument "${k}" must be of type ${types.join('|')}`;
  }
  return null;
}

export function extractBoundedMcpResult(result, maxChars = MAX_TOOL_RESULT_CHARS) {
  if (result?.structuredContent !== undefined && result?.structuredContent !== null) {
    return limitToolText(JSON.stringify(result.structuredContent), maxChars);
  }
  const parts = [];
  for (const block of result?.content || []) {
    if (block?.type === 'text' && typeof block.text === 'string') parts.push(block.text);
    else parts.push(`[${block?.type || 'binary'} content omitted]`);
  }
  return limitToolText(parts.join('\n\n') || '(no text result)', maxChars);
}

export async function callMcpHttp(mcpUrl, apiKey, method, params = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (apiKey) headers.Authorization = `Bearer ${apiKey}`;
  const resp = await fetch(mcpUrl, {
    method: 'POST',
    headers,
    body: JSON.stringify({ jsonrpc: '2.0', id: Date.now(), method, params }),
  });
  if (!resp.ok) {
    throw new Error(`MCP HTTP ${resp.status}: ${await resp.text()}`);
  }
  const rpc = await resp.json();
  if (rpc.error) throw new Error(`MCP RPC Error (${rpc.error.code}): ${rpc.error.message}`);
  return rpc.result;
}

export async function discoverRemoteMcpTools({ mcpUrl, apiKey = '', agentFilter = '', squadScoped = false, allowedToolNames = null } = {}) {
  const u = new URL(mcpUrl);
  if (agentFilter) u.searchParams.set('agent', agentFilter);
  if (squadScoped) u.searchParams.set('scoped', 'squad');
  const finalUrl = u.toString();

  await callMcpHttp(finalUrl, apiKey, 'initialize', {
    protocolVersion: '2025-03-26',
    capabilities: {},
    clientInfo: { name: 'metis-openai-mcp-bridge', version: '1.1.0' },
  });

  const allTools = [];
  const seenCursors = new Set();
  let cursor;
  for (let page = 0; page < 50; page++) {
    const res = await callMcpHttp(finalUrl, apiKey, 'tools/list', cursor ? { cursor } : {});
    allTools.push(...(res?.tools || []));
    cursor = res?.nextCursor;
    if (!cursor) break;
    if (seenCursors.has(cursor)) throw new Error('MCP server repeated pagination cursor; aborting.');
    seenCursors.add(cursor);
  }

  const subset = allowedToolNames?.length
    ? allTools.filter((t) => allowedToolNames.includes(t.name))
    : allTools;

  return {
    mcpUrl: finalUrl,
    mcpTools: subset,
    openAiTools: subset.map(mcpToolToOpenAiFunction),
  };
}

export async function runOpenAiMcpBridge({
  prompt,
  mcpUrl = process.env.METIS_MCP_URL || 'http://127.0.0.1:8787/mcp',
  metisApiKey = process.env.METIS_API_KEY || '',
  llmBaseUrl = process.env.OPENAI_BASE_URL || 'http://127.0.0.1:11434/v1',
  llmApiKey = process.env.OPENAI_API_KEY || 'ollama',
  model = process.env.OPENAI_MODEL || 'qwen2.5:7b',
  agentFilter = '',
  squadScoped = false,
  allowedToolNames = null,
  maxToolCalls = 6,
  chatCompletionsFetch = null,
} = {}) {
  const { mcpUrl: resolvedMcpUrl, mcpTools, openAiTools } = await discoverRemoteMcpTools({
    mcpUrl,
    apiKey: metisApiKey,
    agentFilter,
    squadScoped,
    allowedToolNames,
  });

  const toolMap = new Map(mcpTools.map((t) => [t.name, t]));
  const messages = [{ role: 'user', content: prompt }];
  const trace = [];
  let callsUsed = 0;

  const invokeLlm = async (includeTools) => {
    const payload = {
      model,
      messages,
      ...(includeTools && openAiTools.length ? { tools: openAiTools, tool_choice: 'auto' } : {}),
    };
    if (chatCompletionsFetch) return chatCompletionsFetch(payload);
    const resp = await fetch(`${llmBaseUrl.replace(/\/$/, '')}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(llmApiKey ? { Authorization: `Bearer ${llmApiKey}` } : {}),
      },
      body: JSON.stringify(payload),
    });
    if (!resp.ok) throw new Error(`LLM HTTP ${resp.status}: ${await resp.text()}`);
    return resp.json();
  };

  while (callsUsed < maxToolCalls) {
    const completion = await invokeLlm(true);
    const msg = completion?.choices?.[0]?.message;
    if (!msg) throw new Error('Empty Chat Completions response.');
    messages.push(msg);

    const toolCalls = msg.tool_calls || [];
    if (!toolCalls.length) {
      return { answer: msg.content || '', calls_used: callsUsed, trace, exposed_tools: openAiTools.length };
    }

    for (const tc of toolCalls) {
      const fnName = tc?.function?.name || '';
      const callId = tc?.id || `call_${callsUsed + 1}`;
      if (callsUsed >= maxToolCalls) {
        messages.push({ role: 'tool', tool_call_id: callId, content: 'Tool call skipped: max-tool-calls budget exhausted.' });
        continue;
      }
      callsUsed++;
      const mcpDef = toolMap.get(fnName);
      if (!mcpDef) {
        messages.push({ role: 'tool', tool_call_id: callId, content: `Error: unknown MCP tool "${fnName}".` });
        continue;
      }
      let parsedArgs = {};
      try {
        parsedArgs = tc?.function?.arguments ? JSON.parse(tc.function.arguments) : {};
      } catch {
        messages.push({ role: 'tool', tool_call_id: callId, content: `Error: malformed JSON arguments for "${fnName}".` });
        continue;
      }
      const schemaErr = validateMcpToolArguments(fnName, parsedArgs, mcpDef.inputSchema);
      if (schemaErr) {
        messages.push({ role: 'tool', tool_call_id: callId, content: `Error: ${schemaErr}` });
        continue;
      }
      try {
        const res = await callMcpHttp(resolvedMcpUrl, metisApiKey, 'tools/call', { name: fnName, arguments: parsedArgs });
        const bounded = extractBoundedMcpResult(res);
        trace.push({ tool: fnName, args: parsedArgs, ok: !res?.isError });
        messages.push({ role: 'tool', tool_call_id: callId, content: bounded });
      } catch (e) {
        trace.push({ tool: fnName, args: parsedArgs, ok: false, error: e.message });
        messages.push({ role: 'tool', tool_call_id: callId, content: `MCP execution error: ${e.message}` });
      }
    }
  }

  // Final synthesis turn with tools disabled when budget is exhausted
  const finalCompletion = await invokeLlm(false);
  const finalMsg = finalCompletion?.choices?.[0]?.message;
  return {
    answer: finalMsg?.content || '',
    calls_used: callsUsed,
    budget_exhausted: true,
    trace,
    exposed_tools: openAiTools.length,
  };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
if (isMain) {
  const argv = process.argv.slice(2);
  const getFlag = (name, def = '') => {
    const i = argv.indexOf(name);
    return i !== -1 && argv[i + 1] ? argv[i + 1] : def;
  };
  const mcpUrl = getFlag('--server-url', process.env.METIS_MCP_URL || 'https://metis.axilog.ai/mcp');
  const apiKey = getFlag('--metis-key', process.env.METIS_API_KEY || '');
  const agentFilter = getFlag('--agent', '');
  const squadScoped = argv.includes('--scoped');

  if (argv.includes('--list-tools')) {
    discoverRemoteMcpTools({ mcpUrl, apiKey, agentFilter, squadScoped })
      .then((d) => {
        console.log(`Discovered ${d.mcpTools.length} MCP tools from ${d.mcpUrl}:`);
        for (const t of d.mcpTools) console.log(`  • ${t.name.padEnd(28)} ${t.description}`);
      })
      .catch((e) => {
        console.error('Bridge discovery failed:', e.message);
        process.exit(1);
      });
  } else {
    const prompt = argv.filter((a) => !a.startsWith('--'))[0] || 'Liste mes agents Metis disponibles.';
    runOpenAiMcpBridge({
      prompt,
      mcpUrl,
      metisApiKey: apiKey,
      agentFilter,
      squadScoped,
      maxToolCalls: Number(getFlag('--max-tool-calls', '6')),
    })
      .then((res) => console.log(res.answer))
      .catch((e) => {
        console.error('Bridge run failed:', e.message);
        process.exit(1);
      });
  }
}
