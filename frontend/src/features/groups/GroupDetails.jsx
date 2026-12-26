import { useState } from 'react';
import { Avatar } from '../../components/Avatar.jsx';
import { Button } from '../../components/Button.jsx';
import { Dialog } from '../../components/Dialog.jsx';
import { Input } from '../../components/Input.jsx';
import { TextArea } from '../../components/TextArea.jsx';
import { PhotoField } from '../settings/PhotoField.jsx';
import {
  useRemoveGroupPhotoMutation,
  useSaveGroupPhotoMutation,
  useUpdateGroupMutation,
} from './groupsApi.js';

function EditDialog({ group, onClose }) {
  const [name, setName] = useState(group.name);
  const [description, setDescription] = useState(group.description);
  const [update, { isLoading, error }] = useUpdateGroupMutation();
  const errorFor = (field) => error?.details?.find((d) => d.field === field)?.message;

  const save = async (event) => {
    event.preventDefault();
    const result = await update({ id: group.id, name, description });
    if (!result.error) onClose();
  };

  return (
    <Dialog open onClose={onClose} title="Edit group">
      <form onSubmit={save} className="grid gap-4">
        <Input
          label="Group name"
          maxLength={50}
          autoComplete="off"
          data-autofocus
          value={name}
          error={errorFor('name')}
          onChange={(event) => setName(event.target.value)}
        />
        <TextArea
          label="Description"
          maxLength={500}
          value={description}
          error={errorFor('description')}
          onChange={(event) => setDescription(event.target.value)}
        />
        <p role="alert" className="text-error empty:hidden">
          {error && !error.details?.length && error.message}
        </p>
        <div className="flex flex-wrap justify-end gap-2">
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" loading={isLoading} loadingText="Saving">
            Save changes
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

/** Photo, name and description. Admins can change them. */
export function GroupDetails({ group }) {
  const { id, name, description, avatarUrl } = group;
  const [isEditing, setEditing] = useState(false);
  const [savePhoto] = useSaveGroupPhotoMutation();
  const [removePhoto] = useRemoveGroupPhotoMutation();
  const canEdit = group.role === 'admin';

  return (
    <section className="border-b border-line p-4">
      {canEdit ? (
        <PhotoField
          name={name}
          src={avatarUrl}
          save={(publicId) => savePhoto({ id, publicId }).unwrap()}
          remove={() => removePhoto({ id }).unwrap()}
        />
      ) : (
        <Avatar name={name} src={avatarUrl} size="lg" />
      )}
      <h2 className="mt-3 text-lg font-bold wrap-anywhere">{name}</h2>
      {description && <p className="mt-1 wrap-anywhere whitespace-pre-wrap">{description}</p>}
      {canEdit && (
        <Button className="mt-3" onClick={() => setEditing(true)}>
          Edit name and description
        </Button>
      )}
      {isEditing && <EditDialog group={group} onClose={() => setEditing(false)} />}
    </section>
  );
}
