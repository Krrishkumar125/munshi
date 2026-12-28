import { useState } from "react";
import { makeId } from "../src/core/ledger";
import { I, Sheet, type Props } from "./ui";

export function DemoMenu({ p }: { p: Props }) {
  const { t } = p;
  const [reset, setReset] = useState(false);
  const [intent] = useState(() => makeId("reset"));
  return (
    <Sheet p={p} title={t("Dukaan demo", "दुकान डेमो")}>
      <p className="hint">
        {t(
          "Yeh alag abhyas bahi hai. Sirf kalpanik naam aur rakam daalein. Is browser mein hi rahegi.",
          "यह अलग अभ्यास बही है। सिर्फ़ काल्पनिक नाम और रकम डालें। इसी ब्राउज़र में रहेगी।",
        )}
      </p>
      <div className="tour-note">
        <b>{t("Pehli baar?", "पहली बार?")}</b>
        <ol>
          <li>
            {t(
              "Bolein ya likhein mein ‘Ramesh ko 340 udhaar’ aazmaayein.",
              "‘बोलें या लिखें’ में ‘रमेश को ३४० उधार’ आज़माएँ।",
            )}
          </li>
          <li>
            {t(
              "Station ya Market chunein. Rakam jaanch kar pakka karein.",
              "स्टेशन या मार्केट चुनें। रकम जाँचकर पक्का करें।",
            )}
          </li>
          <li>
            {t(
              "Report mein hisaab milaayein. Vasooli mein vaade dekhein.",
              "रिपोर्ट में हिसाब मिलाएँ। वसूली में वादे देखें।",
            )}
          </li>
        </ol>
      </div>
      <a className="counter-return" href="./#counter">
        <I name="back" />
        {t("Practice khata", "अभ्यास खाता")}
      </a>
      <a className="counter-return" href="./#classic">
        <I name="back" />
        Classic Munshi
      </a>
      {reset ? (
        <>
          <p className="warning" role="alert">
            {t(
              "Is demo ki badli entries aur note mit jaayenge. Doosri bahi nahi badlegi.",
              "इस डेमो की बदली एंट्री और नोट मिट जाएँगे। दूसरी बही नहीं बदलेगी।",
            )}
          </p>
          <button className="ghost" disabled={p.busy} onClick={() => setReset(false)}>
            {t("Rehne dein", "रहने दें")}
          </button>
          <button
            className="primary"
            disabled={p.busy}
            onClick={() => p.save({ type: "reset-demo" }, intent)}
          >
            {t("Demo reset karein", "डेमो रीसेट करें")}
          </button>
        </>
      ) : (
        <button className="ghost" onClick={() => setReset(true)}>
          <I name="refresh" />
          {t("Phir se shuru karein", "फिर से शुरू करें")}
        </button>
      )}
    </Sheet>
  );
}
