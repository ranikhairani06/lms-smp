"use client";

import { useEffect, useId } from "react";
import { createPortal } from "react-dom";
import LogoutButton from "./LogoutButton";
import styles from "./LogoutConfirmModal.module.css";

interface LogoutConfirmModalProps {
  open: boolean;
  portalName: string;
  onClose: () => void;
}

export default function LogoutConfirmModal({
  open,
  portalName,
  onClose,
}: LogoutConfirmModalProps) {
  const titleId = useId();

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, onClose]);

  if (!open || typeof document === "undefined") return null;

  return createPortal(
    <div
      className={styles.overlay}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        className={styles.modal}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <h2 id={titleId} className={styles.title}>
          Keluar dari portal {portalName}?
        </h2>
        <p className={styles.message}>Kamu akan kembali ke halaman login.</p>
        <div className={styles.actions}>
          <button
            autoFocus
            className={`${styles.button} ${styles.buttonOutline}`}
            type="button"
            onClick={onClose}
          >
            Batal
          </button>
          <LogoutButton className={styles.button} />
        </div>
      </section>
    </div>,
    document.body,
  );
}
