"use client";

import { useRef, useState } from "react";
import { ArrowLeft, ArrowRight, ImagePlus, Link2, Loader2, Sparkles, Star, X } from "lucide-react";
import { Button, cx, inputClass } from "@/components/ui";
import { sized } from "@/lib/images";
import { createClient } from "@/lib/supabase/client";
import { safeAction } from "@/lib/safe-action";
import { findPagePhoto, makeStudioPhoto } from "@/app/admin/actions";
import { useCan } from "@/components/admin/perms";

export const PHOTO_BUCKET = "product-images";
const MAX_PHOTOS = 10;
const MAX_SIDE = 1600;

/** Shrinks a phone photo to at most 1600px on its longest side and re-encodes it as JPEG. */
export async function shrink(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Couldn't read that photo."))), "image/jpeg", 0.85));
}

/** Resolves true once the link has loaded as a picture (so a web page or a broken link is never added). */
function loadsAsPhoto(url: string) {
  return new Promise<boolean>((resolve) => {
    const img = new Image();
    const timer = setTimeout(() => resolve(false), 15000);
    img.onload = () => { clearTimeout(timer); resolve(img.naturalWidth > 0); };
    img.onerror = () => { clearTimeout(timer); resolve(false); };
    img.src = url;
  });
}

/**
 * Product photos, up to 10: upload from the device (straight to the product-images bucket; staff
 * only by RLS), paste a copied picture or screenshot (uploaded the same way), or paste one or more
 * links (https:// or a site path). A link to a page rather than a picture (a shop's product page, a
 * Google ad or Images link) is looked up for the page's main photo (findPagePhoto, lib/page-photo.ts).
 * A pasted link is added as soon as it loads as a picture, with no
 * Add button needed; Enter, leaving the box, or Add also add what was typed. The first photo is the
 * main one. Files removed here are deleted from storage only after the product is saved (see updateProduct).
 * Someone with the "studio pictures" permission can turn an uploaded photo into a studio picture
 * (makeStudioPhoto): it is added beside the original, to keep or remove like any other photo.
 */
