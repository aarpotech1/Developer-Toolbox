import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('.', import.meta.url)));

// The Roger 2.0 Library, when it sits beside this toolbox (the project reaches it
// as ../Roger): the NVIDIA skills shelf the NVIDIA Skill Finder reads first.
const ROGER_LIBRARY = resolve(ROOT, '..', 'Roger', 'Roger 2.0', 'Roger', 'layers', '4-library');
const PORT = Number(process.env.PORT) || 8080;
const HOST = '0.0.0.0';

const NVIDIA_ENDPOINT = process.env.NVIDIA_API_URL || 'https://integrate.api.nvidia.com/v1/chat/completions';
const NVIDIA_MODEL = process.env.NVIDIA_MODEL || 'qwen/qwen2.5-coder-32b-instruct';
const MAX_BODY_BYTES = 32 * 1024;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8'
};

const AI_TASK_PROMPTS = {
  explain: 'Explain what the following code does in plain English. Keep it short and clear, and mention anything important or surprising.',
  fix: 'Explain what is wrong with the following error or broken code, and how to fix it. Be concise and practical.',
  test: 'Write a small, useful test for the following code. Use the most appropriate common test framework, keep it in one block, and briefly say how to run it.'
};

function sendJson(response, status, payload) {
  const body = JSON.stringify(payload);
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store'
  });
  response.end(body);
}

function readJsonBody(request) {
  return new Promise((resolveBody, reject) => {
    let size = 0;
    const chunks = [];

    request.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(new Error('body-too-large'));
        request.destroy();
        return;
      }
      chunks.push(chunk);
    });

    request.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8').trim();
      if (!raw) {
        resolveBody({});
        return;
      }
      try {
        resolveBody(JSON.parse(raw));
      } catch (error) {
        reject(new Error('invalid-json'));
      }
    });

    request.on('error', reject);
  });
}

function extractAssistantText(data) {
  const content = data && data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
  if (typeof content === 'string') return content.trim();
  if (Array.isArray(content)) {
    return content
      .map((part) => (typeof part === 'string' ? part : (part && part.text) || ''))
      .join('')
      .trim();
  }
  return '';
}

// GET /api/skills-library — the NVIDIA Agent Skills shelf standing in the Roger 2.0
// Library: the shelf file and a check that each linked skill folder is really
// there. Answers 404 with a reason when the Library is not beside this server,
// so the page can say plainly that the shelf is not reachable (UNPROVEN).
async function handleSkillsLibrary(request, response) {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    sendJson(response, 405, { error: 'Use GET for /api/skills-library.' });
    return;
  }
  const shelfPath = join(ROGER_LIBRARY, 'shelves', 'nvidia-agent-skills.json');
  let shelf;
  try {
    shelf = JSON.parse(await readFile(shelfPath, 'utf8'));
  } catch (error) {
    sendJson(response, 404, {
      error: 'The Roger Library shelf was not found beside this server.',
      shelf: 'nvidia-agent-skills'
    });
    return;
  }

  const skills = [];
  const missing = [];
  for (const doc of Array.isArray(shelf.documents) ? shelf.documents : []) {
    if (!doc || typeof doc.link !== 'string') continue;
    const match = /^skills\/([^/]+)\/SKILL\.md$/.exec(doc.link);
    if (!match) continue;
    const slug = match[1];
    try {
      await stat(join(ROGER_LIBRARY, 'skills', slug, 'SKILL.md'));
      skills.push(slug);
    } catch (error) {
      missing.push(slug);
    }
  }

  sendJson(response, 200, {
    shelf: shelf.title || 'NVIDIA Agent Skills',
    note: shelf.note || '',
    skills: skills,
    missing: missing
  });
}

// GET /api/skills-description?slug=<name> — the one-line description from the
// skill's SKILL.md front matter, read from the Roger Library copy.
async function handleSkillDescription(request, response, slug) {
  if (!/^[a-z0-9][a-z0-9_-]*$/i.test(slug)) {
    sendJson(response, 400, { error: 'Bad skill name.' });
    return;
  }
  let text;
  try {
    text = await readFile(join(ROGER_LIBRARY, 'skills', slug, 'SKILL.md'), 'utf8');
  } catch (error) {
    sendJson(response, 404, { error: 'That skill is not in the Roger Library.' });
    return;
  }
  const head = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text);
  let description = '';
  if (head) {
    const lines = head[1].split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      const match = /^description:\s*(.*)$/.exec(lines[i]);
      if (!match) continue;
      let value = match[1].trim();
      if (value === '>' || value === '>-' || value === '|' || value === '|-') {
        const parts = [];
        while (i + 1 < lines.length && /^\s+\S/.test(lines[i + 1])) parts.push(lines[++i].trim());
        value = parts.join(' ');
      }
      description = value.replace(/^"(.*)"$/, '$1').replace(/^'(.*)'$/, '$1');
      break;
    }
  }
  sendJson(response, 200, { slug: slug, description: description.replace(/\s+/g, ' ').trim() });
}

