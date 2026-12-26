import { sendSuccess } from '../../../utils/response.js';

export const createAssistantController = ({ assistant }) => ({
  async list(req, res) {
    sendSuccess(res, await assistant.list(req.userId, req.valid.query));
  },
  /** Answers at once. The words of the AI follow over the socket. */
  async ask(req, res) {
    sendSuccess(res, await assistant.ask(req.userId, req.valid.body), { status: 201 });
  },
  async regenerate(req, res) {
    sendSuccess(res, await assistant.regenerate(req.userId, req.valid.body.turnId));
  },
  async stop(req, res) {
    await assistant.stop(req.userId, req.valid.body.replyId);
    sendSuccess(res, {});
  },
  async clear(req, res) {
    await assistant.clear(req.userId);
    sendSuccess(res, {});
  },
});
