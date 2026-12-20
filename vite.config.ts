import type { IncomingMessage, ServerResponse } from 'node:http';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const MAX_PROXY_BODY_BYTES = 32 * 1024 * 1024; // 32 MB to support multimodal image / scanned PDF batches

function readRequestBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let total = 0;
    req.on('data', (chunk: Buffer) => {
      total += chunk.length;
      if (total > MAX_PROXY_BODY_BYTES) {
        req.destroy();
        reject(new Error('请求体过大（超过 32MB 限制）'));
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

function sendJsonError(res: ServerResponse, status: number, message: string) {
  if (res.headersSent) return;
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify({ error: { message } }));
}

function sanitizeProxyHeaders(rawHeaders: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  if (!rawHeaders || typeof rawHeaders !== 'object') return out;
  const blocked = new Set(['host', 'content-length', 'connection', 'origin', 'referer']);
  for (const [k, v] of Object.entries(rawHeaders as Record<string, unknown>)) {
    if (typeof v !== 'string') continue;
    if (blocked.has(k.toLowerCase())) continue;
    out[k] = v;
  }
  return out;
}

async function handleLlmProxy(req: IncomingMessage, res: ServerResponse) {
  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }

  if (req.method !== 'POST') {
    sendJsonError(res, 405, 'Method Not Allowed');
    return;
  }

  let parsed: {
    targetUrl?: string;
    method?: string;
    headers?: Record<string, string>;
    body?: unknown;
  };

  try {
    const raw = await readRequestBody(req);
    parsed = JSON.parse(raw);
  } catch (err: any) {
    sendJsonError(res, 400, err?.message || '无效的代理请求载荷');
    return;
  }

  const targetUrlStr = typeof parsed?.targetUrl === 'string' ? parsed.targetUrl.trim() : '';
  let parsedUrl: URL;
  try {
    parsedUrl = new URL(targetUrlStr);
  } catch {
    sendJsonError(res, 400, '无效的 API 目标地址');
    return;
  }

  if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
    sendJsonError(res, 400, '仅允许 http/https 协议的目标地址');
    return;
  }

  const upstreamMethod = parsed.method === 'GET' ? 'GET' : 'POST';
  const headers = sanitizeProxyHeaders(parsed.headers);
  if (upstreamMethod === 'POST' && !headers['Content-Type'] && !headers['content-type']) {
    headers['Content-Type'] = 'application/json';
  }

  const controller = new AbortController();
  const onClientClose = () => {
    if (!res.writableEnded) {
      controller.abort();
    }
  };
  res.on('close', onClientClose);

  try {
    const upstreamRes = await fetch(parsedUrl.toString(), {
      method: upstreamMethod,
      headers,
      body: upstreamMethod === 'POST' && parsed.body !== undefined ? JSON.stringify(parsed.body) : undefined,
      signal: controller.signal,
    });

    res.statusCode = upstreamRes.status;
    const contentType = upstreamRes.headers.get('content-type');
    if (contentType) {
      res.setHeader('Content-Type', contentType);
    }
    const cacheControl = upstreamRes.headers.get('cache-control');
    if (cacheControl) {
      res.setHeader('Cache-Control', cacheControl);
    } else if (contentType?.includes('text/event-stream')) {
      res.setHeader('Cache-Control', 'no-cache, no-transform');
    }
    res.setHeader('X-Accel-Buffering', 'no');

    if (!upstreamRes.body) {
      res.end();
      return;
    }

    const reader = upstreamRes.body.getReader();
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value && value.byteLength > 0) {
        if (!res.write(Buffer.from(value))) {
          await new Promise<void>((resolve) => res.once('drain', resolve));
        }
      }
    }
    res.end();
  } catch (err: any) {
    if (controller.signal.aborted) {
      if (!res.writableEnded) res.end();
      return;
    }
    sendJsonError(res, 502, err?.message || '本地代理请求上游服务失败');
  } finally {
    res.off('close', onClientClose);
  }
}

function llmProxyPlugin(): Plugin {
  const middleware = (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    const pathname = req.url?.split('?')[0];
    if (pathname === '/api/llm-proxy') {
      void handleLlmProxy(req, res);
      return;
    }
    next();
  };

  return {
    name: 'studyforge-llm-proxy',
    configureServer(server) {
      server.middlewares.use(middleware);
    },
    configurePreviewServer(server) {
      server.middlewares.use(middleware);
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss(), llmProxyPlugin()],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return;
          if (id.includes('react-dom') || id.includes(`${'/'}react${'/'}`) || id.includes('\\react\\')) {
            return 'vendor-react';
          }
          if (id.includes('katex') || id.includes('marked')) {
            return 'vendor-math-md';
          }
          if (id.includes('lucide-react')) {
            return 'vendor-icons';
          }
          if (id.includes('pdfjs-dist')) {
            return 'vendor-pdfjs';
          }
          if (id.includes('jszip') || id.includes('mammoth')) {
            return 'vendor-office';
          }
        },
      },
    },
  },
});
