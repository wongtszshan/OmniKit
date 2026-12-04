/**
 * GIF 编码（在后台线程里运行，页面不会卡）
 * ------------------------------------------------------------
 * 收到的消息：
 *   { type: 'start',  width, height, colors, format, delay, repeat }
 *   { type: 'frame',  buffer }        一帧 RGBA 像素
 *   { type: 'finish' }                结束，返回 GIF 文件
 *   { type: 'sample', id, buffer, width, height, colors, format }
 *                                     只编码一帧，用来估算大小
 */
import { GIFEncoder, quantize, applyPalette } from '../../vendor/gifenc-1.0.3.esm.js';

let gif = null;
let opts = null;
let count = 0;

function encodeFrame(encoder, rgba, o, first) {
  const palette = quantize(rgba, o.colors, { format: o.format });
  const index = applyPalette(rgba, palette, o.format);
  encoder.writeFrame(index, o.width, o.height, {
    palette: palette,
    delay: o.delay,
    repeat: first ? o.repeat : undefined
  });
}

self.onmessage = (e) => {
  const msg = e.data;

  if (msg.type === 'start') {
    gif = GIFEncoder();
    opts = msg;
    count = 0;
    return;
  }

  if (msg.type === 'frame') {
    encodeFrame(gif, new Uint8ClampedArray(msg.buffer), opts, count === 0);
    count++;
    self.postMessage({ type: 'progress', done: count });
    return;
  }

  if (msg.type === 'finish') {
    gif.finish();
    const bytes = gif.bytes();
    self.postMessage({ type: 'done', buffer: bytes.buffer }, [bytes.buffer]);
    gif = null;
    return;
  }

  if (msg.type === 'sample') {
    const enc = GIFEncoder();
    encodeFrame(enc, new Uint8ClampedArray(msg.buffer), msg, true);
    enc.finish();
    self.postMessage({ type: 'sample', id: msg.id, size: enc.bytes().length });
  }
};
