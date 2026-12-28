import { useRef, useEffect, type ReactNode } from "react";
import { formatINR } from "../../../src/core/index.js";
import { Icon } from "./Art";
import type { period } from "./model";

export type Translate = (roman: string, hindi: string) => string;
export function Avatar({ name, id }: { name: string; id: string }) {
  const initials = name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");
  return (
    <span aria-hidden="true" className={"k-avatar tone-" + (id.charCodeAt(id.length - 1) % 5)}>
      {initials}
    </span>
  );
}

export function Sheet({
  title,
  onClose,
  children,
  t,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  t: Translate;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby="k-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      <div className="k-line">
        <h2 id="k-title">{title}</h2>
        <button type="button" className="k-icon" aria-label={t("Band karein", "बंद करें")} onClick={onClose}>
          <Icon name="x" />
        </button>
      </div>
      {children}
    </dialog>
  );
}

export function Breakdown({ data, t }: { data: ReturnType<typeof period>; t: Translate }) {
  return (
    <dl className="k-amounts">
      <div>
        <dt>{data.opening < 0 ? t("Pehle advance", "पहले से जमा") : t("Pehle baaki", "पहले बकाया")}</dt>
        <dd>{formatINR(Math.abs(data.opening))}</dd>
      </div>
      <div>
        <dt>{t("Naya udhaar", "नया उधार")}</dt>
        <dd className="k-orange">+ {formatINR(data.udhaar)}</dd>
      </div>
      <div>
        <dt>{t("Paise mile", "पैसे मिले")}</dt>
        <dd className="k-green">− {formatINR(data.payment)}</dd>
      </div>
      <div>
        <dt>{data.closing < 0 ? t("Advance", "अग्रिम जमा") : t("Ab baaki", "अब बकाया")}</dt>
        <dd>{formatINR(Math.abs(data.closing))}</dd>
      </div>
    </dl>
  );
}
