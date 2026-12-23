import { useState, useRef, useEffect } from 'react';
import { FiCamera, FiX, FiMapPin, FiLoader } from 'react-icons/fi';
import toast from 'react-hot-toast';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { Modal } from './ui';

/**
 * The four work stages from the native app — Start work, Complete work,
 * Reassign, Reject — as an animated bottom sheet.
 *
 * Server rules mirrored here (see complaintController.submitWorkAction):
 *  - a reason is mandatory on every stage
 *  - at least one photo, captured with capture="environment" (the server
 *    rejects anything flagged non-camera)
 *  - REASSIGN names a different department
 * Photos are re-encoded to JPEG in the browser so phone captures upload fast
 * and always match the server's JPEG filter.
 */
const STAGE_CONFIG = {
  START_WORK: {
    title: 'Start work',
    color: 'text-amber-600 bg-amber-50',
    reasonLabel: 'Why are you starting now? (logged)',
    reasonPlaceholder: 'e.g. Reached the site, inspected the pole',
    cta: 'Start work & log',
  },
  COMPLETE: {
    title: 'Complete work',
    color: 'text-green-600 bg-green-50',
    reasonLabel: 'What was done? (logged)',
    reasonPlaceholder: 'e.g. Replaced the 90W LED bulb and tested',
    cta: 'Complete & log',
  },
  REASSIGN: {
    title: 'Assign to another department',
    color: 'text-indigo-600 bg-indigo-50',
    reasonLabel: "Why does another department need this? (logged)",
    reasonPlaceholder: 'e.g. This is a water pipeline issue, not electrical',
    cta: 'Reassign & log',
  },
  REJECT: {
    title: 'Reject',
    color: 'text-red-600 bg-red-50',
    reasonLabel: 'Why are you rejecting this? (logged)',
    reasonPlaceholder: 'e.g. Duplicate of a complaint already closed',
    cta: 'Reject & log',
  },
};

/** Camera file → JPEG blob (bounded size, always matches server filter). */
async function toJpeg(file, maxDim = 1600) {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close?.();
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85));
  const name = (file.name || 'photo.jpg').replace(/\.\w+$/, '') + '.jpg';
  return new File([blob], name, { type: 'image/jpeg' });
}

function getPosition(timeoutMs = 9000) {
  return new Promise((resolve) => {
    if (!navigator.geolocation) return resolve(null);
    navigator.geolocation.getCurrentPosition(
      (pos) =>
        resolve({
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          accuracy: Math.round(pos.coords.accuracy),
        }),
      () => resolve(null),
      { enableHighAccuracy: true, timeout: timeoutMs, maximumAge: 30_000 }
    );
  });
}

