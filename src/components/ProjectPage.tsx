import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  Camera,
  CheckCircle2,
  Database,
  Download,
  Film,
  Image as ImageIcon,
  Play,
  RefreshCw,
  ShieldCheck,
  Square,
  Upload,
  Users,
} from 'lucide-react';
import type { AppPage } from './PersistentStoreCanvas';
import { useAuth } from '../context/AuthContext';

interface ProjectPageProps {
  onBackHome: () => void;
  onNavigate?: (page: AppPage) => void;
}

type ProjectTab = 'webcam' | 'video' | 'analytics' | 'staff' | 'events';

interface DashboardMetrics {
  source: string;
  backend_online: boolean;
  total_events: number;
  entries: number;
  exits: number;
  visitors: number;
  crowding_alert: boolean;
  anomaly: boolean;
  anomaly_reason: string;
  funnel: { entered: number; active: number; exited: number };
  kpis: {
    total_visitors?: number;
    active_visitors?: number;
    peak_occupancy?: number;
    average_dwell_time?: number;
    conversion_rate?: number;
  };
  pos: {
    transactions?: number;
    revenue?: number;
    avg_basket_value?: number;
  };
  timeline: Array<{ time: string; entry: number; exit: number; other: number }>;
}

interface StaffMember {
  name: string;
  id: string;
  role: string;
  emoji: string;
  color: string;
  description: string;
  photo_url: string | null;
}

interface DetectedStaff {
  name: string;
  id: string;
  category: string;
  conf: number;
  emoji: string;
}

interface EventRow {
  id: number;
  event_type: string;
  person_id: string;
  zone: string;
  role: string;
  timestamp: string;
}

interface StreamTelemetry {
  active_people: number;
  detected_staff: DetectedStaff[];
  frame_idx: number;
  inference_ms?: number;
  counts?: { workers: number; customers: number };
  running?: boolean;
}

const DEFAULT_METRICS: DashboardMetrics = {
  source: 'Connecting...',
  backend_online: false,
  total_events: 0,
  entries: 0,
  exits: 0,
  visitors: 0,
  crowding_alert: false,
  anomaly: false,
  anomaly_reason: 'Connecting to Elara backend...',
  funnel: { entered: 0, active: 0, exited: 0 },
  kpis: {},
  pos: {},
  timeline: [],
};

