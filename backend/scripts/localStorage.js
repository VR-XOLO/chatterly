import { createServer } from 'node:http';

const TYPES = {
  png: 'image/png',
  pdf: 'application/pdf',
  txt: 'text/plain',
  m4a: 'audio/mp4',
  webm: 'video/webm',
};

/** Behaves like src/config/cloudinary.js, but keeps files in memory. Knows only PNG images. */
export function createLocalStorage(port) {
  const files = new Map();
  const origin = `http://localhost:${port}`;

  async function receive(req) {
    const headers = { 'Content-Type': req.headers['content-type'] };
    const form = await new Request(origin, {
      method: 'POST',
      headers,
      body: req,
      duplex: 'half',
    }).formData();
    const content = Buffer.from(await form.get('file').arrayBuffer());
    const isImage = req.url.startsWith('/image/');
    files.set(form.get('public_id'), {
      content,
      bytes: content.length,
      version: 1,
      // A PNG states its size at a fixed place.
      ...(isImage && {
        format: 'png',
        width: content.readUInt32BE(16),
        height: content.readUInt32BE(20),
      }),
    });
  }

  createServer(async (req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    // Browsers ask first when the progress of an upload is watched.
    if (req.method === 'OPTIONS') {
      res.writeHead(204).end();
      return;
    }
    if (req.method === 'POST') {
      await receive(req);
      res.end('{}');
      return;
    }
    const publicId = req.url.slice(1);
    const file = files.get(publicId);
    const type = TYPES[file?.format ?? publicId.split('.').pop()] ?? 'text/plain';
    // Players ask for parts, and cannot jump when they do not get them.
    const [, from] = req.headers.range?.match(/^bytes=(\d+)-/) ?? [];
    if (file && from !== undefined) {
      res.writeHead(206, {
        'Content-Type': type,
        'Content-Range': `bytes ${from}-${file.bytes - 1}/${file.bytes}`,
      });
      res.end(file.content.subarray(Number(from)));
      return;
    }
    res.writeHead(file ? 200 : 404, { 'Content-Type': type });
    res.end(file?.content);
  }).listen(port);

  const urlOf = (publicId) => `${origin}/${publicId}`;
  return {
    signUpload: (fields, resource = 'image') => ({ url: `${origin}/${resource}/upload`, fields }),
    inspect: async (publicId) => files.get(publicId) ?? null,
    inspectMany: async (ids) =>
      new Map(ids.filter((id) => files.has(id)).map((id) => [id, files.get(id)])),
    remove: async (publicId) => files.delete(publicId),
    avatarUrl: urlOf,
    fileUrl: urlOf,
    imageUrls: (id) => ({ url: urlOf(id), viewUrl: urlOf(id), thumbUrl: urlOf(id) }),
  };
}
