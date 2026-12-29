import { groups, type BalanceGroup } from "../src/pilot/directory";
import { type T } from "../src/pilot/book";
import { I, money } from "./ui";

export function Overview({
  shop,
  due,
  advance,
  owedBy,
  voice,
  t,
  onEntry,
}: {
  shop: string;
  due: number;
  advance: number;
  owedBy: number;
  voice: boolean;
  t: T;
  onEntry: () => void;
}) {
  const wide = money(due).length > 7 || money(advance).length > 7 || shop.length > 24;
  return (
    <section className={"hero" + (wide ? " wide-total" : "")} aria-label={shop}>
      <div className="shop" title={shop}>
        <I name="shop" n={19} />
        <span>{shop}</span>
      </div>
      <div className="totals">
        <div className="total">
          <span>{t("Kul baaki", "कुल बकाया")}</span>
          <strong>{money(due)}</strong>
        </div>
        <div className="advance">
          <span>{t("Advance", "अग्रिम जमा")}</span>
          <b>{money(advance)}</b>
        </div>
      </div>
      <span className="due-count">
        {owedBy === 0
          ? t("Koi baaki nahi", "कोई बकाया नहीं")
          : owedBy +
            " " +
            (owedBy === 1
              ? t("graahak se lena hai", "ग्राहक से लेना है")
              : t("graahakon se lena hai", "ग्राहकों से लेना है"))}
      </span>
      <button className="quick-entry" onClick={onEntry}>
        <I name={voice ? "mic" : "note"} n={21} />
        {voice ? t("Bolein ya likhein", "बोलें या लिखें") : t("Likh kar jodein", "लिखकर जोड़ें")}
        {voice && <I name="wave" n={23} />}
      </button>
    </section>
  );
}

export function BalanceTabs({
  active,
  counts,
  t,
  select,
}: {
  active: BalanceGroup;
  counts: Record<BalanceGroup, number>;
  t: T;
  select: (group: BalanceGroup) => void;
}) {
  const label = {
    all: t("Sabhi", "सभी"),
    due: t("Baaki", "बकाया"),
    advance: t("Advance", "जमा"),
    settled: t("Saaf", "साफ़"),
  };
  return (
    <div className="balance-tabs" role="group" aria-label={t("Hisaab se chunein", "हिसाब से चुनें")}>
      {groups.map((group) => (
        <button key={group} aria-pressed={active === group} onClick={() => select(group)}>
          {label[group]}
          <span>{counts[group]}</span>
        </button>
      ))}
    </div>
  );
}
