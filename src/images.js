// Picture generation through any OpenAI-compatible images service.
import { httpError } from './store.js';

const OPENAI_URL = 'https://api.openai.com/v1';
const SIGNATURES = [['iVBORw0KGgo', 'png'], ['/9j/', 'jpeg'], ['R0lGOD', 'gif']];

export async function generateImage({ prompt, model, baseUrl, apiKey }, fetchImpl = fetch, env = process.env) {
  if (!model) throw httpError(400, 'Enter the name of an image model');
  const base = (baseUrl || OPENAI_URL).replace(/\/+$/, '');
  if (!/^https?:\/\//i.test(base)) throw httpError(400, 'The image server address must start with http:// or https://');
  // The key from the environment belongs to OpenAI only.
  const key = apiKey || (base === OPENAI_URL ? env.OPENAI_API_KEY : '');
  const res = await fetchImpl(`${base}/images/generations`, {
    method: 'POST',
    redirect: 'error',
    headers: { 'content-type': 'application/json', ...(key ? { authorization: `Bearer ${key}` } : {}) },
    body: JSON.stringify({ model, prompt, n: 1, size: '1536x1024' }),
    signal: AbortSignal.timeout(5 * 60 * 1000),
  });
  if (!res.ok) throw httpError(502, `The image server answered ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const data = (await res.json()).data?.[0]?.b64_json;
  const type = SIGNATURES.find(([start]) => data?.startsWith(start))?.[1];
  if (!type) throw httpError(502, 'The image server did not return a PNG, JPEG or GIF picture');
  return `data:image/${type};base64,${data}`;
}
