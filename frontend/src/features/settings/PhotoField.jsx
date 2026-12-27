import { useRef, useState } from 'react';
import { useDispatch } from 'react-redux';
import { Button } from '../../components/Button.jsx';
import { ProfilePhoto } from '../people/ProfilePhoto.jsx';
import { toastShown } from '../toast/toastSlice.js';
import { AvatarDialog } from './AvatarDialog.jsx';

/** Shows a photo, with buttons to change and remove it. save and remove may throw. */
export function PhotoField({ name, src, save, remove, onSaved }) {
  const dispatch = useDispatch();
  const inputRef = useRef(null);
  const [image, setImage] = useState(null);
  const [isRemoving, setRemoving] = useState(false);
  const showError = (message) => dispatch(toastShown({ message, tone: 'error' }));

  const openFile = async (event) => {
    const [file] = event.target.files;
    event.target.value = ''; // So the same file can be picked again.
    if (!file) return;
    try {
      setImage(await createImageBitmap(file));
    } catch {
      showError('This file could not be opened as a photo. Use a JPG, PNG or WebP file.');
    }
  };

  const onRemove = async () => {
    setRemoving(true);
    try {
      await remove();
    } catch (error) {
      showError(error.message);
    }
    setRemoving(false);
  };

  return (
    <div className="flex items-center gap-4">
      <ProfilePhoto name={name} src={src} size="lg" />
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => inputRef.current.click()}>
          {src ? 'Change photo' : 'Add a photo'}
        </Button>
        {src && (
          <Button variant="danger" loading={isRemoving} loadingText="Removing" onClick={onRemove}>
            Remove
          </Button>
        )}
      </div>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        aria-label="Choose a photo"
        hidden
        onChange={openFile}
      />
      {image && (
        <AvatarDialog
          image={image}
          save={save}
          onDone={(isSaved) => {
            setImage(null);
            if (isSaved) onSaved?.();
          }}
        />
      )}
    </div>
  );
}
