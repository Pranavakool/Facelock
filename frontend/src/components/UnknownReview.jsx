import React, { useEffect, useState } from 'react';
import { EyeOff, Trash2, Calendar, ShieldAlert, Award, RefreshCw } from 'lucide-react';
import api from '../api';

export default function UnknownReview() {
  const [faces, setFaces] = useState([]);
  const [loading, setLoading] = useState(true);

  // Set backend base URL for images serving
  const backendBaseUrl = (import.meta.env.VITE_API_URL || 'http://localhost:8000/api').replace('/api', '');

  useEffect(() => {
    fetchUnknownFaces();
  }, []);

  const fetchUnknownFaces = async () => {
    try {
      setLoading(true);
      const res = await api.get('/unknown');
      setFaces(res.data.faces);
    } catch (err) {
      console.error('Failed to load unknown faces:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleDismiss = async (faceId) => {
    try {
      await api.put(`/unknown/${faceId}/dismiss`);
      setFaces(prev => prev.filter(f => f.id !== faceId));
    } catch (err) {
      alert('Failed to dismiss face: ' + err.message);
    }
  };

  const handleDelete = async (faceId) => {
    if (!window.confirm('Are you sure you want to delete this captured unknown face image permanently?')) return;
    try {
      await api.delete(`/unknown/${faceId}`);
      setFaces(prev => prev.filter(f => f.id !== faceId));
    } catch (err) {
      alert('Failed to delete face: ' + err.message);
    }
  };

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Header */}
      <div>
        <h1 className="text-3xl font-extrabold text-white">Review Unknown Faces</h1>
        <p className="text-slate-400">Review snapshots of unrecognized individuals captured by classroom cameras.</p>
      </div>

      {loading ? (
        <div className="flex h-60 items-center justify-center">
          <div className="h-12 w-12 animate-spin rounded-full border-4 border-blue-500 border-t-transparent"></div>
        </div>
      ) : faces.length > 0 ? (
        /* Grid of Unknown Faces */
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
          {faces.map((face) => (
            <div key={face.id} className="glass-panel rounded-xl border border-slate-800 overflow-hidden flex flex-col justify-between">
              {/* Snapshot image crop */}
              <div className="relative aspect-square bg-slate-950 flex items-center justify-center border-b border-slate-800">
                <img 
                  src={`${backendBaseUrl}/uploads/${face.image_path}`} 
                  alt="Unknown Face Capture"
                  className="h-full w-full object-cover"
                  onError={(e) => {
                    // Fallback in case of image load failure
                    e.target.src = "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=150&q=80";
                  }}
                />
                <span className="absolute top-2 right-2 bg-slate-950/80 border border-slate-800 text-[10px] font-semibold text-rose-400 px-2 py-0.5 rounded flex items-center gap-1.5 backdrop-blur-sm">
                  <ShieldAlert className="h-3 w-3 text-rose-400" />
                  UNRECOGNIZED
                </span>
              </div>

              {/* Snapshot Details */}
              <div className="p-4 space-y-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-xs text-slate-400">
                    <Calendar className="h-3.5 w-3.5 text-slate-500" />
                    <span>{new Date(face.timestamp).toLocaleString()}</span>
                  </div>
                  <div className="flex items-center gap-2 text-xs text-slate-400">
                    <Award className="h-3.5 w-3.5 text-slate-500" />
                    <span>Best Score: <strong className="text-slate-300">{face.confidence.toFixed(1)}%</strong></span>
                  </div>
                </div>

                {/* Actions */}
                <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-800">
                  <button
                    onClick={() => handleDismiss(face.id)}
                    className="flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-lg bg-slate-850 hover:bg-slate-800 border border-slate-800 text-slate-300 text-xs font-semibold transition"
                  >
                    <EyeOff className="h-3.5 w-3.5" />
                    Dismiss
                  </button>
                  <button
                    onClick={() => handleDelete(face.id)}
                    className="flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-lg bg-rose-600/10 hover:bg-rose-600/20 border border-rose-500/20 text-rose-400 text-xs font-semibold transition"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : (
        /* Empty State */
        <div className="glass-panel border border-slate-800 rounded-xl p-12 text-center max-w-md mx-auto space-y-3">
          <div className="h-12 w-12 rounded-full bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center mx-auto">
            <Award className="h-6 w-6 text-emerald-400" />
          </div>
          <h3 className="text-white font-semibold text-lg">No Pending Reviews</h3>
          <p className="text-slate-400 text-sm">All captured unknown face logs have been processed or dismissed.</p>
          <button 
            onClick={fetchUnknownFaces} 
            className="mt-4 bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold py-2 px-4 rounded-lg inline-flex items-center gap-1.5"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh List
          </button>
        </div>
      )}
    </div>
  );
}
