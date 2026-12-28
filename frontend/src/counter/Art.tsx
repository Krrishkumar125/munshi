const paths = {
  people:
    "M15 21v-2a5 5 0 0 0-5-5H7a5 5 0 0 0-5 5v2 M12 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0 M16 3a4 4 0 0 1 0 8 M18 14a5 5 0 0 1 4 5v2",
  add: "M12 5v14M5 12h14",
  arrow: "M9 6l6 6-6 6",
  back: "M20 12H4m7-7-7 7 7 7",
  refresh: "M3 11a9 9 0 1 1 2 7M3 4v7h7",
  search: "M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0m-2 5.5 5 5",
  x: "m6 6 12 12M6 18 18 6",
  credit: "M6 18 18 6M6 6h12v12",
  paid: "M18 6 6 18M6 6v12h12",
  erase: "M21 5v14H9l-7-7 7-7h12Zm-10 4 6 6m0-6-6 6",
  mic: "M9 5a3 3 0 0 1 6 0v6a3 3 0 0 1-6 0ZM5 10v1a7 7 0 0 0 14 0v-1m-7 8v4m-3 0h6",
  slip: "M5 3l3 2 4-2 4 2 3-2v18l-3-2-4 2-4-2-3 2V3Zm4 6h6m-6 4h6",
  check: "m4 12 5 5L20 6",
  clock: "M22 12A10 10 0 1 1 2 12a10 10 0 1 1 20 0M12 6v6l4 2",
  shop: "M4 10v10h16V10M2 9l3-6h14l3 6a2.5 2.5 0 0 1-5 0 2.5 2.5 0 0 1-5 0 2.5 2.5 0 0 1-5 0 2.5 2.5 0 0 1-5 0ZM9 20v-6h6v6",
};
export function Icon({ name, size = 20 }: { name: keyof typeof paths; size?: number }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={paths[name]} />
    </svg>
  );
}

export function Logo() {
  return (
    <svg aria-hidden="true" width="39" height="39" viewBox="0 0 42 42">
      <rect width="42" height="42" rx="12" fill="#104e43" />
      <path d="M7 11q7-1 13 3v19Q15 29 7 30zm28 0q-7-1-13 3v19q5-4 13-3z" fill="#fffbe9" />
      <path d="M27 8h5v14l-2.5-2.5L27 22z" fill="#ffb652" />
    </svg>
  );
}

export function Storefront() {
  return (
    <svg className="k-art" viewBox="0 0 190 132" aria-hidden="true">
      <circle cx="110" cy="83" r="66" fill="#317568" />
      <g stroke="#0a4038" strokeWidth="2" strokeLinejoin="round">
        <path d="M42 128V39h121v89" fill="#f7ce87" />
        <path d="M53 55h98v69H53z" fill="#153d37" />
        <path d="M56 61h40v56H56z" fill="#76a88c" />
        <path d="M58 68h36v46H58zM104 62h44v33h-44z" fill="#286457" />
        <g fill="#fff2c7">
          {[0, 1, 2, 3].map((k) => (
            <g key={k} transform={`translate(${106 + k * 10},67)`}>
              <rect
                x="0"
                width="8"
                y="2"
                height="11"
                rx="2"
                fill={["#ffae48", "#f9784e", "#ffdda0", "#89bb7c"][k]}
              />
              <path d="M1 2V0h6v2" />
            </g>
          ))}
          <path d="M102 80h48v4h-48z" />
        </g>
        <path d="M95 96h62v27H95z" fill="#dea468" />
        <path d="M93 94h66v6H93z" fill="#ffdb91" />
        <path d="M39 22h127v16H39z" fill="#ffda8d" />
        <path d="M51 22V11q0-5 5-5h94q5 0 5 5v11z" fill="#f9efd1" />
        <g strokeWidth="3" strokeLinecap="round">
          <path d="M66 14h25m9 0h39" stroke="#286457" />
        </g>
        {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
          <path
            key={i}
            fill={i % 2 ? "#fff3db" : "#f8794e"}
            d={`M${39 + 16 * i} 28h16L${49 + 18 * i} 48v3a9 9 0 0 1-18 0v-3z`}
          />
        ))}
        <path d="M31 48h144M49 126h121" fill="none" />
        <path d="M63 111c-10-22-19-30-30-28 1 17 7 23 30 28z" fill="#6db784" />
        <path d="M38 106C42 80 28 70 17 72c-1 16 6 24 21 34z" fill="#94c985" />
        <path d="M38 108c-5-22 8-37 16-37 7 17-1 26-16 37z" fill="#88b366" />
        <path d="M36 108c-7-14-16-20-28-16 4 13 11 15 28 16z" fill="#4b9667" />
        <path d="M23 104h28l-6 23H29z" fill="#df7750" />
        <path d="M19 102h35v6H19z" fill="#ffae63" />
        <path d="M157 94q-8-15-17-2c-10-7-20-1-19 12h58q0-15-13-14z" fill="#8abb63" />
        {[0, 1, 2, 3].map((i) => (
          <circle
            key={i}
            cx={130 + 12 * i}
            cy={104 - (i % 2) * 4}
            r="7"
            fill={i % 2 ? "#ff8850" : "#f9c654"}
          />
        ))}
        <path d="M119 105h60l-4 22h-52z" fill="#ce8450" />
        <path d="M119 111h59m-56 10h54M130 105v22m37-22v22M15 128h169" />
      </g>
    </svg>
  );
}
