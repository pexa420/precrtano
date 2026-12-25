// Reading the QR code of a receipt from a picture or the camera. The code is dense, so this takes a real reader: zxing, about 420 KB, loaded only when needed.
let reader;
function open() {
  reader ??= import('./zxing/reader/index.js').then(zxing => {
    zxing.prepareZXingModule({ overrides: { locateFile: name => new URL(`zxing/${name}`, import.meta.url).href } });
    return zxing;
  });
  reader.catch(() => { reader = null; }); // so that it can be tried again
  return reader;
}

/** The text of the QR code in a picture (Blob or ImageData). Of several codes, the one that is a receipt. */
export async function readCode(picture) {
  const found = (await (await open()).readBarcodes(picture, { formats: ['QRCode'], tryHarder: true })).map(f => f.text);
  return found.find(t => t.includes('suf.purs.gov.rs')) ?? found[0];
}

/** Shows the camera in `video` until it sees a receipt. null when the video was taken off the page first. */
export async function watch(video) {
  const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 } } });
  try {
    video.srcObject = stream;
    await video.play();
    const canvas = document.createElement('canvas'), pen = canvas.getContext('2d', { willReadFrequently: true });
    while (video.isConnected) {
      if (video.videoWidth) {
        [canvas.width, canvas.height] = [video.videoWidth, video.videoHeight];
        pen.drawImage(video, 0, 0);
        const text = await readCode(pen.getImageData(0, 0, canvas.width, canvas.height));
        if (text?.includes('suf.purs.gov.rs')) return text;
      }
      await new Promise(done => setTimeout(done, 120));
    }
    return null;
  } finally {
    for (const track of stream.getTracks()) track.stop();
  }
}
