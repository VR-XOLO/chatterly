import { sendSuccess } from '../../../utils/response.js';

export function createUploadController({ uploads }) {
  return {
    async createSignature(req, res) {
      const { kind, format } = req.valid.body;
      res.set('Cache-Control', 'no-store');
      sendSuccess(res, await uploads.sign({ kind, format, userId: req.userId }));
    },
  };
}
