"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ApiError, apiRequest } from "@/lib/api";
import { useAutoDismiss } from "@/lib/useAutoDismiss";

export default function ParentPhoneCard({ initialPhone }: { initialPhone?: string | null }) {
  const router = useRouter();
  const [phone, setPhone] = useState(initialPhone ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  useAutoDismiss(error, () => setError(""));
  useAutoDismiss(success, () => setSuccess(""));

  const normalized = phone.replace(/\D/g, "");
  const isValid = normalized.length === 0 || /^\d{8,15}$/.test(normalized);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSuccess("");
    if (!isValid) {
      setError("Nomor WhatsApp / HP harus terdiri dari 8–15 angka.");
      return;
    }

    setSaving(true);
    try {
      await apiRequest("parent/profile", {
        method: "PUT",
        body: JSON.stringify({ phone: normalized || null }),
      });
      setSuccess(
        normalized
          ? "Nomor WhatsApp / HP berhasil disimpan."
          : "Nomor WhatsApp / HP berhasil dihapus.",
      );
      router.refresh();
    } catch (cause) {
      if (cause instanceof ApiError) {
        setError(cause.fieldErrors?.phone?.[0] ?? cause.message);
      } else {
        setError("Nomor WhatsApp belum dapat disimpan. Silakan coba lagi.");
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="parent-phone-form" onSubmit={(event) => void handleSubmit(event)} noValidate>
      <label className="parent-phone-field">
        <span>Nomor WhatsApp / HP Aktif</span>
        <input
          type="tel"
          inputMode="numeric"
          maxLength={15}
          value={phone}
          onChange={(event) => {
            setPhone(event.target.value.replace(/\D/g, "").slice(0, 15));
            setError("");
          }}
          placeholder="08xxxxxxxxxx"
          aria-invalid={!isValid || Boolean(error)}
        />
      </label>
      <p className="parent-phone-hint">
        Nomor ini akan terlihat oleh admin sekolah untuk keperluan komunikasi darurat.
      </p>
      {error && (
        <p className="parent-phone-feedback is-error" role="alert">
          {error}
        </p>
      )}
      {success && (
        <p className="parent-phone-feedback is-success" role="status">
          {success}
        </p>
      )}
      <div className="parent-phone-actions">
        <button type="submit" className="parent-button" disabled={saving || !isValid}>
          {saving ? "Menyimpan..." : "Simpan Nomor WhatsApp"}
        </button>
      </div>
    </form>
  );
}
