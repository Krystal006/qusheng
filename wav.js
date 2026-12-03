export function encodeWav(audio) {
  const channels = audio.numberOfChannels;
  const pcmSize = audio.length * channels * 2;
  if (channels < 1 || channels > 2 || pcmSize > 150 * 1024 * 1024) {
    throw new Error('目前支持单声道或立体声，导出的 WAV 最大为 150 MB。');
  }
  const bytes = new ArrayBuffer(44 + pcmSize);
  const data = new DataView(bytes);
  const tag = (offset, label) => {
    for (let i = 0; i < label.length; i++) data.setUint8(offset + i, label.charCodeAt(i));
  };
  tag(0, 'RIFF');
  data.setUint32(4, pcmSize + 36, true);
  tag(8, 'WAVE');
  tag(12, 'fmt ');
  data.setUint32(16, 16, true);
  data.setUint16(20, 1, true);
  data.setUint16(22, channels, true);
  data.setUint32(24, audio.sampleRate, true);
  data.setUint32(28, audio.sampleRate * channels * 2, true);
  data.setUint16(32, channels * 2, true);
  data.setUint16(34, 16, true);
  tag(36, 'data');
  data.setUint32(40, pcmSize, true);
  const samples = Array.from({ length: channels }, (_, channel) => audio.getChannelData(channel));
  let offset = 44;
  for (let frame = 0; frame < audio.length; frame++) {
    for (const channel of samples) {
      const value = Math.max(-1, Math.min(1, channel[frame]));
      data.setInt16(offset, value * (value < 0 ? 32768 : 32767), true);
      offset += 2;
    }
  }
  return new Blob([bytes], { type: 'audio/wav' });
}