export function ProjectPage({ onBackHome }: ProjectPageProps) {
  const { user, refreshAuth } = useAuth();
  const [activeTab, setActiveTab] = useState<ProjectTab>('webcam');
  const [metrics, setMetrics] = useState<DashboardMetrics>(DEFAULT_METRICS);
  const [staffList, setStaffList] = useState<StaffMember[]>([]);
  const [events, setEvents] = useState<EventRow[]>([]);
  const [eventFilter, setEventFilter] = useState('All Events');
  const [roleFilter, setRoleFilter] = useState('All Roles');
  const [statusError, setStatusError] = useState<string | null>(null);

  // Webcam state
  const [webcamMode, setWebcamMode] = useState<'browser' | 'server'>('browser');
  const [camIndex, setCamIndex] = useState(0);
  const [wcConf, setWcConf] = useState(0.35);
  const [wcModel, setWcModel] = useState('yolo26n.pt');
  const [wcRunning, setWcRunning] = useState(false);
  const [wcAnnotatedSrc, setWcAnnotatedSrc] = useState<string | null>(null);
  const [wcError, setWcError] = useState<string | null>(null);
  const [wcTelemetry, setWcTelemetry] = useState<StreamTelemetry>({
    active_people: 0,
    detected_staff: [],
    frame_idx: 0,
  });

  const videoElemRef = useRef<HTMLVideoElement | null>(null);
  const captureCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const wcRunningRef = useRef(false);

  // Video & Snapshot analysis state
  const [mediaKind, setMediaKind] = useState<'video' | 'image'>('video');
  const [videoConf, setVideoConf] = useState(0.35);
  const [videoModel, setVideoModel] = useState('yolo26n.pt');
  const [videoLoop, setVideoLoop] = useState(true);
  const [uploadedVideoId, setUploadedVideoId] = useState<string | null>(null);
  const [uploadedFileName, setUploadedFileName] = useState<string | null>(null);
  const [uploadedPreviewUrl, setUploadedPreviewUrl] = useState<string | null>(null);
  const [videoPlayerView, setVideoPlayerView] = useState<'ai' | 'native'>('ai');
  const [videoStreaming, setVideoStreaming] = useState(false);
  const [videoTelemetry, setVideoTelemetry] = useState<StreamTelemetry>({
    active_people: 0,
    detected_staff: [],
    frame_idx: 0,
  });
  const [snapshotAnnotated, setSnapshotAnnotated] = useState<string | null>(null);
  const [snapshotBusy, setSnapshotBusy] = useState(false);
  const [mediaError, setMediaError] = useState<string | null>(null);

  const fetchMetrics = useCallback(async () => {
    try {
      const res = await fetch('/api/elara/dashboard-metrics', { credentials: 'include' });
      if (res.status === 401) {
        await refreshAuth();
        return;
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data: DashboardMetrics = await res.json();
      setMetrics(data);
      setStatusError(null);
    } catch {
      setMetrics((prev) => ({
        ...prev,
        source: 'Backend Offline',
        backend_online: false,
        anomaly_reason: 'Start the Elara Python backend on port 8000 to run live AI detection.',
      }));
      setStatusError('Elara AI backend is not reachable on port 8000.');
    }
  }, [refreshAuth]);

  const fetchStaff = useCallback(async () => {
    try {
      const res = await fetch('/api/elara/staff');
      if (!res.ok) return;
      const data = await res.json();
      setStaffList(data.staff || []);
    } catch {
      // ignore if backend offline
    }
  }, []);

  const fetchEvents = useCallback(async () => {
    try {
      const params = new URLSearchParams({
        event_type: eventFilter,
        role: roleFilter,
        limit: '200',
      });
      const res = await fetch(`/api/elara/events?${params.toString()}`);
      if (!res.ok) return;
      const data = await res.json();
      setEvents(data.events || []);
    } catch {
      // ignore if backend offline
    }
  }, [eventFilter, roleFilter]);

  useEffect(() => {
    fetchMetrics();
    fetchStaff();
    const timer = window.setInterval(fetchMetrics, 5000);
    return () => window.clearInterval(timer);
  }, [fetchMetrics, fetchStaff]);

  useEffect(() => {
    if (activeTab === 'events') {
      fetchEvents();
    }
  }, [activeTab, fetchEvents]);

  // Clean up webcam & video streams on unmount
  const stopWebcam = useCallback(async () => {
    wcRunningRef.current = false;
    setWcRunning(false);
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
    if (webcamMode === 'server') {
      try {
        await fetch(`/api/elara/video/stop/webcam_${camIndex}`, { method: 'POST' });
      } catch {
        // ignore
      }
    }
  }, [camIndex, webcamMode]);

  useEffect(() => {
    return () => {
      wcRunningRef.current = false;
      if (mediaStreamRef.current) {
        mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  // Poll telemetry when Server OpenCV webcam is active
  useEffect(() => {
    if (!wcRunning || webcamMode !== 'server') return;
    const id = window.setInterval(async () => {
      try {
        const res = await fetch(`/api/elara/video/telemetry/webcam_${camIndex}`);
        if (res.ok) {
          const data = await res.json();
          setWcTelemetry(data);
        }
      } catch {
        // ignore
      }
    }, 600);
    return () => window.clearInterval(id);
  }, [wcRunning, webcamMode, camIndex]);

  // Poll telemetry when Video MJPEG stream is active
  useEffect(() => {
    if (!videoStreaming || !uploadedVideoId) return;
    const id = window.setInterval(async () => {
      try {
        const res = await fetch(`/api/elara/video/telemetry/${uploadedVideoId}`);
        if (res.ok) {
          const data = await res.json();
          setVideoTelemetry(data);
        }
      } catch {
        // ignore
      }
    }, 600);
    return () => window.clearInterval(id);
  }, [videoStreaming, uploadedVideoId]);

  const startWebcam = async () => {
    setWcError(null);
    if (webcamMode === 'server') {
      setWcRunning(true);
      wcRunningRef.current = true;
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 960 }, height: { ideal: 540 } },
        audio: false,
      });
      mediaStreamRef.current = stream;
      if (videoElemRef.current) {
        videoElemRef.current.srcObject = stream;
        await videoElemRef.current.play();
      }
      await fetch('/api/elara/reset-session', {
        method: 'POST',
        body: new URLSearchParams({ session_id: 'browser_webcam' }),
      }).catch(() => {});

      wcRunningRef.current = true;
      setWcRunning(true);

      let frameCounter = 0;
      const loopFrames = async () => {
        while (wcRunningRef.current) {
          const vid = videoElemRef.current;
          const canvas = captureCanvasRef.current;
          if (!vid || !canvas || vid.readyState < 2) {
            await new Promise((r) => setTimeout(r, 80));
            continue;
          }
          canvas.width = vid.videoWidth || 640;
          canvas.height = vid.videoHeight || 480;
          const ctx = canvas.getContext('2d');
          if (!ctx) break;
          ctx.drawImage(vid, 0, 0, canvas.width, canvas.height);

          const blob: Blob | null = await new Promise((resolve) =>
            canvas.toBlob((b) => resolve(b), 'image/jpeg', 0.85),
          );
          if (!blob || !wcRunningRef.current) break;

          frameCounter += 1;
          const fd = new FormData();
          fd.append('file', blob, 'frame.jpg');
          fd.append('session_id', 'browser_webcam');
          fd.append('conf', String(wcConf));
          fd.append('model_name', wcModel);
          fd.append('frame_idx', String(frameCounter));
          fd.append('log_events', 'true');

          try {
            const res = await fetch('/api/elara/infer-frame', { method: 'POST', body: fd });
            if (!res.ok) throw new Error(`Inference failed (${res.status})`);
            const data = await res.json();
            if (wcRunningRef.current) {
              setWcAnnotatedSrc(data.image_base64);
              setWcTelemetry({
                active_people: data.active_people,
                detected_staff: data.detected_staff || [],
                frame_idx: data.frame_idx,
                inference_ms: data.inference_ms,
                counts: data.counts,
              });
              if (frameCounter % 15 === 0) {
                fetchMetrics();
              }
            }
          } catch (err) {
            setWcError(err instanceof Error ? err.message : 'Backend inference error');
            await stopWebcam();
            break;
          }
        }
      };

      loopFrames();
    } catch (err) {
      setWcError(
        err instanceof Error
          ? `Camera access denied or unavailable: ${err.message}. Try Server OpenCV mode if running locally.`
          : 'Camera unavailable.',
      );
    }
  };

  const handleVideoFileSelect = async (file: File) => {
    setMediaError(null);
    setVideoStreaming(false);
    setSnapshotAnnotated(null);
    setUploadedFileName(file.name);

    const isImg = file.type.startsWith('image/');
    if (isImg) {
      setMediaKind('image');
      const localUrl = URL.createObjectURL(file);
      setUploadedPreviewUrl(localUrl);
      setSnapshotBusy(true);
      try {
        const fd = new FormData();
        fd.append('file', file);
        fd.append('session_id', 'snapshot_upload');
        fd.append('conf', String(videoConf));
        fd.append('model_name', videoModel);
        fd.append('frame_idx', '1');
        fd.append('single_image', 'true');
        fd.append('log_events', 'true');
        const res = await fetch('/api/elara/infer-frame', { method: 'POST', body: fd });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        setSnapshotAnnotated(data.image_base64);
        setVideoTelemetry({
          active_people: data.active_people,
          detected_staff: data.detected_staff || [],
          frame_idx: 1,
          inference_ms: data.inference_ms,
          counts: data.counts,
        });
        fetchMetrics();
      } catch (err) {
        setMediaError(err instanceof Error ? err.message : 'Failed to analyze image');
      } finally {
        setSnapshotBusy(false);
      }
      return;
    }

    setMediaKind('video');
    const localUrl = URL.createObjectURL(file);
    setUploadedPreviewUrl(localUrl);

    const fd = new FormData();
    fd.append('file', file);
    try {
      const res = await fetch('/api/elara/video/upload', { method: 'POST', body: fd });
      if (!res.ok) throw new Error(`Upload failed (HTTP ${res.status})`);
      const data = await res.json();
      setUploadedVideoId(data.video_id);
      setVideoTelemetry({ active_people: 0, detected_staff: [], frame_idx: 0 });
    } catch (err) {
      setMediaError(err instanceof Error ? err.message : 'Failed to upload video');
    }
  };

  const stopUploadedVideoStream = async () => {
    setVideoStreaming(false);
    if (uploadedVideoId) {
      await fetch(`/api/elara/video/stop/${uploadedVideoId}`, { method: 'POST' }).catch(() => {});
      fetchMetrics();
    }
  };

  const funnelMax = Math.max(1, metrics.funnel.entered, metrics.funnel.active, metrics.funnel.exited);

  return (
    <main className="relative z-10 min-h-screen pt-20 pb-16 px-4 sm:px-8">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Top Project Banner */}
        <section className="editorial-panel rounded-2xl p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-3">
              <img
                src="/elara-logo.png"
                alt="Elara"
                className="h-7 w-auto object-contain select-none"
              />
              <span className="h-4 w-px bg-[#E5E7EB]" aria-hidden="true" />
              <span className="text-xs font-medium tracking-wide uppercase text-[#2563EB]">
                Privacy Intelligence System
              </span>
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium border ${
                  metrics.backend_online
                    ? 'bg-teal-50 border-teal-200 text-teal-800'
                    : 'bg-amber-50 border-amber-200 text-amber-800'
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    metrics.backend_online ? 'bg-teal-500 animate-pulse' : 'bg-amber-500'
                  }`}
                />
                {metrics.backend_online ? 'YOLO26 + YuNet/SFace Online' : 'Backend Offline'}
              </span>
              {user && (
                <span className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium bg-blue-50 border border-blue-200 text-[#2563EB]">
                  Signed in as {user.email}
                </span>
              )}
            </div>
            <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[#111827]">
              Live Store Vision, Role Recognition & Privacy Analytics
            </h1>
            <p className="text-sm text-[#4B5563] max-w-2xl">
              Powered by the integrated YOLOv8/YOLO26 + ByteTrack + YuNet/SFace pipeline and SQLite
              event store. Run live webcam tracking, analyze CCTV clips, and inspect store analytics.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => {
                fetchMetrics();
                fetchStaff();
                if (activeTab === 'events') fetchEvents();
              }}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-[#111827] bg-white border border-[#D1D5DB] rounded-lg hover:border-[#2563EB] hover:text-[#2563EB] transition-colors cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              Refresh
            </button>
            <button
              type="button"
              onClick={onBackHome}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-[#111827] rounded-lg hover:bg-[#2563EB] transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              Home
            </button>
          </div>
        </section>

        {statusError && (
          <div className="rounded-xl border border-amber-200 bg-amber-50/95 px-5 py-3.5 text-sm text-amber-900 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <AlertTriangle className="w-4 h-4 shrink-0 text-amber-700" />
              <span>
                {statusError} Run{' '}
                <code className="font-mono text-xs bg-amber-100 px-1.5 py-0.5 rounded">
                  uvicorn elara_server:app --port 8000
                </code>{' '}
                inside <code className="font-mono text-xs bg-amber-100 px-1.5 py-0.5 rounded">Elara/backend</code>.
              </span>
            </div>
          </div>
        )}

        {/* 5 KPI Cards */}
        <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
          {[
            { label: 'Total Events', value: metrics.total_events, accent: '#2563EB' },
            { label: 'Store Entries', value: metrics.entries, accent: '#0D9488' },
            { label: 'Store Exits', value: metrics.exits, accent: '#6B7280' },
            { label: 'Active Visitors', value: metrics.visitors, accent: '#8B5CF6' },
            {
              label: 'Engine Mode',
              value: metrics.backend_online ? 'FASTAPI' : 'OFFLINE',
              accent: metrics.backend_online ? '#0D9488' : '#D97706',
            },
          ].map((kpi) => (
            <div
              key={kpi.label}
              className="editorial-panel rounded-xl p-4 sm:p-5 flex flex-col justify-between"
            >
              <span className="text-xs font-medium text-[#6B7280] uppercase tracking-wide">
                {kpi.label}
              </span>
              <span
                className="mt-2 font-mono text-2xl sm:text-3xl font-semibold tabular-nums"
                style={{ color: kpi.accent }}
              >
                {kpi.value}
              </span>
            </div>
          ))}
        </section>

        {/* Tab Navigation */}
        <div
          role="tablist"
          aria-label="Elara Project Views"
          className="editorial-panel rounded-xl p-1.5 inline-flex flex-wrap gap-1.5"
        >
          {(
            [
              { id: 'webcam', label: 'Live Webcam', icon: Camera },
              { id: 'video', label: 'Video & Snapshot Analysis', icon: Film },
              { id: 'analytics', label: 'Executive Analytics', icon: Activity },
              { id: 'staff', label: 'Staff & Roles', icon: Users },
              { id: 'events', label: 'Event Database', icon: Database },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#111827] text-white shadow-xs'
                    : 'text-[#4B5563] hover:text-[#111827] hover:bg-white'
                }`}
              >
                <Icon className="w-4 h-4" />
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* TAB 1: LIVE WEBCAM */}
        {activeTab === 'webcam' && (
          <section className="editorial-panel rounded-2xl p-6 sm:p-8 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E5E7EB] pb-5">
              <div>
                <h2 className="text-xl font-semibold text-[#111827]">
                  Live Webcam — Real-Time Elara Vision
                </h2>
                <p className="text-sm text-[#4B5563] mt-0.5">
                  Direct camera feed processed with YOLO26 + ByteTrack + YuNet/SFace role recognition.
                </p>
              </div>
              <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#F3F4F6] border border-[#E5E7EB]">
                <button
                  type="button"
                  onClick={() => {
                    stopWebcam();
                    setWebcamMode('browser');
                  }}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                    webcamMode === 'browser' ? 'bg-white text-[#111827] shadow-xs' : 'text-[#4B5563]'
                  }`}
                >
                  Browser Camera
                </button>
                <button
                  type="button"
                  onClick={() => {
                    stopWebcam();
                    setWebcamMode('server');
                  }}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                    webcamMode === 'server' ? 'bg-white text-[#111827] shadow-xs' : 'text-[#4B5563]'
                  }`}
                >
                  Server OpenCV Camera
                </button>
              </div>
            </div>

            {/* Controls */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-end">
              {webcamMode === 'server' ? (
                <div>
                  <label className="block text-xs font-medium text-[#4B5563] mb-1.5">
                    Camera Index
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={5}
                    value={camIndex}
                    onChange={(e) => setCamIndex(Number(e.target.value))}
                    className="w-full rounded-lg border border-[#D1D5DB] bg-white px-3 py-2 text-sm text-[#111827]"
                  />
                </div>
              ) : (
                <div className="rounded-lg bg-[#F8FAFC] border border-[#E5E7EB] px-3 py-2 text-xs text-[#4B5563]">
                  Uses browser <code className="font-mono">getUserMedia</code> and streams frames to
                  the Elara Python model.
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-[#4B5563] mb-1.5">
                  YOLO Confidence ({wcConf.toFixed(2)})
                </label>
                <input
                  type="range"
                  min={0.2}
                  max={0.9}
                  step={0.05}
                  value={wcConf}
                  onChange={(e) => setWcConf(Number(e.target.value))}
                  className="w-full accent-[#2563EB]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#4B5563] mb-1.5">
                  YOLO Model
                </label>
                <select
                  value={wcModel}
                  onChange={(e) => setWcModel(e.target.value)}
                  className="w-full rounded-lg border border-[#D1D5DB] bg-white px-3 py-2 text-sm text-[#111827]"
                >
                  <option value="yolo26n.pt">yolo26n.pt (Fast)</option>
                  <option value="yolo26s.pt">yolo26s.pt (Higher Accuracy)</option>
                </select>
              </div>

              <div className="flex gap-2.5">
                {!wcRunning ? (
                  <button
                    type="button"
                    onClick={startWebcam}
                    className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-[#2563EB] rounded-lg hover:bg-[#1D4ED8] transition-colors cursor-pointer"
                  >
                    <Play className="w-4 h-4" />
                    Start Live Webcam
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={stopWebcam}
                    className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-[#DC2626] rounded-lg hover:bg-[#B91C1C] transition-colors cursor-pointer"
                  >
                    <Square className="w-4 h-4" />
                    Stop Webcam
                  </button>
                )}
              </div>
            </div>

            {wcError && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
                {wcError}
              </div>
            )}

            {/* Video Feed + Telemetry */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-8">
                <div className="relative aspect-video w-full overflow-hidden rounded-xl border border-[#E5E7EB] bg-[#0F172A] flex items-center justify-center">
                  <video ref={videoElemRef} className="hidden" playsInline muted />
                  <canvas ref={captureCanvasRef} className="hidden" />

                  {wcRunning && webcamMode === 'server' ? (
                    <img
                      src={`/api/elara/webcam/stream?cam_index=${camIndex}&conf=${wcConf}&model_name=${encodeURIComponent(wcModel)}`}
                      alt="Elara Server Webcam Stream"
                      className="w-full h-full object-contain"
                    />
                  ) : wcRunning && wcAnnotatedSrc ? (
                    <img
                      src={wcAnnotatedSrc}
                      alt="Elara Annotated Live Webcam"
                      className="w-full h-full object-contain"
                    />
                  ) : (
                    <div className="text-center px-6 space-y-2">
                      <Camera className="w-10 h-10 text-slate-400 mx-auto" />
                      <p className="text-sm font-medium text-slate-200">
                        Webcam feed is idle
                      </p>
                      <p className="text-xs text-slate-400">
                        Click &ldquo;Start Live Webcam&rdquo; to stream live detections, tracking IDs, and staff role classification.
                      </p>
                    </div>
                  )}
                </div>
              </div>

              <div className="lg:col-span-4 space-y-4">
                <div className="rounded-xl border border-[#E5E7EB] bg-white p-5 space-y-3">
                  <div className="text-xs font-semibold uppercase tracking-wide text-[#2563EB]">
                    Webcam Telemetry
                  </div>
                  <div className="flex items-baseline gap-2">
                    <span className="font-mono text-3xl font-semibold text-[#111827]">
                      {wcTelemetry.active_people}
                    </span>
                    <span className="text-sm text-[#4B5563]">People Visible</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-xs text-[#4B5563] pt-2 border-t border-[#F3F4F6]">
                    <div>
                      Frame: <span className="font-mono font-medium text-[#111827]">#{wcTelemetry.frame_idx}</span>
                    </div>
                    <div>
                      Conf: <span className="font-mono font-medium text-[#111827]">{wcConf.toFixed(2)}</span>
                    </div>
                    {wcTelemetry.inference_ms !== undefined && (
                      <div>
                        Latency: <span className="font-mono font-medium text-[#111827]">{wcTelemetry.inference_ms} ms</span>
                      </div>
                    )}
                    {wcTelemetry.counts && (
                      <div>
                        Staff/Cust: <span className="font-mono font-medium text-[#111827]">{wcTelemetry.counts.workers}/{wcTelemetry.counts.customers}</span>
                      </div>
                    )}
                  </div>
                </div>

                <div className="rounded-xl border border-[#E5E7EB] bg-white p-5 space-y-3">
                  <div className="text-xs font-semibold uppercase tracking-wide text-[#0D9488]">
                    Identified Staff
                  </div>
                  {wcTelemetry.detected_staff && wcTelemetry.detected_staff.length > 0 ? (
                    <div className="space-y-2.5">
                      {wcTelemetry.detected_staff.map((s, idx) => (
                        <div
                          key={`${s.id}-${idx}`}
                          className="rounded-lg border border-violet-200 bg-violet-50/70 p-3"
                        >
                          <div className="font-semibold text-sm text-[#111827]">
                            {s.emoji} {s.name}{' '}
                            <span className="font-mono text-xs text-[#6B7280]">({s.id})</span>
                          </div>
                          <div className="text-xs text-[#6D28D9] mt-0.5 font-medium">
                            Role: {s.category} · Match: {s.conf.toFixed(1)}%
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-[#6B7280] rounded-lg border border-dashed border-[#D1D5DB] p-4 text-center">
                      Scanning webcam feed for registered staff...
                    </p>
                  )}
                </div>
              </div>
            </div>
          </section>
        )}

        {/* TAB 2: VIDEO & SNAPSHOT ANALYSIS */}
        {activeTab === 'video' && (
          <section className="editorial-panel rounded-2xl p-6 sm:p-8 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E5E7EB] pb-5">
              <div>
                <h2 className="text-xl font-semibold text-[#111827]">
                  CCTV Video & Snapshot Intelligence
                </h2>
                <p className="text-sm text-[#4B5563] mt-0.5">
                  Upload a recorded CCTV video (.mp4, .mov, .avi) or image snapshot to run the Elara model pipeline.
                </p>
              </div>
              <label className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-[#2563EB] rounded-lg hover:bg-[#1D4ED8] transition-colors cursor-pointer">
                <Upload className="w-4 h-4" />
                Upload Video or Image
                <input
                  type="file"
                  accept="video/*,image/*"
                  className="sr-only"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleVideoFileSelect(f);
                  }}
                />
              </label>
            </div>

            {/* Video Controls */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-end">
              <div>
                <label className="block text-xs font-medium text-[#4B5563] mb-1.5">
                  Detection Confidence ({videoConf.toFixed(2)})
                </label>
                <input
                  type="range"
                  min={0.2}
                  max={0.9}
                  step={0.05}
                  value={videoConf}
                  onChange={(e) => setVideoConf(Number(e.target.value))}
                  className="w-full accent-[#2563EB]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#4B5563] mb-1.5">
                  YOLO Model
                </label>
                <select
                  value={videoModel}
                  onChange={(e) => setVideoModel(e.target.value)}
                  className="w-full rounded-lg border border-[#D1D5DB] bg-white px-3 py-2 text-sm text-[#111827]"
                >
                  <option value="yolo26n.pt">yolo26n.pt</option>
                  <option value="yolo26s.pt">yolo26s.pt</option>
                </select>
              </div>

              <div className="flex items-center gap-4">
                <label className="inline-flex items-center gap-2 text-sm text-[#111827] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={videoLoop}
                    onChange={(e) => setVideoLoop(e.target.checked)}
                    className="rounded accent-[#2563EB]"
                  />
                  Loop Video
                </label>
                {mediaKind === 'video' && uploadedPreviewUrl && (
                  <button
                    type="button"
                    onClick={() => setVideoPlayerView((v) => (v === 'ai' ? 'native' : 'ai'))}
                    className="text-xs font-medium text-[#2563EB] hover:underline cursor-pointer"
                  >
                    {videoPlayerView === 'ai' ? 'Switch to Native Player' : 'Switch to AI Stream'}
                  </button>
                )}
              </div>

              {mediaKind === 'video' && uploadedVideoId && (
                <div className="flex gap-2">
                  {!videoStreaming ? (
                    <button
                      type="button"
                      onClick={() => {
                        setVideoPlayerView('ai');
                        setVideoStreaming(true);
                      }}
                      className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-[#0D9488] rounded-lg hover:bg-[#0F766E] transition-colors cursor-pointer"
                    >
                      <Play className="w-4 h-4" />
                      Start AI Stream
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={stopUploadedVideoStream}
                      className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-[#DC2626] rounded-lg hover:bg-[#B91C1C] transition-colors cursor-pointer"
                    >
                      <Square className="w-4 h-4" />
                      Stop Stream
                    </button>
                  )}
                </div>
              )}
            </div>

            {mediaError && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
                {mediaError}
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-8">
                <div className="relative aspect-video w-full overflow-hidden rounded-xl border border-[#E5E7EB] bg-[#0F172A] flex items-center justify-center">
                  {mediaKind === 'image' && snapshotAnnotated ? (
                    <img
                      src={snapshotAnnotated}
                      alt="Elara Analyzed Snapshot"
                      className="w-full h-full object-contain"
                    />
                  ) : mediaKind === 'image' && snapshotBusy ? (
                    <p className="text-sm text-slate-300">Running YOLO26 + YuNet/SFace analysis...</p>
                  ) : mediaKind === 'video' && videoStreaming && videoPlayerView === 'ai' && uploadedVideoId ? (
                    <img
                      src={`/api/elara/video/stream/${uploadedVideoId}?conf=${videoConf}&model_name=${encodeURIComponent(videoModel)}&loop=${videoLoop}`}
                      alt="Elara CCTV Video AI Stream"
                      className="w-full h-full object-contain"
                    />
                  ) : mediaKind === 'video' && uploadedPreviewUrl ? (
                    <video
                      src={uploadedPreviewUrl}
                      controls
                      className="w-full h-full object-contain"
                    />
                  ) : (
                    <div className="text-center px-6 space-y-2">
                      <ImageIcon className="w-10 h-10 text-slate-400 mx-auto" />
                      <p className="text-sm font-medium text-slate-200">
                        {uploadedFileName ? `Loaded: ${uploadedFileName}` : 'No CCTV clip or image loaded'}
                      </p>
                      <p className="text-xs text-slate-400">
                        Upload a CCTV video or store image above to run real-time person tracking and role identification.
                      </p>
                    </div>
                  )}
                </div>
              </div>

              <div className="lg:col-span-4 space-y-4">
                <div className="rounded-xl border border-[#E5E7EB] bg-white p-5 space-y-3">
                  <div className="text-xs font-semibold uppercase tracking-wide text-[#2563EB]">
                    CCTV Telemetry
                  </div>
                  <div className="flex items-baseline gap-2">
                    <span className="font-mono text-3xl font-semibold text-[#111827]">
                      {videoTelemetry.active_people}
                    </span>
                    <span className="text-sm text-[#4B5563]">People in Frame</span>
                  </div>
                  <div className="text-xs text-[#4B5563] space-y-1 pt-2 border-t border-[#F3F4F6]">
                    <div>
                      Source: <span className="font-medium text-[#111827]">{uploadedFileName || 'None'}</span>
                    </div>
                    <div>
                      Frame: <span className="font-mono font-medium text-[#111827]">#{videoTelemetry.frame_idx}</span>
                    </div>
                    {videoTelemetry.inference_ms !== undefined && (
                      <div>
                        Inference: <span className="font-mono font-medium text-[#111827]">{videoTelemetry.inference_ms} ms</span>
                      </div>
                    )}
                  </div>
                </div>

                <div className="rounded-xl border border-[#E5E7EB] bg-white p-5 space-y-3">
                  <div className="text-xs font-semibold uppercase tracking-wide text-[#0D9488]">
                    Identified In Footage
                  </div>
                  {videoTelemetry.detected_staff && videoTelemetry.detected_staff.length > 0 ? (
                    <div className="space-y-2.5">
                      {videoTelemetry.detected_staff.map((s, idx) => (
                        <div
                          key={`${s.id}-${idx}`}
                          className="rounded-lg border border-violet-200 bg-violet-50/70 p-3"
                        >
                          <div className="font-semibold text-sm text-[#111827]">
                            {s.emoji} {s.name}{' '}
                            <span className="font-mono text-xs text-[#6B7280]">({s.id})</span>
                          </div>
                          <div className="text-xs text-[#6D28D9] mt-0.5 font-medium">
                            Role: {s.category} · Match: {s.conf.toFixed(1)}%
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-[#6B7280] rounded-lg border border-dashed border-[#D1D5DB] p-4 text-center">
                      No registered staff identified in current playback yet.
                    </p>
                  )}
                </div>
              </div>
            </div>
          </section>
        )}

        {/* TAB 3: EXECUTIVE ANALYTICS */}
        {activeTab === 'analytics' && (
          <section className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div
                className={`rounded-2xl border p-6 ${
                  metrics.crowding_alert
                    ? 'bg-red-50 border-red-200'
                    : 'bg-emerald-50/80 border-emerald-200'
                }`}
              >
                <div className="flex items-center gap-2.5 font-semibold text-base text-[#111827]">
                  {metrics.crowding_alert ? (
                    <AlertTriangle className="w-5 h-5 text-red-600" />
                  ) : (
                    <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                  )}
                  {metrics.crowding_alert ? 'Crowding Alert Detected' : 'Normal Occupancy'}
                </div>
                <p className="mt-2 text-sm text-[#374151]">
                  {metrics.crowding_alert
                    ? `Current in-store count (${metrics.visitors} visitors) exceeds crowding threshold. Dispatch available staff for queue support.`
                    : `Store capacity is balanced (${metrics.visitors} active visitors) across retail aisles.`}
                </p>
              </div>

              <div
                className={`rounded-2xl border p-6 ${
                  metrics.anomaly ? 'bg-red-50 border-red-200' : 'bg-emerald-50/80 border-emerald-200'
                }`}
              >
                <div className="flex items-center gap-2.5 font-semibold text-base text-[#111827]">
                  {metrics.anomaly ? (
                    <AlertTriangle className="w-5 h-5 text-red-600" />
                  ) : (
                    <ShieldCheck className="w-5 h-5 text-emerald-600" />
                  )}
                  {metrics.anomaly ? 'Behavioral Anomaly Flagged' : 'Normal Store Patterns'}
                </div>
                <p className="mt-2 text-sm text-[#374151]">{metrics.anomaly_reason}</p>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Customer Funnel */}
              <div className="editorial-panel rounded-2xl p-6 space-y-5">
                <h3 className="text-lg font-semibold text-[#111827]">Customer Funnel Breakdown</h3>
                <div className="space-y-4">
                  {[
                    { label: 'Entered Store', val: metrics.funnel.entered, color: '#2563EB' },
                    { label: 'Active Browsing', val: metrics.funnel.active, color: '#8B5CF6' },
                    { label: 'Exited Store', val: metrics.funnel.exited, color: '#14B8A6' },
                  ].map((item) => (
                    <div key={item.label} className="space-y-1.5">
                      <div className="flex justify-between text-sm">
                        <span className="font-medium text-[#374151]">{item.label}</span>
                        <span className="font-mono font-semibold text-[#111827]">{item.val}</span>
                      </div>
                      <div className="h-2.5 w-full rounded-full bg-[#F3F4F6] overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-300"
                          style={{
                            width: `${Math.min(100, Math.round((item.val / funnelMax) * 100))}%`,
                            backgroundColor: item.color,
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* POS & Operational KPIs */}
              <div className="editorial-panel rounded-2xl p-6 space-y-5">
                <h3 className="text-lg font-semibold text-[#111827]">Operational KPIs & POS Metrics</h3>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                  <div className="rounded-xl bg-[#FAFAF8] border border-[#E5E7EB] p-3.5">
                    <div className="text-xs text-[#6B7280]">POS Transactions</div>
                    <div className="font-mono text-xl font-semibold text-[#111827] mt-1">
                      {metrics.pos.transactions ?? 0}
                    </div>
                  </div>
                  <div className="rounded-xl bg-[#FAFAF8] border border-[#E5E7EB] p-3.5">
                    <div className="text-xs text-[#6B7280]">POS Revenue</div>
                    <div className="font-mono text-xl font-semibold text-[#111827] mt-1">
                      ${metrics.pos.revenue ?? 0}
                    </div>
                  </div>
                  <div className="rounded-xl bg-[#FAFAF8] border border-[#E5E7EB] p-3.5">
                    <div className="text-xs text-[#6B7280]">Avg Basket</div>
                    <div className="font-mono text-xl font-semibold text-[#111827] mt-1">
                      ${metrics.pos.avg_basket_value ?? 0}
                    </div>
                  </div>
                  <div className="rounded-xl bg-[#FAFAF8] border border-[#E5E7EB] p-3.5">
                    <div className="text-xs text-[#6B7280]">Peak Occupancy</div>
                    <div className="font-mono text-xl font-semibold text-[#111827] mt-1">
                      {metrics.kpis.peak_occupancy ?? 0}
                    </div>
                  </div>
                  <div className="rounded-xl bg-[#FAFAF8] border border-[#E5E7EB] p-3.5">
                    <div className="text-xs text-[#6B7280]">Avg Dwell Time</div>
                    <div className="font-mono text-xl font-semibold text-[#111827] mt-1">
                      {metrics.kpis.average_dwell_time ?? 0}s
                    </div>
                  </div>
                  <div className="rounded-xl bg-[#FAFAF8] border border-[#E5E7EB] p-3.5">
                    <div className="text-xs text-[#6B7280]">Conversion Rate</div>
                    <div className="font-mono text-xl font-semibold text-[#111827] mt-1">
                      {metrics.kpis.conversion_rate ?? 0}%
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* TAB 4: STAFF & ROLES */}
        {activeTab === 'staff' && (
          <section className="editorial-panel rounded-2xl p-6 sm:p-8 space-y-6">
            <div>
              <h2 className="text-xl font-semibold text-[#111827]">
                Elara Team & Staff Registry
              </h2>
              <p className="text-sm text-[#4B5563] mt-1">
                Registered store leadership and staff automatically recognized and classified by the
                YuNet + SFace recognition engine.
              </p>
            </div>

            {staffList.length === 0 ? (
              <p className="text-sm text-[#6B7280]">
                Staff directory unavailable while backend is offline.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-5">
                {staffList.map((staff) => (
                  <div
                    key={staff.id}
                    className="rounded-xl border border-[#E5E7EB] bg-white overflow-hidden flex flex-col"
                  >
                    <div className="aspect-square w-full bg-[#F3F4F6] overflow-hidden">
                      {staff.photo_url ? (
                        <img
                          src={staff.photo_url}
                          alt={staff.name}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-3xl">
                          👤
                        </div>
                      )}
                    </div>
                    <div className="p-4 text-center flex-1 flex flex-col justify-between">
                      <div>
                        <div className="font-semibold text-base text-[#111827]">{staff.name}</div>
                        <div className="font-mono text-xs text-[#6B7280]">{staff.id}</div>
                        <div className="mt-2 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#F3F4F6] text-[#111827] border border-[#E5E7EB]">
                          <span>{staff.emoji}</span>
                          <span>{staff.role}</span>
                        </div>
                      </div>
                      <p className="text-xs text-[#4B5563] mt-3 leading-relaxed">
                        {staff.description}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* TAB 5: EVENT DATABASE */}
        {activeTab === 'events' && (
          <section className="editorial-panel rounded-2xl p-6 sm:p-8 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="text-xl font-semibold text-[#111827]">
                  Real-Time Store Events Database
                </h2>
                <p className="text-sm text-[#4B5563] mt-0.5">
                  Live SQLite telemetry persisted by the detection pipeline.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                <select
                  value={eventFilter}
                  onChange={(e) => setEventFilter(e.target.value)}
                  className="rounded-lg border border-[#D1D5DB] bg-white px-3 py-2 text-sm text-[#111827]"
                >
                  <option value="All Events">All Events</option>
                  <option value="entry">entry</option>
                  <option value="exit">exit</option>
                  <option value="zone_entered">zone_entered</option>
                  <option value="zone_exited">zone_exited</option>
                </select>

                <select
                  value={roleFilter}
                  onChange={(e) => setRoleFilter(e.target.value)}
                  className="rounded-lg border border-[#D1D5DB] bg-white px-3 py-2 text-sm text-[#111827]"
                >
                  <option value="All Roles">All Roles</option>
                  <option value="customer">customer</option>
                  <option value="hacker">hacker</option>
                  <option value="visionary">visionary</option>
                  <option value="hustler">hustler</option>
                  <option value="worker">worker</option>
                </select>

                <button
                  type="button"
                  onClick={fetchEvents}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-[#111827] bg-white border border-[#D1D5DB] rounded-lg hover:border-[#2563EB] cursor-pointer"
                >
                  <RefreshCw className="w-4 h-4" />
                  Refresh
                </button>

                <a
                  href={`/api/elara/events/csv?event_type=${encodeURIComponent(eventFilter)}&role=${encodeURIComponent(roleFilter)}`}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-white bg-[#111827] rounded-lg hover:bg-[#2563EB]"
                >
                  <Download className="w-4 h-4" />
                  Export CSV
                </a>
              </div>
            </div>

            <div className="overflow-x-auto rounded-xl border border-[#E5E7EB] bg-white">
              <table className="w-full text-left text-sm">
                <thead className="bg-[#FAFAF8] border-b border-[#E5E7EB] text-xs uppercase tracking-wide text-[#6B7280]">
                  <tr>
                    <th className="px-4 py-3">ID</th>
                    <th className="px-4 py-3">Event Type</th>
                    <th className="px-4 py-3">Person</th>
                    <th className="px-4 py-3">Zone</th>
                    <th className="px-4 py-3">Role</th>
                    <th className="px-4 py-3">Timestamp</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F3F4F6]">
                  {events.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-[#6B7280]">
                        No events match the selected filter.
                      </td>
                    </tr>
                  ) : (
                    events.map((ev) => (
                      <tr key={ev.id} className="hover:bg-[#FAFAF8]">
                        <td className="px-4 py-2.5 font-mono text-xs text-[#6B7280]">{ev.id}</td>
                        <td className="px-4 py-2.5 font-medium text-[#111827]">{ev.event_type}</td>
                        <td className="px-4 py-2.5 text-[#374151]">{ev.person_id}</td>
                        <td className="px-4 py-2.5 text-[#4B5563]">{ev.zone}</td>
                        <td className="px-4 py-2.5">
                          <span className="inline-block rounded-md bg-[#F3F4F6] px-2 py-0.5 text-xs font-medium text-[#111827]">
                            {ev.role || 'customer'}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 font-mono text-xs text-[#6B7280]">
                          {ev.timestamp}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </div>
    </main>
  );
}
