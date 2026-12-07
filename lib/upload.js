const BUCKET = 'citywatch-images';

/**
 * Uploads a base64 Data URL image to Supabase Storage and returns its public URL.
 */
async function uploadBase64Image(supabase, dataUrl, folder = 'issues') {
  if (!dataUrl || typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image/')) {
    return null;
  }

  const match = dataUrl.match(/^data:(image\/(jpeg|jpg|png|webp|gif));base64,(.+)$/i);
  if (!match) {
    throw new Error('Invalid image format. Only JPG, PNG, WEBP, and GIF are supported.');
  }

  const mimeType = match[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : match[1].toLowerCase();
  const ext = match[2].toLowerCase() === 'jpeg' ? 'jpg' : match[2].toLowerCase();
  const buffer = Buffer.from(match[3], 'base64');

  if (buffer.length > 4 * 1024 * 1024) {
    throw new Error('Image size must be 4MB or less.');
  }

  const filePath = `${folder}/${Date.now()}_${Math.random().toString(36).slice(2, 8)}.${ext}`;

  const { error: uploadError } = await supabase.storage
    .from(BUCKET)
    .upload(filePath, buffer, {
      contentType: mimeType,
      upsert: false
    });

  if (uploadError) {
    throw new Error(`Storage upload failed: ${uploadError.message}`);
  }

  const { data } = supabase.storage.from(BUCKET).getPublicUrl(filePath);
  return data.publicUrl;
}

module.exports = { uploadBase64Image };
