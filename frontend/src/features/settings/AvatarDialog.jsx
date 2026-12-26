import { useEffect, useRef, useState } from 'react';
import { Button } from '../../components/Button.jsx';
import { Dialog } from '../../components/Dialog.jsx';
import { Progress } from '../../components/Progress.jsx';
import { uploadFile } from '../../lib/upload.js';
import { cropSide, drawCrop, MAX_ZOOM, moveCrop, startCrop } from './crop.js';
import { useSignUploadMutation } from './settingsApi.js';

const SIZE = 512;
const ARROWS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

/**
 * Crop and upload a photo. Mount it with a decoded image. save(publicId, file) stores where it
 * went and may throw. onDone(isSaved) closes the dialog.
 */
export function AvatarDialog({ image, save, onDone }) {
  const canvasRef = useRef(null);
  const abortRef = useRef(null);
  const [crop, setCrop] = useState(() => startCrop(image));
  const [progress, setProgress] = useState(null);
  const [error, setError] = useState(null);
  const [signUpload] = useSignUploadMutation();
  const isBusy = progress !== null;

  useEffect(() => drawCrop(canvasRef.current, image, crop), [image, crop]);
  useEffect(() => () => abortRef.current?.abort(), []);

  /** Moves the visible square by a share of its own size. */
  const pan = (dx, dy) =>
    setCrop((now) => {
      const side = cropSide(image, now);
      return moveCrop(image, now, { x: now.x + dx * side, y: now.y + dy * side });
    });

  const upload = async () => {
    setError(null);
    setProgress(0);
    const abort = new AbortController();
    abortRef.current = abort;
    try {
      const file = await new Promise((resolve) =>
        canvasRef.current.toBlob(resolve, 'image/jpeg', 0.9),
      );
      const signature = await signUpload({
        kind: 'avatar',
        format: 'jpg',
        bytes: file.size,
      }).unwrap();
      await uploadFile(signature, file, { onProgress: setProgress, signal: abort.signal });
      abort.signal.throwIfAborted();
      await save(signature.fields.public_id, file);
      onDone(true);
    } catch (err) {
      if (abort.signal.aborted) return;
      setProgress(null);
      // Errors from our API carry a code and a message meant for people.
      setError(err.code && err.message ? err.message : 'The photo was not uploaded. Try again.');
    }
  };

  return (
    <Dialog
      open
      onClose={() => onDone(false)}
      title="Position your photo"
      actions={
        <>
          <Button onClick={() => onDone(false)}>Cancel</Button>
          <Button variant="primary" loading={isBusy} loadingText="Uploading" onClick={upload}>
            Save photo
          </Button>
        </>
      }
    >
      <div
        role="group"
        aria-label="Photo position. Use the arrow keys to move the photo."
        tabIndex={0}
        className="cursor-move touch-none rounded-md"
        onPointerDown={(event) => event.currentTarget.setPointerCapture(event.pointerId)}
        onPointerMove={(event) => {
          if (isBusy || !event.currentTarget.hasPointerCapture(event.pointerId)) return;
          const { width } = event.currentTarget.getBoundingClientRect();
          pan(-event.movementX / width, -event.movementY / width);
        }}
        onKeyDown={(event) => {
          const arrow = ARROWS[event.key];
          if (!arrow || isBusy) return;
          event.preventDefault();
          pan(arrow[0] * 0.05, arrow[1] * 0.05);
        }}
      >
        <canvas
          ref={canvasRef}
          width={SIZE}
          height={SIZE}
          className="mx-auto aspect-square w-full max-w-72 rounded-md"
        />
      </div>
      <label className="mx-auto mt-4 flex max-w-72 items-center gap-3">
        <span className="font-semibold">Zoom</span>
        <input
          type="range"
          min="1"
          max={MAX_ZOOM}
          step="0.05"
          value={crop.zoom}
          disabled={isBusy}
          onChange={(event) =>
            setCrop((now) => moveCrop(image, now, { zoom: Number(event.target.value) }))
          }
          className="min-h-8 flex-1 accent-accent"
        />
      </label>
      {isBusy && <Progress label="Upload progress" value={progress} className="mt-4" />}
      <p role="alert" className="mt-3 text-error empty:hidden">
        {error}
      </p>
    </Dialog>
  );
}
