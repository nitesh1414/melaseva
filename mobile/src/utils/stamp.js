/**
 * GIS evidence stamping.
 *
 * Requirement: "Captured Image should have GIS tagged and information will be
 * displayed on the image." So the stamp must be part of the image *pixels*,
 * not just metadata — if the photo is shared or downloaded it still carries
 * the coordinates, the asset/QR, the complaint number and the timestamp.
 *
 * Pipeline:
 *   1. The camera preview is rendered with the stamp overlay (CameraCapture).
 *   2. At shutter time we rasterise the framed preview with view-shot, which
 *      bakes the overlay into a real JPEG.
 *   3. The baked file is resized/compressed with expo-image-manipulator so the
 *      upload stays small.
 *   4. The same metadata is returned so the API can store it in the work log.
 */

import { captureRef } from 'react-native-view-shot';
import * as ImageManipulator from 'expo-image-manipulator';
import { Platform } from 'react-native';

export const STAMP_WIDTH = 1080;
export const STAMP_HEIGHT = 1440;

/** Format a coordinate pair for the stamp. */
export const formatCoords = (lat, lng) => {
  if (!Number.isFinite(Number(lat)) || !Number.isFinite(Number(lng))) return 'GPS unavailable';
  return `${Number(lat).toFixed(6)}°N, ${Number(lng).toFixed(6)}°E`;
};

export const formatTimestamp = (iso) => {
  const d = iso ? new Date(iso) : new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${pad(d.getDate())}-${pad(d.getMonth() + 1)}-${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
};

/** Human-readable text lines for the stamp (also used on the overlay). */
export const buildStampLines = ({
  assetName, assetId, qrCode, poleNumber, complaintNumber, address, action,
}) => {
  const lines = [];
  if (complaintNumber) lines.push(`Complaint: ${complaintNumber}`);
  if (assetName) lines.push(`Asset: ${assetName}${assetId ? ` (${assetId})` : ''}`);
  if (qrCode) lines.push(`QR: ${qrCode}${poleNumber ? ` · Pole ${poleNumber}` : ''}`);
  if (action) lines.push(`Stage: ${String(action).replace(/_/g, ' ')}`);
  if (address) lines.push(`Location: ${address}`);
  return lines;
};

/**
 * Bake the visible stamp into a JPEG.
 *
 * @param {number|object} viewRef  ref to the framed view holding camera + overlay
 * @returns {Promise<string>} local file URI of the stamped image
 */
export const captureStampedImage = async (viewRef) => {
  // View-shot renders whatever is on screen — the camera frame plus overlay.
  const rawUri = await captureRef(viewRef, {
    format: 'jpg',
    quality: 0.9,
    result: 'tmpfile',
  });

  // Normalise size so every evidence file is consistent.
  try {
    const manipulated = await ImageManipulator.manipulateAsync(
      rawUri,
      [{ resize: { width: STAMP_WIDTH } }],
      { compress: 0.75, format: ImageManipulator.SaveFormat.JPEG },
    );
    return manipulated.uri;
  } catch (e) {
    // If manipulation is unavailable (older native build), the raw stamped
    // capture is still valid evidence — never block the workflow.
    return rawUri;
  }
};

/**
 * Fallback for environments where view-shot cannot rasterise the camera
 * surface (some Android camera implementations). The photo still ships with
 * the full metadata, and the API stores the stamp fields alongside it.
 */
export const describeStamp = (meta) => ({
  ...meta,
  stampedText: [
    meta?.complaintNumber,
    meta?.assetName,
    meta?.qrCode,
    formatCoords(meta?.latitude, meta?.longitude),
    formatTimestamp(meta?.capturedAt),
  ].filter(Boolean).join(' | '),
  platform: Platform.OS,
});
