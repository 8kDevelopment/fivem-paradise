// Runs the language model in its own process, so the window never freezes and memory is freed when it exits.
import { getLlama, LlamaChatSession } from 'node-llama-cpp';
const port = process.parentPort, send = m => port.postMessage(m);
let model = null, path = '', ctxSize = 8192, stop = null, context = null, seq = null, llama = null;
const base = { build: 'never', skipDownload: true, logLevel: 'error' };
async function engine(gpu) { if (llama) return; if (gpu) try { const l = await getLlama({ ...base, gpu: 'vulkan' }); if ((await l.getGpuDeviceNames()).length && !/llvmpipe|swiftshader|basic render/i.test((await l.getGpuDeviceNames()).join())) { llama = l; return; } await l.dispose(); } catch { } llama = await getLlama({ ...base, gpu: false }); }
async function load(m) {
  if (model && path === m.model) return; await engine(m.gpu);
  if (model) { context = seq = null; await model.dispose(); model = null; }
  const o = { modelPath: m.model, onLoadProgress: v => send({ type: 'loading', value: v }) }, size = Math.max(2048, m.context);
  model = await llama.loadModel({ ...o, gpuLayers: llama.gpu ? { min: 0, max: 999, fitContext: { contextSize: size } } : 0 });   // as much on the graphics card as fits, the rest on the processor
  path = m.model; ctxSize = Math.min(size, model.trainContextSize || size); if (model.gpuLayers) send({ type: 'gpu', name: (await llama.getGpuDeviceNames())[0] });
}
port.on('message', async ({ data: m }) => {
  if (m.type === 'stop') { stop?.abort(); return; }
  if (m.type !== 'ask' || stop) return;
  stop = new AbortController(); let session = null;
  try {
    await load(m);
    const used = model.tokenize(m.system + m.prompt + (m.history || []).map(h => h.text).join('')).length;
    if (used > ctxSize - 256) throw new Error('This is too long for the chosen model. Ask about a smaller part, or choose a model with a longer memory.');
    if (!context) { context = await model.createContext({ contextSize: ctxSize, threads: m.threads }); seq = context.getSequence(); }   // kept between questions, so text that was already read is not read again
    session = new LlamaChatSession({ contextSequence: seq, systemPrompt: m.system, autoDisposeSequence: false });
    if (m.history?.length) session.setChatHistory([{ type: 'system', text: m.system }, ...m.history.map(h => h.role === 'user' ? { type: 'user', text: h.text } : { type: 'model', response: [h.text] })]);
    send({ type: 'start', tokens: used });
    await session.prompt(m.prompt, { budgets: { thoughtTokens: /gpt-oss/i.test(m.model) ? 512 : 0 }, signal: stop.signal, stopOnAbortSignal: true, temperature: 0.2, topP: 0.9, repeatPenalty: { penalty: 1.05, lastTokens: 128 }, maxTokens: Math.min(m.maxTokens, ctxSize - used - 32), onTextChunk: t => send({ type: 'text', text: t }) });
    send({ type: 'done', stopped: stop.signal.aborted });
  } catch (e) { send(stop.signal.aborted ? { type: 'done', stopped: true } : { type: 'error', message: String(e?.message || e) }); }
  finally { try { session?.dispose({ disposeSequence: false }); } catch { } stop = null; }
});
send({ type: 'ready' });
