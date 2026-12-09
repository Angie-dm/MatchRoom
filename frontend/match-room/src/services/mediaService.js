import { ApiError, request } from "./apiClient";

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];

export function validateImageFile(file) {
  if (!file) return "Selecciona una imagen.";
  if (!IMAGE_TYPES.includes(file.type)) return "Selecciona una imagen JPEG, PNG o WebP.";
  if (file.size < 1 || file.size > MAX_IMAGE_BYTES) return "La imagen no puede superar 5 MB.";
  return "";
}

async function uploadToCloudinary(file, signature) {
  const form = new FormData();
  form.append("file", file);
  form.append("api_key", signature.apiKey);
  form.append("timestamp", String(signature.timestamp));
  form.append("signature", signature.signature);
  form.append("folder", signature.folder);
  form.append("public_id", signature.publicId);
  form.append("resource_type", signature.resourceType);
  form.append("allowed_formats", signature.allowedFormats);
  form.append("overwrite", String(signature.overwrite));

  let response;
  try {
    response = await fetch(signature.uploadUrl, { method: "POST", body: form });
  } catch {
    throw new ApiError("No pudimos subir la imagen. Revisa tu conexión e intenta de nuevo.");
  }
  const body = await response.json().catch(() => ({}));
  if (!response.ok || !body.public_id || !body.version || !body.signature) {
    throw new ApiError("Cloudinary rechazó la imagen. Verifica el formato y tamaño.", response.status);
  }
  return body;
}

export const mediaService = {
  async uploadProfilePhoto(file) {
    const validationError = validateImageFile(file);
    if (validationError) throw new ApiError(validationError, 400);
    const uploadSignature = await request("/media/upload-signatures", {
      method: "POST",
      body: JSON.stringify({ kind: "profile_photo" }),
    });
    const cloudinaryResult = await uploadToCloudinary(file, uploadSignature);
    return request("/media/assets", {
      method: "POST",
      body: JSON.stringify({
        kind: "profile_photo",
        publicId: cloudinaryResult.public_id,
        version: cloudinaryResult.version,
        signature: cloudinaryResult.signature,
      }),
    });
  },

  async uploadPropertyPhoto(file, { propertyId, position, isCover }) {
    const validationError = validateImageFile(file);
    if (validationError) throw new ApiError(validationError, 400);
    const uploadSignature = await request("/media/upload-signatures", {
      method: "POST",
      body: JSON.stringify({ kind: "property_photo", propertyId }),
    });
    const cloudinaryResult = await uploadToCloudinary(file, uploadSignature);
    return request("/media/assets", {
      method: "POST",
      body: JSON.stringify({
        kind: "property_photo",
        propertyId,
        position,
        isCover,
        publicId: cloudinaryResult.public_id,
        version: cloudinaryResult.version,
        signature: cloudinaryResult.signature,
      }),
    });
  },

  mine: (assetId) => request(`/media/assets/${encodeURIComponent(assetId)}`),
  propertyPhotos: (propertyId) => request(`/media/properties/${encodeURIComponent(propertyId)}/assets`),
  remove: (assetId) => request(`/media/assets/${encodeURIComponent(assetId)}`, { method: "DELETE" }),
};
