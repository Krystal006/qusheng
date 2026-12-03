import { encodeWav } from './wav.js';

const get = id => document.getElementById(id);
const maxSize = 50 * 1024 * 1024;
let mode = 'link';
let outputUrl;

function setMode(value) {
  mode = value;
  for (const name of ['link', 'file']) {
    get(name + '-tab').setAttribute('aria-pressed', name === value);
    get(name + '-pane').hidden = name !== value;
  }
  get('status').hidden = true;
}
get('link-tab').onclick = () => setMode('link');
get('file-tab').onclick = () => setMode('file');
get('media').onchange = () => {
  get('filename').textContent = get('media').files[0]?.name || '例如 MP4、WebM、MP3、WAV · 最大 50 MB';
};

async function fromLink(value) {
  const match = value.match(/https?:\/\/[^\s<>"，。；、！？）】]+/i);
  if (!match) throw new Error('请粘贴一条完整的 HTTP 或 HTTPS 链接。');
  const url = new URL(match[0]);
  if (url.username || url.password) throw new Error('请使用无需账号密码的媒体链接。');
  let response;
  try {
    response = await fetch(url, { credentials: 'omit', signal: AbortSignal.timeout(30000), referrerPolicy: 'no-referrer' });
  } catch {
    throw new Error('无法读取这个链接。若是抖音、快手等平台分享页，请先保存视频，再切换到「上传文件」。媒体直链需要允许跨域读取。');
  }
  if (!response.ok || !response.body) throw new Error('链接不可访问或已过期。请换一个媒体链接或上传本地文件。');
  if (response.headers.get('content-type')?.includes('text/html')) {
    await response.body.cancel();
    throw new Error('这是网页分享链接。请先保存视频，再切换到「上传文件」。');
  }
  if (Number(response.headers.get('content-length')) > maxSize) {
    await response.body.cancel();
    throw new Error('媒体文件超过 50 MB。');
  }
  const reader = response.body.getReader();
  const chunks = [];
  let total = 0;
  for (;;) {
    const { done, value: chunk } = await reader.read();
    if (done) break;
    total += chunk.length;
    if (total > maxSize) {
      await reader.cancel();
      throw new Error('媒体文件超过 50 MB。');
    }
    chunks.push(chunk);
  }
  const filename = url.pathname.split('/').pop() || '音频';
  return new File(chunks, filename);
}

get('form').addEventListener('submit', async event => {
  event.preventDefault();
  get('result').hidden = true;
  get('player').removeAttribute('src');
  get('player').load();
  if (outputUrl) URL.revokeObjectURL(outputUrl);
  get('submit').disabled = true;
  get('link-tab').disabled = true;
  get('file-tab').disabled = true;
  const status = get('status');
  status.hidden = false;
  status.textContent = '正在读取媒体…';
  try {
    const file = mode === 'link' ? await fromLink(get('source').value) : get('media').files[0];
    if (!file?.size) throw new Error('请选择有内容的媒体文件。');
    if (file.size > maxSize) throw new Error('媒体文件超过 50 MB。');
    status.textContent = '正在解码音轨…';
    const context = new OfflineAudioContext(1, 1, 44100);
    const bytes = await file.arrayBuffer();
    let decoded;
    try {
      decoded = await context.decodeAudioData(bytes);
    } catch {
      throw new Error('浏览器无法解码该媒体，可能没有音轨，或使用了当前浏览器不支持的编码。请尝试 MP4（AAC）、MP3 或 WAV。');
    }
    if (!decoded.length) throw new Error('媒体中没有可导出的音轨。');
    const wave = encodeWav(decoded);
    outputUrl = URL.createObjectURL(wave);
    get('player').src = outputUrl;
    const link = get('download');
    link.href = outputUrl;
    link.download = (file.name.replace(/\.[^.]+$/, '') || '音轨') + '.wav';
    get('metadata').textContent = decoded.duration.toFixed(1) + ' 秒 · ' + decoded.numberOfChannels + ' 声道 · ' + (wave.size / 1048576).toFixed(2) + ' MB';
    get('result').hidden = false;
    status.hidden = true;
  } catch (error) {
    status.textContent = error.message || '提取失败，请尝试另一个文件。';
  } finally {
    get('submit').disabled = false;
    get('link-tab').disabled = false;
    get('file-tab').disabled = false;
  }
});
