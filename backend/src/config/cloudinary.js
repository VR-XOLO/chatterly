import { v2 as cloudinary } from 'cloudinary';

/** The only file that talks to Cloudinary. Returns null when no keys are set. Tests pass a fake. */
export function createStorage(env) {
  if (!env.CLOUDINARY_API_SECRET) return null;

  cloudinary.config({
    cloud_name: env.CLOUDINARY_CLOUD_NAME,
    api_key: env.CLOUDINARY_API_KEY,
    api_secret: env.CLOUDINARY_API_SECRET,
    secure: true,
  });

  return {
    /** Lets a browser upload one file with exactly these settings. Valid for one hour. */
    signUpload(params, resource = 'image') {
      const signed = { ...params, timestamp: Math.floor(Date.now() / 1000) };
      return {
        url: `https://api.cloudinary.com/v1_1/${env.CLOUDINARY_CLOUD_NAME}/${resource}/upload`,
        fields: {
          ...signed,
          api_key: env.CLOUDINARY_API_KEY,
          signature: cloudinary.utils.api_sign_request(signed, env.CLOUDINARY_API_SECRET),
        },
      };
    },

    /** Returns { bytes, format, version }, or null when the file does not exist. */
    async inspect(publicId) {
      try {
        const { bytes, format, version } = await cloudinary.api.resource(publicId);
        return { bytes, format, version };
      } catch (err) {
        if ((err.error?.http_code ?? err.http_code) === 404) return null;
        throw err;
      }
    },

    /**
     * Like inspect, for up to 100 files with one request, because Cloudinary's free plan allows
     * 500 of these an hour. Returns a Map by publicId. Images also have a width and height.
     */
    async inspectMany(publicIds, resource) {
      const { resources } = await cloudinary.api.resources_by_ids(publicIds, {
        resource_type: resource,
        max_results: 100,
      });
      return new Map(
        resources.map(({ public_id: id, bytes, format, version, width, height }) => [
          id,
          { bytes, format, version, width, height },
        ]),
      );
    },

    remove: (publicId, resource = 'image') =>
      cloudinary.uploader.destroy(publicId, { resource_type: resource, invalidate: true }),

    fileUrl: (publicId, version) => cloudinary.url(publicId, { resource_type: 'raw', version }),

    /** The stored image, one for the whole screen, and one for the conversation. */
    imageUrls(publicId, { version, format }) {
      const sized = (side) =>
        cloudinary.url(publicId, {
          version,
          transformation: [
            { width: side, height: side, crop: 'limit' },
            // Automatic formats would stop animations.
            format === 'gif' ? { fetch_format: 'gif' } : { quality: 'auto', fetch_format: 'auto' },
          ],
        });
      return {
        url: cloudinary.url(publicId, { version, format }),
        viewUrl: sized(2048),
        thumbUrl: sized(720),
      };
    },

    avatarUrl: (publicId, version) =>
      cloudinary.url(publicId, {
        version,
        transformation: [
          { width: 256, height: 256, crop: 'fill' },
          { quality: 'auto', fetch_format: 'auto' },
        ],
      }),
  };
}
