import { useState } from 'react';
import { Button } from '../../components/Button.jsx';
import { Dialog } from '../../components/Dialog.jsx';
import { useAddMembersMutation } from './groupsApi.js';
import { PeoplePicker } from './PeoplePicker.jsx';

export function AddMembersDialog({ id, memberIds, onClose }) {
  const [picked, setPicked] = useState([]);
  const [addMembers, { isLoading, error }] = useAddMembersMutation();

  const add = async () => {
    const result = await addMembers({ id, userIds: picked });
    if (!result.error) onClose();
  };

  return (
    <Dialog
      open
      onClose={onClose}
      title="Add members"
      actions={
        <Button
          variant="primary"
          disabled={picked.length === 0}
          loading={isLoading}
          loadingText="Adding"
          onClick={add}
        >
          Add to group
        </Button>
      }
    >
      <PeoplePicker picked={picked} onChange={setPicked} exceptIds={memberIds} />
      <p className="mt-2 text-sm text-muted">They will not see earlier messages.</p>
      <p role="alert" className="mt-2 text-error empty:hidden">
        {error?.message}
      </p>
    </Dialog>
  );
}
