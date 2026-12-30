# Developer Toolbox

Everyday developer utilities in one page, all running locally in the browser, plus an optional AI helper that uses NVIDIA's hosted NIM chat-completions API through a small server proxy.

## Tools

- JSON Formatter
- Base64 Encoder & Decoder
- JWT Decoder
- URL Encoder & Decoder
- Hash Generator
- Diff Checker
- Regex Tester
- Markdown Previewer
- Number Base Converter
- Line Sorter & Deduplicator
- Chmod Calculator
- Timestamp Converter
- UUID Generator
- Color Converter
- Cron Explainer
- AI Helper
- Free Tool Finder

## Run locally

The local tools are plain static files. The AI Helper needs the included Node server.

```sh
NVIDIA_API_KEY=your_key node server.js
```

Then open http://localhost:8080.

- `PORT` sets the listen port (default `8080`).
- `NVIDIA_MODEL` sets the NIM model (default `qwen/qwen2.5-coder-32b-instruct`).
- `NVIDIA_API_URL` overrides the endpoint if needed.

## Hosting

The included `Dockerfile` starts the server on `0.0.0.0` and expects the platform's `PORT` environment variable. Set `NVIDIA_API_KEY` in your hosting environment; it is never sent to the browser.
