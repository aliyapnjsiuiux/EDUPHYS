import React, { useEffect, useState } from 'react';
import { Eye, FileAudio, FileImage, FileVideo, Plus, Save, Trash2 } from 'lucide-react';
import api from '../lib/api';
import { PageTitle } from '../components/Layout';
import { LessonMedia } from './Learning';
import './learning.css';

const emptyForm = { title: '', topic: 'glb', content: '', status: 'draf' };
const maxFileSize = 50 * 1024 * 1024;

function mediaIcon(type) {
  if (type === 'image') return <FileImage size={16} />;
  if (type === 'audio') return <FileAudio size={16} />;
  return <FileVideo size={16} />;
}

export default function MaterialManager() {
  const [items, setItems] = useState([]);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState('');
  const [previewItem, setPreviewItem] = useState(null);
  const [previewForm, setPreviewForm] = useState(false);
  const [file, setFile] = useState(null);
  const [altText, setAltText] = useState('');
  const [caption, setCaption] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  async function loadItems() {
    setError('');
    try {
      const { data } = await api.get('/teacher/materials');
      setItems(data.items || []);
      return data.items || [];
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Materi guru tidak dapat dimuat.');
      return null;
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadItems();
  }, []);

  function startNew() {
    setForm(emptyForm);
    setEditingId('');
    setPreviewItem(null);
    setPreviewForm(false);
    setFile(null);
    setAltText('');
    setCaption('');
    setMessage('');
    setError('');
  }

  function selectItem(item) {
    setPreviewItem(item);
    setPreviewForm(false);
    setFile(null);
    setAltText('');
    setCaption('');
    setMessage('');
    setError('');
    if (!item.owned) {
      setEditingId('');
      setForm(emptyForm);
      setMessage('Materi bawaan bersifat hanya-baca. Buat materi baru untuk menambahkan konten.');
      return;
    }
    setEditingId(item.id);
    setForm({ title: item.title, topic: item.topic, content: item.content, status: item.status });
  }

  function selectFile(selected) {
    setFile(selected);
    setError('');
    if (!selected) return;
    if (selected.size > maxFileSize) {
      setError('Ukuran file maksimal 50 MB. Pilih file yang lebih kecil.');
      setFile(null);
      return;
    }
    if (selected.type.startsWith('image/')) {
      setAltText('');
      setCaption('');
    }
  }

  async function uploadMedia(materialId) {
    if (!file) return;
    const formData = new FormData();
    formData.append('file', file);
    formData.append('altText', altText);
    formData.append('caption', caption);
    await api.post(`/teacher/materials/${materialId}/media`, formData);
  }

  async function saveMaterial(event) {
    event.preventDefault();
    setMessage('');
    setError('');
    if (file && form.status === 'arsip') {
      setError('Media tidak dapat ditambahkan ke materi yang berstatus arsip.');
      return;
    }
    let materialId = editingId;
    try {
      if (editingId) {
        await api.patch(`/teacher/materials/${editingId}`, form);
      } else {
        const { data } = await api.post('/teacher/materials', {
          title: form.title,
          topic: form.topic,
          content: form.content,
        });
        materialId = data.id;
        setEditingId(materialId);
      }

      if (form.status !== 'draf') {
        await api.patch(`/teacher/materials/${materialId}`, form);
      }
      if (file) await uploadMedia(materialId);

      setMessage(form.status === 'terbit' ? 'Materi disimpan dan diterbitkan.' : 'Materi disimpan sebagai draf.');
      setFile(null);
      setPreviewItem(null);
      await loadItems();
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Materi tersimpan sebagian atau gagal disimpan. Periksa kembali status dan unggahan media.');
      await loadItems();
    }
  }

  async function deleteMaterial() {
    if (!editingId || !window.confirm('Hapus materi ini beserta media yang terhubung?')) return;
    setError('');
    setMessage('');
    try {
      await api.delete(`/teacher/materials/${editingId}`);
      setMessage('Materi dan media terkait berhasil dihapus.');
      startNew();
      await loadItems();
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Materi gagal dihapus.');
    }
  }

  async function deleteMedia(mediaId) {
    if (!editingId) return;
    setError('');
    try {
      await api.delete(`/teacher/materials/${editingId}/media/${mediaId}`);
      setMessage('Media berhasil dihapus.');
      const updatedItems = await loadItems();
      const updated = updatedItems?.find((item) => item.id === editingId);
      if (updated) setPreviewItem(updated);
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Media gagal dihapus.');
    }
  }

  function updateField(key, value) {
    setForm((current) => ({ ...current, [key]: value }));
    setPreviewForm(false);
  }

  const selectedMedia = items.find((item) => item.id === editingId)?.media || previewItem?.media || [];
  const selectedPreview = previewForm
    ? { id: editingId, title: form.title, content: form.content, media: selectedMedia }
    : previewItem;
  const selectedFileType = file?.type.split('/')[0];

  return (
    <div className="wrap page-wrap">
      <PageTitle eyebrow="PENGELOLAAN GURU" title="Kelola materi pembelajaran." description="Buat draf, tinjau pratinjau, unggah media, lalu terbitkan materi untuk tamu dan siswa." />
      {message && <p className="manager-feedback" role="status">{message}</p>}
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="manager-layout learning-manager-layout">
        <form className="manager-form" onSubmit={saveMaterial}>
          <div className="manager-heading">
            <h2>{editingId ? 'Ubah materi' : 'Materi baru'}</h2>
            <button type="button" className="button button-plain" onClick={startNew}><Plus size={15} /> Baru</button>
          </div>
          <label>Judul materi
            <input required maxLength="180" value={form.title} onChange={(event) => updateField('title', event.target.value)} />
          </label>
          <label>Topik
            <select value={form.topic} onChange={(event) => updateField('topic', event.target.value)}>
              <option value="glb">GLB</option>
              <option value="glbb">GLBB</option>
              <option value="parabola">Gerak parabola (pengayaan)</option>
            </select>
          </label>
          <label>Isi materi / penjelasan
            <textarea required maxLength="100000" rows="8" value={form.content} onChange={(event) => updateField('content', event.target.value)} />
          </label>
          <label>Status
            <select value={form.status} onChange={(event) => updateField('status', event.target.value)}>
              <option value="draf">Draf — hanya terlihat oleh guru pemilik</option>
              <option value="terbit">Terbit — dapat dibaca tamu dan siswa</option>
              <option value="arsip">Arsip — tidak tampil ke publik</option>
            </select>
          </label>

          <fieldset className="manager-upload">
            <legend>Media pembelajaran (maks. 50 MB)</legend>
            <label>Gambar, audio, atau video
              <input type="file" accept=".jpg,.jpeg,.png,.mp3,.mp4" onChange={(event) => selectFile(event.target.files?.[0] || null)} />
            </label>
            {file?.type.startsWith('image/') && (
              <label>Teks alternatif gambar
                <input required maxLength="255" value={altText} onChange={(event) => setAltText(event.target.value)} placeholder="Jelaskan isi gambar untuk pembaca layar" />
              </label>
            )}
            {selectedFileType === 'video' && (
              <label>Takarir video
                <textarea required maxLength="2000" rows="3" value={caption} onChange={(event) => setCaption(event.target.value)} placeholder="Tuliskan takarir video" />
              </label>
            )}
            <small>Format diterima JPG, PNG, MP3, MP4. File diperiksa kembali oleh backend.</small>
          </fieldset>

          <div className="manager-actions">
            <button className="button button-purple" type="submit"><Save size={15} /> Simpan materi</button>
            <button className="button button-plain" type="button" onClick={() => { setPreviewItem(null); setPreviewForm(true); }}><Eye size={15} /> Pratinjau</button>
            {editingId && <button className="button button-plain" type="button" onClick={deleteMaterial}><Trash2 size={15} /> Hapus</button>}
          </div>
        </form>

        <div className="manager-list">
          <h2>Daftar materi</h2>
          {loading && <p>Memuat dari server…</p>}
          {!loading && !items.length && <p>Belum ada materi yang tersimpan.</p>}
          {items.map((item) => (
            <button className={`manager-item manager-material-item${item.id === editingId ? ' selected' : ''}`} key={item.id} onClick={() => selectItem(item)}>
              <b>{item.title}</b>
              <small>{item.topic.toUpperCase()} · {item.status.toUpperCase()} · {item.owned ? 'Materi milikmu' : 'Materi bawaan (hanya-baca)'}</small>
              {!!item.media.length && <small>{item.media.length} media terlampir</small>}
            </button>
          ))}
        </div>

        {selectedPreview && (
          <section className="manager-preview">
            <span className="eyebrow">PRATINJAU MATERI</span>
            <h2>{selectedPreview.title || 'Materi tanpa judul'}</h2>
            <p>{selectedPreview.content}</p>
            {selectedPreview.id && selectedMedia.map((media) => (
              <div className="manager-preview-media" key={media.id}>
                <div className="manager-media-label">{mediaIcon(media.type)} {media.displayName}</div>
                <LessonMedia materialId={selectedPreview.id} media={media} />
                {editingId === selectedPreview.id && (
                  <button className="manager-remove-media" onClick={() => deleteMedia(media.id)}><Trash2 size={14} /> Hapus media</button>
                )}
              </div>
            ))}
          </section>
        )}
      </div>
    </div>
  );
}