async function handleAiRequest(request, response) {
  const apiKey = (process.env.NVIDIA_API_KEY || '').trim();
  if (!apiKey) {
    sendJson(response, 503, {
      error: 'NVIDIA_API_KEY is not set on the server. Add your NVIDIA API key and publish again.'
    });
    return;
  }

  let body;
  try {
    body = await readJsonBody(request);
  } catch (error) {
    sendJson(response, 400, {
      error: error.message === 'body-too-large'
        ? 'That request is too large. Try a shorter excerpt.'
        : 'The request body wasn’t valid JSON.'
    });
    return;
  }

  const task = typeof body.task === 'string' ? body.task : 'explain';
  const input = typeof body.input === 'string' ? body.input.trim() : '';

  if (!input) {
    sendJson(response, 400, { error: 'Paste some code or error text first.' });
    return;
  }
  if (input.length > 12000) {
    sendJson(response, 400, { error: 'That input is too long. Try excerpting the most relevant part.' });
    return;
  }

  const instruction = AI_TASK_PROMPTS[task] || AI_TASK_PROMPTS.explain;
  const model = (process.env.NVIDIA_MODEL || NVIDIA_MODEL).trim();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 45000);

  try {
    const upstream = await fetch(NVIDIA_ENDPOINT, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        'Accept': 'application/json'
      },
      body: JSON.stringify({
        model,
        messages: [
          { role: 'system', content: 'You are a concise, practical developer assistant. Reply in plain text or compact Markdown.' },
          { role: 'user', content: `${instruction}\n\n${input}` }
        ],
        temperature: 0.2,
        top_p: 0.7,
        max_tokens: 700,
        stream: false
      }),
      signal: controller.signal
    });

    const text = await upstream.text();
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch (error) { data = null; }

    if (!upstream.ok) {
      const detail = data && data.error && (data.error.message || data.error.detail || data.error.status);
      let message = typeof detail === 'string' && detail ? detail : `NVIDIA returned HTTP ${upstream.status}.`;
      if (upstream.status === 401 || upstream.status === 403) {
        message = 'NVIDIA rejected the API key. Check NVIDIA_API_KEY and publish again.';
      } else if (upstream.status === 429) {
        message = 'NVIDIA rate-limited the request. Wait a moment and try again.';
      }
      sendJson(response, 502, { error: message });
      return;
    }

    const answer = extractAssistantText(data);
    if (!answer) {
      sendJson(response, 502, { error: 'NVIDIA returned an empty response. Try again.' });
      return;
    }

    sendJson(response, 200, { answer, model });
  } catch (error) {
    if (error && error.name === 'AbortError') {
      sendJson(response, 504, { error: 'NVIDIA took too long to answer. Try again.' });
    } else {
      sendJson(response, 502, { error: 'Could not reach NVIDIA. Check the server’s network access and try again.' });
    }
  } finally {
    clearTimeout(timeout);
  }
}

async function serveStatic(request, response, pathname) {
  let decoded;
  try {
    decoded = decodeURIComponent(pathname);
  } catch (error) {
    response.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
    response.end('Bad request');
    return;
  }

  if (decoded === '/' || decoded === '') decoded = '/index.html';

  const filePath = normalize(join(ROOT, decoded));
  const rootWithSep = ROOT.endsWith(sep) ? ROOT : ROOT + sep;
  if (filePath !== ROOT && !filePath.startsWith(rootWithSep)) {
    response.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    response.end('Forbidden');
    return;
  }

  try {
    const data = await readFile(filePath);
    const type = MIME_TYPES[extname(filePath).toLowerCase()] || 'application/octet-stream';
    response.writeHead(200, {
      'Content-Type': type,
      'Content-Length': data.length,
      'Cache-Control': extname(filePath) === '.html' ? 'no-cache' : 'public, max-age=300'
    });
    response.end(data);
  } catch (error) {
    if (error && error.code === 'ENOENT') {
      response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      response.end('Not found');
    } else {
      response.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
      response.end('Server error');
    }
  }
}

const server = http.createServer(async (request, response) => {
  const url = new URL(request.url || '/', 'http://localhost');
  const pathname = url.pathname;

  if (pathname === '/api/ai') {
    if (request.method !== 'POST') {
      sendJson(response, 405, { error: 'Use POST for /api/ai.' });
      return;
    }
    await handleAiRequest(request, response);
    return;
  }

  if (pathname === '/api/skills-library') {
    await handleSkillsLibrary(request, response);
    return;
  }

  if (pathname === '/api/skills-description') {
    await handleSkillDescription(request, response, url.searchParams.get('slug') || '');
    return;
  }

  if (request.method !== 'GET' && request.method !== 'HEAD') {
    response.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
    response.end('Method not allowed');
    return;
  }

  await serveStatic(request, response, pathname);
});

server.on('clientError', (error, socket) => {
  if (socket.writable) socket.end('HTTP/1.1 400 Bad Request\r\n\r\n');
});

server.listen(PORT, HOST, () => {
  console.log(`Developer Toolbox listening on http://${HOST}:${PORT}`);
});
