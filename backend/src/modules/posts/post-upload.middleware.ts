import { makeMediaUploader } from "../../shared/multer.ts";

export const uploadPostMedia = makeMediaUploader({
  categories: ["image", "video"],
  maxBytes: 200 * 1024 * 1024,
  errorPrefix: "Unsupported media type",
});
