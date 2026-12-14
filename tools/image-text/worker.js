/**
 * 动图重新编码（在后台线程里运行，页面不会卡）
 * ------------------------------------------------------------
 * 收到的消息：
 *   { type: 'start',  width, height, repeat, alpha }
 *        alpha = true 表示原图有透明部分，要保留透明
 *   { type: 'frame',  buffer, delay }   一帧 RGBA 像素 + 这一帧显示多久（毫秒）
 *   { type: 'finish' }                  结束，返回 GIF 文件
 *
 * 和「GIF 制作」的区别：每帧时长可以不同（照搬原动图），并且能保留透明背景。
 */
import { GIFEncoder, quantize, applyPalette } from '../../vendor/gifenc-1.0.3.esm.js';

let gif = null;
let opts = null;
let count = 0;

function encodeFrame(rgba, delay) {
  let palette;
  let index;
  const frame = { delay: delay };

  if (opts.alpha) {
    // 透明：颜色只分「全透明 / 不透明」，透明的那个颜色设为 GIF 的透明色
    palette = quantize(rgba, 256, { format: 'rgba4444', oneBitAlpha: true });
    index = applyPalette(rgba, palette, 'rgba4444');
    const clear = palette.findIndex((c) => c[3] === 0);
    if (clear >= 0) {
      frame.transparent = true;
      frame.transparentIndex = clear;
    }
    // 每帧都是完整画面：显示完先清空，避免上一帧从透明处透出来
    frame.dispose = 2;
  } else {
    palette = quantize(rgba, 256, { format: 'rgb565' });
    index = applyPalette(rgba, palette, 'rgb565');
  }

  frame.palette = palette;
  if (count === 0) frame.repeat = opts.repeat;
  gif.writeFrame(index, opts.width, opts.height, frame);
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
    encodeFrame(new Uint8ClampedArray(msg.buffer), msg.delay);
    count++;
    self.postMessage({ type: 'progress', done: count });
    return;
  }

  if (msg.type === 'finish') {
    gif.finish();
    const bytes = gif.bytes();
    self.postMessage({ type: 'done', buffer: bytes.buffer }, [bytes.buffer]);
    gif = null;
  }
};
