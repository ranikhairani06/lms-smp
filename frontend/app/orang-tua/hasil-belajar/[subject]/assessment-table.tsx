"use client";

import { useState } from "react";
import { ParentCard } from "../../parent-components";

type Row = { id: string; name: string; category: string; date: string; score: number | null; status: string };

export default function AssessmentTable({ rows }: { rows: Row[] }) {
  const [status, setStatus] = useState("all");
  const filtered = rows.filter((row) => status === "all" || row.status === status);
  const hasUnpublished = rows.some((row) => row.status === "Belum dipublikasikan");
  return <ParentCard className="parent-component-card">
    <div className="parent-section-title parent-results-heading"><h2>Kumpulan Nilai Hasil Belajar</h2><label className="parent-status-filter"><span className="parent-sr-only">Filter status penilaian</span><select value={status} onChange={(event) => setStatus(event.target.value)}><option value="all">Semua Status</option><option value="Selesai">Selesai</option><option value="Belum dipublikasikan">Belum dipublikasikan</option><option value="Belum dinilai">Belum dinilai</option></select></label></div>
    {hasUnpublished && <p className="parent-side-caption" style={{ marginBottom: "var(--space-sm)" }}>Nilai belum dipublikasikan guru untuk sebagian asesmen.</p>}
    <div className="parent-table-wrap" tabIndex={0} role="region" aria-label="Rincian nilai asesmen"><table className="parent-component-table">
      <thead><tr><th>No</th><th>Nama Asesmen / Materi</th><th>Jenis</th><th>Tanggal</th><th>Nilai</th><th>Status</th></tr></thead>
      <tbody>{filtered.map((row, index) => <tr key={row.id}><td>{index + 1}</td><td><strong>{row.name}</strong></td><td><span className={"parent-category is-" + (row.category === "Tugas" ? "task" : row.category === "UTS" || row.category === "UAS" ? "exam" : "quiz")}>{row.category}</span></td><td>{row.date}</td><td><strong>{row.score === null ? "—" : (Number.isInteger(row.score) ? row.score : row.score.toFixed(1))}</strong></td><td><span className={`parent-status ${row.status === "Selesai" ? "is-done" : "is-neutral"}`}>{row.status}</span></td></tr>)}{!filtered.length && <tr><td colSpan={6} className="parent-empty-state">{rows.length ? "Tidak ada asesmen dengan status ini." : "Belum ada asesmen pada mata pelajaran ini."}</td></tr>}</tbody>
    </table></div>
  </ParentCard>;
}
