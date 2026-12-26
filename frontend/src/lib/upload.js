/**
 * Sends a file straight to Cloudinary with a signature from our API. Uses XMLHttpRequest
 * because fetch cannot report upload progress.
 */
export function uploadFile({ url, fields }, file, { onProgress, signal }) {
  return new Promise((resolve, reject) => {
    const body = new FormData();
    Object.entries(fields).forEach(([name, value]) => body.append(name, value));
    body.append('file', file);

    const request = new XMLHttpRequest();
    request.open('POST', url);
    request.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(event.loaded / event.total);
    };
    request.onload = () =>
      request.status < 300 ? resolve() : reject(new Error(`Upload failed: ${request.status}`));
    request.onerror = () => reject(new Error('Upload failed'));
    request.onabort = () => reject(new DOMException('Upload cancelled', 'AbortError'));
    signal.addEventListener('abort', () => request.abort());
    request.send(body);
  });
}
