import { sendSuccess } from '../../../utils/response.js';

export const createGifController = ({ env }) => ({
  getKey(_req, res) {
    sendSuccess(res, { key: env.KLIPY_API_KEY ?? null });
  },
});
