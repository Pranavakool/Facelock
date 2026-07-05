import React, { useEffect, useRef, useState } from 'react';
import { Camera, Play, Square, MapPin, BookOpen, User, RefreshCw } from 'lucide-react';
import api from '../api';

export default function LiveRecognition() {
  const [active, setActive] = useState(false);
  const [subjects, setSubjects] = useState([]);
  const [selectedSubject, setSelectedSubject] = useState('');
  const [location, setLocation] = useState('Main Gate');
  const [fps, setFps] = useState(0);
  const [recognitionLogs, setRecognitionLogs] = useState([]);

  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const wsRef = useRef(null);
  const activeRef = useRef(active);

  // Keep ref up to date for the requestAnimationFrame loop
  useEffect(() => {
    activeRef.current = active;
  }, [active]);

  // Load subjects lists
  useEffect(() => {
    api.get('/subjects')
      .then((res) => {
        setSubjects(res.data);
        if (res.data.length > 0) setSelectedSubject(res.data[0].id);
      })
      .catch((err) => console.error('Failed to load subjects:', err));
  }, []);

  // Handle webcam start / stop
  const startCamera = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: 640, height: 480, facingMode: 'user' },
        audio: false
      });
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.play();
        setActive(true);
        initWebSocket();
      }
    } catch (err) {
      alert('Failed to access camera: ' + err.message);
    }
  };

  const stopCamera = () => {
    setActive(false);
    
    // Stop video streams
    if (videoRef.current && videoRef.current.srcObject) {
      videoRef.current.srcObject.getTracks().forEach(track => track.stop());
      videoRef.current.srcObject = null;
    }
    
    // Close websocket
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }

    // Clear overlay canvas
    if (canvasRef.current) {
      const ctx = canvasRef.current.getContext('2d');
      ctx.clearRect(0, 0, canvasRef.current.width, canvasRef.current.height);
    }
    setFps(0);
  };

  // Initialize Real-time WebSocket connection
  const initWebSocket = () => {
    const wsUrl = (import.meta.env.VITE_WS_URL || 'ws://localhost:8000/api') + '/ws/recognize';
    const ws = new WebSocket(wsUrl);
    wsRef.current = ws;

    ws.onopen = () => {
      console.log('WebSocket stream connection established.');
      sendFramesLoop();
    };

    ws.onmessage = (event) => {
      const data = JSON.parse(event.data);
      if (data.error) {
        console.error('WS Server Error:', data.error);
        return;
      }
      
      setFps(data.fps || 0);
      drawBoundingBoxes(data.faces || []);
      
      // Update check-in logs overlay
      data.faces?.forEach(face => {
        if (face.matched && face.attendance_status === 'marked_now') {
          const logEntry = {
            id: Date.now() + Math.random(),
            name: face.name,
            roll_number: face.roll_number,
            time: new Date().toLocaleTimeString(),
            confidence: face.confidence
          };
          setRecognitionLogs(prev => [logEntry, ...prev.slice(0, 4)]);
        }
      });
    };

    ws.onclose = () => {
      console.log('WebSocket stream closed.');
      if (activeRef.current) {
        // Attempt reconnect if camera should still be active
        setTimeout(initWebSocket, 2000);
      }
    };
  };

  // Grab frames and send through WebSocket at 10 FPS
  const sendFramesLoop = () => {
    if (!activeRef.current || !wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;

    const video = videoRef.current;
    if (video && video.readyState === video.HAVE_ENOUGH_DATA) {
      // Draw frame to an offscreen canvas to convert to JPEG base64
      const offscreenCanvas = document.createElement('canvas');
      offscreenCanvas.width = 320; // Downscale frame for fast network transmission
      offscreenCanvas.height = 240;
      
      const ctx = offscreenCanvas.getContext('2d');
      ctx.drawImage(video, 0, 0, offscreenCanvas.width, offscreenCanvas.height);
      
      const base64Img = offscreenCanvas.toDataURL('image/jpeg', 0.6); // 60% quality compression
      
      const payload = {
        image: base64Img,
        subject_id: selectedSubject ? parseInt(selectedSubject) : null,
        location: location
      };
      
      wsRef.current.send(JSON.stringify(payload));
    }
    
    // Throttle loop: run approximately every 100ms (10 FPS)
    setTimeout(() => {
      requestAnimationFrame(sendFramesLoop);
    }, 100);
  };

  // Draw face overlays on screen canvas
  const drawBoundingBoxes = (faces) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    
    // Clear last frames
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    faces.forEach(face => {
      const [x, y, w, h] = face.box;
      const { matched, name, confidence, reason } = face;

      // Draw bounding box
      ctx.strokeStyle = matched ? '#10B981' : '#EF4444'; // Green for match, Red for unknown
      ctx.lineWidth = 3;
      ctx.strokeRect(x, y, w, h);

      // Draw text label container
      ctx.fillStyle = matched ? 'rgba(16, 185, 129, 0.85)' : 'rgba(239, 68, 68, 0.85)';
      ctx.font = 'bold 12px Outfit, sans-serif';
      const labelText = matched ? `${name} (${confidence.toFixed(1)}%)` : `${name}`;
      const textWidth = ctx.measureText(labelText).width;
      
      // Draw background tag for readability
      ctx.fillRect(x - 1, y - 22, textWidth + 12, 20);
      
      // Draw label text
      ctx.fillStyle = '#FFFFFF';
      ctx.fillText(labelText, x + 5, y - 7);

      // If quality check failed, display reason below box
      if (reason && reason !== 'OK' && reason !== 'Cosine similarity below threshold') {
        ctx.fillStyle = 'rgba(239, 68, 68, 0.85)';
        ctx.font = '10px sans-serif';
        ctx.fillRect(x - 1, y + h + 2, ctx.measureText(reason).width + 8, 15);
        ctx.fillStyle = '#FFFFFF';
        ctx.fillText(reason, x + 3, y + h + 13);
      }
    });
  };

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Header */}
      <div>
        <h1 className="text-3xl font-extrabold text-white">Live Face Recognition</h1>
        <p className="text-slate-400">Stream camera feed and mark attendance instantly via real-time matching.</p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-4">
        {/* Settings & Parameters Column */}
        <div className="glass-panel rounded-xl p-5 border space-y-4 h-fit">
          <h2 className="text-md font-bold text-white mb-2 flex items-center gap-2">
            <Camera className="h-5 w-5 text-blue-500" />
            Config Parameters
          </h2>

          {/* Subject Selector */}
          <div>
            <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider block mb-1">Mark Attendance For</label>
            <div className="relative">
              <select 
                value={selectedSubject} 
                onChange={(e) => setSelectedSubject(e.target.value)}
                disabled={active}
                className="w-full bg-slate-900 border border-slate-800 rounded-lg py-2 px-3 text-white text-sm focus:outline-none focus:border-blue-500 disabled:opacity-50"
              >
                <option value="">General Daily Check-In</option>
                {subjects.map(sub => (
                  <option key={sub.id} value={sub.id}>{sub.code} - {sub.name}</option>
                ))}
              </select>
              <BookOpen className="absolute right-3 top-2.5 h-4 w-4 text-slate-500 pointer-events-none" />
            </div>
          </div>

          {/* Location Selector */}
          <div>
            <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider block mb-1">Check-In Location</label>
            <div className="relative">
              <input 
                type="text" 
                value={location} 
                onChange={(e) => setLocation(e.target.value)}
                disabled={active}
                className="w-full bg-slate-900 border border-slate-800 rounded-lg py-2 px-3 text-white text-sm focus:outline-none focus:border-blue-500 disabled:opacity-50"
                placeholder="e.g. Main Gate, Hall-B"
              />
              <MapPin className="absolute right-3 top-2.5 h-4 w-4 text-slate-500 pointer-events-none" />
            </div>
          </div>

          {/* Quick controls */}
          <div className="pt-4 border-t border-slate-800">
            {!active ? (
              <button
                onClick={startCamera}
                className="w-full bg-blue-600 hover:bg-blue-700 text-white font-semibold py-2.5 px-4 rounded-lg flex items-center justify-center gap-2 shadow-lg transition duration-200"
              >
                <Play className="h-4 w-4 fill-white" />
                Initialize Feed
              </button>
            ) : (
              <button
                onClick={stopCamera}
                className="w-full bg-rose-600 hover:bg-rose-700 text-white font-semibold py-2.5 px-4 rounded-lg flex items-center justify-center gap-2 shadow-lg transition duration-200"
              >
                <Square className="h-4 w-4 fill-white" />
                Disconnect Feed
              </button>
            )}
          </div>
        </div>

        {/* Video Camera Column */}
        <div className="lg:col-span-2 space-y-4">
          <div className="relative glass-panel rounded-xl border overflow-hidden aspect-video bg-slate-900 flex items-center justify-center">
            {/* Webcam video component */}
            <video 
              ref={videoRef} 
              width="640" 
              height="480" 
              className="absolute top-0 left-0 w-full h-full object-cover scale-x-[-1]" // horizontal mirror
              muted 
              playsInline 
            />

            {/* Drawing overlay canvas */}
            <canvas 
              ref={canvasRef} 
              width="640" 
              height="480" 
              className="absolute top-0 left-0 w-full h-full pointer-events-none scale-x-[-1]" // horizontal mirror to match video
            />

            {/* Inactive overlay screen */}
            {!active && (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950/70 z-10 space-y-3">
                <div className="p-4 bg-slate-900 border border-slate-800 rounded-full animate-pulse">
                  <Camera className="h-10 w-10 text-slate-500" />
                </div>
                <div className="text-center">
                  <h3 className="text-white font-semibold text-lg">Webcam Feed Inactive</h3>
                  <p className="text-slate-400 text-sm mt-1">Configure options and click 'Initialize Feed' to begin.</p>
                </div>
              </div>
            )}

            {/* Active stats bar */}
            {active && (
              <div className="absolute top-3 left-3 bg-slate-950/80 border border-slate-800 px-3 py-1.5 rounded-lg flex items-center gap-4 text-xs z-10 backdrop-blur-md">
                <span className="flex items-center gap-1.5 text-emerald-400">
                  <span className="h-2.5 w-2.5 rounded-full bg-emerald-400 animate-ping"></span>
                  CONNECTED
                </span>
                <span className="text-slate-400">|</span>
                <span className="text-slate-300 font-semibold">FPS: {fps}</span>
              </div>
            )}
          </div>
        </div>

        {/* Real-time Detections feed column */}
        <div className="glass-panel rounded-xl p-5 border space-y-4 h-fit">
          <h2 className="text-md font-bold text-white mb-2 flex items-center gap-2">
            <RefreshCw className="h-4 w-4 text-emerald-500 animate-spin" />
            Detected Check-Ins
          </h2>

          <div className="space-y-3 max-h-80 overflow-y-auto pr-1">
            {recognitionLogs.length > 0 ? (
              recognitionLogs.map(log => (
                <div key={log.id} className="bg-slate-900/60 border border-slate-800/80 rounded-lg p-3 space-y-1.5 animate-slideIn">
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-slate-400">{log.time}</span>
                    <span className="bg-green-500/10 text-green-400 text-[10px] font-semibold border border-green-500/20 px-2 py-0.5 rounded-full">
                      MARKED
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <User className="h-4 w-4 text-blue-400" />
                    <span className="text-sm font-bold text-white truncate">{log.name}</span>
                  </div>
                  <div className="text-xs text-slate-400 flex items-center justify-between">
                    <span>Roll: {log.roll_number}</span>
                    <span className="font-semibold text-blue-400">{log.confidence.toFixed(1)}% match</span>
                  </div>
                </div>
              ))
            ) : (
              <div className="py-8 text-center text-slate-500 text-sm">
                No students checked in during this session yet.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
