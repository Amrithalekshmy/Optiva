import { useEffect, useState } from "react";

export const imageTypes = ["image/jpeg", "image/png", "image/webp"];

export function imageError(file: File) {
  if (!imageTypes.includes(file.type)) return "Choose a JPEG, PNG or WebP photo.";
  if (file.size > 5 * 1024 * 1024) return "Choose a photo up to 5 MB.";
  return "";
}

export function usePhotoUrl(file?: File) {
  const [photo, setPhoto] = useState<{ file: File; url: string }>();
  useEffect(() => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    setPhoto({ file, url });
    return () => URL.revokeObjectURL(url);
  }, [file]);
  return photo?.file === file ? photo?.url : undefined;
}
