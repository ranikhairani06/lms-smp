"use client";

import { useState, type FormEvent } from "react";
import { ApiError, apiRequest } from "@/lib/api";
import { useAutoDismiss } from "@/lib/useAutoDismiss";
import type { Role } from "@/lib/auth-types";
import { useRouter } from "next/navigation";
import { Icon } from "../../components/lms/Icon";
import "../../styles/lms-tokens.css";
import styles from "./login.module.css";

type IconName =
  | "cap"
  | "user"
  | "lock"
  | "eye"
  | "database"
  | "student"
  | "teacher"
  | "parents"
  | "info"
  | "arrow";

const roles = ["Admin", "Siswa", "Guru", "Orang Tua"] as const;
const apiRoles = { Admin: "admin", Siswa: "student", Guru: "teacher", "Orang Tua": "parent" } as const;
const roleIcons: IconName[] = ["database", "student", "user", "parents"];

export default function LoginForm({ initialRole = "student", roleMismatch = false, sessionExpired = false }: { initialRole?: Role; roleMismatch?: boolean; sessionExpired?: boolean }) {
  const router = useRouter();
  const requestedRole = roles.find((item) => apiRoles[item] === initialRole) ?? "Siswa";
  const [role, setRole] = useState<(typeof roles)[number]>(requestedRole);
  const [visible, setVisible] = useState(false);
  const [message, setMessage] = useState("");
  useAutoDismiss(message, () => setMessage(""));
  const [pending, setPending] = useState(false);
  const [touched, setTouched] = useState({ username: false, password: false });
  const [submitted, setSubmitted] = useState(false);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");

  const usernameError = (touched.username || submitted) && !username.trim();
  const passwordError = (touched.password || submitted) && !password;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setSubmitted(true);
    if (!username.trim() || !password) return;
    const fields = new FormData(event.currentTarget);
    setMessage("");
    setPending(true);
    try {
      const result = await apiRequest<{ redirect: string }>("auth/login", {
        method: "POST",
        body: JSON.stringify({
          username: String(fields.get("username") || "").trim(),
          password: fields.get("password"),
          role: apiRoles[role],
          remember: fields.get("remember") === "on",
        }),
      });
      router.replace(result.redirect);
      router.refresh();
    } catch (error) {
      setMessage(error instanceof ApiError ? error.message : "Gagal masuk. Silakan coba lagi.");
      setPending(false);
    }
  }

  return (
    <div className={`lms-theme ${styles.screen}`}>
      <header className={styles.topbar}>
        <div className={styles.brand}>
          <span className={styles.brandLogo}>
            <Icon name="cap" />
          </span>
          <strong>EduSpace</strong>
        </div>

        <span className={styles.systemName}>Learning Management System</span>
      </header>

      <main className={styles.main}>
        <div className={styles.layout}>
          <section className={styles.formColumn} aria-label="Login EduSpace">
            <h1 className={styles.pageTitle}>Selamat datang kembali!</h1>
            {roleMismatch && (
              <p className={styles.message} role="status">
                Sesi yang aktif menggunakan peran lain. Untuk membuka portal {requestedRole}, masuk dengan akun {requestedRole}.
              </p>
            )}
            {sessionExpired && (
              <p className={styles.sessionMessage} role="status">
                Sesi Anda telah berakhir. Silakan masuk kembali.
              </p>
            )}

            <form className={styles.form} onSubmit={submit} noValidate>
              <div className={styles.field}>
                <label htmlFor="username">Username {role === "Siswa" ? "(NISN)" : role === "Guru" ? "(NIP)" : ""}</label>

                <div className={styles.inputWrap}>
                  <Icon name="user" />
                  <input
                    id="username"
                    name="username"
                    type="text"
                    value={username}
                    onChange={(event) => {
                      setUsername(event.target.value);
                      setMessage("");
                    }}
                    onBlur={() => setTouched((current) => ({ ...current, username: true }))}
                    placeholder={role === "Siswa" ? "Masukkan NISN siswa" : role === "Guru" ? "Masukkan NIP guru" : "Masukkan username akun"}
                    autoComplete="username"
                    aria-invalid={usernameError}
                    aria-describedby={usernameError ? "username-help username-error" : "username-help"}
                    className={usernameError ? styles.invalidInput : undefined}
                  />
                </div>

                {usernameError && (
                  <p className={styles.fieldError} id="username-error">
                    <Icon name="info" />
                    Nama pengguna wajib diisi.
                  </p>
                )}

                <p className={styles.help} id="username-help">
                  {role === "Siswa" ? "Gunakan 10 digit NISN siswa." : role === "Guru" ? "Gunakan NIP yang terdaftar di sekolah." : "Gunakan username yang diberikan operator sekolah."}
                </p>
              </div>

              <div className={styles.field}>
                <label htmlFor="password">Kata Sandi</label>

                <div className={styles.inputWrap}>
                  <Icon name="lock" />
                  <input
                    id="password"
                    name="password"
                    type={visible ? "text" : "password"}
                    value={password}
                    onChange={(event) => {
                      setPassword(event.target.value);
                      setMessage("");
                    }}
                    onBlur={() => setTouched((current) => ({ ...current, password: true }))}
                    placeholder={role === "Siswa" || role === "Orang Tua" ? "Masukkan kata sandi (default: DDMMYYYY)" : "Masukkan kata sandi"}
                    autoComplete="current-password"
                    aria-invalid={passwordError}
                    aria-describedby={
                      role === "Siswa" || role === "Orang Tua"
                        ? passwordError ? "password-help password-error" : "password-help"
                        : passwordError ? "password-error" : undefined
                    }
                    className={passwordError ? styles.invalidInput : undefined}
                  />

                  <button
                    className={styles.eye}
                    type="button"
                    onClick={() => setVisible((current) => !current)}
                    aria-label={
                      visible ? "Sembunyikan password" : "Tampilkan password"
                    }
                    aria-pressed={visible}
                  >
                    <Icon name="eye" />
                  </button>
                </div>
                {passwordError && (
                  <p className={styles.fieldError} id="password-error">
                    <Icon name="info" />
                    Kata sandi wajib diisi.
                  </p>
                )}
                {(role === "Siswa" || role === "Orang Tua") && (
                  <p className={styles.help} id="password-help">
                    Login pertama? Gunakan tanggal lahir format DDMMYYYY (contoh: 22102012).
                  </p>
                )}
              </div>

              <fieldset className={styles.roles}>
                <legend>Login sebagai</legend>

                <div className={styles.roleGrid}>
                  {roles.map((item, index) => (
                    <label
                      className={`${styles.role} ${
                        role === item ? styles.selected : ""
                      }`}
                      key={item}
                    >
                      <input
                        type="radio"
                        name="role"
                        value={item}
                        checked={role === item}
                        onChange={() => setRole(item)}
                      />
                      <Icon name={roleIcons[index]} />
                      <span>{item}</span>
                    </label>
                  ))}
                </div>
              </fieldset>

              <label className={styles.remember}>
                <input type="checkbox" name="remember" />
                <span>Ingat saya</span>
              </label>

              {message && (
                <p className={styles.serverError} role="alert">
                  <Icon name="info" />
                  {message}
                </p>
              )}

              <button type="submit" className={styles.submit} disabled={pending}>
                {pending ? "Memeriksa akun..." : "Masuk ke Sistem"}
              </button>

              <aside className={styles.notice}>
                <h2>Informasi Akun &amp; Kata Sandi</h2>

                <p>
                  Username = NISN/NIP
                  <br />
                  Password default = Tanggal Lahir (DDMMYYYY, contoh: 22102012).
                  <br />
                  Orang tua memilih “Login sebagai: Orang Tua”.
                </p>

                <p className={styles.firstLogin}>
                  {role === "Admin"
                    ? "Akun administrator langsung masuk ke dashboard tanpa reset password pertama kali."
                    : "Login pertama? Kata sandi default wajib diganti sebelum mengakses sistem."}
                </p>

                <p>
                  Lupa kata sandi tidak dapat dilakukan secara mandiri. Hubungi
                  Tim IT / Operator Sekolah atau Wali Kelas untuk permohonan
                  reset kata sandi.
                </p>
              </aside>
            </form>
          </section>

          <aside className={styles.hero} aria-label="EduSpace">
            <div className={styles.heroCopy}>
              <p className={styles.heroLabel}>
                <Icon name="cap" />
                <span>SMP TERPADU INDONESIA</span>
              </p>

              <h2>Satu ruang untuk tumbuh bersama.</h2>
            </div>

            <span className={styles.heroDot} aria-hidden="true" />

            <div className={styles.illustration} aria-hidden="true">
              <div className={styles.readyBadge}>
                <span className={styles.badgeCheck}>✓</span>
                <span className={styles.badgeText}>
                  <strong>Siap belajar</strong>
                  <small>Bersama EduSpace</small>
                </span>
              </div>

              <div className={styles.capShape} />

              <span className={styles.yellowBlock} />
              <span className={styles.yellowDot} />

              <div className={styles.laptop}>
                <div className={styles.laptopSidebar} />

                <div className={styles.laptopContent}>
                  <div className={styles.book}>
                    <svg viewBox="0 0 64 48" fill="none">
                      <path
                        d="M32 13C25 7 16 7 8 10v28c8-3 17-3 24 3V13Z"
                        stroke="currentColor"
                        strokeWidth="3"
                        strokeLinejoin="round"
                      />
                      <path
                        d="M32 13c7-6 16-6 24-3v28c-8-3-17-3-24 3V13Z"
                        stroke="currentColor"
                        strokeWidth="3"
                        strokeLinejoin="round"
                      />
                      <path
                        d="M15 17c4-1 8-1 12 1M15 25c4-1 8 0 12 2m10-9c4-2 8-2 12-1m-12 9c4-2 8-3 12-2"
                        stroke="currentColor"
                        strokeWidth="2.5"
                        strokeLinecap="round"
                      />
                    </svg>
                  </div>

                  <span className={styles.blueLine} />
                  <span className={styles.grayLine} />
                </div>
              </div>

              <span className={styles.laptopBase} />
              <span className={styles.laptopShadow} />
            </div>
          </aside>
        </div>
      </main>

      <footer className={styles.footer}>
        <span>LMS • SMP Terpadu Indonesia</span>
      </footer>
    </div>
  );
}
