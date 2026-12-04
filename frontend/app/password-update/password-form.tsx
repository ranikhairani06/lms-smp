"use client";

import { useState, type FormEvent } from "react";
import { ApiError, apiRequest } from "@/lib/api";
import { useAutoDismiss } from "@/lib/useAutoDismiss";
import { useRouter } from "next/navigation";
import type { AuthUser } from "@/lib/auth-types";
import { Icon } from "../../components/lms/Icon";
import "../../styles/lms-tokens.css";
import styles from "./password-update.module.css";

export default function PasswordForm({ user }: { user: AuthUser }) {
  const router = useRouter();
  const isForcedChange = Boolean(user.must_change_password);
  const profileHref = user.role === "teacher" ? "/guru/profil" : user.role === "student" ? "/siswa/profil" : user.role === "parent" ? "/orang-tua/profil" : "/admin/profil";
  const cancelHref = isForcedChange ? "/login" : profileHref;
  const [current, setCurrent] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [visible, setVisible] = useState([false, false, false]);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  useAutoDismiss(error, () => setError(""));
  useAutoDismiss(message, () => setMessage(""));
  const [pending, setPending] = useState(false);
  const [touched, setTouched] = useState([false, false, false]);
  const [submitted, setSubmitted] = useState(false);

  const rules = [
    password.length >= 8,
    /[a-z]/.test(password) && /[A-Z]/.test(password),
    /[0-9]/.test(password),
  ];

  const descriptions = [
    "Minimal 8 karakter",
    "Kombinasi huruf besar & kecil",
    "Minimal 1 angka (0–9)",
  ];

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setSubmitted(true);
    setError("");
    setMessage("");

    if (
      !current ||
      !password ||
      !confirmation ||
      !rules.every(Boolean) ||
      password === current ||
      password !== confirmation
    ) {
      return;
    }

    setPending(true);
    try {
      const result = await apiRequest<{ message: string; redirect: string }>("auth/password", {
        method: "PUT",
        body: JSON.stringify({ current_password: current, password, password_confirmation: confirmation }),
      });
      setMessage(result.message);
      router.replace(result.redirect);
      router.refresh();
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        router.replace("/login");
        router.refresh();
      }
      setError(error instanceof ApiError ? error.message : "Kata sandi gagal disimpan. Silakan coba lagi.");
      setPending(false);
    }
  }

  function togglePassword(index: number) {
    setVisible((previous) =>
      previous.map((value, position) =>
        position === index ? !value : value,
      ),
    );
  }

  function renderField(
    index: number,
    label: string,
    value: string,
    setValue: (value: string) => void,
    placeholder: string,
    autoComplete: string,
  ) {
    const inputId = `password-${index}`;
    const shouldValidate = touched[index] || submitted;
    const fieldErrors: string[] = [];

    if (shouldValidate) {
      if (index === 0 && !current) fieldErrors.push("Kata sandi saat ini wajib diisi.");
      if (index === 1) {
        if (!password) {
          fieldErrors.push("Kata sandi baru wajib diisi.");
        } else {
          if (!rules[0]) fieldErrors.push("Minimal 8 karakter.");
          if (!rules[1]) fieldErrors.push("Gunakan huruf besar dan kecil.");
          if (!rules[2]) fieldErrors.push("Minimal 1 angka (0–9).");
          if (password === current) {
            fieldErrors.push("Kata sandi baru harus berbeda dari kata sandi saat ini.");
          }
        }
      }
      if (index === 2) {
        if (!confirmation) {
          fieldErrors.push("Konfirmasi kata sandi wajib diisi.");
        } else if (password !== confirmation) {
          fieldErrors.push("Konfirmasi kata sandi tidak sama dengan kata sandi baru.");
        }
      }
    }

    return (
      <div className={`${styles.field} ${fieldErrors.length ? styles.invalidField : ""}`}>
        <label htmlFor={inputId}>
          {label} <span className={styles.required}>*</span>
        </label>

        <div className={styles.inputWrap}>
          <Icon name="lock" />

          <input
            id={inputId}
            name={
              ["current_password", "password", "password_confirmation"][index]
            }
            type={visible[index] ? "text" : "password"}
            value={value}
            onChange={(event) => {
              setValue(event.target.value);
              setError("");
              setMessage("");
            }}
            onBlur={() => setTouched((previous) => previous.map((value, position) => position === index ? true : value))}
            placeholder={placeholder}
            autoComplete={autoComplete}
            aria-invalid={fieldErrors.length > 0}
            aria-describedby={fieldErrors.length ? `${inputId}-errors${index === 0 ? " password-help" : ""}` : index === 0 ? "password-help" : undefined}
          />

          <button
            className={styles.eye}
            type="button"
            onClick={() => togglePassword(index)}
            aria-label={
              visible[index]
                ? `Sembunyikan ${label.toLowerCase()}`
                : `Tampilkan ${label.toLowerCase()}`
            }
            aria-pressed={visible[index]}
          >
            <Icon name="eye" />
          </button>
        </div>

        {fieldErrors.length > 0 && (
          <div className={styles.fieldValidation} id={`${inputId}-errors`} role="alert">
            {fieldErrors.map((fieldError) => (
              <p key={fieldError}>
                <Icon name="info" />
                {fieldError}
              </p>
            ))}
          </div>
        )}

        {index === 0 && (
          <p className={styles.fieldHelp} id="password-help">
            Kata sandi default: tanggal lahir format DDMMYYYY (contoh: 22102012).
          </p>
        )}
      </div>
    );
  }

  return (
    <div className={`lms-theme ${styles.screen}`}>
      <header className={styles.topbar}>
        <a className={styles.brand} href={cancelHref} aria-label="EduSpace">
          <span className={styles.brandLogo}>
            <Icon name="cap" />
          </span>
          <strong>EduSpace</strong>
        </a>

        <span className={styles.systemName}>
          Learning Management System
        </span>
      </header>

      <main className={styles.main}>
        <div className={styles.layout}>
          <section className={styles.formColumn}>
            <h1 className={styles.pageTitle}>Ubah Kata Sandi</h1>

            {isForcedChange ? (
              <aside className={styles.banner}>
                <Icon name="info" />
                <div>
                  <h2>Wajib ganti kata sandi saat login pertama</h2>
                  <p>
                    Akun Anda masih menggunakan kata sandi bawaan (Tanggal Lahir:
                    DDMMYYYY, contoh: 22102012). Perbarui kata sandi sebelum dapat mengakses sistem.
                  </p>
                </div>
              </aside>
            ) : (
              <aside className={styles.banner}>
                <Icon name="info" />
                <div>
                  <h2>Keamanan Akun</h2>
                  <p>
                    Perbarui kata sandi Anda secara berkala. Klik Batal jika ingin
                    kembali ke halaman profil tanpa mengubah kata sandi.
                  </p>
                </div>
              </aside>
            )}

            <section className={styles.identity}>
              <Icon name="user" />
              <div className={styles.identityCopy}>
                <h2>{user.name}</h2>
                <p>Username: {user.username}</p>
              </div>
              <span className={styles.badge}>{user.student?.class_room?.name ? `Kelas ${user.student.class_room.name}` : user.role}</span>
            </section>

            <form className={styles.form} onSubmit={submit} noValidate>
              {renderField(
                0,
                "Kata Sandi Saat Ini",
                current,
                setCurrent,
                "Masukkan kata sandi saat ini",
                "current-password",
              )}

              {renderField(
                1,
                "Kata Sandi Baru",
                password,
                setPassword,
                "Masukkan kata sandi baru yang unik",
                "new-password",
              )}

              <ul className={styles.rules} aria-live="polite">
                {descriptions.map((description, index) => (
                  <li
                    className={
                      password && rules[index] ? styles.passed : ""
                    }
                    key={description}
                  >
                    <span className={styles.ruleCircle}>
                      {password && rules[index] ? "✓" : ""}
                    </span>
                    {description}
                  </li>
                ))}
              </ul>

              {renderField(
                2,
                "Konfirmasi Kata Sandi",
                confirmation,
                setConfirmation,
                "Ulangi kata sandi baru",
                "new-password",
              )}

              {error && (
                <p className={styles.error} role="alert">
                  {error}
                </p>
              )}

              {message && (
                <p className={styles.message} role="status">
                  {message}
                </p>
              )}

              <div className={styles.actions}>
                <a className={styles.backButton} href={cancelHref}>
                  <Icon name="arrow-left" />
                  {isForcedChange ? "Kembali" : "Batal"}
                </a>

                <button className={styles.submit} type="submit" disabled={pending}>
                  {pending ? "Menyimpan..." : "Simpan Kata Sandi Baru"}
                </button>
              </div>
            </form>
          </section>

          <aside className={styles.hero}>
            <div className={styles.heroCopy}>
              <p className={styles.heroLabel}>
                <Icon name="cap" />
                SMP TERPADU INDONESIA
              </p>

              <h2>Satu ruang untuk tumbuh bersama.</h2>
              <div className={styles.heroDot} />
            </div>

            <div className={styles.illustration} aria-hidden="true">
              <div className={styles.readyBadge}>
                <span className={styles.badgeCheck}>
                  <Icon name="check" />
                </span>
                <span className={styles.badgeText}>
                  <strong>Siap belajar</strong>
                  <small>Bersama EduSpace</small>
                </span>
              </div>

              <div className={styles.capShape} />
              <div className={styles.yellowBlock} />
              <div className={styles.yellowDot} />

              <div className={styles.laptop}>
                <div className={styles.laptopSidebar} />
                <div className={styles.laptopContent}>
                  <div className={styles.book}>
                    <svg viewBox="0 0 64 48" fill="none">
                      <path
                        d="M32 12C24 5 14 5 5 9v27c10-4 19-3 27 4V12Z"
                        stroke="currentColor"
                        strokeWidth="3"
                        strokeLinejoin="round"
                      />
                      <path
                        d="M32 12c8-7 18-7 27-3v27c-10-4-19-3-27 4V12Z"
                        stroke="currentColor"
                        strokeWidth="3"
                        strokeLinejoin="round"
                      />
                      <path
                        d="M12 16c5-2 10-1 14 1M12 24c5-2 10-1 14 1M52 16c-5-2-10-1-14 1M52 24c-5-2-10-1-14 1"
                        stroke="currentColor"
                        strokeWidth="3"
                        strokeLinecap="round"
                      />
                    </svg>
                  </div>
                  <span className={styles.blueLine} />
                  <span className={styles.grayLine} />
                </div>
              </div>

              <div className={styles.laptopBase} />
              <div className={styles.laptopShadow} />
            </div>
          </aside>
        </div>
      </main>

      <footer className={styles.footer}>
        <span>LMS • SMP Terpadu Indonesia</span>
        <span>TA 2026/2027 • Kementerian Pendidikan &amp; Kebudayaan</span>
      </footer>
    </div>
  );
}
