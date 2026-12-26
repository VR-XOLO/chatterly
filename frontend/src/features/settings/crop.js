const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

export const MAX_ZOOM = 4;

/** Starts with the largest square in the middle of the photo. */
export const startCrop = (image) => ({ zoom: 1, x: image.width / 2, y: image.height / 2 });

/** The side of the visible square, in photo pixels. */
export const cropSide = (image, crop) => Math.min(image.width, image.height) / crop.zoom;

/** Applies a change and keeps the square inside the photo. x and y are its centre. */
export function moveCrop(image, crop, change) {
  const next = { ...crop, ...change };
  next.zoom = clamp(next.zoom, 1, MAX_ZOOM);
  const half = cropSide(image, next) / 2;
  next.x = clamp(next.x, half, image.width - half);
  next.y = clamp(next.y, half, image.height - half);
  return next;
}

/** Draws the square. The preview and the uploaded file use this same function. */
export function drawCrop(canvas, image, crop) {
  const side = cropSide(image, crop);
  const context = canvas.getContext('2d');
  // JPEG has no transparency and would turn it black.
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.imageSmoothingQuality = 'high';
  context.drawImage(
    image,
    crop.x - side / 2,
    crop.y - side / 2,
    side,
    side,
    0,
    0,
    canvas.width,
    canvas.height,
  );
}
