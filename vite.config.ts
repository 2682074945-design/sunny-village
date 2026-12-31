import { defineConfig, Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

/** 本地 Edge Neural TTS 代理中间件（连接池复用节省 2.3s 握手延迟 + 内存缓存 + 断线自动重连） */
function edgeTtsPlugin(): Plugin {
  const audioCache = new Map<string, Buffer>();
  type PooledClient = {
    tts: { toStream: Function; close: () => void };
    chain: Promise<unknown>;
  };
  const voicePool = new Map<string, PooledClient>();

  async function synthesizeWithPool(
    voice: string,
    text: string,
    rateStr: string,
    pitchStr: string
  ): Promise<Buffer> {
    const { MsEdgeTTS, OUTPUT_FORMAT } = await import('msedge-tts');

    const runOnce = async (forceNew: boolean): Promise<Buffer> => {
      if (forceNew) {
        const old = voicePool.get(voice);
        if (old) {
          try {
            old.tts.close();
          } catch {
            // ignore
          }
          voicePool.delete(voice);
        }
      }

      let entry = voicePool.get(voice);
      if (!entry) {
        const tts = new MsEdgeTTS();
        await tts.setMetadata(voice, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3);
        entry = { tts, chain: Promise.resolve() };
        voicePool.set(voice, entry);
      }

      const task = entry.chain.then(async () => {
        const { audioStream } = entry!.tts.toStream(text, {
          rate: rateStr,
          pitch: pitchStr,
        });
        const audioChunks: Buffer[] = [];
        for await (const c of audioStream) {
          audioChunks.push(Buffer.isBuffer(c) ? c : Buffer.from(c));
        }
        return Buffer.concat(audioChunks);
      });
      // Keep queue moving even if a single request fails
      entry.chain = task.catch(() => undefined);
      return task;
    };

    try {
      const buf = await runOnce(false);
      if (buf.length > 200) return buf;
      return await runOnce(true);
    } catch {
      return await runOnce(true);
    }
  }

  return {
    name: 'edge-neural-tts-middleware',
    configureServer(server) {
      server.middlewares.use('/api/tts', async (req, res) => {
        if (req.method !== 'POST') {
          res.statusCode = 405;
          res.end('Method Not Allowed');
          return;
        }

        try {
          const chunks: Buffer[] = [];
          for await (const chunk of req) {
            chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
          }
          const body = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
          const text = String(body.text || '').trim().slice(0, 320);
          const voice = String(body.voice || 'en-US-AriaNeural').trim();
          const rateNum = Number(body.rate ?? 1.0);
          const pitchStr = String(body.pitch || '+0Hz');

          if (!text) {
            res.statusCode = 400;
            res.end('Missing text');
            return;
          }

          const pct = Math.max(-45, Math.min(45, Math.round((rateNum - 1) * 100)));
          const rateStr = `${pct >= 0 ? '+' : ''}${pct}%`;
          const cacheKey = `${voice}|${rateStr}|${pitchStr}|${text}`;

          let mp3Buf = audioCache.get(cacheKey);
          if (!mp3Buf) {
            mp3Buf = await synthesizeWithPool(voice, text, rateStr, pitchStr);
            if (mp3Buf.length > 0) {
              if (audioCache.size > 160) {
                const firstKey = audioCache.keys().next().value;
                if (firstKey) audioCache.delete(firstKey);
              }
              audioCache.set(cacheKey, mp3Buf);
            }
          }

          res.statusCode = 200;
          res.setHeader('Content-Type', 'audio/mpeg');
          res.setHeader('Cache-Control', 'public, max-age=3600');
          res.end(mp3Buf);
        } catch (err) {
          console.error('[edge-tts]', err);
          res.statusCode = 502;
          res.end(String(err instanceof Error ? err.message : err));
        }
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), edgeTtsPlugin()],
  base: './',
  server: {
    host: '127.0.0.1',
    port: 5173,
  },
});
