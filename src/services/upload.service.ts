import { v2 as cloudinary } from 'cloudinary';
import { env } from '../config/env';
import { ApiError } from '../utils/ApiError';

export interface UploadResult {
  url: string;
  publicId: string;
}

export const uploadService = {
  async uploadImage(file: { buffer: Buffer; mimetype: string }): Promise<UploadResult> {
    if (!env.CLOUDINARY_URL) {
      throw new ApiError(503, 'Image storage is not configured (CLOUDINARY_URL missing)');
    }

    cloudinary.config({ cloudinary_url: env.CLOUDINARY_URL });

    const dataUri = `data:${file.mimetype};base64,${file.buffer.toString('base64')}`;
    const result = await cloudinary.uploader.upload(dataUri, {
      folder: 'foodnest/menu-items',
      resource_type: 'image',
    });

    return {
      url: result.secure_url,
      publicId: result.public_id,
    };
  },
};