export default function StageModal({ open, onClose, action, complaint, onDone }) {
  const cfg = STAGE_CONFIG[action] || STAGE_CONFIG.START_WORK;
  const { user } = useAuth();
  const [reason, setReason] = useState('');
  const [remarks, setRemarks] = useState('');
  const [toDepartment, setToDepartment] = useState('');
  const [departments, setDepartments] = useState([]);
  const [photos, setPhotos] = useState([]);
  const [busy, setBusy] = useState(false);
  const [locating, setLocating] = useState(false);
  const fileRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    setReason(''); setRemarks(''); setToDepartment(''); setPhotos([]); setBusy(false);
    if (action === 'REASSIGN' && user?.event) {
      api
        .get('/masters/public/departments', { params: { event: user.event } })
        .then((r) => setDepartments(r.data?.data || []))
        .catch(() => setDepartments([]));
    }
  }, [open, action, user]);

  const addFiles = async (e) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    try {
      const converted = await Promise.all(files.map(toJpeg));
      setPhotos((prev) => [...prev, ...converted].slice(0, 3));
    } catch {
      toast.error('Could not read that photo — try the camera again');
    }
    e.target.value = '';
  };

  const submit = async () => {
    if (!reason.trim()) {
      toast.error('A reason is required — it is recorded in the log');
      return;
    }
    if (photos.length < 1) {
      toast.error('Capture at least one photo as evidence');
      return;
    }
    if (action === 'REASSIGN' && !toDepartment) {
      toast.error('Select the department to hand this to');
      return;
    }

    setBusy(true);
    setLocating(true);
    const geo = await getPosition();
    setLocating(false);

    try {
      const fd = new FormData();
      fd.append('action', action);
      fd.append('reason', reason.trim());
      if (remarks.trim()) fd.append('remarks', remarks.trim());
      if (action === 'REASSIGN') fd.append('toDepartment', toDepartment);
      if (geo) {
        fd.append('latitude', geo.latitude);
        fd.append('longitude', geo.longitude);
        fd.append('gpsAccuracy', geo.accuracy);
      }
      const meta = photos.map(() => ({
        latitude: geo?.latitude,
        longitude: geo?.longitude,
        accuracy: geo?.accuracy,
        source: 'CAMERA',
      }));
      fd.append('photoMeta', JSON.stringify(meta));
      photos.forEach((p) => fd.append('photos', p));

      await api.put(`/complaints/${complaint._id}/work`, fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      toast.success(`${cfg.title} recorded ✅`, { duration: 4000 });
      onDone?.();
      onClose();
    } catch (err) {
      const code = err.response?.data?.code;
      toast.error(
        err.response?.data?.message ||
          (code === 'CAMERA_ONLY' ? 'Evidence must come from the camera.' : 'Failed to record the stage')
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={busy ? () => {} : onClose}
      title={cfg.title}
      footer={
        <div className="flex gap-3">
          <button onClick={onClose} disabled={busy} className="btn-ghost flex-1">
            Cancel
          </button>
          <button onClick={submit} disabled={busy} className="btn-primary flex-[2]">
            {busy ? (
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" aria-hidden="true" />
            ) : null}
            {cfg.cta}
          </button>
        </div>
      }
    >
      <div className="space-y-4">
        <div className={`flex items-center gap-3 rounded-xl px-3.5 py-3 ${cfg.color}`}>
          <span className="text-xs font-bold uppercase tracking-wide">
            Stage {String(action || '').replace('_', ' ').toLowerCase()}
          </span>
          <span className="ml-auto text-[11px] font-medium opacity-70">Logged with reason + geo-stamped photo</span>
        </div>

        <label className="block">
          <span className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-500">
            {cfg.reasonLabel}
          </span>
          <textarea
            className="field min-h-[88px] resize-none"
            placeholder={cfg.reasonPlaceholder}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            maxLength={500}
          />
        </label>

        {action === 'REASSIGN' && (
          <label className="block">
            <span className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-500">
              Hand over to
            </span>
            <select className="field" value={toDepartment} onChange={(e) => setToDepartment(e.target.value)} required>
              <option value="">Choose department…</option>
              {departments
                .filter((d) => String(d._id) !== String(complaint.department?._id || complaint.department))
                .map((d) => (
                  <option key={d._id} value={d._id}>
                    {d.name}
                  </option>
                ))}
            </select>
          </label>
        )}

        <label className="block">
          <span className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-500">
            Extra note <span className="normal-case text-slate-400">(optional)</span>
          </span>
          <input
            className="field"
            placeholder="Anything the log should also carry"
            value={remarks}
            onChange={(e) => setRemarks(e.target.value)}
            maxLength={300}
          />
        </label>

        {/* Evidence photos — camera only */}
        <div>
          <span className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-500">
            Evidence photo <span className="text-red-500">*</span>
          </span>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            capture="environment"
            multiple
            onChange={addFiles}
            className="sr-only"
            aria-label="Take evidence photo"
          />
          <div className="flex flex-wrap gap-2.5">
            {photos.map((p, i) => (
              <span key={`${p.name}-${i}`} className="relative h-20 w-20 animate-scale-in overflow-hidden rounded-xl ring-2 ring-navy-100">
                <img src={URL.createObjectURL(p)} alt={`Evidence ${i + 1}`} className="h-full w-full object-cover" />
                <button
                  onClick={() => setPhotos((prev) => prev.filter((_, j) => j !== i))}
                  aria-label={`Remove photo ${i + 1}`}
                  className="absolute right-0.5 top-0.5 rounded-full bg-navy-900/70 p-1 text-white transition hover:bg-navy-900"
                >
                  <FiX size={11} />
                </button>
              </span>
            ))}
            {photos.length < 3 && (
              <button
                onClick={() => fileRef.current?.click()}
                className="flex h-20 w-20 flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-slate-300 text-slate-400 transition hover:border-navy-500 hover:text-navy-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy-500"
              >
                <FiCamera size={20} aria-hidden="true" />
                <span className="text-[10px] font-bold">Camera</span>
              </button>
            )}
          </div>
          <p className="mt-1.5 flex items-center gap-1 text-[11px] text-slate-400">
            {locating ? (
              <>
                <FiLoader className="animate-spin" size={12} aria-hidden="true" /> Getting GPS…
              </>
            ) : (
              <>
                <FiMapPin size={12} aria-hidden="true" /> GPS is captured with each photo
              </>
            )}
          </p>
        </div>
      </div>
    </Modal>
  );
}
