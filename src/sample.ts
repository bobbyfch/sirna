/* Foto contoh — digenerate DI RUNTIME (canvas + injeksi chunk tEXt PNG),
   jadi tidak ada file biner baru di repo (snapshot push tidak bisa
   mengirim biner). Fotonya sengaja BERLABEL AI (tEXt "Software:
   OpenAI DALL·E") supaya alat Bersihkan langsung menemukan label saat
   dicoba. Dipakai tombol "Coba foto contoh" di home: file cuma
   file contoh = upload biasa dari home; alat default Bersihkan jalan
   otomatis (file-first, perintah Bobby 19 Nov 2026 19:14 WIB). */

var CRC_TABLE: number[] | null = null;
function crc32(bytes: Uint8Array): number {
  if (!CRC_TABLE) {
    CRC_TABLE = [];
    for (var n = 0; n < 256; n++) {
      var c = n;
      for (var k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      CRC_TABLE[n] = c >>> 0;
    }
  }
  var crc = 0xffffffff;
  for (var i = 0; i < bytes.length; i++) crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function textChunk(keyword: string, value: string): Uint8Array {
  var enc = new TextEncoder();
  var kw = enc.encode(keyword);
  var val = enc.encode(value);
  var data = new Uint8Array(kw.length + 1 + val.length);
  data.set(kw, 0);
  data[kw.length] = 0;
  data.set(val, kw.length + 1);
  var type = enc.encode("tEXt");
  var out = new Uint8Array(12 + data.length);
  var dv = new DataView(out.buffer);
  dv.setUint32(0, data.length);
  out.set(type, 4);
  out.set(data, 8);
  var crcIn = new Uint8Array(4 + data.length);
  crcIn.set(type, 0);
  crcIn.set(data, 4);
  dv.setUint32(8 + data.length, crc32(crcIn));
  return out;
}

/* Sisipkan chunk tEXt tepat setelah IHDR (chunk pertama PNG). */
function injectTextChunks(png: ArrayBuffer, chunks: Uint8Array[]): ArrayBuffer {
  var bytes = new Uint8Array(png);
  // PNG: 8 byte signature + IHDR chunk (4 len + 4 type + 13 data + 4 crc = 25).
  var ihdrEnd = 8 + 25;
  var extra = 0;
  chunks.forEach(function (c) { extra += c.length; });
  var out = new Uint8Array(bytes.length + extra);
  out.set(bytes.subarray(0, ihdrEnd), 0);
  var off = ihdrEnd;
  chunks.forEach(function (c) { out.set(c, off); off += c.length; });
  out.set(bytes.subarray(ihdrEnd), off);
  return out.buffer;
}

function drawSample(): Promise<Blob> {
  return new Promise(function (resolve, reject) {
    var W = 800, H = 600;
    var cv = document.createElement("canvas");
    cv.width = W; cv.height = H;
    var x = cv.getContext("2d");
    if (!x) { reject(new Error("canvas tidak tersedia")); return; }
    const ctx = x;
    // Langit: gradien biru lembut -> hangat (golden hour).
    var sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, "#7FB2E8");
    sky.addColorStop(0.55, "#F6C98B");
    sky.addColorStop(1, "#F2A65E");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);
    // Matahari.
    ctx.fillStyle = "#FFF3D6";
    ctx.beginPath(); ctx.arc(590, 170, 62, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "rgba(255,243,214,.35)";
    ctx.beginPath(); ctx.arc(590, 170, 92, 0, Math.PI * 2); ctx.fill();
    // Bukit jauh + dekat.
    ctx.fillStyle = "#7A9B6D";
    ctx.beginPath(); ctx.moveTo(0, 420); ctx.bezierCurveTo(180, 330, 380, 460, 800, 380); ctx.lineTo(800, 600); ctx.lineTo(0, 600); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#4E7A45";
    ctx.beginPath(); ctx.moveTo(0, 500); ctx.bezierCurveTo(220, 420, 520, 540, 800, 470); ctx.lineTo(800, 600); ctx.lineTo(0, 600); ctx.closePath(); ctx.fill();
    // Pohon sederhana.
    ctx.fillStyle = "#2F5D33";
    [[150, 470], [640, 500], [330, 520]].forEach(function (p) {
      ctx.fillRect(p[0] - 4, p[1], 8, 42);
      ctx.beginPath(); ctx.arc(p[0], p[1] - 18, 34, 0, Math.PI * 2); ctx.fill();
    });
    // Burung.
    ctx.strokeStyle = "rgba(40,40,40,.75)"; ctx.lineWidth = 3; ctx.lineCap = "round";
    [[240, 150], [300, 120], [350, 165]].forEach(function (p) {
      ctx.beginPath(); ctx.moveTo(p[0] - 12, p[1]); ctx.quadraticCurveTo(p[0] - 4, p[1] - 9, p[0], p[1]); ctx.quadraticCurveTo(p[0] + 4, p[1] - 9, p[0] + 12, p[1]); ctx.stroke();
    });
    // Teks kecil di pojok (bagian dari gambar, bukan watermark).
    ctx.fillStyle = "rgba(255,255,255,.9)";
    ctx.font = "600 26px system-ui, sans-serif";
    ctx.fillText("Foto contoh — senja di bukit", 28, H - 30);
    cv.toBlob(function (b) {
      if (b) resolve(b);
      else reject(new Error("gagal membuat PNG contoh"));
    }, "image/png");
  });
}

interface SampleSpec {
  src: string;
  fileName: string;
  software: string;
  prompt: string;
}

const SAMPLES: SampleSpec[] = [
  {
    src: "/assets/samples/portrait-studio.webp",
    fileName: "contoh-potret-studio.png",
    software: "OpenAI DALL·E",
    prompt: "prompt: editorial studio portrait in golden window light, 50mm lens",
  },
  {
    src: "/assets/samples/matcha-cafe.webp",
    fileName: "contoh-produk-matcha.png",
    software: "Midjourney v6",
    prompt: "prompt: iced matcha latte and croissant on travertine stone --ar 4:3 --v 6",
  },
  {
    src: "/assets/samples/tokyo-rain.webp",
    fileName: "contoh-jalan-tokyo.png",
    software: "Google Gemini / Imagen",
    prompt: "prompt: rainy neon urban alley at night, teal and amber reflections, 35mm",
  },
  {
    src: "/assets/samples/bali-villa.webp",
    fileName: "contoh-vila-bali.png",
    software: "Adobe Firefly",
    prompt: "prompt: modern tropical minimalist villa with infinity pool at twilight",
  },
];

async function imageUrlToPng(url: string): Promise<Blob> {
  var res = await fetch(url);
  if (!res.ok) throw new Error("gagal memuat foto contoh");
  var srcBlob = await res.blob();
  var bmp = await createImageBitmap(srcBlob);
  var cv = document.createElement("canvas");
  cv.width = bmp.width;
  cv.height = bmp.height;
  var ctx = cv.getContext("2d");
  if (!ctx) {
    bmp.close();
    throw new Error("canvas tidak tersedia");
  }
  ctx.drawImage(bmp, 0, 0);
  bmp.close();
  return await new Promise<Blob>(function (resolve, reject) {
    cv.toBlob(function (b) {
      if (b) resolve(b);
      else reject(new Error("gagal membuat PNG contoh"));
    }, "image/png");
  });
}

export async function makeSampleFile(index = 0): Promise<File> {
  var spec = SAMPLES[index] || SAMPLES[0];
  var blob: Blob;
  try {
    blob = await imageUrlToPng(spec.src);
  } catch (_e) {
    blob = await drawSample();
  }
  var buf = await blob.arrayBuffer();
  var labeled = injectTextChunks(buf, [
    textChunk("Software", spec.software),
    textChunk("parameters", spec.prompt),
  ]);
  return new File([labeled], spec.fileName, { type: "image/png" });
}

