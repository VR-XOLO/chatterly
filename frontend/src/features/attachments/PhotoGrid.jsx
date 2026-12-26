import { cn } from '../../lib/cn.js';

const MAX_SIDE = 320;
const MIN_WIDTH = 120;

/** The size to draw one photo at. Known before it loads, so nothing moves afterwards. */
function photoWidth({ width, height }) {
  const fitted = Math.min(width, MAX_SIDE, (MAX_SIDE * width) / height);
  return Math.max(MIN_WIDTH, Math.round(fitted));
}

function Photo({ photo, onOpen, className, style }) {
  const image = (
    <img
      src={photo.thumbUrl}
      alt={photo.name}
      className="size-full object-cover"
      draggable={false}
    />
  );
  const classes = cn('block overflow-hidden rounded-md bg-panel', className);
  // Before it is sent there is nothing to open.
  if (!photo.viewUrl) {
    return (
      <span className={classes} style={style}>
        {image}
      </span>
    );
  }
  return (
    <button type="button" className={classes} style={style} onClick={() => onOpen(photo)}>
      <span className="sr-only">Open</span> {image}
    </button>
  );
}

/** One photo in its own shape, or several as squares. */
export function PhotoGrid({ photos, onOpen }) {
  if (photos.length === 1) {
    const [photo] = photos;
    // Very tall or wide photos are cropped here, and complete in the viewer.
    const ratio = Math.min(3, Math.max(0.5, photo.width / photo.height));
    return (
      <Photo
        photo={photo}
        onOpen={onOpen}
        className="max-w-full"
        style={{ width: photoWidth(photo), aspectRatio: ratio }}
      />
    );
  }
  return (
    <div
      className={cn(
        'grid w-80 max-w-full gap-1',
        photos.length > 4 ? 'grid-cols-3' : 'grid-cols-2',
      )}
    >
      {photos.map((photo, index) => (
        <Photo key={index} photo={photo} onOpen={onOpen} className="aspect-square w-full" />
      ))}
    </div>
  );
}
