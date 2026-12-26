import { sendSuccess } from '../../../utils/response.js';

export function createConversationController({ conversations, aiAccess, aiReplies, summaries }) {
  return {
    async list(req, res) {
      sendSuccess(res, await conversations.list(req.userId, req.valid.query));
    },
    async get(req, res) {
      sendSuccess(res, { conversation: await conversations.get(req.userId, req.valid.params.id) });
    },
    async findDirect(req, res) {
      const { userId } = req.valid.params;
      sendSuccess(res, { conversation: await conversations.findDirect(req.userId, userId) });
    },
    async startDirect(req, res) {
      const conversation = await conversations.startDirect(req.userId, req.valid.body);
      sendSuccess(res, { conversation }, { status: 201 });
    },
    async listMessages(req, res) {
      const { params, query } = req.valid;
      const page = await conversations.listMessages(req.userId, params.id, query);
      sendSuccess(res, { ...page, aiReplies: aiReplies.list(params.id) });
    },
    async listShared(req, res) {
      const { params, query } = req.valid;
      sendSuccess(res, await conversations.listShared(req.userId, params.id, query));
    },
    async sendMessage(req, res) {
      const { params, body } = req.valid;
      const sent = await conversations.sendMessage(req.userId, params.id, body);
      sendSuccess(res, sent, { status: 201 });
    },
    async markRead(req, res) {
      const { params, body } = req.valid;
      const lastReadSeq = await conversations.markRead(req.userId, params.id, body.seq);
      sendSuccess(res, { lastReadSeq });
    },
    async setAiSwitch(req, res) {
      const { params, body } = req.valid;
      const conversation = await aiAccess.setSwitch(req.userId, params.id, body.isOn);
      sendSuccess(res, { conversation });
    },
    async stopAi(req, res) {
      const { params, body } = req.valid;
      await aiReplies.stop(req.userId, params.id, body.replyId);
      sendSuccess(res, {});
    },
    async summarize(req, res) {
      const { params, body } = req.valid;
      sendSuccess(res, await summaries.summarize(req.userId, params.id, body));
    },
    async accept(req, res) {
      const conversation = await conversations.accept(req.userId, req.valid.params.id);
      sendSuccess(res, { conversation });
    },
    async decline(req, res) {
      await conversations.decline(req.userId, req.valid.params.id);
      sendSuccess(res);
    },
  };
}
