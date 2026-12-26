import { sendSuccess } from '../../../utils/response.js';

export const createAiController = ({ ai }) => ({
  async getInfo(req, res) {
    sendSuccess(res, await ai.getInfo(req.userId));
  },
});
