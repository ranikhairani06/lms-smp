import { Icon } from "./Icon";
import styles from "./AuthHero.module.css";

type AuthHeroVariant = "login" | "password";

export function AuthHero({ variant = "login" }: { variant?: AuthHeroVariant }) {
  const isPassword = variant === "password";

  return (
    <aside className={styles.hero} aria-label="EduSpace">
      <div className={styles.heroCopy}>
        <p className={styles.heroLabel}>
          <Icon name="cap" size={22} />
          <span>SMP TERPADU INDONESIA</span>
        </p>

        <h2>
          {isPassword
            ? "Langkah kecil untuk melindungi datamu."
            : "Satu ruang untuk tumbuh bersama."}
        </h2>
      </div>

      <div className={styles.illustration} aria-hidden="true">
        <div className={styles.readyBadge}>
          <span className={styles.badgeCheck}>
            <Icon name="check" size={22} />
          </span>
          <span className={styles.badgeText}>
            <strong>{isPassword ? "Data terlindungi" : "Siap belajar"}</strong>
            <small>Bersama EduSpace</small>
          </span>
        </div>

        <svg
          className={styles.artwork}
          viewBox="0 0 480 310"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          {/* Titik biru di atas */}
          <circle cx="204" cy="24" r="5" fill="#5B7CF0" />

          {isPassword ? (
            /* Perisai biru dengan centang putih di belakang pojok kanan atas laptop */
            <g>
              <path
                d="M344 32L414 58V116C414 148 384 172 344 186C304 172 274 148 274 116V58L344 32Z"
                fill="#3B5BDB"
              />
              <path
                d="M314 96L334 116L376 74"
                stroke="#FFFFFF"
                strokeWidth="12"
                strokeLinecap="square"
                strokeLinejoin="miter"
              />
            </g>
          ) : (
            /* Topi wisuda di belakang pojok kanan atas laptop */
            <g>
              {/* Bagian bawah topi (skullcap) dengan celah transparan di bawah mortarboard */}
              <path
                d="M280 92.5L344 117.5L408 92.5V122C408 128 380 142 344 142C308 142 280 128 280 122V92.5Z"
                fill="#3B5BDB"
              />
              {/* Bagian atas topi (mortarboard) */}
              <path
                d="M344 36L442 74L344 112L246 74L344 36Z"
                fill="#3B5BDB"
              />
            </g>
          )}

          {/* Bayangan lembut di bawah laptop dan tumpukan buku */}
          <ellipse cx="232" cy="292" rx="206" ry="7" fill="#DCE2F6" />

          {/* Tumpukan buku di kiri bawah (kuning di atas, biru di bawah sedikit menjorok) */}
          <rect x="22" y="226" width="108" height="38" rx="7" fill="#FFC94D" />
          <rect x="32" y="264" width="104" height="24" rx="7" fill="#3B5BDB" />

          {/* Alas laptop biru yang melebar di kanan bawah */}
          <path
            d="M112 268H396L416 281C419 283 417.5 288 413 288H106C101 288 101 268 112 268Z"
            fill="#3B5BDB"
          />

          {/* Bingkai luar laptop */}
          <rect x="96" y="102" width="298" height="179" rx="18" fill="#1E3A8A" />

          {/* Layar putih laptop */}
          <rect x="106" y="112" width="278" height="155" rx="10" fill="#FFFFFF" />

          {/* Sidebar kiri di dalam layar laptop */}
          <path
            d="M116 112H170V267H116C110.477 267 106 262.523 106 257V122C106 116.477 110.477 112 116 112Z"
            fill="#E6EAFB"
          />

          {/* Kartu buku di dalam layar laptop */}
          <rect x="188" y="132" width="176" height="72" rx="8" fill="#E6EAFB" />

          {/* Ikon buku terbuka di tengah kartu */}
          <g
            transform="translate(244, 144)"
            stroke="#3B5BDB"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path
              d="M32 13C25 7.5 16 7.5 8 10.5V38C16 35 25 35 32 40.5V13Z"
              strokeWidth="2.8"
            />
            <path
              d="M32 13C39 7.5 48 7.5 56 10.5V38C48 35 39 35 32 40.5V13Z"
              strokeWidth="2.8"
            />
            <path
              d="M15 18.5C19 17.5 23 17.8 26 19.2M15 26C19 25 23 25.3 26 26.7M38 19.2C41 17.8 45 17.5 49 18.5M38 26.7C41 25.3 45 25 49 26"
              strokeWidth="2.4"
            />
          </g>

          {/* Garis konten biru dan abu-abu di bawah kartu buku */}
          <rect x="188" y="222" width="138" height="8" rx="4" fill="#3B5BDB" />
          <rect x="188" y="238" width="108" height="6" rx="3" fill="#C4C8D2" />

          {/* Titik kuning di sebelah kanan laptop */}
          <circle cx="442" cy="196" r="7.5" fill="#FFC94D" />
        </svg>
      </div>
    </aside>
  );
}
