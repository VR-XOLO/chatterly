import { useState } from 'react';
import { useDispatch } from 'react-redux';
import { Button } from '../../components/Button.jsx';
import { saveFile } from '../../lib/files.js';
import { toastShown } from '../toast/toastSlice.js';

export function DownloadButton({ file, variant = 'ghost' }) {
  const dispatch = useDispatch();
  const [isLoading, setLoading] = useState(false);

  const download = async () => {
    setLoading(true);
    try {
      await saveFile(file);
    } catch {
      dispatch(
        toastShown({ message: `${file.name} was not downloaded. Try again.`, tone: 'error' }),
      );
    }
    setLoading(false);
  };

  return (
    <Button variant={variant} loading={isLoading} onClick={download}>
      Download <span className="sr-only">{file.name}</span>
    </Button>
  );
}