export function PhotoManager({ photos, onChange, folder }: { photos: string[]; onChange: (photos: string[]) => void; folder: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [link, setLink] = useState("");
  const [checking, setChecking] = useState(0);
  // The photo a studio picture is being made from (one at a time; it can take a minute).
  const [making, setMaking] = useState<string | null>(null);
  const canStudio = useCan()("products.ai_photo");
  const ownPhoto = (p: string) => p.includes(`/storage/v1/object/public/${PHOTO_BUCKET}/`) && !/\/studio-[^/]+$/.test(p);

  async function studio(from: string) {
    if (making) return;
    setError(null); setMaking(from);
    const res = await safeAction(() => makeStudioPhoto(from, folder));
    setMaking(null);
    if (!res.ok) { setError(res.error); return; }
    // Beside its original, so the two can be compared before saving.
    const at = photos.indexOf(from);
    onChange([...photos.slice(0, at + 1), res.data.photo, ...photos.slice(at + 1)]);
  }

  async function addLinks(text: string) {
    const links = [...new Set(text.split(/\s+/).filter(Boolean))];
    if (!links.length || checking) return;
    setError(null);
    const invalid = links.filter((v) => !/^(\/|https:\/\/)/.test(v));
    const fresh = links.filter((v) => !invalid.includes(v) && !photos.includes(v));
    const room = MAX_PHOTOS - photos.length;
    const tries = fresh.slice(0, room);
    setChecking(tries.length);
    // A link that isn't a picture itself (a shop page, a Google link) is looked up for the page's main photo.
    const found = await Promise.all(tries.map(async (v): Promise<{ photo: string } | { problem: string }> => {
      try {
        if (await loadsAsPhoto(v)) return { photo: v };
        if (!v.startsWith("https://")) return { problem: "" };
        const res = await safeAction(() => findPagePhoto(v));
        if (!res.ok) return { problem: res.error };
        return (await loadsAsPhoto(res.data.photo)) ? { photo: res.data.photo } : { problem: "" };
      } finally {
        setChecking((c) => c - 1);
      }
    }));
    const added = [...new Set(found.flatMap((f) => ("photo" in f && !photos.includes(f.photo) ? [f.photo] : [])))];
    const failed = tries.filter((_, i) => "problem" in found[i]);
    const pageProblems = [...new Set(found.flatMap((f) => ("problem" in f && f.problem ? [f.problem] : [])))];
    if (added.length) onChange([...photos, ...added]);
    // Links that didn't work stay in the box so they can be fixed; the rest are cleared.
    setLink([...invalid, ...failed].join(" "));
    const problems = [
      invalid.length && "Photo links start with https:// (or / for a photo already on this site).",
      ...pageProblems,
      failed.length > pageProblems.length && `${failed.length === 1 ? "That link didn't" : "Some links didn't"} open as a photo. On a phone, the easy way: long-press the photo, choose "Download image" or "Save to Photos", then tap Add product photos and pick it. On a computer: right-click the photo, choose "Copy image address", and paste that here.`,
      fresh.length > room && `A product can have up to ${MAX_PHOTOS} photos, so ${fresh.length - room} ${fresh.length - room === 1 ? "link wasn't" : "links weren't"} added.`,
      !fresh.length && !invalid.length && "That photo is already added.",
    ].filter(Boolean);
    if (problems.length) setError(problems.join(" "));
  }

  async function upload(files: FileList | File[] | null) {
    if (!files?.length) return;
    setError(null);
    const room = MAX_PHOTOS - photos.length;
    const list = [...files].slice(0, room);
    if (files.length > room) setError(`A product can have up to ${MAX_PHOTOS} photos.`);
    const supabase = createClient();
    const added: string[] = [];
    setBusy(list.length);
    for (const file of list) {
      try {
        if (!file.type.startsWith("image/")) throw new Error(`${file.name} isn't a photo.`);
        const blob = await shrink(file);
        const path = `${folder}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;
        const { error: e } = await supabase.storage.from(PHOTO_BUCKET).upload(path, blob, { contentType: "image/jpeg", cacheControl: "31536000" });
        if (e) throw e;
        added.push(supabase.storage.from(PHOTO_BUCKET).getPublicUrl(path).data.publicUrl);
      } catch (e) {
        const message = (e as Error).message;
        // A dropped connection surfaces as the browser's "Failed to fetch"; say what to do instead.
        setError(/failed to fetch|network/i.test(message) ? "Couldn't upload: check your internet connection and try again." : message || "Upload failed. Try again.");
      }
      setBusy((b) => b - 1);
    }
    if (added.length) onChange([...photos, ...added]);
    if (input.current) input.current.value = "";
  }

  const move = (i: number, d: number) => {
    const next = [...photos];
    [next[i], next[i + d]] = [next[i + d], next[i]];
    onChange(next);
  };

  const [over, setOver] = useState(false);
  const makeMain = (i: number) => onChange([photos[i], ...photos.filter((_, j) => j !== i)]);

  return (
    <div className="space-y-3">
      {photos.length < MAX_PHOTOS && (
        <button type="button" onClick={() => input.current?.click()} disabled={busy > 0}
          onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
          onDrop={(e) => { e.preventDefault(); setOver(false); upload(e.dataTransfer.files); }}
          className={cx("flex w-full flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed px-4 py-6 text-center transition disabled:opacity-60",
            over ? "border-brand-600 bg-brand-50" : "border-brand-200 hover:bg-brand-50/60")}>
          <ImagePlus className="size-8 text-brand-600" strokeWidth={1.5} />
          <span className="text-sm font-semibold text-brand-700">{busy > 0 ? `Uploading ${busy}…` : "Add product photos"}</span>
          <span className="text-xs text-ink-muted">Tap to choose from your gallery or camera, or drag photos here · JPG, PNG or WebP</span>
        </button>
      )}
      {photos.length > 0 && (
        <div className="grid grid-cols-4 gap-2">
          {photos.map((p, i) => (
            <div key={p} className={cx("group relative aspect-square overflow-hidden rounded-lg border-2 bg-surface", i === 0 ? "border-brand-600" : "border-line")}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={sized(p, 240, 240)} alt={`Photo ${i + 1}`} className="h-full w-full object-cover" />
              {i === 0
                ? <span className="absolute left-1 top-1 flex items-center gap-0.5 rounded-full bg-brand-600 px-1.5 py-0.5 text-[10px] font-bold text-white"><Star className="size-2.5" /> Main</span>
                : <button type="button" onClick={() => makeMain(i)} aria-label={`Make photo ${i + 1} the main photo`} title="Make main"
                    className="absolute left-1 top-1 grid size-6 place-items-center rounded-full bg-white/95 text-ink-muted shadow-sm hover:text-brand-600"><Star className="size-3.5" /></button>}
              <button type="button" onClick={() => onChange(photos.filter((_, j) => j !== i))} aria-label={`Remove photo ${i + 1}`}
                className="absolute right-1 top-1 grid size-6 place-items-center rounded-full bg-white/95 text-rose-fg shadow-sm"><X className="size-3.5" /></button>
              {canStudio && ownPhoto(p) && photos.length < MAX_PHOTOS && (
                <button type="button" onClick={() => studio(p)} disabled={!!making} aria-label={`Make a studio picture from photo ${i + 1}`} title="Make a studio picture"
                  className="absolute left-1/2 top-1 grid size-6 -translate-x-1/2 place-items-center rounded-full bg-white/95 text-brand-600 shadow-sm hover:bg-brand-50 disabled:opacity-60">
                  {making === p ? <Loader2 className="size-3.5 animate-spin" /> : <Sparkles className="size-3.5" />}
                </button>
              )}
              <div className="absolute inset-x-1 bottom-1 flex justify-between">
                {i > 0 ? <button type="button" onClick={() => move(i, -1)} aria-label={`Move photo ${i + 1} earlier`} className="relative grid size-6 place-items-center rounded-full bg-white/95 shadow-sm before:absolute before:-inset-2.5 before:content-['']"><ArrowLeft className="size-3.5" /></button> : <span />}
                {i < photos.length - 1 && <button type="button" onClick={() => move(i, 1)} aria-label={`Move photo ${i + 1} later`} className="relative grid size-6 place-items-center rounded-full bg-white/95 shadow-sm before:absolute before:-inset-2.5 before:content-['']"><ArrowRight className="size-3.5" /></button>}
              </div>
            </div>
          ))}
        </div>
      )}
      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" multiple className="hidden" onChange={(e) => upload(e.target.files)} />
      {photos.length < MAX_PHOTOS && (
        <div className="flex gap-2">
          <div className="relative flex-1">
            {checking > 0
              ? <Loader2 className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 animate-spin text-brand-600" />
              : <Link2 className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-muted" />}
            <input value={link} onChange={(e) => setLink(e.target.value)} disabled={checking > 0}
              placeholder={checking > 0 ? `Finding ${checking === 1 ? "the photo" : `${checking} photos`}…` : "Or paste a photo or page link (or a copied photo)"} aria-label="Photo link"
              onPaste={(e) => {
                // A copied picture or screenshot uploads like a file; pasted links are added at once.
                const files = [...e.clipboardData.files].filter((f) => f.type.startsWith("image/"));
                const text = e.clipboardData.getData("text").trim();
                if (files.length) { e.preventDefault(); upload(files); }
                else if (text && !link.trim()) { e.preventDefault(); setLink(text); addLinks(text); }
              }}
              onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addLinks(link); } }}
              onBlur={() => { if (link.trim()) addLinks(link); }}
              className={cx(inputClass, "h-10 pl-9 text-sm disabled:bg-surface")} />
          </div>
          <Button type="button" variant="secondary" size="sm" className="h-10" disabled={!link.trim() || checking > 0} onClick={() => addLinks(link)}>Add</Button>
        </div>
      )}
      <p className="text-xs text-ink-muted">
        {photos.length >= MAX_PHOTOS
          ? `That's the most: ${MAX_PHOTOS} photos. Remove one to add another.`
          : `${photos.length} of ${MAX_PHOTOS} photos. The first is the main photo; use the star to change it and the arrows to reorder.`}
      </p>
      {making && <p className="text-sm text-info-fg" role="status">Making the studio picture. This can take a minute; keep this page open.</p>}
      {canStudio && !making && photos.some(ownPhoto) && (
        <p className="text-xs text-ink-muted">The sparkle button on a photo makes a studio picture of it (clean background, same product). Compare the label with the real pack before you save. Each picture costs money.</p>
      )}
      {error && <p className="text-sm text-rose-fg" role="alert">{error}</p>}
    </div>
  );
}
