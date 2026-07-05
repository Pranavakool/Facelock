import React, { useEffect, useState, useRef } from 'react';
import { UserPlus, Search, Edit2, Trash2, Camera, Upload, X, ShieldAlert } from 'lucide-react';
import api, { authService } from '../api';

export default function Students() {
  const [students, setStudents] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [search, setSearch] = useState('');
  const [selectedDept, setSelectedDept] = useState('');
  const [loading, setLoading] = useState(true);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  
  // Modals
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editingStudent, setEditingStudent] = useState(null);

  // Form Fields
  const [name, setName] = useState('');
  const [rollNumber, setRollNumber] = useState('');
  const [deptId, setDeptId] = useState('');
  const [enrollMethod, setEnrollMethod] = useState('upload'); // 'upload' or 'webcam'
  const [selectedFiles, setSelectedFiles] = useState([]);
  const [webcamActive, setWebcamActive] = useState(false);
  const [capturedImages, setCapturedImages] = useState([]); // list of base64 images

  const videoRef = useRef(null);
  const limit = 10;
  const isAdmin = authService.isAdmin();

  useEffect(() => {
    fetchStudents();
  }, [search, selectedDept, page]);

  useEffect(() => {
    api.get('/departments')
      .then((res) => {
        setDepartments(res.data);
        if (res.data.length > 0) setDeptId(res.data[0].id);
      })
      .catch((err) => console.error('Failed to load departments:', err));
  }, []);

  const fetchStudents = async () => {
    try {
      setLoading(true);
      const res = await api.get('/students', {
        params: {
          search,
          department_id: selectedDept || undefined,
          skip: page * limit,
          limit
        }
      });
      setStudents(res.data.students);
      setTotal(res.data.total);
    } catch (err) {
      console.error('Failed to fetch students:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleFileChange = (e) => {
    setSelectedFiles(Array.from(e.target.files));
  };

  // Webcam Capture Helpers
  const startEnrollWebcam = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { width: 400, height: 300 } });
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.play();
        setWebcamActive(true);
      }
    } catch (err) {
      alert('Failed to access camera: ' + err.message);
    }
  };

  const stopEnrollWebcam = () => {
    if (videoRef.current && videoRef.current.srcObject) {
      videoRef.current.srcObject.getTracks().forEach(track => track.stop());
      videoRef.current.srcObject = null;
    }
    setWebcamActive(false);
  };

  const capturePhoto = () => {
    const video = videoRef.current;
    if (video) {
      const canvas = document.createElement('canvas');
      canvas.width = 400;
      canvas.height = 300;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const base64 = canvas.toDataURL('image/jpeg');
      setCapturedImages(prev => [...prev, base64]);
    }
  };

  const removeCapturedPhoto = (index) => {
    setCapturedImages(prev => prev.filter((_, idx) => idx !== index));
  };

  // Register Student Submit
  const handleRegisterSubmit = async (e) => {
    e.preventDefault();
    if (!name || !rollNumber || !deptId) return;

    const formData = new FormData();
    formData.append('name', name);
    formData.append('roll_number', rollNumber);
    formData.append('department_id', deptId);

    if (enrollMethod === 'upload') {
      if (selectedFiles.length === 0) {
        alert('Please select at least one face photo.');
        return;
      }
      selectedFiles.forEach((file) => {
        formData.append('files', file);
      });
    } else {
      if (capturedImages.length === 0) {
        alert('Please capture at least one face snapshot.');
        return;
      }
      // Convert base64 frames back to file blobs
      for (let i = 0; i < capturedImages.length; i++) {
        const res = await fetch(capturedImages[i]);
        const blob = await res.blob();
        formData.append('files', new File([blob], `captured_face_${i}.jpg`, { type: 'image/jpeg' }));
      }
    }

    try {
      setLoading(true);
      await api.post('/students/register', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      alert('Student registered successfully.');
      closeAddModal();
      fetchStudents();
    } catch (err) {
      const detail = err.response?.data?.detail;
      const message = typeof detail === 'object' ? detail.message : (detail || err.message);
      const errors = typeof detail === 'object' && detail.errors ? '\n' + detail.errors.join('\n') : '';
      alert(`Registration Failed: ${message}${errors}`);
    } finally {
      setLoading(false);
    }
  };

  // Edit Student Submit
  const handleEditSubmit = async (e) => {
    e.preventDefault();
    const formData = new FormFormObjectStub();
    const editFormData = new FormData();
    editFormData.append('name', name);
    editFormData.append('department_id', deptId);
    editFormData.append('status', editingStudent.status);

    try {
      await api.put(`/students/${editingStudent.id}`, editFormData);
      alert('Student updated successfully.');
      closeEditModal();
      fetchStudents();
    } catch (err) {
      alert('Failed to update student: ' + (err.response?.data?.detail || err.message));
    }
  };

  // Delete Student
  const handleDeleteStudent = async (studentId) => {
    if (!window.confirm('Are you absolutely sure you want to delete this student? All associated face vectors and attendance logs will be permanently deleted.')) return;
    try {
      await api.delete(`/students/${studentId}`);
      alert('Student record deleted.');
      fetchStudents();
    } catch (err) {
      alert('Deletion failed: ' + (err.response?.data?.detail || err.message));
    }
  };

  const openAddModal = () => {
    setName('');
    setRollNumber('');
    setSelectedFiles([]);
    setCapturedImages([]);
    setIsAddModalOpen(true);
  };

  const closeAddModal = () => {
    stopEnrollWebcam();
    setIsAddModalOpen(false);
  };

  const openEditModal = (student) => {
    setEditingStudent(student);
    setName(student.name);
    setDeptId(student.department_id);
    setIsEditModalOpen(true);
  };

  const closeEditModal = () => {
    setIsEditModalOpen(false);
    setEditingStudent(null);
  };

  // Helper constructor class for mock validation
  class FormFormObjectStub {}

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold text-white">Student Directory</h1>
          <p className="text-slate-400 font-sans">Manage student enrollment, register new faces, and view recognition details.</p>
        </div>
        {isAdmin && (
          <button
            onClick={openAddModal}
            className="bg-blue-600 hover:bg-blue-700 text-white font-semibold py-2 px-4 rounded-lg flex items-center gap-2 shadow-lg transition duration-200 w-fit self-start sm:self-center"
          >
            <UserPlus className="h-5 w-5" />
            Register Student
          </button>
        )}
      </div>

      {/* Query Filters */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4 bg-slate-900/40 p-4 rounded-xl border border-slate-800">
        {/* Search */}
        <div className="relative md:col-span-2">
          <input
            type="text"
            placeholder="Search by student name or roll number..."
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(0); }}
            className="w-full bg-slate-950 border border-slate-800 rounded-lg py-2 pl-10 pr-4 text-white text-sm focus:outline-none focus:border-blue-500"
          />
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
        </div>
        {/* Department filter */}
        <div className="relative">
          <select
            value={selectedDept}
            onChange={(e) => { setSelectedDept(e.target.value); setPage(0); }}
            className="w-full bg-slate-950 border border-slate-800 rounded-lg py-2 px-3 text-white text-sm focus:outline-none focus:border-blue-500"
          >
            <option value="">All Departments</option>
            {departments.map(dept => (
              <option key={dept.id} value={dept.id}>{dept.name}</option>
            ))}
          </select>
        </div>
      </div>

      {/* Directory Table */}
      <div className="glass-panel rounded-xl border overflow-hidden">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-800 bg-slate-900/50 text-slate-400 text-xs font-semibold uppercase tracking-wider">
              <th className="py-3 pl-4">Roll Number</th>
              <th className="py-3">Name</th>
              <th className="py-3">Department</th>
              <th className="py-3 text-center">Faces Enrolled</th>
              <th className="py-3 text-center">Status</th>
              {isAdmin && <th className="py-3 pr-4 text-right">Actions</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/50 text-sm">
            {students.length > 0 ? (
              students.map((student) => (
                <tr key={student.id} className="hover:bg-slate-800/20 transition-colors">
                  <td className="py-3 pl-4 font-mono font-semibold text-slate-300">{student.roll_number}</td>
                  <td className="py-3 font-semibold text-white">{student.name}</td>
                  <td className="py-3 text-slate-400">{student.department_name}</td>
                  <td className="py-3 text-center font-semibold text-blue-400">{student.faces_count}</td>
                  <td className="py-3 text-center">
                    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold ${
                      student.status === 'active' 
                        ? 'bg-green-500/10 text-green-400 border border-green-500/20' 
                        : 'bg-slate-500/10 text-slate-400 border border-slate-500/20'
                    }`}>
                      {student.status.toUpperCase()}
                    </span>
                  </td>
                  {isAdmin && (
                    <td className="py-3 pr-4 text-right space-x-2">
                      <button 
                        onClick={() => openEditModal(student)}
                        className="p-1.5 text-blue-400 hover:text-white bg-blue-500/10 border border-blue-500/20 rounded hover:bg-blue-500 transition-colors"
                      >
                        <Edit2 className="h-4 w-4" />
                      </button>
                      <button 
                        onClick={() => handleDeleteStudent(student.id)}
                        className="p-1.5 text-rose-400 hover:text-white bg-rose-500/10 border border-rose-500/20 rounded hover:bg-rose-500 transition-colors"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  )}
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan="6" className="py-12 text-center text-slate-500">
                  {loading ? 'Fetching student logs...' : 'No student records matching your query.'}
                </td>
              </tr>
            )}
          </tbody>
        </table>

        {/* Pagination */}
        <div className="bg-slate-900/30 border-t border-slate-800 px-4 py-3 flex items-center justify-between">
          <div className="text-xs text-slate-400">
            Showing <span className="font-semibold text-white">{page * limit + 1}</span> to{' '}
            <span className="font-semibold text-white">{Math.min((page + 1) * limit, total)}</span> of{' '}
            <span className="font-semibold text-white">{total}</span> students
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => setPage(p => Math.max(0, p - 1))}
              disabled={page === 0}
              className="bg-slate-800 hover:bg-slate-700 disabled:opacity-30 text-white text-xs font-semibold py-1.5 px-3 rounded transition"
            >
              Prev
            </button>
            <button
              onClick={() => setPage(p => ((p + 1) * limit < total ? p + 1 : p))}
              disabled={(page + 1) * limit >= total}
              className="bg-slate-800 hover:bg-slate-700 disabled:opacity-30 text-white text-xs font-semibold py-1.5 px-3 rounded transition"
            >
              Next
            </button>
          </div>
        </div>
      </div>

      {/* Register Student Modal */}
      {isAddModalOpen && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center p-4 z-50 overflow-y-auto backdrop-blur-sm">
          <div className="bg-slate-900 border border-slate-800 rounded-xl max-w-lg w-full overflow-hidden animate-slideIn">
            {/* Title Bar */}
            <div className="bg-slate-800/50 border-b border-slate-800 px-6 py-4 flex items-center justify-between">
              <h3 className="text-lg font-bold text-white flex items-center gap-2">
                <UserPlus className="h-5 w-5 text-blue-500" />
                Register New Student
              </h3>
              <button onClick={closeAddModal} className="text-slate-400 hover:text-white">
                <X className="h-5 w-5" />
              </button>
            </div>
            {/* Content Body */}
            <form onSubmit={handleRegisterSubmit} className="p-6 space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider block mb-1">Full Name</label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg py-2 px-3 text-white text-sm focus:outline-none focus:border-blue-500"
                    placeholder="John Doe"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider block mb-1">Roll Number</label>
                  <input
                    type="text"
                    required
                    value={rollNumber}
                    onChange={(e) => setRollNumber(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg py-2 px-3 text-white text-sm focus:outline-none focus:border-blue-500"
                    placeholder="CSE-2026-042"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider block mb-1">Department</label>
                <select
                  value={deptId}
                  onChange={(e) => setDeptId(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg py-2 px-3 text-white text-sm focus:outline-none focus:border-blue-500"
                >
                  {departments.map(dept => (
                    <option key={dept.id} value={dept.id}>{dept.name}</option>
                  ))}
                </select>
              </div>

              {/* Face Enrollment Tab Control */}
              <div className="pt-2">
                <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider block mb-2">Face Enrollment Source</label>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => { setEnrollMethod('upload'); stopEnrollWebcam(); }}
                    className={`flex-1 py-2 px-4 rounded-lg border text-sm font-semibold flex items-center justify-center gap-2 transition ${
                      enrollMethod === 'upload' 
                        ? 'bg-blue-600/10 border-blue-500 text-blue-400' 
                        : 'bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-700'
                    }`}
                  >
                    <Upload className="h-4 w-4" />
                    Upload Photos
                  </button>
                  <button
                    type="button"
                    onClick={() => { setEnrollMethod('webcam'); startEnrollWebcam(); }}
                    className={`flex-1 py-2 px-4 rounded-lg border text-sm font-semibold flex items-center justify-center gap-2 transition ${
                      enrollMethod === 'webcam' 
                        ? 'bg-blue-600/10 border-blue-500 text-blue-400' 
                        : 'bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-700'
                    }`}
                  >
                    <Camera className="h-4 w-4" />
                    Webcam Capture
                  </button>
                </div>
              </div>

              {/* Upload UI */}
              {enrollMethod === 'upload' ? (
                <div className="border border-dashed border-slate-800 rounded-lg p-6 bg-slate-950 text-center flex flex-col items-center justify-center space-y-2">
                  <Upload className="h-8 w-8 text-slate-500" />
                  <span className="text-sm font-semibold text-slate-300">Select face photos</span>
                  <span className="text-xs text-slate-500">Provide multiple front view photos for high matching accuracy.</span>
                  <input
                    type="file"
                    multiple
                    accept="image/*"
                    onChange={handleFileChange}
                    className="pt-2 text-xs text-slate-400 file:mr-4 file:py-1 file:px-3 file:rounded-md file:border-0 file:text-xs file:font-semibold file:bg-blue-500/10 file:text-blue-400 hover:file:bg-blue-500/20"
                  />
                  {selectedFiles.length > 0 && (
                    <div className="text-xs text-emerald-400 mt-2 font-semibold">
                      {selectedFiles.length} file(s) selected
                    </div>
                  )}
                </div>
              ) : (
                /* Webcam Enrollment UI */
                <div className="space-y-3">
                  <div className="relative border border-slate-800 rounded-lg overflow-hidden aspect-[4/3] bg-slate-950 flex items-center justify-center">
                    <video
                      ref={videoRef}
                      width="400"
                      height="300"
                      className="absolute inset-0 w-full h-full object-cover scale-x-[-1]"
                      muted
                      playsInline
                    />
                    {!webcamActive && (
                      <button
                        type="button"
                        onClick={startEnrollWebcam}
                        className="bg-blue-600 hover:bg-blue-700 text-white font-semibold py-1.5 px-3 rounded text-xs z-10"
                      >
                        Enable Webcam
                      </button>
                    )}
                    {webcamActive && (
                      <button
                        type="button"
                        onClick={capturePhoto}
                        className="absolute bottom-3 left-1/2 -translate-x-1/2 bg-blue-600 hover:bg-blue-700 border-2 border-white/30 h-12 w-12 rounded-full flex items-center justify-center shadow-lg transition active:scale-95 z-10"
                      >
                        <Camera className="h-5 w-5 text-white" />
                      </button>
                    )}
                  </div>

                  {/* Previews of Captured Snapshots */}
                  {capturedImages.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="text-xs text-slate-400 uppercase tracking-wider font-semibold">Captured snapshots ({capturedImages.length})</div>
                      <div className="flex gap-2 overflow-x-auto py-1">
                        {capturedImages.map((src, index) => (
                          <div key={index} className="relative h-14 w-18 border border-slate-800 rounded overflow-hidden flex-shrink-0">
                            <img src={src} className="h-full w-full object-cover" />
                            <button
                              type="button"
                              onClick={() => removeCapturedPhoto(index)}
                              className="absolute top-0.5 right-0.5 p-0.5 bg-rose-600 text-white rounded-full hover:bg-rose-700"
                            >
                              <X className="h-2.5 w-2.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Submit Buttons */}
              <div className="pt-4 border-t border-slate-800 flex justify-end gap-3 text-sm">
                <button
                  type="button"
                  onClick={closeAddModal}
                  className="bg-slate-800 hover:bg-slate-700 text-white font-semibold py-2 px-4 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-semibold py-2 px-4 rounded-lg shadow-lg flex items-center gap-2"
                >
                  Register
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Student Modal */}
      {isEditModalOpen && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center p-4 z-50 backdrop-blur-sm">
          <div className="bg-slate-900 border border-slate-800 rounded-xl max-w-md w-full overflow-hidden animate-slideIn">
            <div className="bg-slate-800/50 border-b border-slate-800 px-6 py-4 flex items-center justify-between">
              <h3 className="text-lg font-bold text-white flex items-center gap-2">
                <Edit2 className="h-5 w-5 text-blue-500" />
                Edit Student Details
              </h3>
              <button onClick={closeEditModal} className="text-slate-400 hover:text-white">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleEditSubmit} className="p-6 space-y-4">
              <div>
                <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider block mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg py-2 px-3 text-white text-sm focus:outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider block mb-1">Department</label>
                <select
                  value={deptId}
                  onChange={(e) => setDeptId(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg py-2 px-3 text-white text-sm focus:outline-none focus:border-blue-500"
                >
                  {departments.map(dept => (
                    <option key={dept.id} value={dept.id}>{dept.name}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider block mb-1">Status</label>
                <select
                  value={editingStudent.status}
                  onChange={(e) => setEditingStudent({ ...editingStudent, status: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg py-2 px-3 text-white text-sm focus:outline-none focus:border-blue-500"
                >
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                </select>
              </div>

              <div className="pt-4 border-t border-slate-800 flex justify-end gap-3 text-sm">
                <button
                  type="button"
                  onClick={closeEditModal}
                  className="bg-slate-800 hover:bg-slate-700 text-white font-semibold py-2 px-4 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="bg-blue-600 hover:bg-blue-700 text-white font-semibold py-2 px-4 rounded-lg shadow-lg"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
