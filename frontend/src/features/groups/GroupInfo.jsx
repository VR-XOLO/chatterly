import { useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router';
import { Button } from '../../components/Button.jsx';
import { Dialog } from '../../components/Dialog.jsx';
import { Menu } from '../../components/Menu.jsx';
import { InfoCard } from '../conversations/InfoCard.jsx';
import { AiSettings } from '../ai/AiSettings.jsx';
import { SharedFiles } from '../attachments/SharedFiles.jsx';
import { PersonSummary } from '../people/PersonSummary.jsx';
import { toastShown } from '../toast/toastSlice.js';
import { AddMembersDialog } from './AddMembersDialog.jsx';
import { GroupDetails } from './GroupDetails.jsx';
import {
  useGetMembersQuery,
  useLeaveGroupMutation,
  useRemoveMemberMutation,
  useSetRoleMutation,
} from './groupsApi.js';

/** Asks before something that is not easily undone. */
function ConfirmDialog({ title, text, action, loadingText, onConfirm, onClose }) {
  const [isBusy, setBusy] = useState(false);
  const confirm = async () => {
    setBusy(true);
    await onConfirm();
  };
  return (
    <Dialog
      open
      onClose={onClose}
      title={title}
      actions={
        <>
          <Button data-autofocus onClick={onClose}>
            Cancel
          </Button>
          <Button variant="danger" loading={isBusy} loadingText={loadingText} onClick={confirm}>
            {action}
          </Button>
        </>
      }
    >
      <p>{text}</p>
    </Dialog>
  );
}

function MemberRow({ member, isMe, canManage, onSetRole, onRemove }) {
  const isAdmin = member.role === 'admin';
  const items = [
    isAdmin
      ? { label: 'Remove as admin', onSelect: () => onSetRole(member, 'member') }
      : { label: 'Make admin', onSelect: () => onSetRole(member, 'admin') },
    !isMe && { label: 'Remove from group', isDanger: true, onSelect: () => onRemove(member) },
  ].filter(Boolean);

  return (
    <li className="flex min-h-14 items-center gap-2 py-2">
      <div className="min-w-0 flex-1">
        <PersonSummary person={member} isMe={isMe} hasPhotoView />
      </div>
      {isAdmin && <span className="text-sm text-muted">Admin</span>}
      {canManage && (
        <Menu
          variant="ghost"
          label={
            <>
              Manage <span className="sr-only">{member.name}</span>
            </>
          }
          items={items}
        />
      )}
    </li>
  );
}

/** What the info panel shows for a group. */
export function GroupInfo({ group, header }) {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const myId = useSelector((state) => state.session.user.id);
  const { id, name, memberCount } = group;
  const { data, error, refetch } = useGetMembersQuery(id);
  const [setRole] = useSetRoleMutation();
  const [removeMember] = useRemoveMemberMutation();
  const [leaveGroup] = useLeaveGroupMutation();
  // "adding", "leaving", or { removing: member }
  const [dialog, setDialog] = useState(null);
  const close = () => setDialog(null);
  const canManage = group.role === 'admin';

  const run = async (request) => {
    const result = await request;
    if (result.error) dispatch(toastShown({ message: result.error.message, tone: 'error' }));
    close();
    return !result.error;
  };

  return (
    <>
      <InfoCard className="xl:flex-3">
        {header}
        <GroupDetails group={group} />
        <AiSettings conversation={group} />
        <SharedFiles conversation={group} myId={myId} />
      </InfoCard>
      <InfoCard isTinted className="xl:flex-2">
        <section className="px-5 py-4">
          <div className="flex min-h-8.5 items-center justify-between gap-2">
            <h2 className="text-lg font-semibold">
              {memberCount === 1 ? '1 member' : `${memberCount} members`}
            </h2>
            {canManage && <Button onClick={() => setDialog('adding')}>Add members</Button>}
          </div>
          {data ? (
            <ul className="mt-2">
              {data.members.map((member) => (
                <MemberRow
                  key={member.id}
                  member={member}
                  isMe={member.id === myId}
                  canManage={canManage}
                  onSetRole={({ id: userId }, role) => run(setRole({ id, userId, role }))}
                  onRemove={(removing) => setDialog({ removing })}
                />
              ))}
            </ul>
          ) : (
            <div className="mt-2 text-muted">
              {error ? error.message : 'Loading'}
              {error && (
                <Button className="mt-2 flex" onClick={refetch}>
                  Try again
                </Button>
              )}
            </div>
          )}
        </section>
        <div className="px-5 pb-5">
          <Button variant="danger" onClick={() => setDialog('leaving')}>
            Leave group
          </Button>
        </div>
      </InfoCard>

      {dialog === 'adding' && (
        <AddMembersDialog
          id={id}
          memberIds={(data?.members ?? []).map((member) => member.id)}
          onClose={close}
        />
      )}
      {dialog === 'leaving' && (
        <ConfirmDialog
          title={`Leave ${name}?`}
          text="You lose access to its messages. An admin has to add you to come back."
          action="Leave group"
          loadingText="Leaving"
          onClose={close}
          onConfirm={async () => {
            if (await run(leaveGroup(id))) navigate('/chats', { replace: true });
          }}
        />
      )}
      {dialog?.removing && (
        <ConfirmDialog
          title={`Remove ${dialog.removing.name}?`}
          text={`${dialog.removing.name} loses access to the group and its messages right away.`}
          action="Remove from group"
          loadingText="Removing"
          onClose={close}
          onConfirm={() => run(removeMember({ id, userId: dialog.removing.id }))}
        />
      )}
    </>
  );
}
