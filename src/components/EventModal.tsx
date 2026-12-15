"use client";

import React, { useState, useEffect } from "react";
import { X, Upload, Trash2, ImagePlus, Save } from "lucide-react";
import RichTextEditor from "./RichTextEditor";
import { EventImage, EventRecord } from "@/lib/types";

const PRESET_ORGANIZERS = ["IEEE DU SB", "IEEE SBC DU", "IEEE AP-S", "IEEE SIGHT"];

interface EventModalProps {
  open: boolean;
  event?: EventRecord | null;
  nextSlNo: number;
  onClose: () => void;
  onSaved: () => void;
}

function compressImageFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxWidth = 1000;
        let width = img.width;
        let height = img.height;
        if (width > maxWidth) {
          height = Math.round((height * maxWidth) / width);
          width = maxWidth;
        }
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(reader.result as string);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL("image/jpeg", 0.82));
      };
      img.onerror = reject;
      img.src = reader.result as string;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export default function EventModal({
  open,
  event,
  nextSlNo,
  onClose,
  onSaved,
}: EventModalProps) {
  const [slNo, setSlNo] = useState(nextSlNo);
  const [title, setTitle] = useState("");
  const [year, setYear] = useState(new Date().getFullYear());
  const [dateText, setDateText] = useState("");
  const [duration, setDuration] = useState("");
  const [location, setLocation] = useState("");
  const [mode, setMode] = useState("Offline");
  const [organizer, setOrganizer] = useState("IEEE DU SB");
  const [customOrganizer, setCustomOrganizer] = useState("");
  const [speakers, setSpeakers] = useState("");
  const [descriptionHtml, setDescriptionHtml] = useState("");
  const [images, setImages] = useState<EventImage[]>([]);
  const [imageUrlInput, setImageUrlInput] = useState("");
  const [pasteNotice, setPasteNotice] = useState("");
  const [uploadingImages, setUploadingImages] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (event) {
      setSlNo(event.slNo);
      setTitle(event.title);
      setYear(event.year);
      setDateText(event.dateText);
      setDuration(event.duration || "");
      setLocation(event.location || "");
      setMode(event.mode || "Offline");
      const org = event.organizer || "IEEE DU SB";
      if (PRESET_ORGANIZERS.includes(org)) {
        setOrganizer(org);
        setCustomOrganizer("");
      } else {
        setOrganizer("Other");
        setCustomOrganizer(org);
      }
      setSpeakers(event.speakers || "");
      setDescriptionHtml(event.descriptionHtml || "");
      setImages(Array.isArray(event.images) ? event.images : []);
    } else {
      setSlNo(nextSlNo);
      setTitle("");
      setYear(new Date().getFullYear());
      setDateText("");
      setDuration("");
      setLocation("");
      setMode("Offline");
      setOrganizer("IEEE DU SB");
      setCustomOrganizer("");
      setSpeakers("");
      setDescriptionHtml("<p></p>");
      setImages([]);
    }
    setError("");
  }, [event, nextSlNo, open]);

  if (!open) return null;

  const addImageFiles = async (files: FileList | File[], fromPaste = false) => {
    setUploadingImages(true);
    setError("");
    try {
      const added: EventImage[] = [];
      let usedCloudinary = false;
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        if (!file.type.startsWith("image/")) continue;
        const compressed = await compressImageFile(file);

        let url = compressed;
        let publicId: string | undefined;
        try {
          const uploadRes = await fetch("/api/upload", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ dataUrl: compressed }),
          });
          const uploadData = await uploadRes.json().catch(() => ({}));
          if (uploadRes.ok) {
            url = uploadData.url || compressed;
            publicId = uploadData.publicId;
            if (uploadData.storage === "cloudinary") {
              usedCloudinary = true;
            }
          } else {
            setError(
              `Cloudinary upload error: ${
                uploadData.error || uploadRes.statusText
              } (using fallback)`
            );
          }
        } catch {
          // Fall back to compressed inline data URL if upload endpoint fails
        }

        added.push({
          id: `${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`,
          url,
          publicId,
          caption: fromPaste ? "" : file.name.replace(/\.[^.]+$/, ""),
        });
      }
      if (added.length > 0) {
        setImages((prev) => [...prev, ...added]);
        if (fromPaste || usedCloudinary) {
          setPasteNotice(
            usedCloudinary
              ? `Uploaded ${added.length} photo(s) to Cloudinary (URL saved)`
              : `Added ${added.length} pasted photo(s) to Event Posters & Photos`
          );
          setTimeout(() => setPasteNotice(""), 3500);
        }
      }
    } finally {
      setUploadingImages(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    await addImageFiles(files, false);
    e.target.value = "";
  };

  const handleModalPaste = (e: React.ClipboardEvent<HTMLDivElement>) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    const imageFiles: File[] = [];
    for (let i = 0; i < items.length; i++) {
      if (items[i].type.startsWith("image/")) {
        const file = items[i].getAsFile();
        if (file) imageFiles.push(file);
      }
    }
    if (imageFiles.length > 0) {
      e.preventDefault();
      void addImageFiles(imageFiles, true);
    }
  };

  const handleAddImageUrl = () => {
    const url = imageUrlInput.trim();
    if (!url) return;
    setImages((prev) => [
      ...prev,
      { id: `${Date.now()}`, url, caption: "" },
    ]);
    setImageUrlInput("");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSaving(true);
    try {
      const url = event ? `/api/events/${event.id}` : "/api/events";
      const method = event ? "PATCH" : "POST";

      const finalOrganizer =
        organizer === "Other"
          ? customOrganizer.trim() || "Other"
          : organizer;

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slNo: Number(slNo),
          title,
          year: Number(year),
          dateText,
          duration: duration || null,
          location: location || null,
          mode,
          organizer: finalOrganizer,
          speakers: speakers || null,
          descriptionHtml,
          images,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to save event.");
        return;
      }
      onSaved();
      onClose();
    } catch {
      setError("Network error while saving event.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      onPaste={handleModalPaste}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4 overflow-y-auto"
    >
      <div className="w-full max-w-4xl rounded-2xl bg-white shadow-2xl border border-slate-200 my-8 overflow-hidden flex flex-col max-h-[92vh]">
        <div className="flex items-center justify-between bg-ieee-navy px-6 py-4 text-white shrink-0">
          <div>
            <h2 className="font-semibold text-lg">
              {event ? `Edit Event #${event.slNo}` : "Add New IEEE Event"}
            </h2>
            <p className="text-xs text-blue-100">
              Changes are tracked in the database audit log and synced to exports
            </p>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 hover:bg-white/20 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          className="p-6 space-y-5 overflow-y-auto flex-1"
        >
          {error && (
            <div className="rounded-lg bg-red-50 border border-red-200 px-4 py-2.5 text-sm text-red-700">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1">
                SL No.
              </label>
              <input
                type="number"
                required
                min={1}
                value={slNo}
                onChange={(e) => setSlNo(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-ieee-navy focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1">
                Year
              </label>
              <input
                type="number"
                required
                min={2015}
                max={2050}
                value={year}
                onChange={(e) => setYear(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-ieee-navy focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1">
                Mode
              </label>
              <select
                value={mode}
                onChange={(e) => setMode(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white focus:border-ieee-navy focus:outline-none"
              >
                <option value="Offline">Offline</option>
                <option value="Online">Online</option>
                <option value="Hybrid">Hybrid</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1">
                Organizer / Chapter
              </label>
              <select
                value={organizer}
                onChange={(e) => setOrganizer(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white focus:border-ieee-navy focus:outline-none"
              >
                <option value="IEEE DU SB">IEEE DU SB</option>
                <option value="IEEE SBC DU">IEEE MTT-S SBC DU</option>
                <option value="IEEE AP-S">IEEE AP-S SBC DU</option>
                <option value="IEEE SIGHT">IEEE SIGHT</option>
                <option value="Other">Other</option>
              </select>
            </div>
          </div>

          {organizer === "Other" && (
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1">
                Custom Organizer / Chapter Name *
              </label>
              <input
                type="text"
                required
                value={customOrganizer}
                onChange={(e) => setCustomOrganizer(e.target.value)}
                placeholder="e.g. IEEE Computer Society DU, IEEE WIE, etc."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-ieee-navy focus:outline-none"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1">
              IEEE Event Title *
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Technical Talk on RF and Microwave Engineering"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-ieee-navy focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1">
                Date *
              </label>
              <input
                type="text"
                required
                value={dateText}
                onChange={(e) => setDateText(e.target.value)}
                placeholder="e.g. 17th August 2023"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-ieee-navy focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1">
                Duration
              </label>
              <input
                type="text"
                value={duration}
                onChange={(e) => setDuration(e.target.value)}
                placeholder="e.g. 04:00 PM to 5:00 PM"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-ieee-navy focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1">
                Location / Platform
              </label>
              <input
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="e.g. Google meet / DUIET Gallery"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-ieee-navy focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1">
              Speakers / Guests
            </label>
            <input
              type="text"
              value={speakers}
              onChange={(e) => setSpeakers(e.target.value)}
              placeholder="e.g. Prof. M.K. Mandal (IIT Kharagpur)"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-ieee-navy focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1.5">
              Formatted Description &amp; Bullet Points
            </label>
            <RichTextEditor
              value={descriptionHtml}
              onChange={setDescriptionHtml}
              onImagePaste={(files) => void addImageFiles(files, true)}
            />
            {pasteNotice && (
              <p className="mt-1.5 text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-md px-2.5 py-1">
                ✓ {pasteNotice}
              </p>
            )}
          </div>

          {/* Event Photos & Posters */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600">
                  Event Posters &amp; Photos ({images.length})
                </label>
                <p className="text-[11px] text-slate-400">
                  Tip: Copy any photo/screenshot and press Ctrl+V in the editor
                  or modal to paste it here
                </p>
              </div>
              <label className="inline-flex items-center gap-1.5 cursor-pointer rounded-lg border border-ieee-navy/30 bg-ieee-ice px-3 py-1.5 text-xs font-semibold text-ieee-navy hover:bg-ieee-navy hover:text-white transition-colors">
                <Upload className="w-3.5 h-3.5" />
                {uploadingImages ? "Uploading..." : "Upload Photos / Flyers"}
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </label>
            </div>

            <div className="flex gap-2">
              <input
                type="url"
                value={imageUrlInput}
                onChange={(e) => setImageUrlInput(e.target.value)}
                placeholder="Or paste an image URL (https://...)"
                className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs focus:border-ieee-navy focus:outline-none"
              />
              <button
                type="button"
                onClick={handleAddImageUrl}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
              >
                <ImagePlus className="w-3.5 h-3.5" />
                Add URL
              </button>
            </div>

            {images.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                {images.map((img, idx) => (
                  <div
                    key={img.id}
                    className="rounded-lg border border-slate-200 bg-slate-50 p-2 space-y-1.5"
                  >
                    <div className="relative aspect-video overflow-hidden rounded bg-slate-200">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={img.url}
                        alt={img.caption || `Event photo ${idx + 1}`}
                        className="h-full w-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setImages((prev) =>
                            prev.filter((item) => item.id !== img.id)
                          )
                        }
                        className="absolute top-1.5 right-1.5 rounded bg-red-600/90 p-1 text-white hover:bg-red-700"
                        title="Remove image"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <input
                      type="text"
                      value={img.caption || ""}
                      onChange={(e) =>
                        setImages((prev) =>
                          prev.map((item) =>
                            item.id === img.id
                              ? { ...item, caption: e.target.value }
                              : item
                          )
                        )
                      }
                      placeholder="Caption (optional)"
                      className="w-full rounded border border-slate-200 bg-white px-2 py-1 text-xs focus:border-ieee-navy focus:outline-none"
                    />
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || uploadingImages}
              className="inline-flex items-center gap-2 rounded-lg bg-ieee-navy px-5 py-2 text-sm font-semibold text-white hover:bg-ieee-dark disabled:opacity-60 transition-colors"
            >
              <Save className="w-4 h-4" />
              {uploadingImages
                ? "Uploading Photos..."
                : saving
                ? "Saving..."
                : event
                ? "Update Event"
                : "Create Event"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
