"use client";

import { useState, useTransition } from "react";
import { createPhotoUploads, registerJournalPhotos } from "@/app/app/actions";
import { PHOTOS_PER_ENTRY, PHOTO_MAX_BYTES, PHOTO_MAX_MB, PHOTO_TYPES } from "@/lib/photos";

/** Uploads straight from the browser to storage, so photo size isn't limited by the app server. */
export function usePhotoUpload(day: string, existing: number, onError: (msg: string) => void) {
  const [uploading, start] = useTransition();
  const [progress, setProgress] = useState("");

  const upload = (files: FileList | null, onDone?: (count: number) => void) => {
    if (!files || !files.length) return;
    const list = Array.from(files);
    if (existing + list.length > PHOTOS_PER_ENTRY) return onError(`Up to ${PHOTOS_PER_ENTRY} photos per day.`);
    for (const f of list) {
      if (!PHOTO_TYPES[f.type]) return onError(`${f.name || "That file"} isn't a JPEG, PNG, WebP or GIF.`);
      if (f.size > PHOTO_MAX_BYTES) return onError(`${f.name || "That photo"} is over ${PHOTO_MAX_MB} MB.`);
    }
    onError("");
    start(async () => {
      const done: string[] = [];
      let failure = "";
      const signed = await createPhotoUploads({ day, types: list.map((f) => f.type) });
      if (!signed.ok) failure = signed.error;
      else {
        for (const [i, f] of list.entries()) {
          setProgress(list.length > 1 ? `Uploading ${i + 1} of ${list.length}…` : "Uploading…");
          const { path, url, headers } = signed.uploads[i];
          try {
            const res = await fetch(url, { method: "PUT", headers, body: f });
            if (!res.ok) throw new Error(String(res.status));
          } catch {
            failure = "Upload failed. Check your connection and try again.";
            break;
          }
          done.push(path);
        }
      }
      if (done.length) {
        const res = await registerJournalPhotos({ day, paths: done });
        if (!res.ok) failure = res.error;
      }
      setProgress("");
      onError(failure);
      if (!failure && done.length) onDone?.(done.length);
    });
  };

  return { upload, uploading, progress };
}
