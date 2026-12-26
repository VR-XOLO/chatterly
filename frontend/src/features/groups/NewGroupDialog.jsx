import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { Button } from '../../components/Button.jsx';
import { Dialog } from '../../components/Dialog.jsx';
import { Input } from '../../components/Input.jsx';
import { pathOf } from '../conversations/conversationsSlice.js';
import { PhotoField } from '../settings/PhotoField.jsx';
import { useCreateGroupMutation } from './groupsApi.js';
import { PeoplePicker } from './PeoplePicker.jsx';

/** Pick people, then give the group a name and a photo. Mount it to open it. */
export function NewGroupDialog({ onClose }) {
  const navigate = useNavigate();
  const [step, setStep] = useState('people');
  const [memberIds, setMemberIds] = useState([]);
  const [name, setName] = useState('');
  const [photo, setPhoto] = useState(null);
  const [error, setError] = useState(null);
  // Trying again after a lost reply must not create a second group.
  const [clientId] = useState(() => crypto.randomUUID());
  const [createGroup, { isLoading }] = useCreateGroupMutation();

  useEffect(() => () => photo && URL.revokeObjectURL(photo.url), [photo]);

  const create = async (event) => {
    event.preventDefault();
    if (name.trim() === '') {
      setError('Give the group a name');
      return;
    }
    setError(null);
    const { data, error: problem } = await createGroup({
      name,
      memberIds,
      clientId,
      photoId: photo?.publicId,
    });
    if (problem) setError(problem.details?.[0]?.message ?? problem.message);
    else {
      onClose();
      navigate(pathOf(data.conversation));
    }
  };

  if (step === 'people') {
    return (
      <Dialog
        open
        onClose={onClose}
        title="New group"
        actions={
          <Button
            variant="primary"
            disabled={memberIds.length === 0}
            onClick={() => setStep('details')}
          >
            Next
          </Button>
        }
      >
        <PeoplePicker picked={memberIds} onChange={setMemberIds} />
      </Dialog>
    );
  }
  return (
    <Dialog open onClose={onClose} title="Name the group">
      <div className="grid gap-4">
        <PhotoField
          name={name || 'Group'}
          src={photo?.url}
          save={(publicId, file) => setPhoto({ publicId, url: URL.createObjectURL(file) })}
          remove={() => setPhoto(null)}
        />
        <form onSubmit={create} className="grid gap-6">
          <Input
            label="Group name"
            maxLength={50}
            autoFocus
            autoComplete="off"
            value={name}
            error={error}
            onChange={(event) => setName(event.target.value)}
          />
          <div className="flex flex-wrap justify-end gap-2">
            <Button onClick={() => setStep('people')}>Back</Button>
            <Button type="submit" variant="primary" loading={isLoading} loadingText="Creating">
              Create group
            </Button>
          </div>
        </form>
      </div>
    </Dialog>
  );
}
