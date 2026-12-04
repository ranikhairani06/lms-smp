"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import AdminIcon from "@/app/admin/_components/AdminIcons";
import { Button, Field, InfoBanner, PageHeading, Panel, StatusBadge } from "@/app/admin/_components";
import { ErrorState } from "@/components/lms/state";
import { ApiError, apiRequest } from "@/lib/api";
import { initials, type AuthUser } from "@/lib/auth-types";
import { useAutoDismiss } from "@/lib/useAutoDismiss";
import styles from "./page.module.css";

function formatLastLoginWib(iso?: string | null): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  const dayKey = (target: Date) =>
    new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(target);
  const timePart = new Intl.DateTimeFormat("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "Asia/Jakarta",
  }).format(date).replace(".", ":");
  if (dayKey(date) === dayKey(new Date())) {
    return `Hari ini, ${timePart} WIB`;
  }
  const datePart = new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Jakarta",
  }).format(date);
  return `${datePart}, ${timePart} WIB`;
}

export default function ProfilAdminPage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [lastLogin, setLastLogin] = useState("—");
  const [profileError, setProfileError] = useState("");
  const [password, setPassword] = useState({ current: "", next: "", confirm: "" });
  const [passwordErrors, setPasswordErrors] = useState<Record<string, string[]>>({});
  const [passwordError, setPasswordError] = useState("");
  const [passwordSuccess, setPasswordSuccess] = useState("");
  useAutoDismiss(passwordError, () => setPasswordError(""));
  useAutoDismiss(passwordSuccess, () => setPasswordSuccess(""));
  const [passwordPending, setPasswordPending] = useState(false);
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNext, setShowNext] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const loadProfile = useCallback(async () => {
    setProfileError("");
    try {
      const { user } = await apiRequest<{ user: Pick<AuthUser, "id" | "name"> }>("me");
      setName(user.name ?? "");
      const auditRes = await apiRequest<{ data?: Array<{ created_at?: string }> }>(
        `admin/audit-logs?user_id=${user.id}&event=api_login&status=success&per_page=1`,
      ).catch(() => null);
      const latestLoginAt = Array.isArray(auditRes?.data) ? auditRes.data[0]?.created_at : undefined;
      setLastLogin(formatLastLoginWib(latestLoginAt));
    } catch (error: unknown) {
      if (error instanceof ApiError && error.status === 401) {
        router.replace("/login?role=admin&reason=session-expired");
        return;
      }
      setProfileError(error instanceof ApiError ? error.message : "Profil belum dapat dimuat. Silakan coba lagi.");
    }
  }, [router]);

  useEffect(() => {
    void Promise.resolve().then(() => loadProfile());
  }, [loadProfile]);

  async function updatePassword() {
    if (passwordPending) return;
    setPasswordErrors({});
    setPasswordError("");
    setPasswordSuccess("");
    setPasswordPending(true);
    try {
      const result = await apiRequest<{ message?: string }>("auth/password", {
        method: "PUT",
        body: JSON.stringify({
          current_password: password.current,
          password: password.next,
          password_confirmation: password.confirm,
        }),
      });
      setPassword({ current: "", next: "", confirm: "" });
      setPasswordSuccess(result.message ?? "Kata sandi berhasil diperbarui.");
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        router.replace("/login?role=admin&reason=session-expired");
        return;
      }
      if (error instanceof ApiError && error.status === 422) {
        setPasswordErrors(error.fieldErrors);
        if (Object.keys(error.fieldErrors).length === 0) setPasswordError(error.message);
        return;
      }
      setPasswordError(error instanceof ApiError ? error.message : "Kata sandi gagal diperbarui. Silakan coba lagi.");
    } finally {
      setPasswordPending(false);
    }
  }
  const minimumLength = password.next.length >= 8;
  const mixedCase = /[A-Z]/.test(password.next) && /[a-z]/.test(password.next);
  const hasNumberAndSymbol = /\d/.test(password.next) && /[^A-Za-z0-9]/.test(password.next);
  const passwordOkay = minimumLength && mixedCase && hasNumberAndSymbol;

  return (
    <main className={styles.profilePage}>
      <PageHeading breadcrumbs={["LMS", "Profil"]} title="Profil Administrator" />
      {profileError && (
        <ErrorState
          title="Profil belum dapat dimuat"
          description={profileError}
          action={<Button variant="outline" onClick={() => void loadProfile()}>Coba Lagi</Button>}
        />
      )}

      {/* Bagian tampilan: identitas administrator, status peran, dan aksi foto. */}
      <section className={styles.profileHero}>
        <div className={styles.profileAvatar} aria-label={`Inisial ${name}`}>
          {initials(name)}
          <span><AdminIcon name="check-bold" size={14} /></span>
        </div>
        <div className={styles.profileIdentity}>
          <strong>{name}</strong>
          <StatusBadge tone="info" className={styles.profileRole}><AdminIcon name="shield-check-bold" size={13} />Peran: Super Administrator</StatusBadge>
          <p><AdminIcon name="clock-circle-linear" size={14} />Terakhir masuk: {lastLogin}</p>
        </div>
      </section>

      <div className={styles.profileCards}>
        {/* Bagian tampilan: kolom sandi, indikator kekuatan, dan kriteria sandi. */}
        <Panel className={`${styles.profileCard} ${styles.passwordCard}`}>
          <header className={styles.cardHeading}>
            <h2><AdminIcon name="lock-password-unlocked-linear" size={20} />Pembaruan Kata Sandi</h2>
          </header>
          <div className={styles.passwordFields}>
            <Field className={styles.profileField} label="Kata Sandi Saat Ini" value={password.current} onChange={(value) => setPassword({ ...password, current: value })} placeholder="Masukkan kata sandi saat ini" type={showCurrent ? "text" : "password"} required leadingIcon="key-linear" error={passwordErrors.current_password?.[0]} trailingAction={<button className={styles.passwordToggle} type="button" onClick={() => setShowCurrent(!showCurrent)} aria-label="Tampilkan kata sandi"><AdminIcon name={showCurrent ? "eye-closed-linear" : "eye-linear"} size={17} /></button>} />
            <Field className={styles.profileField} label="Kata Sandi Baru" value={password.next} onChange={(value) => setPassword({ ...password, next: value })} placeholder="Masukkan kata sandi baru" type={showNext ? "text" : "password"} required leadingIcon="password-minimalistic-input-linear" error={passwordErrors.password?.[0]} trailingAction={<button className={styles.passwordToggle} type="button" onClick={() => setShowNext(!showNext)} aria-label="Tampilkan kata sandi baru"><AdminIcon name={showNext ? "eye-closed-linear" : "eye-linear"} size={17} /></button>} />

            <div className={styles.strengthBlock}>
              <div className={styles.strengthHeading}><span>Kekuatan Sandi:</span><strong className={passwordOkay ? styles.strengthReady : styles.strengthPending}><AdminIcon name={passwordOkay ? "verified-check-bold" : "info-circle-linear"} size={14} />{passwordOkay ? "Sangat Kuat" : "Belum memenuhi syarat"}</strong></div>
              <div className={styles.strengthBars} aria-hidden="true">
                <span className={minimumLength ? styles.strengthBarReady : ""} />
                <span className={mixedCase ? styles.strengthBarReady : ""} />
                <span className={hasNumberAndSymbol ? styles.strengthBarReady : ""} />
              </div>
              <div className={styles.passwordCriteria}>
                <span className={minimumLength ? styles.criteriaReady : ""}><AdminIcon name={minimumLength ? "check-circle-linear" : "record-circle-linear"} size={13} />Min. 8 karakter</span>
                <span className={mixedCase ? styles.criteriaReady : ""}><AdminIcon name={mixedCase ? "check-circle-linear" : "record-circle-linear"} size={13} />Huruf kapital &amp; kecil</span>
                <span className={hasNumberAndSymbol ? styles.criteriaReady : ""}><AdminIcon name={hasNumberAndSymbol ? "check-circle-linear" : "record-circle-linear"} size={13} />Angka &amp; simbol</span>
              </div>
            </div>

            <Field className={styles.profileField} label="Konfirmasi Kata Sandi Baru" value={password.confirm} onChange={(value) => setPassword({ ...password, confirm: value })} type={showConfirm ? "text" : "password"} required leadingIcon="check-square-linear" error={passwordErrors.password_confirmation?.[0]} trailingAction={<button className={styles.passwordToggle} type="button" onClick={() => setShowConfirm(!showConfirm)} aria-label="Tampilkan konfirmasi kata sandi"><AdminIcon name={showConfirm ? "eye-closed-linear" : "eye-linear"} size={17} /></button>} />
          </div>
          {passwordError && <InfoBanner tone="danger">{passwordError}</InfoBanner>}
          {passwordSuccess && <InfoBanner tone="success">{passwordSuccess}</InfoBanner>}
          {password.confirm && password.confirm !== password.next && <p className={styles.passwordMismatch} role="alert">Konfirmasi kata sandi tidak cocok.</p>}
          {password.confirm && password.confirm === password.next && <p className={styles.passwordMatch}><AdminIcon name="check-circle-linear" size={14} />Kata sandi konfirmasi cocok dengan sandi baru</p>}
          <Button size="medium" className={styles.passwordSubmit} variant="dark" icon="lock-keyhole-linear" disabled={!password.current || !passwordOkay || password.confirm !== password.next || passwordPending} onClick={() => { void updatePassword(); }}>Perbarui Kata Sandi</Button>
        </Panel>
      </div>
    </main>
  );
}
