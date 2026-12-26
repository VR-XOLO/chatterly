import { sendSuccess } from '../../../utils/response.js';

export function createActionController({ actions, conversations }) {
  /** Answers with the message after an action on it. */
  const change = (action) => async (req, res) => {
    sendSuccess(res, { message: await action(req.userId, req.valid.params.id, req.valid) });
  };
  return {
    edit: change((userId, id, { body }) => actions.edit(userId, id, body.text)),
    remove: change((userId, id, { query }) =>
      query.for === 'me' ? actions.deleteForMe(userId, id) : actions.deleteForEveryone(userId, id),
    ),
    react: change((userId, id, { body }) => actions.react(userId, id, body.emoji)),
    removeReaction: change((userId, id) => actions.react(userId, id, null)),
    async forward(req, res) {
      const { params, body } = req.valid;
      const sent = await actions.forward(req.userId, params.id, body.targets);
      sendSuccess(res, { conversations: sent }, { status: 201 });
    },
    async listReceipts(req, res) {
      sendSuccess(res, await conversations.listReceipts(req.userId, req.valid.params.id));
    },
  };
}
